import { test } from "node:test";
import assert from "node:assert/strict";
import { demoDocuments, demoToday, seedEmulatorDemo, DEMO_PROJECT } from "../src/emulator-demo.js";
import { previewEnvironment } from "../src/preview.js";

await test("demo contains the same 28-day patterns for A/B users with legitimate entry IDs and timestamps", () => {
  const a = demoDocuments("user-a", "2026-11-23");
  const b = demoDocuments("user-b", "2026-11-23");
  assert.equal(a.length, 116);
  assert.deepEqual(a.map(doc => doc.data), b.map(doc => doc.data));
  assert.equal(new Set(a.map(doc => doc.name)).size, a.length);
  const entries = a.filter(doc => doc.name.includes("/entries/"));
  assert.equal(new Set(entries.map(doc => doc.data.localDate)).size, 28);
  assert.ok(entries.some(doc => doc.data.localDate === "2026-10-27"));
  assert.ok(entries.some(doc => doc.data.localDate === "2026-11-23"));
  assert.ok(entries.every(doc => doc.name.endsWith(`${String(doc.data.indicatorId)}_${String(doc.data.localDate)}`)));
  const exercise = entries.filter(doc => doc.data.indicatorId === "harness-demo-exercise");
  assert.equal(exercise.filter(doc => (doc.data.value as { boolean: boolean }).boolean).length, 14);
  assert.ok(entries.every(doc => doc.data.recordedAt instanceof Date));
  assert.deepEqual(demoDocuments("user-a", "2026-11-23"), a);
  assert.throws(() => demoDocuments("../../production", "2026-11-23"), /UID/);
  assert.equal(demoToday(new Date("2026-11-24T01:00:00Z")), "2026-11-23");
});

await test("seed writes only namespaced demo documents to loopback emulators for every local A/B user", async () => {
  const requests: { url: string; body?: string | undefined }[] = [];
  const fake: typeof fetch = (input, options) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    requests.push({ url, body: typeof options?.body === "string" ? options.body : undefined });
    assert.ok(url.startsWith("http://127.0.0.1:"));
    assert.ok(url.includes(DEMO_PROJECT));
    assert.ok(options);
    assert.equal(options.redirect, "error");
    if (url.includes("accounts:batchGet")) return Promise.resolve(Response.json({ users: [{ localId: "user-a" }, { localId: "user-b" }] }));
    if (typeof options.body !== "string") throw new Error("Payload de demonstração ausente.");
    const body = JSON.parse(options.body) as { writes: { update: { name: string; fields: Record<string, unknown> } }[] };
    assert.equal(body.writes.length, 116);
    assert.ok(body.writes.every(write => /\/(indicators|entries)\/harness-demo-/.test(write.update.name)));
    const createdAt = body.writes[0]?.update.fields.createdAt;
    assert.ok(createdAt && typeof createdAt === "object" && "timestampValue" in createdAt);
    return Promise.resolve(Response.json({ writeResults: [] }));
  };
  const result = await seedEmulatorDemo(true, fake);
  assert.equal(result.users, 2);
  assert.equal(requests.filter(request => request.url.includes(":commit")).length, 2);
  assert.ok(requests.every(request => !request.url.includes("googleapis.com/v1/projects/pulsar")));
});

await test("seed requires explicit opt-in and initialized users rather than reporting a false success", async () => {
  let calls = 0;
  const fake: typeof fetch = () => { calls += 1; return Promise.resolve(Response.json({ users: [] })); };
  await assert.rejects(seedEmulatorDemo(false, fake), /all-local-users/);
  assert.equal(calls, 0);
  await assert.rejects(seedEmulatorDemo(true, fake), /nenhum usuário/);
});

await test("preview overrides inherited production Firebase settings without editing candidate files", () => {
  const inherited = { VITE_FIREBASE_PROJECT_ID: "production", VITE_USE_FIREBASE_EMULATORS: "false", PATH: "/node22" };
  const env = previewEnvironment(inherited);
  assert.equal(env.VITE_FIREBASE_PROJECT_ID, DEMO_PROJECT);
  assert.equal(env.VITE_USE_FIREBASE_EMULATORS, "true");
  assert.equal(env.VITE_AUTH_EMULATOR_PORT, "9124");
  assert.equal(env.VITE_FIRESTORE_EMULATOR_PORT, "8123");
  assert.equal(inherited.VITE_FIREBASE_PROJECT_ID, "production");
  assert.equal(env.PATH, inherited.PATH);
});
