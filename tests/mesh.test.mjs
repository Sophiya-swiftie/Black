import test from 'node:test';
import assert from 'node:assert/strict';
import { allocate, routeExperiment, manualExperiment } from '../scripts/mesh.mjs';
import { fork } from 'node:child_process';
import { once } from 'node:events';
test('route changes respect the cut, node budgets and reserved local reads', () => {
  for (const B of [3, 4, 5])
    for (const down of [true, false])
      for (const cut of [true, false]) {
        const cap = { A: 10, B, C: 5 };
        const { jobs, used } = allocate(cap, down, cut);
        for (const n of Object.keys(cap)) assert.ok(used[n] <= cap[n]);
        for (const j of jobs) {
          if (['Local', 'Emergency'].includes(j.tier)) assert.ok(j.route);
          if (j.target && j.route) assert.equal(j.route.at(-1), j.target);
          if (down) assert.ok(!j.route.includes('A'));
          if (cut) assert.doesNotMatch(j.route, /AC|CA/);
        }
      }
});
test('manual cuts in either direction and admission order change which reads fit', () => {
  const cap = { A: 10, B: 5, C: 5 };
  assert.equal(allocate(cap, false, ['AB']).jobs[3].route, 'ACB');
  assert.equal(allocate(cap, false, ['AC', 'BC']).jobs[2].route, '');
  for (const order of [true, false]) {
    const sent = allocate(cap, true, [], 8, order).jobs.filter((j) => j.route);
    assert.equal(sent.length, 10);
    assert.equal(sent.filter((j) => j.tier === 'Emergency').length, order ? 0 : 2);
  }
});
test('real HTTP hops, broken link, stopped A, and verified recovery', async () => {
  const peers = {};
  async function launch(name, port = 0) {
    const child = fork(new URL('../scripts/site-replica.mjs', import.meta.url), [
      name,
      String(port),
    ]);
    const [bound] = await once(child, 'message', { signal: AbortSignal.timeout(5000) });
    peers[name] = { child, url: 'http://127.0.0.1:' + bound, port: bound };
  }
  try {
    for (const n of 'ABC') await launch(n);
    const run = { rounds: 2, cap: { A: 10, B: 5, C: 5 }, phases: [], events: [] };
    await routeExperiment(run, peers, launch, (p) => p.child.connected);
    const [healthy, cut, down, recovered] = run.phases;
    assert.equal(healthy.paths.AC, 4);
    assert.equal(cut.paths.ABC, 4);
    assert.equal(cut.probe.status, 503);
    assert.equal(down.shed, 4);
    assert.equal(down.ok, 20);
    assert.equal(recovered.paths.AC, 4);
    const custom = await manualExperiment(
      { cap: run.cap, down: false, cuts: ['AB'], extra: 0, normalFirst: false },
      peers,
      launch,
      (p) => p.child.connected,
    );
    assert.equal(custom.probes[0].status, 503);
    assert.equal(custom.rows.filter((r) => r.ok && r.route === 'ACB').length, 8);
    assert.ok(custom.after.every((r) => r.ok));
  } finally {
    for (const { child } of Object.values(peers)) if (child.connected) child.disconnect();
  }
});
