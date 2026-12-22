import { test } from 'node:test';
import assert from 'node:assert/strict';
import { experiment } from '../scripts/relay.mjs';

test('failover with real loopback HTTP, with and without bounded admission', async () => {
  const records = { guest: {}, library: {}, exams: {}, desk: { available: true } };
  const baseline = await experiment(records, false);
  const protectedRun = await experiment(records, true);
  for (const pass of [baseline, protectedRun]) {
    assert.equal(pass.requests.length, 12);
    assert.ok(pass.events.some((e) => e.includes('connection refused')));
    assert.equal(pass.probe.status, 200);
    assert.deepEqual(pass.probe.data, records.desk);
  }
  assert.deepEqual(baseline.requests.slice(-2).map((r) => r.status), [503, 503]);
  assert.equal(protectedRun.peak, 2);
  assert.equal(protectedRun.peakWaiting, 2);
  assert.equal(protectedRun.requests.filter((r) => r.status === 429).length, 8);
  assert.equal(protectedRun.requests.filter((r) => r.status === 503).length, 0);
  assert.deepEqual(protectedRun.requests.slice(-2).map((r) => r.status), [200, 200]);
});
