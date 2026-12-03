import { createHash } from "node:crypto";

export type OperatorBlock = {
  kind: "test-amendment" | "no-progress" | "individual-limit" | "stage-budget" | "gates" | "review-rejected" | "environment";
  taskId: string; candidateId?: string; revision?: string; files?: string[];
  alias?: string; scope?: "primary" | "repair" | "human-revision";
  reason?: "time" | "cost"; reservationMicros?: string; timeoutMinutes?: number;
  estimatedCostUsd?: number | null; additionalMicros?: string; remainingCorrections?: number;
  message: string;
  ports?: number[];
};
export class OperatorPause extends Error {
  constructor(readonly block: OperatorBlock) { super(block.message); }
}

/** Ignore volatile paths/times; retain failed tests and diagnostic causes. */
export function failureSignature(gates: { command: string; code: number | null; timedOut: boolean; stdout: string; stderr: string }[]) {
  const failed = gates.filter(gate => gate.code !== 0 || gate.timedOut).map(gate => {
    const text = `${gate.stdout}\n${gate.stderr}`.replace(new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g"), "");
    const causes = text.split("\n").filter(line => /FAIL\s|Error:|error\s|PERMISSION_DENIED|maximum.*expressions|assertion.*alterada/i.test(line))
      .map(line => line.replace(/\b\d{4}-\d\d-\d\dT\S+/g, "<time>").replace(/\b\d\d:\d\d:\d\d\b/g, "<time>").replace(/0x[0-9a-f]+/gi, "<rpc>").replace(/(?:\/[^\s:]+)+\/\.harness\/worktrees\/[^\s:]+/g, "<worktree>").trim());
    return { command: gate.command, code: gate.code, timedOut: gate.timedOut, causes: [...new Set(causes)].sort() };
  });
  return createHash("sha256").update(JSON.stringify(failed)).digest("hex");
}
export const isTestArtifact = (file: string) => /(?:^|\/)(?:tests?|__tests__|test-results|playwright-report)(?:\/|$)|\.(?:test|spec)\.[cm]?[jt]sx?$|(?:vitest|playwright)\.config\./.test(file);
