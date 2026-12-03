import { createInterface } from "node:readline/promises";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { configSchema } from "./config/schema.js";
import { Budget, formatBudgetUsd } from "./state/budget.js";
import { EventStore } from "./state/store.js";
import { activeStage } from "./stage.js";
import { updateBudget } from "./budget-command.js";
import { updateActorLimit } from "./limit-command.js";
import { approveTestAmendments } from "./test-amendments.js";
import { humanRevisionRequest, humanRevisionCost } from "./human-revision.js";
import { finishTerminalMarkers, terminalResult } from "./terminal.js";
import { OperatorPause, type OperatorBlock } from "./operator-pause.js";

export type RunSelection = { command: "run" | "resume" | "revise" | "review"; taskId?: string; candidateId?: string; gatesOnly?: boolean };
const commandFor = (run: RunSelection) => `yarn harness ${run.command}${run.taskId ? ` ${run.taskId}` : ""}${run.candidateId ? ` ${run.candidateId}` : ""}`;
export function limitProposal(block: OperatorBlock) {
  if (block.reason === "time") return String((block.timeoutMinutes ?? 10) + 5);
  const old = Number(block.reservationMicros ?? "0") / 1e6;
  return (Math.ceil(Math.max(old + 0.05, (block.estimatedCostUsd ?? old) * 1.5) * 20) / 20).toFixed(2);
}
function audit(root: string, block: OperatorBlock, choice: string) {
  const store = new EventStore(activeStage(root).directory);
  try { store.append("operator.decision", { ...block, choice, source: "interactive-terminal" }); } finally { store.close(); }
}
export function blockCommands(block: OperatorBlock, run: RunSelection) {
  const commands: string[] = [];
  if (block.kind === "test-amendment" && block.candidateId && block.revision) commands.push(`yarn harness approve-tests ${block.taskId} ${block.candidateId} ${block.revision}`);
  if (block.kind === "stage-budget" && block.additionalMicros) commands.push(`yarn harness budget add ${formatBudgetUsd(BigInt(block.additionalMicros)).replace("US$ ", "")}`);
  if (block.kind === "individual-limit" && block.alias && block.scope) commands.push(`yarn harness limits set ${block.alias} ${block.scope} ${block.reason === "time" ? "time" : "cost"} ${limitProposal(block)}`);
  if (block.kind === "environment") commands.push(`yarn harness resume ${block.taskId} --gates-only`);
  commands.push(`${commandFor(run)} --check`, commandFor(run));
  return commands;
}

function decisionGuidance(block: OperatorBlock, run: RunSelection) {
  const continuation = run.gatesOnly ? "Depois da aprovação, serão executadas somente as verificações locais, sem chamar modelos." : "Depois da aprovação, as verificações locais serão executadas e, se passarem, os julgadores poderão ser chamados. A funcionalidade ainda dependerá do seu aceite final.";
  switch (block.kind) {
    case "environment": return "👤 Os servidores de teste não puderam iniciar porque há portas locais ocupadas. Encerre o preview ou os emuladores anteriores com Ctrl+C no terminal correspondente. Depois, a opção 2 repete somente a validação local; escolha 0 para deixar salvo e sair. Nenhuma correção por modelo será chamada para resolver portas ocupadas.";
    case "test-amendment": return `👤 O harness parou porque os resultados esperados de testes existentes foram alterados. Você decide se autoriza esses ajustes para continuar a validação desta revisão. Para aprovar e continuar, escolha 3 e confirme com sim. Se preferir deixar salvo e decidir depois, escolha 0. ${continuation}`;
    case "individual-limit": return `👤 O modelo atingiu seu limite individual de ${block.reason === "time" ? "tempo" : "custo"}, e o trabalho foi salvo. Você decide se autoriza o novo limite proposto na opção 4 para continuar dentro do teto da etapa. Se preferir conferir o parcial antes, escolha 2; para deixar salvo e decidir depois, escolha 0.`;
    case "stage-budget": return "👤 O saldo da etapa não cobre o bloco restante descrito acima. A proposta inclui as correções ainda permitidas e seus julgamentos, com margem auxiliar opcional quando indicada. Você decide se autoriza esse adicional de uma vez pela opção 4 e continua; o teto permanece sob seu controle. Para conferir somente o código salvo, escolha 2; para deixar salvo e decidir depois, escolha 0.";
    case "no-progress": return `🤖 O agente orquestrador deve investigar por que a correção repetiu a mesma falha sem alterar a aplicação e definir como prosseguir. ${(block.remainingCorrections ?? 1) > 0 ? "" : "As duas correções disponíveis já foram usadas; será necessário preparar uma revisão explícita."}\n\n👤 A opção 5, quando disponível, autoriza outra correção paga dentro do limite e do orçamento atuais. Você também pode repetir apenas os testes na opção 2 ou deixar salvo na opção 0.`;
    case "review-rejected": return "🤖 O agente orquestrador deve conferir os achados dos julgadores e definir as correções necessárias. Os pareceres salvos ainda impedem a entrega; a análise técnica é responsabilidade do agente.\n\n👤 A opção 2 repete apenas os testes locais e preserva os pareceres. Escolha 0 para deixar salvo e encerrar esta execução enquanto aguarda a análise do agente.";
    case "gates": return "🤖 O agente orquestrador deve diagnosticar as falhas das verificações locais e definir a correção necessária antes da entrega.\n\n👤 A opção 2 repete somente as verificações locais; escolha 0 para deixar salvo e encerrar esta execução enquanto aguarda a análise do agente.";
  }
}

