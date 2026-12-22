import { useEffect, useState } from 'react';
import '@fontsource-variable/manrope';
import './requests.css';
import Chaos from './Chaos';
import Isolation from './Isolation';
import Mesh from './Mesh';
const names = {
  guest: 'Guest Wi-Fi',
  library: 'Library access',
  records: 'Student records',
  exams: 'Online exams',
  desk: 'Emergency desk',
};
type Key = keyof typeof names;
const keys = Object.keys(names) as Key[];
type Entry = {
  key: Key;
  arrival: number;
  order: number;
  queueMs: number;
  serviceMs: number;
  elapsed: number;
  server: string;
  reason: string | null;
  record: Record<string, string | number>;
};
type Run = { time: string; offline: boolean; fifo: Entry[]; priority: Entry[] };
const empty = (): Run => ({
  time: new Date().toISOString(),
  offline: false,
  fifo: [],
  priority: [],
});
const local = location.origin === 'http://127.0.0.1:4178';
const policies = ['fifo', 'priority'] as const;
async function post(path: string, token = '') {
  const res = await fetch('/api/lab/' + path, {
    method: 'POST',
    headers: { 'X-Blankin': 'demo', 'X-Run': token },
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json();
  if (!res.ok) throw Error(body.error || 'Request failed');
  return body;
}
type Reply = { key: Key; status: number; ms: number; reason?: string };
type Evidence = {
  time: string;
  results: {
    guard: boolean;
    peak: number;
    peakWaiting: number;
    events: string[];
    requests: Reply[];
    probe: Reply;
  }[];
};
function Relay({ live }: { live: boolean }) {
  const [evidence, set] = useState<Evidence>();
  const [working, start] = useState(false);
  const [error, notify] = useState('');
  useEffect(() => {
    if (!local)
      fetch('./relay-example.json')
        .then((r) => r.json())
        .then(set)
        .catch(() => notify('Saved run unavailable.'));
  }, []);
  async function run() {
    start(true);
    notify('');
    set(undefined);
    try {
      set(await post('relay'));
    } catch {
      notify('Test incomplete. Check the local server and retry.');
    } finally {
      start(false);
    }
  }
  return (
    <>
      <h1>Can the backup handle the burst?</h1>
      <p>
        Two local HTTP relays share a server with two worker slots. We stop relay A and send 12
        requests through B. Each lookup holds a worker for 600 ms. The last two requests are online
        exams and the emergency desk.
      </p>
      <div className="controls">
        {live ? (
          <>
            <span>Relay A → stop → B takes over → health check</span>
            <button disabled={working} onClick={run}>
              {working ? 'Testing both policies…' : 'Run failover test →'}
            </button>
          </>
        ) : (
          <>
            <span>
              Recorded local test · To run live, use <code>npm run lab</code> in the project.
            </span>
            <a href="http://127.0.0.1:4178/?lab">Open local lab ↗</a>
          </>
        )}
      </div>
      <p role="status">
        {error ||
          (working
            ? 'Running two real HTTP bursts on this machine. Allow about five seconds.'
            : evidence
              ? 'Completed · ' + new Date(evidence.time).toLocaleString()
              : '')}
      </p>
      <div className="passes">
        {[false, true].map((guard, i) => {
          const result = evidence?.results[i];
          const replies = result?.requests || [];
          const count = (status: number) => replies.filter((r) => r.status === status).length;
          const emergency = replies.filter(
            (r) => ['desk', 'exams'].includes(r.key) && r.status === 200,
          ).length;
          return (
            <article key={i}>
              <small>{guard ? '02 / PROTECTED' : '01 / UNRESTRICTED'}</small>
              <h2>{guard ? 'Limit and prioritize' : 'Forward everything'}</h2>
              <p>
                {guard
                  ? 'B forwards at most two at once. Two waiting spots are reserved for critical requests. Excess traffic gets HTTP 429.'
                  : 'B forwards every incoming request immediately. The origin returns HTTP 503 when its two workers are busy.'}
              </p>
              {result && (
                <>
                  <div className={emergency === 2 ? 'met' : 'late'}>
                    {emergency}/2 critical requests served
                  </div>
                  <p>
                    <b>Peak forwarded at once · {result.peak}</b>
                    <br />
                    Peak waiting at B · {result.peakWaiting}
                  </p>
                  <div className="replies">
                    {replies.map((r, k) => (
                      <span key={k} title={names[r.key]} className={'s' + r.status}>
                        {r.status}
                      </span>
                    ))}
                  </div>
                  <p>
                    {count(200)} served · {count(429)} asked to retry · {count(503)} unavailable
                  </p>
                  <details>
                    <summary>Inspect 12 requests and failover log</summary>
                    <ol>
                      {result.events.map((v) => (
                        <li key={v}>{v}</li>
                      ))}
                    </ol>
                    {replies.map((r, k) => (
                      <p key={k}>
                        {k + 1}. {names[r.key]} · HTTP {r.status} · {r.ms} ms {r.reason}
                      </p>
                    ))}
                  </details>
                  <div className={result.probe.status === 200 ? 'met' : 'late'}>
                    After burst · B → desk · HTTP {result.probe.status}
                  </div>
                </>
              )}
            </article>
          );
        })}
      </div>
      {evidence && (
        <a
          download="blankin-relays.json"
          href={
            'data:application/json;charset=utf-8,' +
            encodeURIComponent(JSON.stringify(evidence, null, 2))
          }
        >
          Download HTTP evidence ↓
        </a>
      )}
      <p>
        Each pass starts fresh. A failed connection check triggers failover. B receives ten
        background requests followed by two critical ones, spaced about 18 ms apart. The gateway
        measures HTTP round trips locally. A 429 response asks the client to retry after two
        seconds. This test does not replay rejected requests.
      </p>
      <p>
        These are real loopback HTTP connections and synthetic records. The capacity cap is
        deliberate. A successful follow-up request demonstrates that B still serves traffic. Neither
        test crashes a physical router.
      </p>
    </>
  );
}
export default function RequestLab() {
  const [tab, select] = useState(
    new URLSearchParams(location.search).has('mesh')
      ? 'mesh'
      : new URLSearchParams(location.search).has('sites')
        ? 'sites'
        : new URLSearchParams(location.search).has('chaos')
          ? 'chaos'
          : 'relay',
  );
  const [live, connect] = useState(false),
    [busy, setBusy] = useState(false),
    [down, stop] = useState(false);
  const [data, set] = useState<Run>(empty),
    [message, say] = useState('Connecting…');
  useEffect(() => {
    async function load() {
      if (local) {
        const r = await fetch('/api/lab/status');
        if (!(await r.json()).lab) throw Error();
        connect(true);
        say('Ready. Run both policies to compare the same five requests.');
      } else {
        const r = await fetch('./lab-example.json');
        if (!r.ok) throw Error();
        set(await r.json());
        say('Recorded browser timings from a local run. No live server is connected here.');
      }
    }
    load().catch(() => say('No response. Start the local lab with npm run lab and reload.'));
  }, []);
  async function run() {
    setBusy(true);
    set({ ...empty(), offline: down });
    try {
      for (const mode of policies) {
        say(
          mode === 'fifo'
            ? 'First pass · Serving requests in arrival order…'
            : 'Second pass · Giving waiting emergency requests priority…',
        );
        const { token } = await post('start/' + mode + '/' + (down ? 'down' : 'up'));
        const requests = keys.map(async (key, i) => {
          await new Promise((r) => setTimeout(r, i * 45));
          const start = performance.now();
          const entry: Entry = await post(key, token);
          entry.elapsed = Math.round(performance.now() - start);
          set((v) => ({ ...v, [mode]: [...v[mode], entry].sort((a, b) => a.order - b.order) }));
        });
        const outcomes = await Promise.allSettled(requests);
        const failure = outcomes.find((x) => x.status === 'rejected');
        if (failure) throw failure.reason;
      }
      say('10 responses received. Select any row to inspect the JSON response.');
    } catch (e) {
      say(e instanceof Error ? e.message : 'Run failed. Try again.');
    } finally {
      setBusy(false);
    }
  }
  const finished = data.priority.length === 5;
  const elapsed = (rows: Entry[], key: Key = 'desk') => rows.find((x) => x.key === key)!.elapsed;
  const matched =
    finished &&
    keys.every(
      (key) =>
        data.priority.find((x) => x.key === key)?.arrival ===
        data.fifo.find((x) => x.key === key)?.arrival,
    );
  return (
    <main className="requestLab">
      <header>
        <a href="./">
          <img alt="" src="./blankin.svg" />
          BLANKIN
        </a>
        <a href="./">← Campus</a>
      </header>
      <nav>
        <button aria-pressed={tab === 'mesh'} disabled={busy} onClick={() => select('mesh')}>
          Connected routers
        </button>
        <button aria-pressed={tab === 'sites'} disabled={busy} onClick={() => select('sites')}>
          Live A / B / C
        </button>
        <button aria-pressed={tab === 'relay'} disabled={busy} onClick={() => select('relay')}>
          Failover & overload
        </button>
        <button aria-pressed={tab === 'queue'} onClick={() => select('queue')}>
          Priority queue
        </button>
        <button aria-pressed={tab === 'chaos'} disabled={busy} onClick={() => select('chaos')}>
          1M chaos test
        </button>
      </nav>
      {tab === 'mesh' ? (
        <Mesh local={local} />
      ) : tab === 'sites' ? (
        <Isolation local={local} />
      ) : tab === 'chaos' ? (
        <Chaos local={local} />
      ) : (
        <small>
          {live ? '● LIVE • 127.0.0.1' : local ? 'LOCAL HTTP LAB' : 'HTTP LAB • SAVED EXAMPLE'}
        </small>
      )}
      <div hidden={tab !== 'relay'}>
        <Relay live={live} />
      </div>
      <div hidden={tab !== 'queue'}>
        <h1>Who gets served first?</h1>
        <p>
          One worker handles five HTTP requests. Each lookup adds a deliberate 400 ms delay. Guest
          Wi-Fi starts first. Can the emergency desk meet a 1,400 ms response target even when it
          arrives last?
        </p>
        {live ? (
          <div className="controls">
            <label>
              <input
                type="checkbox"
                checked={down}
                onChange={(e) => stop(e.target.checked)}
                disabled={busy}
              />{' '}
              Stop primary for both passes
            </label>
            <button disabled={busy} onClick={run}>
              {busy ? 'Running…' : 'Run 10 requests →'}
            </button>
          </div>
        ) : (
          <div className="controls">
            <span>
              From the repository, run <code>npm ci</code> then <code>npm run lab</code>.
            </span>
            <a href="http://127.0.0.1:4178/?lab">Open local lab ↗</a>
          </div>
        )}
        <p role="status">{message}</p>
        {data.fifo.length > 0 && (
          <small>
            {data.offline ? 'Primary stopped · Backup enabled' : 'Primary enabled'} ·{' '}
            {new Date(data.time).toLocaleString()}
          </small>
        )}
        <div className="passes">
          {policies.map((mode, i) => (
            <article key={mode}>
              <small>
                0{i + 1} / {i ? 'BLANKIN' : 'BASELINE'}
              </small>
              <h2>{i ? 'Priority queue' : 'First come, first served'}</h2>
              <p>
                {i
                  ? 'Exams and desk first, then records, then guest and library. Active work finishes.'
                  : 'Each request waits for all earlier arrivals to finish.'}
              </p>
              <div className="fields">
                <span>In → Out</span>
                <span>Service</span>
                <span>Wait</span>
                <span>Total</span>
              </div>
              {!data[mode].length && <p>Waiting for responses…</p>}
              {data[mode].map((row) => (
                <details key={row.key}>
                  <summary className="fields">
                    <span>
                      {row.arrival} → {row.order}
                    </span>
                    <b>
                      {names[row.key]}
                      <small>{row.server} · 200 OK</small>
                    </b>
                    <span>{row.queueMs} ms</span>
                    <span>{row.elapsed} ms</span>
                  </summary>
                  <pre>{JSON.stringify(row, null, 2)}</pre>
                </details>
              ))}
              {data[mode].length === 5 && (
                <div className={elapsed(data[mode]) <= 1400 ? 'met' : 'late'}>
                  Emergency desk · {elapsed(data[mode])} ms ·{' '}
                  {elapsed(data[mode]) <= 1400 ? 'On time' : 'Late'}
                </div>
              )}
            </article>
          ))}
        </div>
        {finished && (
          <>
            <h2>
              {matched
                ? 'Emergency desk response'
                : 'Arrival order differed. Run again for a fair comparison.'}
            </h2>
            <p>
              {matched && (
                <>
                  Arrival order took <b>{elapsed(data.fifo)} ms</b>. Priority took{' '}
                  <b>{elapsed(data.priority)} ms</b>. Library access went from{' '}
                  {elapsed(data.fifo, 'library')} to {elapsed(data.priority, 'library')} ms.{' '}
                </>
              )}
              {data.offline &&
                'The gateway tried the stopped primary and retried each read on the backup.'}
            </p>
            <a
              download="blankin-http.json"
              href={
                'data:application/json;charset=utf-8,' +
                encodeURIComponent(JSON.stringify(data, null, 2))
              }
            >
              Download results ↓
            </a>
          </>
        )}
        <hr />
        <p>
          Wait measures time in the gateway queue. Total measures browser time through JSON receipt.
          Requests start about 45 ms apart. The two passes use the same sample records and fixed
          priorities, independent of campus edits. The 1,400 ms target is for this exercise only.
        </p>
        <p>
          This tests HTTP scheduling and application failover on one computer. It does not change
          network routes or measure internet latency. Keep this tab visible during the run.
        </p>
      </div>
    </main>
  );
}
