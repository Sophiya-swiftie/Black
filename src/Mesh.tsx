import { useEffect, useState } from 'react';
import './mesh.css';
const names = ['A', 'B', 'C'] as const;
type Name = (typeof names)[number];
type Slots = Record<Name, number>;
type Phase = {
  title: string;
  round: number;
  ok: number;
  errors: number;
  shed: number;
  critical: number;
  local: number;
  down: boolean;
  cut: boolean;
  used: Slots;
  paths: Record<string, number>;
  recent: { route: string; hops?: string; status: string | number; tier: string; ms?: number }[];
};
type Snapshot = {
  sites: Record<Name, { pid: number; alive: boolean; url: string }>;
  mesh: null | {
    action: string;
    rounds: number;
    cap: Slots;
    phases: Phase[];
    state: string;
    events: { msg: string; time: string }[];
  };
};
const point = { A: [240, 59], B: [86, 214], C: [394, 214] };
const stages = ['Connected', 'A–C cut', 'A stopped', 'Recovered'];
async function api(path = '', method = 'GET') {
  const r = await fetch('/api/lab/mesh' + path, {
    method,
    headers: { 'X-Blankin': 'demo' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok)
    throw Error(
      r.status === 409 ? 'Another server test is running.' : 'Check the local lab server.',
    );
  return r.json();
}
function Topology({ phase, cap, live }: { phase?: Phase; cap: Slots; live: boolean }) {
  const hit = phase?.down;
  return (
    <svg
      className="diagram"
      viewBox="0 0 480 279"
      role="img"
      aria-label={
        hit
          ? 'A stopped, gateway connected to B and C'
          : phase?.cut
            ? 'A to C via B'
            : 'Direct A to B and C'
      }
    >
      {(['AB', 'AC', 'BC'] as const).map((edge) => {
        const [x, y] = point[edge[0] as Name],
          [u, v] = point[edge[1] as Name];
        const broken = (hit && edge.includes('A')) || (phase?.cut && edge === 'AC');
        const total = Object.entries(phase?.paths ?? {}).reduce(
          (s, [path, n]) => s + (path.includes(edge) ? n : 0),
          0,
        );
        const d = 'M' + x + ' ' + y + ' L' + u + ' ' + v;
        return (
          <g key={edge}>
            <path
              d={d}
              stroke={broken ? '#ff8b8b' : total ? '#44dfda' : '#385676'}
              strokeDasharray={broken ? '6 6' : undefined}
              strokeWidth={3}
            />
            {!broken && total > 0 && live && (
              <circle r="5" fill="#fafba3">
                <animateMotion path={d} dur="1.4s" repeatCount="indefinite" />
              </circle>
            )}
            <g transform={'translate(' + (x + u) / 2 + ' ' + (y + v) / 2 + ')'}>
              <rect x="-37" y="-13" width="74" height="26" rx="10" fill="#061426" />
              <text fill={broken ? '#ff9797' : '#c1d9f0'} y="5">
                {broken ? 'Cut' : total ? total + ' GETs' : 'Idle'}
              </text>
            </g>
          </g>
        );
      })}
      <text x="240" y="166" fill="#82e9df">
        {hit ? 'Direct to B + C' : phase?.cut ? 'A → B → C' : 'A → B / C'}
      </text>
      {names.map((n) => (
        <g key={n} transform={'translate(' + point[n].join(' ') + ')'}>
          <rect
            x="-56"
            y="-38"
            width="112"
            height="76"
            rx="20"
            stroke={n === 'A' && hit ? '#ff8888' : '#648dfd'}
            fill="#112f58"
            strokeWidth="2"
          />
          <text y="-3" fontSize="24" fill="white">
            {n}
          </text>
          <text y="20" fill="#bfe7ff">
            {n === 'A' && hit ? 'Offline' : (phase?.used[n] ?? 0) + ' / ' + cap[n] + ' slots'}
          </text>
        </g>
      ))}
    </svg>
  );
}
export default function Mesh({ local }: { local: boolean }) {
  const [data, set] = useState<Snapshot>(),
    [error, say] = useState(''),
    [capacity, limit] = useState(5),
    [pending, wait] = useState(false),
    [chosen, pick] = useState<number | null>(null);
  const run = data?.mesh;
  const running = run?.state === 'running';
  const p = chosen === null ? run?.phases.at(-1) : run?.phases[chosen];
  useEffect(() => {
    if (!local) return;
    let done = false,
      timer = 0;
    async function poll() {
      try {
        const v = await api();
        if (!done) {
          set(v);
          say('');
        }
      } catch {
        if (!done) say('Cannot reach the local lab.');
      }
      if (!done) timer = window.setTimeout(poll, 400);
    }
    poll();
    return () => {
      done = true;
      clearTimeout(timer);
    };
  }, [local]);
  useEffect(() => {
    if (running) pick(null);
  }, [running]);
  async function start() {
    wait(true);
    pick(null);
    try {
      set(await api('/' + capacity, 'POST'));
    } catch (e) {
      window.alert((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function download() {
    const link = document.createElement('a');
    try {
      link.href = URL.createObjectURL(
        new Blob([JSON.stringify(await api('/log'), null, 2)], { type: 'application/json' }),
      );
      link.download = 'blankin-hop-log.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      window.alert('Download failed. Check the local server.');
    }
  }
  return (
    <section className="mesh">
      <small>{local && data && !error ? '● LOCAL HTTP ROUTERS' : 'LOCAL LAB REQUIRED'}</small>
      <h1>What if the next hop fails?</h1>
      <p>
        Cut the direct A–C link, then stop A. Follow the actual BLANKIN page through three HTTP
        servers. Each hop adds its own process ID.
      </p>
      {!local ? (
        <div className="controls">
          Start <code>npm run lab</code> on this computer.
          <a href="http://127.0.0.1:4178/?lab&mesh">Open live routers ↗</a>
        </div>
      ) : (
        <>
          <div className="controls">
            <label>
              B slots for next run{' '}
              <select
                value={capacity}
                disabled={running || pending}
                onChange={(e) => limit(Number(e.target.value))}
              >
                {[3, 4, 5].map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </label>
            <button onClick={start} disabled={pending || running || !data || !!error}>
              {running || pending ? 'Routing…' : 'Run connected test →'}
            </button>
          </div>
          <p role="status">{error || run?.action || 'Ready for four phases · About 20 seconds'}</p>
          <nav>
            {stages.map((label, i) => (
              <button
                key={label}
                disabled={running || !run?.phases[i]}
                aria-pressed={p?.title === label}
                onClick={() => pick(i)}
              >
                {i + 1}. {label}
              </button>
            ))}
          </nav>
          <div className="meshGrid">
            <article>
              <small>{p?.title ?? 'Topology'} · Slots per batch</small>
              <Topology
                phase={p}
                cap={run?.cap ?? { A: 10, B: capacity, C: 5 }}
                live={running && !error}
              />
              <div className="links">
                {data &&
                  names.map((n) => (
                    <a key={n} href={data.sites[n].url} target="_blank" rel="noreferrer">
                      {n} · {data.sites[n].alive ? data.sites[n].pid : 'Offline'} ↗
                    </a>
                  ))}
              </div>
            </article>
            <article>
              <small>
                Batch {p?.round ?? 0} / {run?.rounds ?? 16} · 12 reads each
              </small>
              <h2>
                {p?.down
                  ? 'Share the load'
                  : p?.cut
                    ? 'Bypass the cut'
                    : p
                      ? 'Direct paths'
                      : 'Protect local users first'}
              </h2>
              <p>
                {p?.down
                  ? 'The gateway can reach B and C directly. Requests that do not fit are refused before forwarding.'
                  : p?.cut
                    ? 'The A–C hop returned 503. Each request to C now needs a slot at A, B and C.'
                    : 'B and C each reserve a local read. Ten more requests enter through A, including reads that need B or C.'}
              </p>
              <div className="tally">
                {[
                  ['Verified', p?.ok],
                  ['Not admitted', p?.shed],
                  ['Emergency', p?.critical],
                  ['Local B + C', p?.local],
                ].map(([label, value]) => (
                  <div key={label}>
                    <b>{value ?? 0}</b>
                    {label}
                  </div>
                ))}
              </div>
              <p>Failed checks · {p?.errors ?? 0}</p>
            </article>
          </div>
          {p && (
            <article>
              <small>Verified paths · Selected phase</small>
              <div className="links">
                {Object.entries(p.paths).map(([path, n]) => (
                  <b key={path}>
                    {path.split('').join(' → ')} · {n}
                  </b>
                ))}
              </div>
              <details>
                <summary>Inspect the latest batch and process IDs</summary>
                {p.recent.map((r, i) => (
                  <p key={i}>
                    {r.tier} · {r.hops?.split(',').join(' → ')} {r.status}{' '}
                    {r.ms !== undefined && ' · ' + r.ms + ' ms'}
                  </p>
                ))}
              </details>
            </article>
          )}
          {run?.events.map((e) => (
            <p key={e.time + e.msg}>
              <small>{new Date(e.time).toLocaleTimeString()}</small> · {e.msg}
            </p>
          ))}
          {run && !running && <button onClick={download}>Download all hop records ↓</button>}
          <p>
            Slots are configured limits per batch. Each admitted read reserves capacity along its
            entire route. The gateway tries shortest available paths, serving local reads,
            emergency, essential and normal requests in that order. Only the six normal reads can
            use any replica.
          </p>
          <p>
            The link cut is an application rule. A’s process actually stops and restarts. These
            local servers route HTTP requests, with automated traffic classes and no changes to your
            computer’s IP routing.
          </p>
        </>
      )}
    </section>
  );
}
