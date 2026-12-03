import { test } from "node:test";
import assert from "node:assert/strict";
import { e2eEnvironment } from "../src/e2e-profile.js";

await test("quick E2E projects apply to ordinary tasks and the full matrix runs on the listed tasks", () => {
  const profile = { quickProjects: ["Mobile Chrome"], fullOnTasks: ["last"] };
  assert.equal(e2eEnvironment(profile, "first", { CI: "1" }).E2E_PROJECTS, "Mobile Chrome");
  assert.equal(e2eEnvironment(profile, "last", { CI: "1" }).E2E_PROJECTS, undefined);
  assert.equal(e2eEnvironment(undefined, "first", { CI: "1" }).E2E_PROJECTS, undefined);
});
