import { collectAdrProposals } from "./adr-proposals.js";
import { createAgentSession, createBashToolDefinition, SessionManager, SettingsManager, type ToolDefinition } from "@earendil-works/pi-coding-agent";
import { createModelRuntime } from "./model-runtime.js";
import { RequestUsageRecorder } from "./request-usage.js";
import { RequestPerformance } from "./request-performance.js";
import { performanceContext } from "./performance-context.js";
import { randomUUID, createHash } from "node:crypto";
import path from "node:path";
import { existsSync } from "node:fs";
import { EventStore, atomicJson } from "./state/store.js";
import { Budget } from "./state/budget.js";
import { mayReserveAuxiliary } from "./judge-packet.js";
import { boundProviderRequests, boundJudgeSession, judgeThinkingLevel, MAX_OUTPUT_TOKENS } from "./provider-policy.js";
import { completionState, ensureFinalResponse } from "./final-response.js";
import { ExecutionRecorder } from "./checkpoint.js";
import { ExecutionTiming, TIME_POLICY } from "./execution-timing.js";
import { ExecutionLimitError, TurnLimit, type TurnLimitReason } from "./turn-limit.js";
import { processCommand } from "./process.js";
import type { HarnessConfig } from "./config/schema.js";
import { actorLabel, elapsedLabel, startLiveProgress, terminalLog } from "./terminal.js";

export const reflectionPrompt = "O trabalho deste turno foi congelado. Responda somente JSON com missingInformation, learned, errors, improvements e evidenceMissing (arrays de strings), mais adrProposals (array, vazio se não houver decisão nova). Seja conciso. Proponha no máximo um ADR motivado por evidência desta tarefa, sem repetir uma regra já aceita. Cada proposta tem title, scope (application|harness), context, decision, consequences, verification e evidence (array de referências concretas a arquivos/eventos). Não declare aprovação: toda proposta depende da decisão humana e ficará fora dos prompts produtivos. Relate descobertas e erros; não execute ferramentas nem altere arquivos.";

