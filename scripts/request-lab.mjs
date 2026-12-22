import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { preview } from 'vite';
import { experiment } from './relay.mjs';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { isolation, routers, manualRun } from './isolation.mjs';

const host = '127.0.0.1';
const port = 4178;
const origin = 'http://' + host + ':' + port;
async function checkListener() {
  try {
    const response = await fetch(origin + '/api/lab/status', {
      redirect: 'manual',
      signal: AbortSignal.timeout(2500),
    });
    if (response.ok && (await response.json()).lab === true) {
      console.log('BLANKIN is already running. Open ' + origin + '/?lab');
      console.log('Chaos dashboard → ' + origin + '/?lab&chaos');
      process.exit(0);
    }
  } catch (err) {
    if (err.cause?.code === 'ECONNREFUSED') return;
  }
  console.error(
    'Cannot confirm BLANKIN on port 4178. Check the existing listener before restarting.',
  );
  process.exit(1);
}
await checkListener();
if (process.argv.includes('--build')) {
  const build = spawnSync(process.execPath, [process.env.npm_execpath, 'run', 'build'], {
    stdio: 'inherit',
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
  await checkListener();
}
const records = {
  guest: { network: 'Campus Guest', access: 'Visitor' },
  library: { title: 'Introduction to Networks', copies: 3 },
  records: { course: 'Networks', room: 'B12' },
  exams: { exam: 'CS101', session: 'Open' },
  desk: { desk: 'Campus response', status: 'Available' },
};
const priority = { guest: 2, library: 2, records: 1, exams: 0, desk: 0 };
const delay = 400;
function json(res, body, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
async function replica(name) {
  const server = createServer(async (req, res) => {
    const key = req.url.slice(1);
    if (!Object.hasOwn(records, key)) return json(res, { error: 'Unknown request' }, 404);
    await pause(delay);
    json(res, { server: name, record: records[key] });
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(0, host, ok));
  return { server, url: 'http://' + host + ':' + server.address().port };
}

let primary = await replica('Primary');
const backup = await replica('Backup');
let run,
  changing = false,
  busy = false;
const queue = [];
async function fetchRecord(base, key) {
  const r = await fetch(base + '/' + key, { redirect: 'error', signal: AbortSignal.timeout(2000) });
  if (!r.ok) throw Error('Replica error');
  const payload = await r.json();
  if (!payload.record || !['Primary', 'Backup'].includes(payload.server))
    throw Error('Invalid reply');
  return payload;
}
async function drain() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    if (run.policy === 'priority')
      queue.sort((a, b) => priority[a.key] - priority[b.key] || a.arrival - b.arrival);
    const { key, res, start, arrival } = queue.shift();
    const dispatch = performance.now();
    let reason = null;
    try {
      const result = await fetchRecord(primary.url, key).catch((err) => {
        reason = err.cause?.code === 'ECONNREFUSED' ? 'Connection refused' : 'Primary unavailable';
        return fetchRecord(backup.url, key);
      });
      const out = {
        key,
        arrival,
        order: ++run.sent,
        queueMs: Math.round(dispatch - start),
        serviceMs: Math.round(performance.now() - dispatch),
        reason,
        ...result,
      };
      console.log(run.policy, JSON.stringify(out));
      json(res, out);
    } catch {
      json(res, { error: 'Both servers unavailable' }, 503);
    }
  }
  busy = false;
}
async function api(req, res, next) {
  if (!req.url.startsWith('/api/lab/')) return next();
  const action = req.url.slice('/api/lab/'.length);
  if (req.headers.host !== host + ':' + port) return json(res, {}, 403);
  if (req.method === 'GET' && action === 'status') return json(res, { lab: true, delay });
  if (req.method === 'GET' && (action === 'mesh' || action === 'mesh/log')) {
    if (req.headers['x-blankin'] !== 'demo') return json(res, {}, 403);
    return json(res, await routers(0, action === 'mesh/log'));
  }
  if (req.method === 'GET' && (action === 'sites' || action === 'sites/log')) {
    if (req.headers['x-blankin'] !== 'demo') return json(res, {}, 403);
    return json(res, await isolation(false, action === 'sites/log'));
  }
  if (req.method === 'GET' && action === 'chaos') {
    try {
      return json(res, JSON.parse(await readFile('chaos-progress.local', 'utf8')));
    } catch (e) {
      if (e.code === 'ENOENT')
        return json(res, JSON.parse(await readFile('public/chaos-example.json', 'utf8')));
      return json(res, { error: 'Snapshot unavailable' }, 503);
    }
  }
  if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-blankin'] !== 'demo')
    return json(res, {}, 403);
  const custom = action.match(/^mesh\/custom\/([3-8])\/([3-8])\/([0-8])\/([0-8])\/([01])$/);
  if (custom) {
    const [, b, c, extra, fault, order] = custom.map(Number);
    const cuts = ['AB', 'AC', 'BC'].filter((_, i) => fault & (1 << i));
    const results = await manualRun({
      cap: { A: 10, B: b, C: c },
      extra,
      cuts,
      down: fault === 8,
      normalFirst: order === 1,
    });
    return results
      ? json(res, results)
      : json(res, { error: 'Another A/B/C test is running' }, 409);
  }
  if (/^mesh\/[345]$/.test(action)) {
    const result = await routers(Number(action.at(-1)));
    return result ? json(res, result) : json(res, { error: 'Another A/B/C test is running' }, 409);
  }
  if (action === 'sites') {
    const result = await isolation(true);
    return result ? json(res, result) : json(res, { error: 'Already running' }, 409);
  }
  if (action === 'relay') {
    if (api.testing) return json(res, { error: 'Test already running' }, 409);
    api.testing = true;
    try {
      const time = new Date().toISOString();
      const results = [];
      for (const guard of [false, true]) results.push(await experiment(records, guard));
      return json(res, { time, results });
    } finally {
      api.testing = false;
    }
  }
  const start = action.match(/^start\/(fifo|priority)\/(up|down)$/);
  if (start) {
    if (
      changing ||
      busy ||
      queue.length ||
      (run && run.seen.size < 5 && Date.now() - run.time < 8000)
    )
      return json(res, { error: 'Run in progress. Retry in eight seconds.' }, 409);
    changing = true;
    try {
      if (start[2] === 'down' && primary.server.listening)
        await new Promise((resolve) => primary.server.close(resolve));
      if (start[2] === 'up' && !primary.server.listening) primary = await replica('Primary');
      run = { token: randomUUID(), policy: start[1], seen: new Set(), sent: 0, time: Date.now() };
      console.log('Starting', run.policy, 'primary', primary.url, start[2], 'backup', backup.url);
      return json(res, { token: run.token });
    } finally {
      changing = false;
    }
  }
  if (
    changing ||
    !run ||
    req.headers['x-run'] !== run.token ||
    !Object.hasOwn(records, action) ||
    run.seen.has(action)
  )
    return json(res, { error: 'Invalid or duplicate request' }, 409);
  run.seen.add(action);
  queue.push({ key: action, res, start: performance.now(), arrival: run.seen.size });
  void drain();
}
await preview({
  preview: { host, port, strictPort: true, open: false, cors: false },
  plugins: [
    {
      name: 'blankin-loopback-lab',
      configurePreviewServer(app) {
        app.middlewares.use((req, res, next) =>
          api(req, res, next).catch(() => json(res, { error: 'Lab error' }, 500)),
        );
      },
    },
  ],
});
console.log('BLANKIN HTTP lab → ' + origin + '/?lab');
