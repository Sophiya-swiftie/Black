import { useState, useEffect } from 'react';
import './isolation.css';
const names = ['A', 'B', 'C'] as const;
type Name = (typeof names)[number];
type Stage = {
  name: string;
  skipped: number;
  stats: Record<Name, { sent: number; ok: number; p95: number | null; bytes: number }>;
};
type Data = {
  sites: Record<Name, { pid: number; url: string; alive: boolean }>;
  report: null | { phases: Stage[]; state: string; events: { time: string; msg: string }[] };
};
async function request(method = 'GET', log = false) {
  const response = await fetch('/api/lab/sites' + (log ? '/log' : ''), {
    method,
    headers: { 'X-Blankin': 'demo' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw Error('Lab unavailable');
  return response.json();
}
export default function Isolation({ local }: { local: boolean }) {
  const [data, set] = useState<Data>();
  const [error, say] = useState('');
  const [starting, pending] = useState(false);
  useEffect(() => {
    if (!local) return;
    let alive = true,
      timer = 0;
    async function poll() {
      try {
        const value = await request();
        if (alive) {
          set(value);
          say('');
        }
      } catch {
        if (alive) say('Connection lost. Check that npm run lab is running.');
      }
      if (alive) timer = window.setTimeout(poll, 500);
    }
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [local]);
  async function run() {
    pending(true);
    try {
      set(await request('POST'));
    } catch {
      say('Could not start the test. Check the local terminal.');
    } finally {
      pending(false);
    }
  }
  async function download() {
    try {
      const blob = new Blob([JSON.stringify(await request('GET', true), null, 2)], {
        type: 'application/json',
      });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'blankin-live-abc.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      say('Could not download log.');
    }
  }
  const report = data?.report;
  const current = report?.phases.at(-1);
  const running = report?.state === 'running';
  return (
    <section className="abc">
      <small>{local && data && !error ? '● LOCAL MONITOR' : 'LOCAL LAB REQUIRED'}</small>
      <h1>Stop A. Keep B and C serving.</h1>
      <p>
        Three independent Node processes serve the real BLANKIN page and logo on this computer. Each
        has its own HTTP request stream. When A goes down, its traffic stays off B and C.
      </p>
      {!local ? (
        <div className="controls">
          Run <code>npm run lab</code> on your computer.
          <a href="http://127.0.0.1:4178/?lab&sites">Open live servers ↗</a>
        </div>
      ) : (
        <>
          <div className="controls">
            <b role="status">
              {error ||
                (!data
                  ? 'Connecting…'
                  : running
                    ? current?.name || 'Preparing…'
                    : report?.state === 'passed'
                      ? 'B and C served every check · A recovered'
                      : report
                        ? 'Test failed · Inspect the log'
                        : 'Ready · About 20 seconds')}
            </b>
            <button disabled={!data || !!error || starting || running} onClick={run}>
              {starting || running ? 'Testing…' : 'Run isolation test →'}
            </button>
          </div>
          {data && (
            <div className="instances">
              {names.map((name) => {
                const site = data.sites[name];
                const stats = current?.stats[name];
                return (
                  <article key={name}>
                    <small>
                      SERVER {name} · PID {site.pid}
                    </small>
                    <h2 className={site.alive && !error ? 'up' : 'down'}>
                      {error ? 'Unknown' : site.alive ? 'Running' : 'Stopped'}
                    </h2>
                    <a href={site.url} target="_blank" rel="noreferrer">
                      {site.url} ↗
                    </a>
                    <p>
                      {stats
                        ? stats.ok + ' / ' + stats.sent + ' verified · ' + current?.name
                        : 'Waiting for checks'}
                    </p>
                    <progress max={100} value={stats?.ok ?? 0} />
                  </article>
                );
              })}
            </div>
          )}
          {report && (
            <>
              <h2>Verified responses and p95 time</h2>
              <p>
                Each cell shows valid replies / HTTP attempts and the time within which 95% of valid
                replies arrived. Compare B and C with their baseline.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Phase</th>
                    {names.map((n) => (
                      <th key={n}>{n}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.phases.map((stage) => (
                    <tr key={stage.name}>
                      <th>{stage.name}</th>
                      {names.map((n) => {
                        const s = stage.stats[n];
                        return (
                          <td key={n}>
                            <b>
                              {s.ok} / {s.sent}
                            </b>
                            <br />
                            {s.p95 === null ? '—' : s.p95 + ' ms'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {report.phases[1] && (
                <p>
                  A’s circuit blocked {report.phases[1].skipped} scheduled checks before sending.
                  Those users would have no service. No requests were reassigned.
                </p>
              )}
              {report.events.map((e) => (
                <p key={e.time + e.msg}>
                  <small>{new Date(e.time).toLocaleTimeString()}</small> · {e.msg}
                </p>
              ))}
              {!running && <button onClick={download}>Download request log ↓</button>}
            </>
          )}
        </>
      )}
      <hr />
      <p>
        We terminate only the lab’s A process after a healthy baseline, verify a refused connection,
        then restart it on its original port. B and C must return the expected files from their
        original PIDs throughout. The check loop waits 50 ms after each response. All three share
        hardware, so response times may change.
      </p>
    </section>
  );
}
