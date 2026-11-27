import { test } from "node:test";
import assert from "node:assert/strict";
import { gateFailureDetails } from "../src/gate-feedback.js";

await test("long E2E logs retain failed locators before progress and emulator teardown", () => {
  const stdout = `Running 30 tests\n  1) [Mobile Chrome] daily-entry.spec.ts:37\n    Error: expect(locator).toBeVisible() failed\n    Locator: getByRole('heading', { name: 'Meus Indicadores' })\n    Timeout: 5000ms\n${"progress test passed\n".repeat(150)}  2) [Mobile Chrome] indicator-management.spec.ts:20\n    Error: expect(locator).toBeVisible() failed\n    Locator: getByRole('heading', { name: 'Café' })\n${"progress test passed\n".repeat(150)}2 failed\n28 passed\n`;
  const details = gateFailureDetails(stdout, "Error: Script exited with code 1", 3500);
  assert.match(details, /Meus Indicadores/);
  assert.match(details, /Café/);
  assert.match(details, /Timeout: 5000ms/);
  assert.match(details, /28 passed/);
  assert.ok(details.length < 3500);
});

await test("short gate diagnostics are preserved without inventing failure details", () => {
  assert.equal(gateFailureDetails("3 lint errors", ""), "3 lint errors");
  assert.match(gateFailureDetails("progress\n".repeat(3000), "exit 1", 3000), /exit 1/);
});
