import ts from "typescript";
import { existsSync, readFileSync } from "node:fs";
import { checked } from "./process.js";

const testFile = (file: string) => /(?:^|\/)(?:__tests__\/.*|[^/]+\.(?:test|spec))\.[cm]?[jt]sx?$/.test(file);
const rootName = (node: ts.Expression): string => {
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) return rootName(node.expression);
  if (ts.isCallExpression(node)) return rootName(node.expression);
  return "";
};

export function testEvidence(source: string) {
  const file = ts.createSourceFile("test.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const assertions: string[] = [];
  const printer = ts.createPrinter({ removeComments: true });
  let disabledTests = 0;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const root = rootName(node.expression);
      if (["expect", "assert", "expectTypeOf"].includes(root)) assertions.push(printer.printNode(ts.EmitHint.Expression, node, file));
      if (["it", "test", "describe"].includes(root) && /\.(skip|todo|only)\b/.test(node.expression.getText(file))) disabledTests += 1;
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return { assertions, disabledTests };
}

export async function snapshotTestEvidence(cwd: string) {
  const files = await checked(["git", "ls-files", "--cached", "--others", "--exclude-standard", "--full-name", "--", "."], cwd);
  const root = await checked(["git", "rev-parse", "--show-toplevel"], cwd);
  const snapshot: Record<string, ReturnType<typeof testEvidence>> = {};
  for (const file of new Set(files.split("\n").filter(testFile))) {
    if (!existsSync(`${root}/${file}`)) continue;
    snapshot[file] = testEvidence(readFileSync(`${root}/${file}`, "utf8"));
  }
  return snapshot;
}

/** Automatic repairs may fix lint/types, but may not drop or weaken existing assertions. */
export function weakenedTests(before: Record<string, ReturnType<typeof testEvidence>>, after: Record<string, ReturnType<typeof testEvidence>>): string[] {
  const findings: string[] = [];
  for (const [file, evidence] of Object.entries(before)) {
    const current = after[file];
    if (!current) { findings.push(`${file}: teste removido`); continue; }
    const remaining = [...current.assertions];
    for (const assertion of evidence.assertions) {
      const index = remaining.indexOf(assertion);
      if (index < 0) findings.push(`${file}: assertion existente removida ou alterada; revisão humana necessária`);
      else remaining.splice(index, 1);
    }
    if (current.disabledTests > evidence.disabledTests) findings.push(`${file}: teste desativado com skip/todo`);
  }
  return [...new Set(findings)];
}
