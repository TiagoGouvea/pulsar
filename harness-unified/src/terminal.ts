export type TerminalTone = "blue" | "green" | "yellow" | "red" | "orange" | "cyan";

const ansi: Record<TerminalTone, string> = {
  blue: "34",
  green: "32",
  yellow: "33",
  red: "31",
  orange: "38;5;208",
  cyan: "36",
};

export function colorTerminal(text: string, tone: TerminalTone): string {
  if (!process.stdout.isTTY || process.env.NO_COLOR !== undefined || process.env.TERM === "dumb") return text;
  return `\u001b[${ansi[tone]}m${text}\u001b[0m`;
}

export function terminalTimestamp(value: string | Date = new Date(), timeZone = "America/Sao_Paulo"): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "??:??:??";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

let runStartedAt = Date.now();
let markerLineOpen = false;

export function startTerminalRun(at: string | number | Date = Date.now()): void {
  const timestamp = at instanceof Date ? at.getTime() : typeof at === "string" ? Date.parse(at) : at;
  if (Number.isFinite(timestamp)) runStartedAt = timestamp;
}

export function elapsedLabel(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  return `${hours ? `${hours}h` : ""}${hours || minutes ? `${minutes}m` : ""}${seconds % 60}s`;
}

export function finishTerminalMarkers(): void {
  if (markerLineOpen) process.stdout.write("\n");
  markerLineOpen = false;
}

export function terminalLog(message: string, options: { at?: string | Date | undefined; timeZone?: string | undefined; tone?: TerminalTone | undefined } = {}): void {
  finishTerminalMarkers();
  const at = options.at === undefined ? new Date() : new Date(options.at);
  const line = `[${terminalTimestamp(at, options.timeZone)} - ${elapsedLabel(at.getTime() - runStartedAt)}] ${message}`;
  console.log(options.tone ? colorTerminal(line, options.tone) : line);
}

/** Separate the final process result from activity logs and live markers. */
export function terminalResult(message: string, error = false): void {
  finishTerminalMarkers();
  if (error) console.error(`\n${message}`);
  else console.log(`\n${message}`);
}

export function toneForMessage(message: string): TerminalTone | undefined {
  if (/^Tarefa\s+[^:]+:/.test(message)) return "blue";
  if (/\b(BLOQUEIO|ERRO|falha|falhou|failed|blocked|interrompida|encerrada)\b/i.test(message)) return "red";
  if (/\b(ALERTA|AVISO|ATENÇÃO|RECUPERAÇÃO|incerto|autorizad[ao]|tentativa adicional)\b/i.test(message)) return "yellow";
  if (/\b(concluída|concluído|sucesso|aprovad[ao]|unloaded|carregado)\b/i.test(message)) return "green";
  return undefined;
}


export function eventMarker(event: Record<string, unknown>): string | undefined {
  switch (event.type) {
    case "turn_start":
    case "turn.started": return "·";
    case "tool_execution_start": return "T";
    case "tool_execution_end": return event.isError === true ? "!" : "✓";
    case "turn_end":
    case "agent_end": return event.aborted === true ? "×" : "✓";
    case "auto_retry_start": return "!";
    case "item.started":
    case "item.completed": {
      const item = event.item as { type?: string; exit_code?: number; status?: string } | undefined;
      if (item?.type && ["command_execution", "mcp_tool_call", "file_change"].includes(item.type)) {
        if (event.type === "item.started") return "T";
        return item.status === "failed" || (item.exit_code != null && item.exit_code !== 0) ? "!" : "✓";
      }
      return undefined;
    }
    case "turn.completed": return "✓";
    case "turn.failed":
    case "error": return "!";
    default: return undefined;
  }
}

export function actorLabel(taskId: string, role: string, modelId: string, alias: string): string {
  return `${taskId} · ${role} · ${modelId} (${alias})`;
}

/** Render actual agent activity without periodic output. */
export function startLiveProgress() {
  let finished = false;
  let column = 0;
  const totals = { turns: 0, tools: 0, errors: 0 };
  return {
    event(event: Record<string, unknown>) {
      if (finished) return;
      const marker = eventMarker(event);
      if (!marker) return;
      if (event.type === "turn_start" || event.type === "turn.started") totals.turns += 1;
      if (marker === "T") totals.tools += 1;
      if (marker === "!" || marker === "×") totals.errors += 1;
      if (column >= 80) { finishTerminalMarkers(); column = 0; }
      process.stdout.write(colorTerminal(marker, marker === "T" ? "blue" : marker === "!" ? "yellow" : marker === "×" ? "red" : "green"));
      markerLineOpen = true;
      column += 1;
    },
    finish() {
      if (!finished) {
        finished = true;
        finishTerminalMarkers();
      }
      return { ...totals };
    },
  };
}
