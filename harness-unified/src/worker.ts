import { createAgentSession, createBashToolDefinition, ModelRuntime, SessionManager, type ToolDefinition } from "@earendil-works/pi-coding-agent";
import { InMemoryCredentialStore } from "@earendil-works/pi-ai";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { EventStore, atomicJson } from "./state/store.js";
import { Budget } from "./state/budget.js";
import { processCommand } from "./process.js";
import type { HarnessConfig } from "./config/schema.js";
import { terminalLog } from "./terminal.js";

export const reflectionPrompt = "O trabalho deste turno foi congelado. Responda somente JSON com missingInformation, learned, errors, improvements e evidenceMissing, todos arrays de strings. Relate informação que faltou no início, descobertas, erros observáveis e como melhorar. Cite arquivos ou eventos. Não execute ferramentas nem altere arquivos.";

export async function invokeWorker(options: {
  store: EventStore; config: HarnessConfig; alias: string; cwd: string;
  taskId: string; role: string; prompt: string; readOnly: boolean;
  applicationEnv?: NodeJS.ProcessEnv;
}) {
  const { store, config, alias, cwd, taskId, role, prompt, readOnly } = options;
  const model = config.models[alias];
  if (!model || model.adapter === "fake") throw new Error(`Rota produtiva inválida ${alias}.`);
  const callId = randomUUID();
  const budget = new Budget(store, BigInt(config.budget.limitMicros));
  budget.reserve(callId, model.reservationMicros);
  store.snapshot({ phase: "running", taskId, role, alias, callId, budget: budget.summary() });
  const start = Date.now();
  const artifact = path.join(store.directory, "calls", callId);
  atomicJson(path.join(artifact, "request.json"), { callId, taskId, role, alias, prompt, startedAt: new Date(start).toISOString() });
  store.append("call.started", { callId, taskId, role, alias, adapter: model.adapter, modelId: model.modelId });
  terminalLog(`${taskId} · ${role} · ${alias} · início`, { tone: "cyan" });
  let requestStarted = false;
  try {
    let text = "";
    let usage: unknown;
    if (model.adapter === "codex") {
      requestStarted = true;
      const result = await processCommand(["codex", "exec", "--json", "-m", model.modelId, "-s", readOnly ? "read-only" : "workspace-write", "--skip-git-repo-check", "-C", cwd, "-"], cwd, prompt, model.timeoutMinutes * 60_000, options.applicationEnv);
      atomicJson(path.join(artifact, "transcript.json"), result);
      const events = result.stdout.split("\n").filter(Boolean).map(line => {
        try { return JSON.parse(line) as Record<string, unknown>; }
        catch { return { type: "unparsed", text: line }; }
      });
      const messages = events.filter(event => event.type === "item.completed").map(event => event.item as { type?: string; text?: string } | undefined);
      text = messages.filter(item => item?.type === "agent_message").at(-1)?.text ?? "";
      usage = events.filter(event => event.type === "turn.completed").map(event => event.usage);
      if (result.code !== 0 || result.timedOut) throw new Error(`Codex interrompido. Veja ${artifact}.`);
      store.append("reflection.unavailable", { callId, contextMode: "unavailable", reason: "Coleta por sessão CLI ainda pendente; transcript produtivo preservado." });
    } else {
      const credential = process.env[model.credentialEnv];
      if (!credential) throw new Error(`Credencial ausente ${model.credentialEnv}.`);
      const runtime = await ModelRuntime.create({ allowModelNetwork: false, modelsPath: null, credentials: new InMemoryCredentialStore() });
      await runtime.setRuntimeApiKey(model.provider, credential);
      const resolved = runtime.getModel(model.provider, model.modelId);
      if (!resolved) throw new Error(`Modelo ausente no catálogo Pi: ${model.provider}/${model.modelId}.`);
      const { session } = await createAgentSession({
        cwd, modelRuntime: runtime, model: resolved, sessionManager: SessionManager.inMemory(),
        tools: readOnly ? ["read", "grep", "find", "ls"] : ["read", "bash", "edit", "write", "grep", "find", "ls"],
        customTools: !readOnly && options.applicationEnv ? [createBashToolDefinition(cwd, {
          spawnHook: context => ({ ...context, env: { ...context.env, ...options.applicationEnv } }),
        }) as unknown as ToolDefinition] : [],
      });
      const outcome = { limitReached: false, timedOut: false };
      const timer = setTimeout(() => { outcome.timedOut = true; void session.abort(); }, model.timeoutMinutes * 60_000);
      const unsubscribe = session.subscribe(() => {
        if (session.getSessionStats().cost * 1_000_000 >= Number(model.reservationMicros)) {
          outcome.limitReached = true;
          void session.abort();
        }
      });
      try {
        requestStarted = true;
        await session.prompt(prompt);
        text = session.getLastAssistantText() ?? "";
        usage = session.getSessionStats();
        atomicJson(path.join(artifact, "result.json"), { text, usage, costStatus: "estimated" });
        if (outcome.limitReached || outcome.timedOut) throw new Error("Limite de custo ou duração do turno atingido.");
        const reflectionId = `${callId}:reflection`;
        try {
          budget.reserve(reflectionId, "50000");
          session.setActiveToolsByName([]);
          await session.prompt(reflectionPrompt);
          const reflection = session.getLastAssistantText() ?? "";
          store.append("reflection.collected", { callId, reflectionId, taskId, alias, role, contextMode: "same_session", text: reflection });
          budget.uncertain(reflectionId);
        } catch (error) { store.append("reflection.unavailable", { callId, reason: String(error) }); }
      } finally { clearTimeout(timer); unsubscribe(); session.dispose(); }
    }
    if (!text.trim()) throw new Error("Modelo encerrou sem resposta textual.");
    atomicJson(path.join(artifact, "result.json"), { text, usage, costStatus: "uncertain" });
    budget.uncertain(callId);
    store.append("call.completed", { callId, taskId, role, alias, durationMs: Date.now() - start, usage, artifact, costStatus: "uncertain" });
    terminalLog(`${taskId} · ${alias} · concluído em ${Math.round((Date.now() - start) / 1000)}s`, { tone: "green" });
    return { text, callId };
  } catch (error) {
    if (requestStarted) budget.uncertain(callId);
    else budget.settle(callId, "0", "Falha local antes de iniciar inferência.");
    store.append("call.failed", { callId, taskId, role, alias, durationMs: Date.now() - start, error: String(error), artifact });
    throw error;
  }
}