export async function invokeWorker(options: {
  store: EventStore; config: HarnessConfig; alias: string; cwd: string;
  taskId: string; role: string; prompt: string; readOnly: boolean;
  applicationEnv?: NodeJS.ProcessEnv;
  auxiliaryReserveFloorMicros?: string;
  limits?: { reservationMicros: string; timeoutMinutes: number };
  runtimeFactory?: typeof createModelRuntime;
  sessionFactory?: typeof createAgentSession;
}) {
  const { store, config, alias, cwd, taskId, role, prompt, readOnly } = options;
  const route = config.models[alias];
  const model = route ? { ...route, ...options.limits } : undefined;
  if (!model || model.adapter === "fake") throw new Error(`Rota produtiva inválida ${alias}.`);
  const callId = randomUUID();
  const budget = new Budget(store, BigInt(config.budget.limitMicros));
  budget.reserve(callId, model.reservationMicros);
  store.snapshot({ phase: "running", taskId, role, alias, callId, budget: budget.summary() });
  const start = Date.now();
  const timing = new ExecutionTiming(model.timeoutMinutes * 60_000, role === "implementer" && !options.limits);
  const extendTime = () => {
    const extra = timing.extend();
    const snapshot = timing.snapshot();
    store.append("call.time_extension_checked", { callId, taskId, alias, ...snapshot.extensionCheck, effectiveLimitMs: snapshot.effectiveLimitMs, extensions: snapshot.extensions });
    if (extra) limit.timeoutMs = snapshot.effectiveLimitMs;
    if (extra) terminalLog(`${actorLabel(taskId, role, model.modelId, alias)} · prazo estendido +5min · limite total ${elapsedLabel(snapshot.effectiveLimitMs)}`, { timeZone: config.project.timezone, tone: "yellow" });
    return extra;
  };
  const artifact = path.join(store.directory, "calls", callId);
  atomicJson(path.join(artifact, "request.json"), { callId, taskId, role, alias, prompt, startedAt: new Date(start).toISOString() });
  const performanceRecorder = new RequestPerformance(store, artifact, { callId, taskId, alias, role, provider: model.provider, modelId: model.modelId });
  atomicJson(path.join(artifact, "performance-context.json"), { ...performanceContext(cwd, taskId, prompt, options.applicationEnv), adapter: model.adapter, configuredModel: model.modelId, configuredProvider: model.provider, timeLimitMs: model.timeoutMinutes * 60_000, costLimitUsd: Number(model.reservationMicros) / 1_000_000 });
  const recorder = new ExecutionRecorder(path.join(artifact, "execution.jsonl"));
  store.append("call.started", { callId, taskId, role, alias, cwd, adapter: model.adapter, modelId: model.modelId, reservationMicros: model.reservationMicros, timeoutMinutes: model.timeoutMinutes, timePolicy: TIME_POLICY, timeExtensionEnabled: role === "implementer" && !options.limits });
  const actor = actorLabel(taskId, role, model.modelId, alias);
  terminalLog(`${actor} · início`, { timeZone: config.project.timezone, tone: "cyan" });
  const progress = startLiveProgress();
  let requestStarted = false;
  let completed = false;
  let preservedCompletion: ReturnType<typeof completionState> | undefined;
  let retainedAfterCostLimit = false;
  const limit = new TurnLimit(model.timeoutMinutes * 60_000, Number(model.reservationMicros) / 1_000_000);
  try {
    let text = "";
    let usage: unknown;
    if (model.adapter === "codex") {
      requestStarted = true;
      timing.setPhase("primary");
      let pending = "";
      const observe = (chunk: string) => {
        pending += chunk;
        const lines = pending.split("\n");
        pending = lines.pop() ?? "";
        for (const line of lines) {
          try {
            const event = JSON.parse(line) as Record<string, unknown>;
            progress.event(event);
            recorder.record(event);
            timing.event(event);
          }
          catch { /* Non-JSON diagnostics remain in the transcript. */ }
        }
      };
      const result = await processCommand(["codex", "exec", "--json", "-m", model.modelId, "-s", readOnly ? "read-only" : "workspace-write", "--skip-git-repo-check", "-C", cwd, "-"], cwd, prompt, Math.max(1, limit.timeoutMs - (Date.now() - start)), options.applicationEnv, observe, extendTime);
      if (pending.trim()) observe("\n");
      atomicJson(path.join(artifact, "transcript.json"), result);
      const events = result.stdout.split("\n").filter(Boolean).map(line => {
        try { return JSON.parse(line) as Record<string, unknown>; }
        catch { return { type: "unparsed", text: line }; }
      });
      const messages = events.filter(event => event.type === "item.completed").map(event => event.item as { type?: string; text?: string } | undefined);
      text = messages.filter(item => item?.type === "agent_message").at(-1)?.text ?? "";
      usage = events.filter(event => event.type === "turn.completed").map(event => event.usage);
      if (result.timedOut) {
        limit.reach("time", Date.now() - start, null);
        store.append("call.limit_reached", { callId, taskId, role, alias, ...limit.reached, timeoutMs: timing.snapshot().effectiveLimitMs, costLimitUsd: limit.costLimitUsd });
        throw new Error(limit.message());
      }
      if (result.code !== 0) throw new Error(`Codex interrompido. Veja ${artifact}.`);
      store.append("reflection.unavailable", { callId, contextMode: "unavailable", reason: "Coleta por sessão CLI ainda pendente; transcript produtivo preservado." });
    } else {
      const credential = process.env[model.credentialEnv];
      if (!credential) throw new Error(`Credencial ausente ${model.credentialEnv}.`);
      const runtime = await (options.runtimeFactory ?? createModelRuntime)();
      await runtime.setRuntimeApiKey(model.provider, credential);
      const resolved = runtime.getModel(model.provider, model.modelId);
      if (!resolved) throw new Error(`Modelo ausente no catálogo Pi: ${model.provider}/${model.modelId}.`);
      const { session } = await (options.sessionFactory ?? createAgentSession)({
        cwd, modelRuntime: runtime, model: resolved, sessionManager: SessionManager.inMemory(), settingsManager: SettingsManager.inMemory(),
        ...(model.thinkingLevel ? { thinkingLevel: model.thinkingLevel } : role === "judge" ? { thinkingLevel: judgeThinkingLevel(resolved) } : {}),
        tools: role === "judge" ? [] : readOnly ? ["read", "grep", "find", "ls"] : ["read", "bash", "edit", "write", "grep", "find", "ls"],
        customTools: !readOnly && options.applicationEnv ? [createBashToolDefinition(cwd, {
          spawnHook: context => ({ ...context, env: { ...context.env, ...options.applicationEnv } }),
        }) as unknown as ToolDefinition] : [],
      });
      let phase = "primary";
      const requestUsage = new RequestUsageRecorder(store, artifact, { callId, taskId, alias, role, provider: model.provider, modelId: model.modelId });
      boundProviderRequests(session, () => phase === "reflection" ? 1024 : phase === "recovery" ? 2048 : model.maxOutputTokens ?? MAX_OUTPUT_TOKENS);
      if (role === "judge") {
        session.setActiveToolsByName([]);
        boundJudgeSession(session);
      }
      store.append("worker.provider_policy", { callId, provider: model.provider, modelId: model.modelId, pricing: resolved.cost, pricingStatus: "catalog_estimate", thinkingLevel: session.thinkingLevel, maxOutputTokens: model.maxOutputTokens ?? MAX_OUTPUT_TOKENS, automaticRetries: false, toolsEnabled: role !== "judge", ...(role === "judge" ? { automaticCompaction: false, maximumPrimaryTurns: 1 } : {}) });
      const stopForLimit = (reason: TurnLimitReason) => {
        const estimatedCostUsd = session.getSessionStats().cost;
        if (!limit.reach(reason, Date.now() - start, estimatedCostUsd)) return;
        store.append("call.limit_reached", { callId, taskId, role, alias, ...limit.reached, timeoutMs: timing.snapshot().effectiveLimitMs, costLimitUsd: limit.costLimitUsd });
        budget.recordExposure(callId, estimatedCostUsd);
        terminalLog(`${actor} · ${limit.message() ?? "Limite atingido."}`, { timeZone: config.project.timezone, tone: "red" });
        void session.abort();
      };
      const onDeadline = () => {
        const extra = extendTime();
        if (extra) timer = setTimeout(onDeadline, extra);
        else stopForLimit("time");
      };
      let timer = setTimeout(onDeadline, Math.max(1, limit.timeoutMs - (Date.now() - start)));
      const stream = session.agent.streamFunction;
      session.agent.streamFunction = (model, context, options) => {
        // Usage arrives with a provider response. Never start another request
        // after the primary allowance has already been consumed.
        if (phase === "primary" && session.getSessionStats().cost >= limit.costLimitUsd) {
          stopForLimit("cost");
          throw new Error(limit.message());
        }
        const correlation = performanceRecorder.start(phase, options);
        timing.startRequest(correlation.requestId);
        return stream(model, context, performanceRecorder.instrument(options, model.api));
      };
      const unsubscribe = session.subscribe(event => {
        const correlation = performanceRecorder.event(event);
        requestUsage.event(event, phase, correlation);
        timing.event(event as unknown as Record<string, unknown>);
        progress.event(event as unknown as Record<string, unknown>);
        recorder.record(event as unknown as Record<string, unknown>);
        if (phase === "primary" && event.type === "turn_end" && session.getSessionStats().cost >= limit.costLimitUsd && !completionState(session.messages).usable) stopForLimit("cost");
      });
      try {
        requestStarted = true;
        timing.setPhase("primary");
        await session.prompt(prompt);
        text = completionState(session.messages).text;
        usage = session.getSessionStats();
        preservedCompletion = completionState(session.messages);
        if (!limit.reached && session.getSessionStats().cost >= limit.costLimitUsd) {
          limit.reach("cost", Date.now() - start, session.getSessionStats().cost);
          store.append("call.limit_reached", { callId, taskId, role, alias, reason: "cost", elapsedMs: Date.now() - start, estimatedCostUsd: session.getSessionStats().cost, costLimitUsd: limit.costLimitUsd });
          budget.recordExposure(callId, session.getSessionStats().cost);
        }
        retainedAfterCostLimit = limit.reached?.reason === "cost" && preservedCompletion.stopReason === "stop" && preservedCompletion.usable;
        atomicJson(path.join(artifact, "result.json"), { text, usage, completion: completionState(session.messages), costStatus: "estimated" });
        if (limit.reached && !retainedAfterCostLimit) throw new Error(limit.message());
        clearTimeout(timer);
        if (retainedAfterCostLimit) {
          store.append("call.completed_over_limit", { callId, taskId, role, alias, limit: limit.reached, requiresGates: role !== "judge" });
          store.append("reflection.unavailable", { callId, reason: "Resposta completa acima do limite individual; nenhuma chamada auxiliar iniciada." });
          terminalLog(`${actor} · resposta completa preservada acima do limite individual · sem chamada adicional; validação obrigatória`, { tone: "yellow" });
        }
        if (!retainedAfterCostLimit) {
          text = await ensureFinalResponse({ session, store, budget, callId, artifact, reserveFloorMicros: options.auxiliaryReserveFloorMicros ?? "0",
            onRecoveryStart: () => { phase = "recovery"; timing.setPhase(phase); terminalLog(`${actor} · recuperando somente a resposta final · ferramentas desativadas`, { timeZone: config.project.timezone, tone: "yellow" }); },
          });
          usage = session.getSessionStats();
          preservedCompletion = completionState(session.messages);
          atomicJson(path.join(artifact, "result.json"), { text, usage, completion: completionState(session.messages), costStatus: "estimated" });
          const afterRecoveryLimit = limit.message();
          if (afterRecoveryLimit) throw new Error(afterRecoveryLimit);
          recorder.freeze();
          const reflectionId = `${callId}:reflection`;
          let reflectionTimer: NodeJS.Timeout | undefined;
          let reflectionUnsubscribe: (() => void) | undefined;
          if (!model.reflection) store.append("reflection.unavailable", { callId, reason: "Reflexão desativada para este modelo na configuração; nenhuma chamada auxiliar iniciada." });
          else try {
            if (!mayReserveAuxiliary(budget.summary().availableMicros, options.auxiliaryReserveFloorMicros ?? "0")) throw new Error("Reflexão indisponível: saldo preservado para os julgamentos obrigatórios pendentes.");
            budget.reserve(reflectionId, "50000");
            terminalLog(`${actorLabel(taskId, `reflexão de ${role}`, model.modelId, alias)} · início`, { timeZone: config.project.timezone, tone: "cyan" });
            session.setActiveToolsByName([]);
            phase = "reflection";
            timing.setPhase(phase);
            session.setThinkingLevel(judgeThinkingLevel(resolved));
            const costBefore = session.getSessionStats().cost;
            const reflectionState = { interrupted: false };
            const interrupt = () => { reflectionState.interrupted = true; void session.abort(); };
            reflectionTimer = setTimeout(interrupt, 60_000);
            reflectionUnsubscribe = session.subscribe(() => { if (session.getSessionStats().cost - costBefore >= 0.05) interrupt(); });
            await session.prompt(reflectionPrompt);
            if (reflectionState.interrupted) throw new Error("Reflexão interrompida pelo limite de 60s ou US$ 0,05; entrega produtiva preservada.");
            const reflection = session.getLastAssistantText() ?? "";
            store.append("reflection.collected", { callId, reflectionId, taskId, alias, role, contextMode: "same_session", text: reflection, schemaVersion: 2, promptSha256: createHash("sha256").update(reflectionPrompt).digest("hex") });
            collectAdrProposals(store, { callId, taskId, alias, role, modelId: model.modelId }, reflection);
          } catch (error) { store.append("reflection.unavailable", { callId, reason: String(error) }); }
          finally {
            if (reflectionTimer) clearTimeout(reflectionTimer);
            reflectionUnsubscribe?.();
            if (store.events.some(event => event.type === "budget.reserved" && event.payload.callId === reflectionId)) budget.uncertain(reflectionId);
          }
        }
      } finally {
        clearTimeout(timer);
        recorder.freeze();
        unsubscribe();
        // Preserve productive state even when prompt() rejects during abort.
        if (!existsSync(path.join(artifact, "result.json"))) {
          atomicJson(path.join(artifact, "result.json"), { text: completionState(session.messages).text, completion: completionState(session.messages), usage: session.getSessionStats(), costStatus: "estimated" });
        }
        session.dispose();
      }
      const limitFailure = limit.message();
      if (limitFailure && !retainedAfterCostLimit) throw new Error(limitFailure);
    }
    if (!text.trim()) throw new Error("Modelo encerrou sem resposta textual.");
    atomicJson(path.join(artifact, "result.json"), { text, usage, ...(preservedCompletion ? { completion: preservedCompletion } : {}), retainedAfterCostLimit, costStatus: "uncertain" });
    budget.uncertain(callId);
    store.append("call.completed", { callId, taskId, role, alias, durationMs: Date.now() - start, usage, artifact, costStatus: "uncertain" });
    completed = true;
    return { text, callId };
  } catch (error) {
    const failure = limit.reached ? new ExecutionLimitError(limit.message() ?? "Limite atingido.", { alias, role, reason: limit.reached.reason, reservationMicros: model.reservationMicros, timeoutMinutes: model.timeoutMinutes, estimatedCostUsd: limit.reached.estimatedCostUsd, correction: Boolean(options.limits) && role !== "judge" }) : error;
    if (requestStarted) budget.uncertain(callId);
    else budget.settle(callId, "0", "Falha local antes de iniciar inferência.");
    store.append("call.failed", { callId, taskId, role, alias, durationMs: Date.now() - start, error: String(failure), artifact, ...(limit.reached ? { limit: limit.reached } : {}) });
    throw failure;
  } finally {
    recorder.freeze();
    performanceRecorder.finish();
    const timeReport = timing.snapshot();
    atomicJson(path.join(artifact, "timing.json"), timeReport);
    store.append("call.timing", { callId, taskId, role, alias, totalMs: timeReport.totalMs, toolWallMs: timeReport.toolWallMs, toolSummedMs: timeReport.toolSummedMs, extensions: timeReport.extensions });
    const totals = progress.finish();
    terminalLog(`${actor} · ${completed ? "concluído" : "falhou"} · duração ${elapsedLabel(Date.now() - start)} · turnos ${totals.turns} · ferramentas ${totals.tools} · erros ${totals.errors}`, { timeZone: config.project.timezone, tone: completed ? "green" : "red" });
  }
}