/** CLI only: the runner has released its writer lock before operator decisions. */
export async function operatorTerminal(root: string, block: OperatorBlock, run: RunSelection, options: {
  interactive?: boolean; ask?: (prompt: string) => Promise<string>; output?: (text: string) => void;
} = {}): Promise<RunSelection | null> {
  const output = options.output ?? terminalResult;
  const interactive = options.interactive ?? (process.stdin.isTTY && process.stdout.isTTY);
  const { plan, directory } = activeStage(root);
  const config = configSchema.parse(JSON.parse(readFileSync(path.join(root, "harness.config.json"), "utf8")));
  const store = new EventStore(directory);
  let summary: string;
  try {
    const budget = new Budget(store, BigInt(config.budget.limitMicros));
    const balances = budget.summary();
    const estimates = budget.recordedEstimates();
    const task = plan.tasks.find(task => task.id === block.taskId);
    const policy = task ? config.tasks[task.id]?.implementer ?? config.stages[task.stageId]?.implementer ?? config.roles.implementer : undefined;
    const alias = block.alias ?? (block.candidateId ? policy?.models[block.candidateId.charCodeAt(0) - 65] : undefined);
    const model = alias ? config.models[alias] : undefined;
    const continuation = run.command === "revise" && run.candidateId && task ? humanRevisionCost(store, config, humanRevisionRequest(root, block.taskId, run.candidateId, config, task.stageId)) : undefined;
    const accepted = new Set(store.events.filter(event => event.type === "task.accepted").map(event => event.payload.taskId));
    summary = [block.message, ...(alias && model ? [`Ator: ${model.modelId} (${alias})${block.candidateId ? ` · candidato ${block.candidateId}` : ""}`] : []), `Etapa: ${accepted.size}/${plan.tasks.length} tarefas aceitas · faltam ${plan.tasks.filter(task => !accepted.has(task.id)).length}.`,
      `Teto: ${formatBudgetUsd(BigInt(config.budget.limitMicros))} · conciliado: ${formatBudgetUsd(BigInt(balances.confirmedMicros))} · reservas pendentes: ${formatBudgetUsd(BigInt(balances.reservedMicros))} · disponível: ${formatBudgetUsd(BigInt(balances.availableMicros))}.`,
      estimates.recordedCalls ? `Consumo produtivo estimado: US$ ${estimates.estimatedUsd.toFixed(4)}; não é cobrança conciliada.` : "Consumo produtivo estimado indisponível; reservas não são cobranças conciliadas.",
      ...(continuation?.completed ? ["Este pedido de revisão já terminou. Repetir verificações locais não chama modelos; outra correção exige novo direcionamento na avaliação."] : continuation ? [`Para continuar: reserva de até ${formatBudgetUsd(BigInt(continuation.requiredMicros))} · adicional necessário: ${formatBudgetUsd(BigInt(continuation.additionalMicros))}.`] : []),
      ...(block.files?.length ? [`Testes alterados:\n${block.files.map(file => `  ${file}`).join("\n")}`] : []),
      ...(!interactive ? [`👤 Comandos para executar no terminal:\n${blockCommands(block, run).join("\n")}`] : [])].join("\n");
  } finally { store.close(); }
  output(summary);
  if (!interactive) return null;
  finishTerminalMarkers();
  const rl = options.ask ? undefined : createInterface({ input: process.stdin, output: process.stdout });
  const ask = options.ask ?? (prompt => { if (!rl) throw new Error("Terminal indisponível."); return rl.question(prompt); });
  try {
    for (;;) {
      const choices = ["👤 [2] Rodar somente as verificações locais, sem modelos"];
      if (block.kind === "test-amendment") choices.push("👤 [3] Concordo com as mudanças nos testes; aprovar e continuar");
      if (block.kind === "stage-budget") choices.push(`👤 [4] Somar ${formatBudgetUsd(BigInt(block.additionalMicros ?? "0"))} ao teto e continuar`);
      if (block.kind === "individual-limit") choices.push(`👤 [4] Alterar somente o limite de ${block.alias} para ${limitProposal(block)} ${block.reason === "time" ? "min" : "USD"} e continuar`);
      if (block.kind === "no-progress" && (block.remainingCorrections ?? 1) > 0) choices.push("👤 [5] Autorizar próxima correção disponível (máximo de 2 permanece)");
      choices.push("👤 [0] Deixar salvo e sair");
      output(`${decisionGuidance(block, run)}\n\n${choices.join("\n")}`);
      let choice: string;
      try { choice = (await ask("👤 Escolha: ")).trim(); } catch { return null; }
      if (choice === "0" || choice === "") { audit(root, block, "save-exit"); return null; }
      if (choice === "2") { audit(root, block, "gates-only"); return { ...run, gatesOnly: true }; }
      if (choice === "3" && block.kind === "test-amendment" && block.candidateId && block.revision) {
        if ((await ask(`👤 Aprovar os testes da revisão ${block.revision.slice(0, 8)} e continuar? Digite sim: `)).trim().toLowerCase() !== "sim") continue;
        await approveTestAmendments(root, block.taskId, block.candidateId, block.revision);
        audit(root, block, "approve-tests-and-continue"); return run;
      }
      if (choice === "4" && (block.kind === "stage-budget" || block.kind === "individual-limit")) {
        if (block.kind === "stage-budget") output(updateBudget(root, "add", formatBudgetUsd(BigInt(block.additionalMicros ?? "0")).replace("US$ ", "")));
        else {
          if (!block.alias || !block.scope) { output("Ator indisponível para este bloqueio."); continue; }
          output(updateActorLimit(root, block.alias, block.scope, block.reason === "time" ? "time" : "cost", limitProposal(block)));
        }
        audit(root, block, "change-limit-and-continue"); return run;
      }
      if (choice === "5" && block.kind === "no-progress" && (block.remainingCorrections ?? 1) > 0) {
        if ((await ask("👤 Autorizar a próxima correção disponível, sujeita ao teto atual? Digite sim: ")).trim().toLowerCase() !== "sim") continue;
        audit(root, block, "authorize-next-bounded-repair"); return run;
      }
      output("Opção inválida.");
    }
  } finally { rl?.close(); }
}

