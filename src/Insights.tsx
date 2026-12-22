import { useMemo, useState } from 'react';
import { Download, Play, ArrowRight, Route, CircleAlert, ShieldCheck } from 'lucide-react';
import { assess, benchmark, describe, faults, type Metric } from './analysis';
import { route, clean, levels, type Net } from './network';
const fmt = (v: number | null) => (v === null ? '—' : +v.toFixed(2));
type Assessment = ReturnType<typeof assess>;
export function Decisions({ before, n, data }: { before: Net; n: Net; data: Assessment }) {
  const baseline = route(n, false).rows;
  const changes = data.decisions.flatMap((r) => {
    const b = baseline.find((v) => v.id === r.id)!;
    return b.mb === r.mb && b.success === r.success && b.ms === r.ms ? [] : [{ b, r }];
  });
  return (
    <div className="audit">
      <div className="allocation">
        <h3>Who gains and who gives up bandwidth?</h3>
        <p>
          Same working cables and demand. The shortest-path baseline serves requests in arrival
          order. BLANKIN considers priority, available bandwidth and delay limits.
        </p>
        {changes.length ? (
          <table>
            <thead>
              <tr>
                <th>Changed service</th>
                <th>Shortest path</th>
                <th>BLANKIN</th>
              </tr>
            </thead>
            <tbody>
              {changes.map(({ r, b }) => (
                <tr key={r.id}>
                  <th>{r.f.name}</th>
                  {[b, r].map((v, i) => (
                    <td key={i}>
                      {fmt(v.mb)} Mbps
                      <br />
                      {v.mb ? v.ms + ' ms' : 'Offline'} · {v.success ? 'Met' : 'Missed'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>Both strategies deliver the same rates, delays and target outcomes here.</p>
        )}
      </div>
      <p>
        Flow success counts services meeting both limits, including slower services. Emergency
        first, then essential, then normal. Within each class, earlier services go first. Each gets
        the fastest route that meets its targets, with full bandwidth preferred.
      </p>
      {data.decisions.map((r, i) => (
        <section key={r.id} className={r.success ? 'pass' : 'fail'}>
          <h3>
            {r.success ? <ShieldCheck /> : <CircleAlert />}
            {i + 1}. {r.f.name}
          </h3>
          <small>
            {levels[r.f.p]} · {fmt(r.mb)} / {r.f.mb} Mbps · {r.ms || '—'} ms
          </small>
          {r.changed && r.old && (
            <p>
              Before · {describe(before, r.old)} {r.old.ms || '—'} ms
            </p>
          )}
          <p>
            <b>{describe(n, r)}</b>
          </p>
          <p>
            {r.cause}
            {r.reason}
          </p>
          <small>
            Minimum {r.min} Mbps · Maximum {r.max} ms
          </small>
          {r.recovery !== null && (
            <p>
              Recovered in {r.recovery} ms · 150 ms detection + {20 * r.ids.length} ms switching +{' '}
              {2 * r.ms} ms confirmation
            </p>
          )}
        </section>
      ))}
    </div>
  );
}
export function Limits({ flow }: { flow?: Net['flows'][number] }) {
  return (
    <div className="pair">
      <label>
        Minimum Mbps
        <input
          defaultValue={flow?.min}
          name="minRate"
          type="number"
          min="1"
          placeholder="Class default"
        />
      </label>
      <label>
        Max delay (ms)
        <input
          defaultValue={flow?.max}
          name="deadline"
          type="number"
          min="1"
          max="100000"
          placeholder="Class default"
        />
      </label>
    </div>
  );
}
export function Compare({
  n,
  run,
}: {
  n: Net;
  run: (net: Net, msg: string, cascade: boolean) => void;
}) {
  const [seed, setSeed] = useState(42),
    [count, size] = useState(100),
    [kind, mode] = useState(faults[0]),
    [trips, toggle] = useState(false),
    [index, setIndex] = useState(0);
  const result = useMemo(
    () => benchmark(n, seed, count, kind, trips),
    [n, seed, count, kind, trips],
  );
  const current = [true, false].map((priority) => assess(clean(n), n, priority).metrics);
  const trial = result.cases[index];
  function download() {
    const csv = [
      ['Seed', 'Case', 'Cascade', 'Trial', 'Strategy', ...result.keys],
      ...[0, 1].map((j) => [
        seed,
        kind,
        +trips,
        'Mean',
        j ? 'Shortest path' : 'BLANKIN',
        ...result.averages.map((row) => row.values[j]),
      ]),
      ...result.reports.flatMap((pair, i) =>
        pair.map((row, j) => [
          seed,
          kind,
          +trips,
          i + 1,
          j ? 'Shortest path' : 'BLANKIN',
          ...result.keys.map((key) => row[key]),
        ]),
      ),
    ]
      .map((row) => row.join(','))
      .join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'blankin-' + seed + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function bars(key: Metric, values: (number | null)[]) {
    const max = key.endsWith('(%)') ? 100 : Math.max(0.01, ...values.map((x) => x ?? 0));
    return (
      <div className="compareRow" key={key}>
        <span>{key}</span>
        {values.map((v, i) => (
          <div key={i}>
            {fmt(v)}
            <div>
              <i style={{ width: (100 * (v ?? 0)) / max + '%' }} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  const head = (
    <div className="compareRow tableHead">
      <span>Metric</span>
      <span>BLANKIN</span>
      <span>Shortest path</span>
    </div>
  );
  return (
    <>
      <p>
        Both strategies face the same failures. Shortest path allocates in arrival order and uses
        the fastest path with any space. Both are scored against the same service targets.
      </p>
      <div className="experiment">
        <label>
          Failure
          <select aria-label="Failure" value={kind} onChange={(e) => mode(e.target.value)}>
            {faults.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Seed
          <input
            aria-label="Random seed"
            type="number"
            value={seed}
            onChange={(e) => setSeed(+e.target.value)}
          />
        </label>
        <label>
          Trials
          <select
            aria-label="Trials"
            value={count}
            onChange={(e) => {
              size(+e.target.value);
              setIndex(0);
            }}
          >
            {[10, 50, 100, 250, 500].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="check">
        <input
          aria-label="Simulate overload trips"
          type="checkbox"
          checked={trips}
          onChange={() => toggle(!trips)}
        />{' '}
        Simulate overload trips in both strategies
      </label>
      <h3>Averages across {count} restored trials</h3>
      {head}
      {result.averages.map((row) => bars(row.key, row.values))}
      <details>
        <summary>How to read these scores</summary>
        <p>
          Success requires minimum bandwidth and acceptable delay. Resilience measures the share of
          requested Mbps meeting both targets, weighted 4 for emergency, 2 for essential and 1 for
          normal. Throttled services contribute only delivered Mbps.
        </p>
        <p>
          Each trial averages delay for connected flows and recovery for successful route changes.
          Missing observations are excluded and shown as — when none qualify. Recovery includes 150
          ms detection, 20 ms per hop, one round trip and one second per overload trip. Lost targets
          count previously successful services now missing either requirement.
        </p>
      </details>
      <details>
        <summary>Current network without further trips</summary>
        {head}
        {result.keys.map((k) =>
          bars(
            k,
            current.map((x) => x[k]),
          ),
        )}
      </details>
      <label>
        Inspect trial {index + 1}
        <input
          type="range"
          min="0"
          max={count - 1}
          value={index}
          onChange={(e) => setIndex(+e.target.value)}
        />
      </label>
      <p>{trial.msg}</p>
      <div className="actions">
        <button className="primary" onClick={() => run(trial.n, trial.msg, trips)}>
          <Play />
          Replay trial
        </button>
        <button onClick={download}>
          <Download />
          Export CSV
        </button>
      </div>
    </>
  );
}
export function Impact({ data, open }: { data: Assessment; open: () => void }) {
  const rows = data.decisions;
  const changed = rows.filter((r) => r.changed && r.success);
  const times = changed.map((x) => x.recovery ?? 0);
  const issues = rows.filter((r) => r.mb < r.f.mb);
  return (
    <section className="impact">
      <div>
        <span>Flow success</span>
        <b>{rows.length ? fmt(data.metrics['Flow success (%)']) + '%' : '—'}</b>
      </div>
      <div>
        <span>Emergency</span>
        <b>
          {data.metrics['Emergency success (%)'] === null
            ? '—'
            : fmt(data.metrics['Emergency success (%)']) + '%'}
        </b>
      </div>
      <div>
        <span>Resilience</span>
        <b>{rows.length ? fmt(data.metrics['Resilience (%)']) + '%' : '—'}</b>
      </div>
      <div>
        <span>Recovery</span>
        <b>{times.length ? Math.max(...times) + ' ms' : '—'}</b>
      </div>
      <div className="story">
        <Route />
        <div>
          {changed.length
            ? changed.map((r) => r.f.name).join(', ') + ' rerouted'
            : issues.length
              ? 'Service impact'
              : rows.length
                ? 'All demands met'
                : 'Add a service'}
          <small>
            {issues.length
              ? issues.map((r) => r.f.name + ' −' + fmt(r.f.mb - r.mb) + ' Mbps').join(' · ')
              : 'No traffic dropped'}
          </small>
        </div>
      </div>
      <button onClick={open}>
        Decisions <ArrowRight />
      </button>
    </section>
  );
}
