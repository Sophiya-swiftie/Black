import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';

const names = ['A', 'B', 'C'];
const plan = [
  ['Local', 'B'],
  ['Local', 'C'],
  ['Emergency', 'C'],
  ['Emergency', 'B'],
  ['Essential', 'C'],
  ['Essential', 'B'],
  ['Essential', null],
  ...Array.from({ length: 5 }, () => ['Normal', null]),
];
// Reserve one slot at every hop before admitting a request. Shorter paths
// win, then the path with more free slots. The two local reads go first.
export function allocate(cap, down, cut) {
  const used = { A: 0, B: 0, C: 0 };
  const available = names.filter((n) => !down || n !== 'A');
  const jobs = plan.map(([tier, target]) => {
    const queue = tier === 'Local' ? [target] : down ? ['B', 'C'] : ['A'];
    const routes = [];
    while (queue.length) {
      const path = queue.shift();
      const last = path.at(-1);
      if (used[last] >= cap[last]) continue;
      if (!target || last === target) {
        routes.push(path);
        continue;
      }
      for (const n of available) {
        if (path.includes(n) || (cut && [last, n].sort().join('') === 'AC')) continue;
        queue.push(path + n);
      }
    }
    const free = (path) => Math.min(...[...path].map((n) => cap[n] - used[n]));
    const route = routes.sort((a, b) => a.length - b.length || free(b) - free(a))[0] || '';
    for (const n of route) used[n]++;
    return { tier, target, route };
  });
  return { jobs, used };
}

async function configure(peers, cap, cut, key) {
  const urls = Object.fromEntries(names.map((n) => [n, peers[n].url]));
  await Promise.all(
    names.map(async (n) => {
      const child = peers[n].child;
      if (!child.connected) return;
      const ready = once(child, 'message', { signal: AbortSignal.timeout(3000) });
      child.send({ urls, cap: cap[n], cut, key });
      if ((await ready)[0] !== 'ready') throw Error('Router setup failed');
    }),
  );
}
async function read(route, peers, key, expected) {
  const start = performance.now();
  try {
    const r = await fetch(peers[route[0]].url + '/hop/' + route, {
      headers: { 'x-lab-key': key },
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
    });
    const data = Buffer.from(await r.arrayBuffer());
    const hops = r.headers.get('x-hops');
    const ok =
      r.status === 200 &&
      data.equals(expected) &&
      hops === [...route].map((n) => n + ':' + peers[n].child.pid).join(',');
    return { status: r.status, hops, ok, ms: +(performance.now() - start).toFixed(2) };
  } catch (error) {
    return { status: error.cause?.code || error.name, ok: false };
  }
}

export async function routeExperiment(run, peers, launch, alive) {
  const expected = await readFile('dist/index.html');
  const key = randomUUID();
  const original = peers.A;
  const others = [peers.B.child.pid, peers.C.child.pid];
  const cap = run.cap;
  const log = (msg) => run.events.push({ time: new Date().toISOString(), msg });
  try {
    for (const [i, title] of ['Connected', 'A–C cut', 'A stopped', 'Recovered'].entries()) {
      run.action = 'Preparing · ' + title;
      if (i === 2) {
        const exit = once(original.child, 'exit');
        if (!original.child.kill()) throw Error('Failed to stop A');
        await exit;
        const result = await read('A', peers, key, expected);
        if (result.status !== 'ECONNREFUSED') throw Error('A outage unconfirmed');
        log('A refused a connection. The gateway now admits requests directly to B or C.');
      }
      if (i === 3) {
        await launch('A', original.port);
        log('A restarted with PID ' + peers.A.child.pid);
      }
      await configure(peers, cap, i === 1, key);
      const down = !alive(peers.A);
      const probe = down
        ? await read('BC', peers, key, expected)
        : await read('AC', peers, key, expected);
      const cut = probe.status === 503;
      if ((i === 1 && !cut) || (i !== 1 && !probe.ok)) throw Error('Link probe failed');
      if (cut) log('The A–C hop returned HTTP 503. Routing through B.');
      const phase = {
        title,
        cut,
        down,
        probe,
        round: 0,
        ok: 0,
        shed: 0,
        errors: 0,
        critical: 0,
        local: 0,
        used: {},
        paths: {},
        rows: [],
      };
      run.phases.push(phase);
      run.action = title;
      for (let k = 1; k <= run.rounds; k++) {
        const { jobs, used } = allocate(cap, down, cut);
        const rows = await Promise.all(
          jobs.map(async (job) => {
            const result = job.route
              ? await read(job.route, peers, key, expected)
              : { status: 'Not admitted', ok: false };
            return { ...job, ...result, round: k, time: new Date().toISOString() };
          }),
        );
        for (const row of rows) {
          if (!row.route) phase.shed++;
          else if (!row.ok) phase.errors++;
          else {
            phase.ok++;
            if (row.tier === 'Emergency') phase.critical++;
            if (row.tier === 'Local') phase.local++;
            phase.paths[row.route] = (phase.paths[row.route] || 0) + 1;
          }
        }
        phase.rows.push(...rows);
        phase.used = used;
        phase.round = k;
        if (
          phase.errors ||
          !alive(peers.B) ||
          !alive(peers.C) ||
          peers.B.child.pid !== others[0] ||
          peers.C.child.pid !== others[1]
        )
          throw Error('Verification failed. Stopping the experiment.');
        await wait(250);
      }
      if (phase.critical !== run.rounds * 2 || phase.local !== run.rounds * 2)
        throw Error('Protected request missed');
    }
    log('All emergency and local checks passed. B and C kept their original PIDs.');
  } finally {
    if (!alive(peers.A)) await launch('A', original.port);
    await configure(peers, cap, false, randomUUID());
  }
}