export async function controlledRun(root: string, initial: RunSelection, execute: (run: RunSelection) => Promise<void>, interactive = (process.stdin.isTTY && process.stdout.isTTY)) {
  let selection = initial;
  for (;;) {
    try {
      await execute(selection);
      const stateFile = path.join(activeStage(root).directory, "state.json");
      const state = interactive && !selection.gatesOnly && existsSync(stateFile) ? (JSON.parse(readFileSync(stateFile, "utf8")) as { value: { phase?: string; taskId?: string } }).value : null;
      if (state?.phase === "blocked" && state.taskId) {
        const comparisonFile = path.join(activeStage(root).directory, "tasks", state.taskId, "comparison.json");
        const comparison = existsSync(comparisonFile) ? JSON.parse(readFileSync(comparisonFile, "utf8")) as { result: { assessments: unknown[] } } : null;
        const reviewed = Boolean(comparison?.result.assessments.length);
        throw new OperatorPause({ kind: reviewed ? "review-rejected" : "gates", taskId: state.taskId, message: reviewed ? "Nenhum candidato foi liberado pelos julgamentos. A entrega precisa de análise dos achados antes de outra correção." : "Nenhum candidato elegível. As verificações locais precisam ser corrigidas antes dos julgamentos." });
      }
      return;
    }
    catch (error) {
      if (!(error instanceof OperatorPause)) throw error;
      const next = await operatorTerminal(root, error.block, { ...selection, taskId: selection.taskId ?? error.block.taskId }, { interactive });
      if (!next) { process.exitCode = 1; return; }
      selection = next;
    }
  }
}
