import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { previewBackend, isolatedFirebaseConfig, registerPreview, unregisterPreview, activePreviewBackends, previewCandidates } from "../src/preview-backends.js";
import { candidatePreviewConfig, previewEnvironment } from "../src/preview.js";
import { demoDocuments, seedPreviewDemo } from "../src/emulator-demo.js";

await test("every candidate including diagnostics has a separate project and disjoint backend ports", () => {
  const backends = previewCandidates.map(previewBackend);
  const ports = backends.flatMap(backend => Object.values(backend.ports));
  assert.equal(new Set(ports).size, ports.length);
  assert.equal(new Set(backends.map(backend => backend.projectId)).size, 3);
  for (const backend of backends) {
    const env = previewEnvironment({}, backend.candidate);
    assert.equal(env.VITE_FIREBASE_PROJECT_ID, backend.projectId);
    assert.equal(env.VITE_FIRESTORE_EMULATOR_PORT, String(backend.ports.firestore));
    assert.equal(env.VITE_AUTH_EMULATOR_PORT, String(backend.ports.auth));
    assert.equal(env.VITE_FUNCTIONS_EMULATOR_PORT, String(backend.ports.functions));
  }
  assert.equal(previewBackend("A").frontendPort, 3124);
  assert.equal(previewBackend("B").frontendPort, 3123);
});

await test("generated configurations preserve each candidate's own rules and function source and seed both isolated projects", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "preview-isolation-"));
  try {
    for (const candidate of ["A", "B"] as const) {
      const cwd = path.join(root, ".harness/worktrees/feature-" + candidate, "app"); mkdirSync(cwd, { recursive: true });
      writeFileSync(path.join(cwd, "firestore.rules"), "rules-for-" + candidate);
      writeFileSync(path.join(cwd, "firebase.test.json"), JSON.stringify({ firestore: { rules: "firestore.rules", indexes: "firestore.indexes.json" }, functions: [{ source: "functions", runtime: "nodejs22" }], emulators: { firestore: { port: 8123 } } }));
      const file = isolatedFirebaseConfig(root, cwd, candidate);
      const config = JSON.parse(readFileSync(file, "utf8")) as { firestore: { rules: string }; functions: { source: string }[]; emulators: { firestore: { port: number } } };
      assert.equal(path.resolve(path.dirname(file), config.firestore.rules), path.join(cwd, "firestore.rules"));
      assert.ok(!config.firestore.rules.startsWith(".."));
      assert.ok(!config.functions[0]?.source.startsWith(".."));
      assert.equal(path.resolve(path.dirname(file), config.functions[0]?.source ?? ""), path.join(cwd, "functions"));
      assert.equal(config.emulators.firestore.port, previewBackend(candidate).ports.firestore);
      registerPreview(root, cwd, "test", candidate, file);
    }
    const requests: { url: string; writes?: { update: { name: string; fields: unknown } }[] }[] = [];
    const fake: typeof fetch = (input, options) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("accounts:batchGet")) { requests.push({ url }); return Promise.resolve(Response.json({ users: [{ localId: "same-user" }] })); }
      assert.equal(typeof options?.body, "string");
      const data = JSON.parse(options?.body as string) as { writes: { update: { name: string; fields: unknown } }[] };
      requests.push({ url, writes: data.writes });
      return Promise.resolve(Response.json({ writeResults: [] }));
    };
    const result = await seedPreviewDemo(root, true, fake);
    assert.equal(result.results.length, 2);
    assert.equal(result.users, 2);
    const commits = requests.filter(request => request.writes);
    assert.equal(commits.length, 2);
    for (const candidate of ["A", "B"] as const) {
      const backend = previewBackend(candidate);
      const commit = commits.find(request => request.url.startsWith(backend.firestoreUrl + "/"));
      assert.ok(commit?.writes?.every(write => write.update.name.startsWith("projects/" + backend.projectId + "/")));
    }
    assert.deepEqual(commits[0]?.writes?.map(write => write.update.fields), commits[1]?.writes?.map(write => write.update.fields));
    assert.deepEqual(demoDocuments("same-user", "2026-11-29", previewBackend("A").projectId).map(document => document.data), demoDocuments("same-user", "2026-11-29", previewBackend("B").projectId).map(document => document.data));
    const manifest = path.join(root, ".harness/preview/active-A.json");
    const saved = JSON.parse(readFileSync(manifest, "utf8")) as { backend: { firestoreUrl: string } };
    saved.backend.firestoreUrl = "https://example.com"; writeFileSync(manifest, JSON.stringify(saved));
    assert.throws(() => activePreviewBackends(root), /Destino do preview divergiu/);
    const app = path.join(root, ".harness/worktrees/feature-A/app");
    writeFileSync(path.join(app, "firebase.test.json"), JSON.stringify({ firestore: { rules: path.join(root, ".harness/worktrees/feature-B/app/firestore.rules") } }));
    assert.throws(() => isolatedFirebaseConfig(root, app, "A"), /fora da aplicação/);
    unregisterPreview(root, "A"); unregisterPreview(root, "B");
    assert.throws(() => activePreviewBackends(root), /Nenhum preview isolado/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

await test("diagnostic Vite config never overwrites the original candidate config", () => {
  const root = mkdtempSync(path.join(tmpdir(), "preview-diagnostic-config-"));
  try {
    const original = candidatePreviewConfig(root, path.join(root, "original-a"), "A");
    const before = readFileSync(original, "utf8");
    const diagnostic = candidatePreviewConfig(root, path.join(root, "diagnostic-a"), "diagnostic-A");
    assert.notEqual(original, diagnostic);
    assert.equal(readFileSync(original, "utf8"), before);
    assert.match(readFileSync(diagnostic, "utf8"), /diagnostic-a/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
