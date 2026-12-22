import { createServer } from 'node:http';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { Pool } from 'undici';
import { writeFileSync, openSync, closeSync, unlinkSync } from 'node:fs';
import { availableParallelism } from 'node:os';

const small = process.argv.includes('--check');
const size = small ? 1000 : 200000;
const goal = 5 * size;
const lock = openSync('chaos-lock.local', 'wx');
const clock = () => Math.round(performance.now());
const host = '127.0.0.1';
const lockStart = new Date().toISOString();
const out = { time: lockStart, goal, state: 'running', phases: [] };
const pool = (port, n) =>
  new Pool('http://' + host + ':' + port, {
    connections: n,
    pipelining: 1,
    headersTimeout: 5000,
    bodyTimeout: 5000,
  });
let phase, primary, backup, clients, router;
async function start(name, cap, fault = false) {
  const child = fork(new URL('./chaos-replica.mjs', import.meta.url), [
    name,
    fault ? 'fault' : 'clean',
  ]);
  const [port] = await once(child, 'message');
  console.log(name, child.pid, port);
  return { child, name, cap, active: 0, http: pool(port, cap) };
}
async function stop(node) {
  if (!node) return;
  await node.http.close();
  if (node.child.exitCode === null && node.child.connected) {
    const done = once(node.child, 'exit');
    node.child.disconnect();
    await done;
  }
}
async function read(node, id) {
  const r = await node.http.request({ method: 'GET', path: '/' + id });
  const body = await r.body.json();
  if (r.statusCode !== 200 || body.name !== node.name || body.id !== id || body.capacity !== 100)
    return false;
  return true;
}
async function probe(node) {
  const t = clock();
  if (!(await read(node, 0))) throw Error('Unhealthy replica');
  return clock() - t;
}
function tier(id) {
  return id % 20 === 0 ? 'emergency' : id % 5 === 0 ? 'essential' : 'normal';
}
function respond(res, status) {
  res.writeHead(status, {
    'Content-Length': '0',
    ...(status === 429 ? { 'Retry-After': '2' } : {}),
  });
  res.end();
}
async function handle(req, res) {
  const id = Number(req.url.slice(1));
  if (!phase || !Number.isSafeInteger(id) || id < 1 || id > goal) return respond(res, 400);
  phase.received++;
  const rank = tier(id);
  // The circuit opens on the first connection failure. Never spill a busy primary onto B.
  const node = primary ?? backup;
  if (
    (node === backup && rank === 'normal') ||
    node.active >= node.cap - (rank === 'emergency' ? 0 : 2)
  )
    return respond(res, 429);
  node.active++;
  const counter = phase[node.name];
  counter.forwarded++;
  counter.peak = Math.max(counter.peak, node.active);
  try {
    if (!(await read(node, id))) {
      phase.invalid++;
      return respond(res, 502);
    }
    respond(res, 200);
  } catch {
    phase.upstreamErrors++;
    respond(res, 503);
  } finally {
    node.active--;
  }
}
const counter = () => ({ forwarded: 0, peak: 0 });
const stats = () => ({ ok: 0, shed: 0, blocked: 0, errors: 0 });
let startTime = clock();
function save() {
  out.elapsedMs = clock() - startTime;
  if (!small) writeFileSync('chaos-progress.local', JSON.stringify(out));
}
async function run(name, concurrency, fault) {
  const offset = out.phases.length * size;
  phase = {
    name,
    concurrency,
    received: 0,
    completed: 0,
    A: counter(),
    B: counter(),
    invalid: 0,
    upstreamErrors: 0,
    emergency: stats(),
    essential: stats(),
    normal: stats(),
    events: [],
    samples: [],
  };
  out.phases.push(phase);
  if (fault) {
    const old = primary;
    const pid = old.child.pid;
    // Close the listener and verify connection failure before opening the circuit.
    const exit = once(old.child, 'exit');
    old.child.disconnect();
    await exit;
    let refused = false;
    try {
      await read(old, 0);
    } catch (e) {
      refused = e.code === 'ECONNREFUSED';
    }
    if (!refused) throw Error('Primary failure not confirmed');
    await old.http.close();
    primary = undefined;
    phase.events.push(
      'A stopped (PID ' +
        pid +
        '). Connection refused. B accepts essential and emergency traffic only.',
    );
  }
  const t = clock();
  let next = 0;
  const latency = new Uint32Array(size);
  save();
  async function client() {
    while (next < size) {
      const idx = next++,
        id = offset + idx + 1;
      const bucket = phase[tier(id)],
        begin = performance.now();
      try {
        const r = await clients.request({ method: 'GET', path: '/' + id });
        await r.body.dump();
        if (r.statusCode === 200) bucket.ok++;
        else if (r.statusCode === 429) bucket.shed++;
        else if (r.statusCode === 502) bucket.blocked++;
        else bucket.errors++;
      } catch {
        bucket.errors++;
      }
      latency[idx] = Math.round((performance.now() - begin) * 1000);
      phase.completed++;
      if (phase.completed % 10000 === 0) {
        phase.samples.push({
          count: phase.completed,
          ms: clock() - t,
          ok: phase.normal.ok + phase.essential.ok + phase.emergency.ok,
        });
        save();
        if (phase.completed % 50000 === 0) console.log(name, phase.completed, clock() - t);
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, client));
  phase.ms = clock() - t;
  phase.p95ms = latency.sort()[Math.ceil(0.95 * size) - 1] / 1000;
  phase.probeMs = await probe(backup);
  if (primary) await probe(primary);
  const tiers = [phase.emergency, phase.essential, phase.normal];
  const total = (key) => tiers.reduce((n, c) => n + c[key], 0);
  if (
    phase.received !== size ||
    total('ok') + total('blocked') + total('shed') !== size ||
    total('blocked') !== phase.invalid ||
    phase.A.forwarded + phase.B.forwarded !== size - total('shed') ||
    (primary ? phase.B.forwarded !== 0 : phase.A.forwarded !== 0 || phase.normal.ok !== 0) ||
    phase.B.peak > 8 ||
    phase.A.peak > 24 ||
    phase.upstreamErrors ||
    total('errors')
  )
    throw Error('Run integrity check failed');
  console.log(name, phase.ms, phase.emergency, phase.B);
  save();
}
try {
  console.log('Loopback only', goal, availableParallelism());
  primary = await start('A', 24);
  backup = await start('B', 8);
  router = createServer(handle);
  router.listen(0, host);
  await once(router, 'listening');
  clients = pool(router.address().port, 64);
  startTime = clock();
  await run('Healthy', 16);
  await run('Traffic surge', 64);
  await run('Primary stopped', 64, 'down');
  primary = await start('A', 24, true);
  await probe(primary);
  await run('Corrupt readings', 16);
  if (!phase.invalid) throw Error('Data fault not observed');
  await stop(primary);
  primary = await start('A', 24);
  await run('Restored', 16);
  out.state = 'complete';
  save();
  if (!small) writeFileSync('public/chaos-example.json', JSON.stringify(out, null, 2) + '\n');
} catch (e) {
  out.state = 'failed';
  save();
  throw e;
} finally {
  await clients?.close();
  router?.close();
  await Promise.all([stop(primary), stop(backup)]);
  closeSync(lock);
  unlinkSync('chaos-lock.local');
}
