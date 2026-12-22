import { useEffect, useState } from 'react';
import './chaos.css';

type Counts = { ok: number; shed: number; blocked: number; errors: number };
type Server = { forwarded: number; peak: number };
type Phase = {
  name: string;
  concurrency: number;
  received: number;
  completed: number;
  A: Server;
  B: Server;
  probeMs?: number;
  ms?: number;
  p95ms?: number;
  events: string[];
  invalid: number;
  emergency: Counts;
  essential: Counts;
  normal: Counts;
};
type Report = { time: string; goal: number; elapsedMs: number; state: string; phases: Phase[] };
const tiers = ['emergency', 'essential', 'normal'] as const;
const outcomes = ['ok', 'shed', 'blocked', 'errors'] as const;
const stages = ['Healthy', 'Traffic surge', 'Primary stopped', 'Corrupt readings', 'Restored'];
const notes = [
  'Sixteen clients request simulated cable readings through the gateway. B stays in reserve.',
  'Concurrency rises to 64. The gateway rejects excess work instead of overflowing A onto B. Two of A’s 24 slots are reserved for emergency traffic.',
  'A stops. After a refused connection, the gateway keeps normal traffic off B. B can take eight requests at once, with the last two reserved for emergencies. There is no retry storm.',
  'A starts again. For IDs divisible by seven, it returns HTTP 200 with 1,000 Mbps instead of the configured 100 Mbps. The gateway compares the reading with the known link specification and returns 502 for a mismatch.',
  'A restarts with clean readings. Compare these 16 clients with the healthy phase. A fresh request also checks whether B still answers.',
];
const fmt = (n: number) => n.toLocaleString('en-US');
const count = (p: Phase, k: keyof Counts) => tiers.reduce((v, t) => v + p[t][k], 0);
const sum = (ps: Phase[], k: keyof Counts) => ps.reduce((v, p) => v + count(p, k), 0);
export default function Chaos({ local }: { local: boolean }) {
  const [data, set] = useState<Report>();
  const [index, pick] = useState<number | null>(null);
  const [playing, play] = useState(false);
  const [error, alert] = useState('');
  useEffect(() => {
    let done = false,
      timer = 0;
    async function load() {
      try {
        const res = await fetch(local ? '/api/lab/chaos' : './chaos-example.json', {
          cache: 'no-store',
        });
        if (!res.ok) throw Error();
        const r: Report = await res.json();
        if (!done) {
          set((prev) =>
            prev?.time === r.time && prev.elapsedMs === r.elapsedMs && prev.state === r.state
              ? prev
              : r,
          );
          alert('');
        }
      } catch {
        if (!done) alert('Cannot read results. Check the lab server.');
      }
      if (local && !done) timer = window.setTimeout(load, 2000);
    }
    load();
    return () => {
      done = true;
      clearTimeout(timer);
    };
  }, [local]);
  useEffect(() => {
    if (!playing || index === null) return;
    const timer = setTimeout(() => {
      if (index === 4) play(false);
      else pick(index + 1);
    }, 4000);
    return () => clearTimeout(timer);
  }, [index, playing]);
  useEffect(() => {
    pick(null);
    play(false);
  }, [data?.time]);
  if (!data?.phases.length) return <p>{error || 'Loading HTTP results…'}</p>;
  const ps = data.phases;
  const completed = ps.reduce((v, p) => v + p.completed, 0);
  const active = Math.min(index ?? (data.state === 'complete' ? 2 : ps.length - 1), ps.length - 1);
  const p = ps[active];
  const running = data.state === 'running';
  return (
    <section className="chaos">
      <small>
        {running
          ? '● RUN IN PROGRESS'
          : data.state === 'complete'
            ? 'RECORDED HTTP RUN'
            : 'INCOMPLETE RUN'}{' '}
        · {new Date(data.time).toLocaleString()}
      </small>
      <h1>One million requests. One backup.</h1>
      <p>
        Real HTTP requests on one computer, with simulated link data. Can we lose the primary
        without sending the entire surge to the backup?
      </p>
      {error && <p role="alert">{error}</p>}
      <article>
        <div className="runhead">
          <strong>
            {fmt(completed)} / {fmt(data.goal)}
          </strong>
          <span>{(data.elapsedMs / 1000).toFixed(1)} s elapsed</span>
          {data.state === 'complete' && (
            <button
              onClick={() => {
                if (!playing) pick(0);
                play(!playing);
              }}
            >
              {playing ? 'Pause' : 'Replay five phases'}
            </button>
          )}
        </div>
        <div className="outcomes">
          {outcomes.map((k, i) => (
            <div key={k}>
              <small>
                {['200 · Served', '429 · Rejected', '502 · Bad data', 'Other errors'][i]}
              </small>
              <b>{fmt(sum(ps, k))}</b>
            </div>
          ))}
        </div>
        <div className="resultbar">
          {outcomes.map((k) => (
            <i key={k} style={{ width: (sum(ps, k) / data.goal) * 100 + '%' }} />
          ))}
        </div>
      </article>
      <nav aria-label="Experiment phase">
        {stages.map((v, i) => (
          <button
            key={v}
            disabled={!ps[i]}
            aria-pressed={active === i}
            onClick={() => {
              pick(i);
              play(false);
            }}
          >
            {i + 1}. {v}
          </button>
        ))}
      </nav>
      <article>
        <small>
          PHASE {active + 1} / 5 · {p.concurrency} CLIENTS · {fmt(p.completed)} RESPONSES
        </small>
        <h2>{p.name}</h2>
        <p>{notes[active]}</p>
        <div className="servers">
          {(['A', 'B'] as const).map((k, i) => {
            const limit = i ? 8 : 24;
            return (
              <div key={k}>
                <small>{i ? 'B / BACKUP' : active === 2 ? 'A / STOPPED' : 'A / PRIMARY'}</small>
                <h2>{fmt(p[k].forwarded)} forwarded</h2>
                <div className="slots">
                  {Array.from({ length: limit }, (_, j) => (
                    <i key={j} className={j < p[k].peak ? 'used' : ''} />
                  ))}
                </div>
                Peak {p[k].peak} of {limit} active
              </div>
            );
          })}
        </div>
        {active === 2 && (
          <p>
            <b>{fmt(p.received - p.B.forwarded)}</b> requests stayed off B. Normal traffic receives
            429. Excess emergency and essential requests can also be rejected.
          </p>
        )}
        <div className="classgrid">
          <b>Traffic</b>
          <b>Served</b>
          <b>Rejected</b>
          <b>Invalid</b>
          {tiers.map((t) => (
            <div className="chaosrow" key={t}>
              <span>{t}</span>
              <span>{fmt(p[t].ok)}</span>
              <span>{fmt(p[t].shed)}</span>
              <span>{fmt(p[t].blocked)}</span>
            </div>
          ))}
        </div>
        <p>
          {p.probeMs !== undefined
            ? 'B answered a fresh health check in ' + (p.probeMs || 'under 1') + ' ms.'
            : 'Awaiting the post-phase health check.'}{' '}
          {p.p95ms !== undefined &&
            '95% of requests finished within ' + p.p95ms + ' ms, including quick rejections.'}
        </p>
        {p.events.map((v) => (
          <p key={v}>{v}</p>
        ))}
      </article>
      <p>
        The gateway sends no automatic retries. Rejected and invalid requests are unserved. These
        measurements cover separate Node.js processes on loopback, with additional health checks
        excluded from the million. They do not establish physical router capacity.
      </p>
      <a
        download="blankin-chaos.json"
        href={
          'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 2))
        }
      >
        Download measured results ↓
      </a>
      <p>
        Replay walks through recorded phases. To run a fresh local experiment, start{' '}
        <code>npm run lab</code> and run <code>npm run chaos</code> in a second terminal.{' '}
        <a href="http://127.0.0.1:4178/?lab&chaos">Open local dashboard</a>
      </p>
    </section>
  );
}
