import { stripVTControlCharacters } from "node:util";
import { maskCheckpointText } from "./checkpoint.js";

/** Preserve actual failure blocks, which often precede long progress/teardown logs. */
export function gateFailureDetails(stdout: string, stderr: string, maxChars = 6000): string {
  const output = maskCheckpointText(stripVTControlCharacters(stdout + "\n" + stderr));
  if (output.length <= maxChars) return output.trim();
  const lines = output.split("\n");
  const selected = new Set<number>();
  for (const [index, line] of lines.entries()) {
    if (/^\s*(?:\d+\)|FAIL\b|(?:Error|AssertionError|TimeoutError):)|\berror TS\d+/.test(line)) {
      for (let at = Math.max(0, index - 1); at <= Math.min(lines.length - 1, index + 18); at += 1) selected.add(at);
    }
  }
  const failures = [...selected].sort((a, b) => a - b).map(index => lines[index]).join("\n");
  if (!failures) return output.slice(0, maxChars - 1200) + "\n[trecho intermediário omitido]\n" + output.slice(-1000);
  return failures.slice(0, maxChars - 1200) + "\n[consulte o log completo para os trechos omitidos]\n" + output.slice(-1000);
}
