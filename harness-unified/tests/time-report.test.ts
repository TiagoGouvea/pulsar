import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeTimings } from "../src/time-report.js";
import { eventSchema } from "../src/state/store.js";

const event = (sequence: number, type: string, payload: Record<string, unknown>, at = "2026-11-29T12:00:00.000Z") => eventSchema.parse({ schemaVersion: 1, sequence, type, payload, at, eventId: String(sequence), operationId: String(sequence) });
await test("network and overlapping tools are allocated once, while full phases and external gates remain separate", () => {
  const events = [event(1, "call.started", { callId: "a", role: "implementer" }), event(2, "candidate.gate_completed", { durationMs: 20 }, "2026-11-29T12:00:00.120Z")];
  const timings = new Map([["a", { totalMs: 100, phases: [{ phase: "primary", durationMs: 85 }, { phase: "reflection", durationMs: 10 }, { phase: "setup", durationMs: 5 }], requests: [{ startMs: 0, durationMs: 60, phase: "primary" }], tools: [{ name: "bash", startMs: 40, endMs: 70, phase: "primary" }, { name: "read", startMs: 50, endMs: 65, phase: "primary" }] }]]);
  const report = summarizeTimings(events, timings);
  const rows = Object.fromEntries(report.breakdown.map(row => [row.category, row.durationMs]));
  assert.equal(rows.implementationRequests, 40);
  assert.equal(rows.agentTools, 30);
  assert.equal(rows.reflection, 10);
  assert.equal(rows.setup, 5);
  assert.equal(rows.unclassifiedSession, 15);
  assert.equal(rows.localGates, 20);
  assert.equal(report.totalMeasuredMs, 120);
  assert.ok(Math.abs(report.breakdown.reduce((sum, row) => sum + row.percent, 0) - 100) < 1e-8);
  assert.equal(report.outsideMeasuredIntervalsMs, 0);
});
await test("missing timings, untimed gates and incomplete requests are explicit coverage gaps, never fabricated zero-duration work", () => {
  const report = summarizeTimings([event(1, "call.started", { callId: "pending" }), event(2, "candidate.gate_completed", {})], new Map());
  assert.deepEqual(report.coverage.missingTimingCalls, ["pending"]);
  assert.equal(report.coverage.measuredCalls, 0);
  assert.equal(report.coverage.gateCount, 1);
  assert.equal(report.coverage.measuredGates, 0);
  assert.equal(report.totalMeasuredMs, 0);
  assert.equal(report.breakdown.every(row => row.percent === 0), true);
});
