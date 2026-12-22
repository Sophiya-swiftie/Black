import { useState } from 'react';
import { Scissors, Power, RotateCcw, Send, Activity } from 'lucide-react';
import { allocate } from './allocator.mjs';
import { Topology } from './Topology';
import './playground.css';
const edges = ['AB', 'AC', 'BC'];
const labels = ['Local', 'Emergency', 'Essential', 'Normal'];
const defaults = { B: 5, C: 5, extra: 0, down: false, normalFirst: false, cuts: [] as string[] };
type Settings = typeof defaults;
type Row = {
  batch: number;
  index: number;
  route: string;
  tier: string;
  target: string | null;
  status: string | number;
  ok: boolean;
  ms?: number;
  hops?: string;
};
type Result = {
  options: {
    cap: { B: number; C: number };
    down: boolean;
    cuts: string[];
    extra: number;
    normalFirst: boolean;
  };
  started: string;
  rows: Row[];
  after: Row[];
  probes: Row[];
};
type Props = {
  local: boolean;
  sites?: Record<string, { pid: number; url: string; alive: boolean }>;
  error: string;
  busy: boolean;
  setBusy: (v: boolean) => void;
  blocked: boolean;
};
function totals(rows: Row[]) {
  const ok = rows.filter((r) => r.ok);
  const refused = rows.filter((r) => !r.route).length;
  return [
    ok.length,
    refused,
    ok.filter((r) => r.tier === 'Emergency').length,
    rows.length - refused - ok.length,
  ];
}
function describe({ options: o }: Result) {
  return [
    o.down ? 'A stopped' : o.cuts.length ? 'Cut ' + o.cuts.join(', ') : 'Connected',
    o.extra + 12 + ' reads',
    'B ' + o.cap.B + ' / C ' + o.cap.C,
    o.normalFirst ? 'Normal first' : 'Emergency first',
  ].join(' · ');
}
export default function Playground({ local, sites, error, busy, setBusy, blocked }: Props) {
  const [s, update] = useState(defaults);
  const [history, store] = useState<Result[]>([]);
  const [filter, show] = useState('All');
  const [msg, say] = useState('');
  const [trace, follow] = useState('');
  const cap = { A: 10, B: s.B, C: s.C };
  const { jobs, used } = allocate(cap, s.down, s.cuts, s.extra, s.normalFirst);
  const paths: Record<string, number> = {};
  for (const { route } of jobs) if (route) paths[route] = (paths[route] ?? 0) + 1;
  const admitted = jobs.filter((j) => j.route);
  const selected = trace && paths[trace] ? trace : '';
  const locked = busy || blocked;
  function change(v: Partial<Settings>) {
    if (!locked) {
      update({ ...s, ...v });
      follow('');
      say('');
    }
  }
  function wire(edge: string) {
    change({ cuts: s.cuts.includes(edge) ? s.cuts.filter((x) => x !== edge) : [...s.cuts, edge] });
  }
  async function run() {
    setBusy(true);
    say('');
    try {
      const fault = s.down
        ? 8
        : edges.reduce((v, e, i) => (s.cuts.includes(e) ? v + (1 << i) : v), 0);
      const response = await fetch(
        '/api/lab/mesh/custom/' + [s.B, s.C, s.extra, fault, +s.normalFirst].join('/'),
        { method: 'POST', headers: { 'X-Blankin': 'demo' }, signal: AbortSignal.timeout(30000) },
      );
      if (!response.ok)
        throw Error(
          response.status === 409
            ? 'An A/B/C test is already running.'
            : 'Could not verify the experiment. Check your server terminal.',
        );
      const result: Result = await response.json();
      store((old) => [result, ...old].slice(0, 2));
      show('All');
    } catch (e) {
      say(e instanceof Error ? e.message : 'Could not complete the test.');
    } finally {
      setBusy(false);
    }
  }
  const last = history[0];
  return (
    <>
      <div className="playtitle">
        <h1>Route the traffic</h1>
        <small>
          {!local
            ? 'PREVIEW MODE'
            : error
              ? 'DISCONNECTED'
              : sites
                ? '● LOCAL SERVERS'
                : 'CONNECTING…'}
        </small>
      </div>
      <p className="intro">
        Click a line to cut or restore it. Adjust the traffic, then test your prediction on the
        three servers.
      </p>
      <div className="strategy">
        <article className="maplab">
          <div className="maphead">
            <small>PREVIEW · ONE BATCH</small>
            <button disabled={locked} onClick={() => change(defaults)}>
              <RotateCcw /> Reset
            </button>
          </div>
          <Topology
            phase={{ down: s.down, cut: false, used, paths }}
            cap={cap}
            live={!locked || busy}
            cuts={s.cuts}
            toggle={!locked ? wire : undefined}
            trace={selected}
          />
          <div className="switches">
            <button
              disabled={locked}
              aria-pressed={s.down}
              onClick={() => change({ down: !s.down, cuts: [] })}
            >
              <Power />
              {s.down ? 'Restore A' : 'Stop A'}
            </button>
            {edges.map((e) => (
              <button
                key={e}
                disabled={locked || s.down}
                aria-pressed={s.cuts.includes(e)}
                onClick={() => wire(e)}
              >
                <Scissors />
                {e[0]}–{e[1]}
              </button>
            ))}
          </div>
          <div className="traces">
            <span>Trace</span>
            {Object.entries(paths).map(([route, n]) => (
              <button
                key={route}
                onClick={() => follow(route === trace ? '' : route)}
                aria-pressed={selected === route}
              >
                {route.split('').join(' → ')} ×{n}
              </button>
            ))}
          </div>
        </article>
        <article className="setup">
          <small>TRAFFIC &amp; CAPACITY</small>
          {(['extra', 'B', 'C'] as const).map((k) => {
            const traffic = k === 'extra',
              label = traffic ? 'Requests per batch' : 'Server ' + k + ' slots';
            const offset = traffic ? 12 : 0;
            return (
              <label key={k}>
                {label}
                <b>{s[k] + offset}</b>
                <input
                  type="range"
                  aria-label={label}
                  min={traffic ? 12 : 3}
                  max={traffic ? 20 : 8}
                  value={s[k] + offset}
                  disabled={locked}
                  onChange={(e) => change({ [k]: Number(e.target.value) - offset })}
                />
              </label>
            );
          })}
          <label>
            After local requests
            <select
              disabled={locked}
              value={+s.normalFirst}
              onChange={(e) => change({ normalFirst: e.target.value === '1' })}
            >
              <option value={0}>Emergency first</option>
              <option value={1}>Normal first · experiment</option>
            </select>
          </label>
          <div className="forecast">
            <b>
              {admitted.length}/{jobs.length} fit
            </b>{' '}
            · {jobs.length - admitted.length} held back
          </div>
          {labels.map((t) => {
            const num = admitted.filter((j) => j.tier === t).length,
              total = jobs.filter((j) => j.tier === t).length;
            return (
              <div className="tier" key={t}>
                {t}
                <span>
                  <i style={{ width: (100 * num) / total + '%' }} />
                </span>
                <b>
                  {num}/{total}
                </b>
              </div>
            );
          })}
        </article>
      </div>
      <div className="fire">
        <div>
          <strong>
            {busy
              ? 'Checking real responses…'
              : s.down
                ? 'A will stop and restart · ' + 4 * jobs.length + ' scheduled'
                : 'Four batches · ' + 4 * jobs.length + ' scheduled'}
          </strong>
          <div>Only admitted reads make HTTP requests. All test changes are temporary.</div>
        </div>
        {local ? (
          <button disabled={!sites || locked || !!error} onClick={run}>
            <Send />
            {busy ? 'Sending…' : 'Send live requests'}
          </button>
        ) : (
          <a href="http://127.0.0.1:4178/?lab&mesh">Open local lab ↗</a>
        )}
      </div>
      <p role="status">
        {error ||
          msg ||
          (blocked
            ? 'Guided test running.'
            : !local
              ? 'To send live requests, run npm run lab on your computer.'
              : busy
                ? 'Waiting for the server log…'
                : last
                  ? 'Results ready below. Change one setting and send again to compare.'
                  : s.down
                    ? 'A stops only when you send the test. B and C can take ' +
                      (s.B + s.C) +
                      ' reads per batch.'
                    : s.cuts.length
                      ? 'Select a route below the map to highlight every server it uses.'
                      : 'Try cutting A–C. Follow the yellow route by clicking A → B → C under the map.')}
      </p>
      {last && (
        <article className="proof">
          <h2>
            <Activity /> Measured HTTP results
          </h2>
          {history.map((r, i) => (
            <div className="comparison" key={r.started}>
              <small>
                {i ? 'PREVIOUS' : 'LATEST'} · {new Date(r.started).toLocaleTimeString()}
              </small>
              <p>{describe(r)}</p>
              <div>
                {totals(r.rows).map((n, j) => (
                  <span key={j}>
                    <b>
                      {n}
                      {j === 2 ? '/8' : ''}
                    </b>
                    {['Verified', 'Not sent', 'Emergency', 'Failed checks'][j]}
                  </span>
                ))}
              </div>
            </div>
          ))}
          <p>
            {last.probes.map((r) => r.route + ' · ' + r.status + ' / ')}After test ·{' '}
            {last.after.map((r) => r.route + ' ' + (r.ok ? 'OK' : 'failed')).join(' · ')}
          </p>
          <details>
            <summary>Inspect individual requests, hops and timing</summary>
            <div className="traces">
              {['All', 'Not sent', ...labels].map((t) => (
                <button key={t} aria-pressed={filter === t} onClick={() => show(t)}>
                  {t}
                </button>
              ))}
            </div>
            <div className="readlog">
              {last.rows
                .filter(
                  (r) =>
                    filter === 'All' || filter === r.tier || (filter === 'Not sent' && !r.route),
                )
                .map((r) => (
                  <div key={r.batch + '-' + r.index}>
                    {r.batch}.{r.index} · {r.tier} · {r.hops?.split(',').join(' → ')} {r.status}{' '}
                    {r.ms !== undefined && ' · ' + r.ms + ' ms'}
                  </div>
                ))}
            </div>
          </details>
          <a
            download="blankin-comparison.json"
            href={
              'data:application/json;charset=utf-8,' +
              encodeURIComponent(JSON.stringify(history, null, 2))
            }
          >
            Download results ↓
          </a>
        </article>
      )}
      <details className="explanation">
        <summary>How do the requests travel?</summary>
        <p>
          The browser asks the local gateway to run four batches. Each batch reserves a local read
          on B and C. Two emergency and two essential reads need B or C. One essential read and all
          normal reads can use any replica.
        </p>
        <p>
          Every request uses one slot per hop. The gateway tries the shortest available route,
          preferring extra room when paths tie. A has ten slots. If A stops, B and C accept requests
          directly. A link cut is an HTTP rule. Stopping A terminates its actual process for this
          test.
        </p>
        <p>
          The gateway checks the returned HTML and process IDs. The diagram illustrates predicted
          routes. Only the results table contains measured requests. Traffic labels and slot limits
          are experiment settings.
        </p>
        {sites &&
          Object.entries(sites).map(([n, v]) => (
            <a key={n} href={v.url} target="_blank" rel="noreferrer">
              {n} · {v.alive ? v.pid : 'Offline'} ↗{' '}
            </a>
          ))}
      </details>
    </>
  );
}
