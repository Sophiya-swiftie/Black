import { createServer } from 'node:http';
import { setTimeout as pause } from 'node:timers/promises';

async function listen(handle) {
  const server = createServer((req, res) => {
    const reply = (status, body) => {
      res.writeHead(status, {
        'content-type': 'application/json',
        connection: 'close',
        ...(status === 429 ? { 'retry-after': '2' } : {}),
      });
      res.end(JSON.stringify(body));
    };
    handle(req.url.slice(1), reply).catch(() => reply(502, { error: 'Upstream unavailable' }));
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  const url = 'http://127.0.0.1:' + server.address().port;
  return {
    close: () => new Promise((resolve) => server.close(resolve)),
    async read(key) {
      const start = performance.now();
      const r = await fetch(url + '/' + key, {
        signal: AbortSignal.timeout(5000),
        redirect: 'error',
      });
      return {
        key,
        status: r.status,
        ...(await r.json()),
        ms: Math.round(performance.now() - start),
      };
    },
  };
}

// Only fixed loopback endpoints and a fixed, small request set are reachable.
export async function experiment(records, guard) {
  const events = [],
    requests = [],
    open = [];
  let active = 0,
    peak = 0,
    workers = 0,
    waiting = 0,
    peakWaiting = 0;
  const slots = [];
  try {
    const origin = await listen(async (key, reply) => {
      if (!Object.hasOwn(records, key)) return reply(404, {});
      if (workers >= 2) return reply(503, { reason: 'Both origin workers occupied' });
      workers++;
      try {
        await pause(600);
        reply(200, { data: records[key] });
      } finally {
        workers--;
      }
    });
    open.push(origin);
    const relay = async (key, reply) => {
      if (!Object.hasOwn(records, key)) return reply(404, {});
      const critical = key === 'exams' || key === 'desk';
      if (guard && active >= 2) {
        if (!critical || waiting >= 2) return reply(429, { reason: 'Relay busy · retry later' });
        waiting++;
        peakWaiting = Math.max(waiting, peakWaiting);
        await new Promise((resume) => slots.push(resume));
        waiting--;
      }
      active++;
      peak = Math.max(peak, active);
      try {
        const { status, data, reason } = await origin.read(key);
        reply(status, { data, reason });
      } finally {
        active--;
        slots.shift()?.();
      }
    };
    const a = await listen(relay);
    open.push(a);
    const b = await listen(relay);
    open.push(b);
    const before = await a.read('guest');
    if (before.status !== 200) throw Error('Initial check failed');
    events.push('A forwarded a guest lookup · HTTP 200');
    await a.close();
    open.splice(open.indexOf(a), 1);
    let target = a;
    try {
      await target.read('guest');
      throw Error('A still reachable');
    } catch (error) {
      if (error.cause?.code !== 'ECONNREFUSED') throw error;
      target = b;
      events.push('A stopped · connection refused');
    }
    peak = 0;
    events.push('Gateway diverted the burst to B');
    const load = [
      'guest',
      'library',
      'guest',
      'library',
      'guest',
      'library',
      'guest',
      'library',
      'guest',
      'library',
      'exams',
      'desk',
    ];
    const result = await Promise.all(
      load.map(async (key, i) => {
        await pause(i * 18);
        return target.read(key);
      }),
    );
    requests.push(...result);
    const probe = await b.read('desk');
    events.push('Post-burst desk lookup via B · HTTP ' + probe.status);
    const out = { guard, peak, peakWaiting, probe, events, requests };
    console.log('Relay test', JSON.stringify(out));
    return out;
  } finally {
    await Promise.all(open.map((x) => x.close()));
  }
}
