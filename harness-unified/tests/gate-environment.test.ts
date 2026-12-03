import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { atomicJson } from "../src/state/store.js";
import { gatePortFailure, occupiedGatePorts } from "../src/gate-environment.js";

await test("an occupied configured emulator port is detected and released without stopping its owner", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "gate-ports-"));
  const server = createServer();
  try {
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address(); assert.ok(address && typeof address !== "string");
    atomicJson(path.join(root, "firebase.test.json"), { emulators: { firestore: { port: address.port }, ui: { enabled: false }, singleProjectMode: true } });
    assert.deepEqual(await occupiedGatePorts(root), [address.port]);
    assert.equal(server.listening, true);
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    assert.deepEqual(await occupiedGatePorts(root), []);
  } finally {
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    rmSync(root, { recursive: true, force: true });
  }
});

await test("only failed emulator startup collisions are infrastructure, never ordinary assertion failures", () => {
  const result = { code: 1, timedOut: false, stdout: "Port 4423 is not open on localhost\nPort 8123 is not open on localhost\nError: Could not start emulator hub, port taken.", stderr: "" };
  assert.deepEqual(gatePortFailure(result), [4423, 8123]);
  assert.equal(gatePortFailure({ ...result, code: 0 }), undefined);
  assert.equal(gatePortFailure({ ...result, stdout: "FAIL valid snapshot: PERMISSION_DENIED maximum 1000 expressions" }), undefined);
  assert.equal(gatePortFailure({ ...result, stdout: "FAIL text contains Port 4423 is not open on localhost" }), undefined);
});
