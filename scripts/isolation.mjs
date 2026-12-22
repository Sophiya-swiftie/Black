import { fork } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { readFile } from 'node:fs/promises';
import { routeExperiment, manualExperiment } from './mesh.mjs';

const names = ['A', 'B', 'C'];
const paths = ['/', '/blankin.svg'];
const peers = {};
let starting,
  report = null;
const now = () => new Date().toISOString();
const elapsed = (start) => Math.round((performance.now() - start) * 100) / 100;
async function launch(name, port = 0) {
  const child = fork(new URL('./site-replica.mjs', import.meta.url), [name, String(port)]);
  const ready = once(child, 'message');
  const exit = once(child, 'exit').then(() => {
    throw Error('Replica exited during startup');
  });
  const [bound] = await Promise.race([ready, exit]);
  peers[name] = { child, url: 'http://127.0.0.1:' + bound, port: bound };
  console.log('Site', name, peers[name].url, 'PID', child.pid);
}
function alive(peer) {
  return peer.child.exitCode === null && peer.child.signalCode === null && peer.child.connected;
}
async function ensureSites() {
  if (!starting)
    starting = (async () => {
      for (const name of names) {
        if (!peers[name] || !alive(peers[name])) await launch(name, peers[name]?.port);
      }
    })().finally(() => {
      starting = undefined;
    });
  await starting;
}
async function get(name, path, expected) {
  const start = performance.now();
  const peer = peers[name];
  try {
    const response = await fetch(peer.url + path, {
      redirect: 'error',
      signal: AbortSignal.timeout(2500),
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    const same =
      response.headers.get('x-process-id') === String(peer.child.pid) &&
      response.headers.get('x-replica') === name;
    return {
      status: response.status,
      ok: same && response.status === 200 && bytes.equals(expected),
      bytes: bytes.length,
      ms: elapsed(start),
    };
  } catch (e) {
    return { status: e.cause?.code || e.name, ok: false, bytes: 0, ms: elapsed(start) };
  }
}
function summary(rows) {
  const times = rows
    .filter((r) => r.ok)
    .map((r) => r.ms)
    .sort((a, b) => a - b);
  return {
    sent: rows.length,
    ok: times.length,
    p95: times[Math.ceil(times.length * 0.95) - 1] ?? null,
    bytes: rows.reduce((v, r) => v + r.bytes, 0),
  };
}
const phaseNames = ['Baseline', 'A offline', 'Recovery'];
async function exercise(run) {
  const expected = await Promise.all(
    ['dist/index.html', 'dist/blankin.svg'].map((p) => readFile(p)),
  );
  const event = (msg) => {
    run.events.push({ time: now(), msg });
    console.log(msg);
  };
  const original = peers.A;
  try {
    for (let i = 0; i < 3; i++) {
      const phase = {
        name: phaseNames[i],
        started: now(),
        rows: { A: [], B: [], C: [] },
        skipped: 0,
      };
      run.phases.push(phase);
      // Keep the two control streams active throughout the stop and restart.
      const traffic = async (name) => {
        for (let j = 0; j < 100; j++) {
          const k = j % 2;
          const result = await get(name, paths[k], expected[k]);
          phase.rows[name].push({
            ...result,
            time: now(),
            path: paths[k],
            pid: peers[name].child.pid,
          });
          await wait(50);
        }
      };
      const controls = [traffic('B'), traffic('C')];
      try {
        if (i === 1) {
          const exit = once(original.child, 'exit');
          if (!original.child.kill()) throw Error('Could not stop A');
          await exit;
          event('Stopped A · PID ' + original.child.pid);
          const check = await get('A', '/', expected[0]);
          phase.rows.A.push({ ...check, time: now(), path: '/', pid: original.child.pid });
          if (check.status !== 'ECONNREFUSED') throw Error('Connection refusal was not confirmed');
          event('A refused the connection. Circuit open. No overflow to B or C.');
          for (let j = 1; j < 100; j++) {
            phase.skipped++;
            await wait(50);
          }
        } else {
          if (i === 2) {
            await launch('A', original.port);
            event('Restarted A on the same port · PID ' + peers.A.child.pid);
          }
          await traffic('A');
        }
      } finally {
        await Promise.all(controls);
      }
      phase.ended = now();
      if (i === 0 && names.some((n) => phase.rows[n].some((r) => !r.ok)))
        throw Error('Baseline failed. Fault cancelled.');
    }
    run.state = names.every((n) =>
      run.phases.every(
        (p, i) =>
          (i === 1 && n === 'A') ||
          (p.rows[n].length === 100 &&
            p.rows[n].every((r) => r.ok && ((n === 'A' && i === 2) || r.pid === run.initial[n]))),
      ),
    )
      ? 'passed'
      : 'failed';
    event(
      run.state === 'passed'
        ? 'All B and C checks passed. A recovered.'
        : 'Check failed. Inspect the request log.',
    );
  } finally {
    if (!alive(peers.A)) await launch('A', original.port);
  }
}
let mesh = null;
let manual = false;
const occupied = () => manual || mesh?.state === 'running' || report?.state === 'running';
export async function manualRun(options) {
  if (!occupied()) await ensureSites();
  if (occupied()) return null;
  manual = true;
  try {
    return await manualExperiment(options, peers, launch, alive);
  } finally {
    manual = false;
  }
}
function sites() {
  return Object.fromEntries(
    names.map((n) => [n, { pid: peers[n].child.pid, url: peers[n].url, alive: alive(peers[n]) }]),
  );
}
export async function routers(capacity = 0, full = false) {
  if (!occupied()) await ensureSites();
  if (capacity) {
    if (occupied()) return null;
    const run = {
      state: 'running',
      rounds: 16,
      action: 'Preparing',
      cap: { A: 10, B: capacity, C: 5 },
      phases: [],
      events: [],
      started: new Date().toISOString(),
      initial: sites(),
    };
    mesh = run;
    routeExperiment(run, peers, launch, alive)
      .then(() => {
        run.state = 'passed';
        run.action = 'Complete';
      })
      .catch((e) => {
        run.state = 'failed';
        run.action = e.message;
      });
  }
  if (!mesh || full) return { sites: sites(), mesh };
  return {
    sites: sites(),
    mesh: {
      ...mesh,
      phases: mesh.phases.map(({ rows, ...p }) => ({ ...p, recent: rows.slice(-12) })),
    },
  };
}
export async function isolation(start = false, full = false) {
  if (!occupied()) await ensureSites();
  if (start) {
    if (occupied()) return null;
    const current = {
      state: 'running',
      initial: Object.fromEntries(names.map((n) => [n, peers[n].child.pid])),
      events: [],
      phases: [],
    };
    report = current;
    exercise(current).catch((e) => {
      current.events.push({ time: now(), msg: e.message });
      current.state = 'failed';
    });
  }
  if (full) return { sites: sites(), report };
  return {
    sites: sites(),
    report: report && {
      ...report,
      phases: report.phases.map(({ rows, ...p }) => ({
        ...p,
        stats: Object.fromEntries(names.map((n) => [n, summary(rows[n])])),
      })),
    },
  };
}
