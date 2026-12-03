import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { atomicJson, type EventStore } from "./state/store.js";
import { attemptJsonRepair, jsonRepairVersion, preservesJsonLiterals, recordJsonRepairCase } from "./llm-json-repair.js";

const proposalSchema = z.object({
  title: z.string().min(1).max(160), scope: z.enum(["application", "harness"]),
  context: z.string().min(1).max(500), decision: z.string().min(1).max(700),
  consequences: z.string().min(1).max(500), verification: z.string().min(1).max(500),
  evidence: z.array(z.string().min(1).max(300)).min(1).max(5),
}).strict();
const reflectionSchema = z.looseObject({ adrProposals: z.array(proposalSchema).max(1).default([]) });

type Context = { taskId: string; alias: string; modelId: string; callId: string; role: string };
/** Proposals are experimental evidence, never an accepted policy or productive prompt. */
export function collectAdrProposals(store: EventStore, context: Context, text: string) {
  let parsed: ReturnType<typeof reflectionSchema.safeParse> | undefined;
  try { parsed = reflectionSchema.safeParse(JSON.parse(text)); } catch { /* Repair malformed syntax locally below. */ }
  if (!parsed?.success) {
    const repair = attemptJsonRepair(text);
    const preserve = repair.ok && preservesJsonLiterals(text.trim().replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, ""), repair.value);
    parsed = repair.ok && preserve ? reflectionSchema.safeParse(repair.value) : undefined;
    if (!repair.ok || !preserve || !parsed?.success) {
      recordJsonRepairCase(store, { ...context, role: "reflection" }, { library: "json-llm-repair", version: jsonRepairVersion, originalText: text,
        libraryStatus: !repair.ok ? "parse_failed" : !preserve ? "unsafe" : "schema_invalid", harnessStatus: "blocked",
        ...(!repair.ok ? { parserError: repair.error } : { parserOutput: repair.value }),
        ...(parsed && !parsed.success ? { contractIssues: parsed.error.issues.map(issue => issue.path.join(".") + ": " + issue.message) } : {}),
      });
      store.append("adr_proposals.unavailable", { ...context, reason: "Reflection could not be parsed safely; productive output preserved." }, `adr-unavailable:${context.callId}`);
      return 0;
    }
  }
  for (const proposal of parsed.data.adrProposals) {
    const id = createHash("sha256").update(JSON.stringify({ callId: context.callId, proposal })).digest("hex").slice(0, 16);
    const file = path.join(store.directory, "tasks", context.taskId, "adr-proposals", id + ".json");
    if (!existsSync(file)) atomicJson(file, { schemaVersion: 1, id, status: "proposed", requiresHumanApproval: true, ...context, proposal });
    store.append("adr_proposal.collected", { ...context, id, status: "proposed", scope: proposal.scope, title: proposal.title, file: path.relative(store.directory, file) }, `adr-proposal:${id}`);
    const review = path.join(store.directory, "tasks", context.taskId, "adr-proposals", "REVIEW.md");
    const existing = existsSync(review) ? readFileSync(review, "utf8") : "# Propostas de ADR — " + context.taskId + "\n\nSão sugestões experimentais. Editar esta avaliação não ativa regras nem altera a aplicação. Após sua decisão, o agente prepara o ADR para inclusão explícita no projeto.\n";
    const marker = "<!-- adr-proposal:" + id + " -->";
    if (!existing.includes(marker)) {
      const quote = (value: string) => value.split("\n").map(line => "> " + line).join("\n");
      const block = [marker, "## " + id + " — " + proposal.title, "Autor: " + context.modelId + " (" + context.alias + ") · papel: " + context.role + " · escopo: " + proposal.scope,
        "**Contexto**\n" + quote(proposal.context), "**Decisão proposta**\n" + quote(proposal.decision), "**Consequências**\n" + quote(proposal.consequences), "**Como verificar**\n" + quote(proposal.verification), "**Evidências**\n" + proposal.evidence.map(quote).join("\n"), "**Decisão humana:** pendente", "**Observações:**", ""].join("\n\n");
      writeFileSync(review, existing + "\n" + block, { mode: 0o600 });
    }
  }
  return parsed.data.adrProposals.length;
}

export function adrProposalsReport(store: Pick<EventStore, "events" | "directory">, taskId?: string) {
  const rows = store.events.filter(event => event.type === "adr_proposal.collected" && (!taskId || event.payload.taskId === taskId));
  if (!rows.length) return "Nenhuma proposta de ADR coletada" + (taskId ? " para " + taskId : "") + ". A coleta depende da reflexão disponível; nenhum modelo será chamado por esta consulta.";
  const tasks = [...new Set(rows.map(event => String(event.payload.taskId)))];
  return ["Propostas de ADR aguardando sua avaliação: " + String(rows.length) + ". Nenhuma virou regra automaticamente.", ...rows.map(event => "- " + String(event.payload.id) + " · " + String(event.payload.title) + " · " + String(event.payload.alias) + " · " + String(event.payload.taskId)), "", "👤 Registre sua decisão e observações nos arquivos:", ...tasks.map(id => path.join(store.directory, "tasks", id, "adr-proposals", "REVIEW.md")), "A formalização e a ativação são uma etapa explícita posterior; esta consulta não chama modelos nem altera orçamento."].join("\n");
}
