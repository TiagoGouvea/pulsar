import { test } from "node:test";
import assert from "node:assert/strict";
import { TurnLimit } from "../src/turn-limit.js";

await test("timeout reports time and keeps its reason if cost crosses during abort", () => {
  const limit = new TurnLimit(1_200_000, 1.5);
  assert.equal(limit.message(), undefined);
  assert.equal(limit.reach("time", 1_200_507, 1.21356736), true);
  assert.equal(limit.reach("cost", 1_201_000, 1.51), false);
  assert.match(limit.message() ?? "", /Limite de tempo atingido: duração 20m0s, limite 20m0s; custo estimado US\$ 1\.2136/);
  assert.equal(limit.reached?.reason, "time");
});

await test("cost limit reports estimated spend separately from time", () => {
  const limit = new TurnLimit(1_200_000, 1.5);
  assert.equal(limit.reach("cost", 87_000, 1.51), true);
  assert.equal(limit.reach("time", 1_200_000, 1.51), false);
  assert.match(limit.message() ?? "", /Limite de custo atingido: custo estimado US\$ 1\.5100, limite US\$ 1\.5000; duração 1m27s/);
});

await test("CLI timeout does not invent unavailable cost", () => {
  const limit = new TurnLimit(60_000, 1.5);
  limit.reach("time", 63_000, null);
  assert.match(limit.message() ?? "", /Limite de tempo.*custo estimado indisponível/);
});
