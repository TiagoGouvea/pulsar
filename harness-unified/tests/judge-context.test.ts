import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentJudgeContext } from '../src/judge-context.js';

await test('current gate evidence is bound to its revision and historical failure text is explicitly isolated', () => {
  const historical = 'Os gates atuais falham em seis casos.';
  const prompt = currentJudgeContext([{ id: 'A', revision: 'new-revision', gatesPassed: true, gates: [{ command: 'test', code: 0, timedOut: false }] }], historical);
  assert.match(prompt, /new-revision/);
  assert.match(prompt, /"code":0/);
  assert.ok(prompt.indexOf('HISTÓRICO / DIRECIONAMENTO ORIGINAL') < prompt.indexOf(historical));
  assert.match(prompt, /não converta esse stderr em reprovação/);
  assert.match(prompt, /Gates aprovados não provam todos os critérios/);
});
