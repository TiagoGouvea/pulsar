import { test } from "node:test";
import assert from "node:assert/strict";
import { configSchema } from "../src/config/schema.js";
import { livePreflight } from "../src/preflight-live.js";

const route = (provider: string, credentialEnv: string, modelId: string) => ({ adapter: "pi", modelId, family: provider, provider, credentialEnv });
const config = configSchema.parse({ schemaVersion: 1, project: { id: "x", workspace: "../app" }, models: { a: route("openrouter", "OR", "m1"), b: route("openai", "OA", "m2"), c: route("google", "GG", "m3") }, roles: {}, budget: { limitMicros: "1" } });
const base = { aliases: ["a", "b", "c"], appCwd: "/nowhere", ports: () => Promise.resolve([] as number[]), load: () => ({ load1: 1, cpus: 8 }) };

await test("live preflight reports valid keys, low OpenRouter balance and expired keys without inference", async () => {
  const fetcher = (url: string) => Promise.resolve(url.includes("openrouter") ? { status: 200, json: () => Promise.resolve({ data: { limit_remaining: 2.5 } }) } : url.includes("openai") ? { status: 401, json: () => Promise.resolve({}) } : { status: 200, json: () => Promise.resolve({}) });
  const checks = await livePreflight(config, { ...base, env: { OR: "k", OA: "k", GG: "k" }, fetcher });
  const status = (name: string) => checks.find(check => check.name.includes(name))?.status;
  assert.equal(status("openrouter"), "warn");
  assert.equal(status("openai"), "fail");
  assert.equal(status("google"), "ok");
  assert.equal(status("portas"), "ok");
});

await test("live preflight fails on a missing key, an exhausted balance, busy ports and warns on heavy load", async () => {
  const fetcher = () => Promise.resolve({ status: 200, json: () => Promise.resolve({ data: { limit_remaining: 0.2 } }) });
  const checks = await livePreflight(config, { ...base, env: { OR: "k", GG: "k" }, fetcher, ports: () => Promise.resolve([3123]), load: () => ({ load1: 31, cpus: 8 }) });
  const status = (name: string) => checks.find(check => check.name.includes(name))?.status;
  assert.equal(status("openrouter"), "fail");
  assert.equal(status("openai"), "fail");
  assert.equal(status("portas"), "fail");
  assert.equal(status("carga"), "warn");
});
