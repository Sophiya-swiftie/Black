import { useState } from 'react';
import { FlaskConical, Scissors, Shuffle } from 'lucide-react';
import { type Net, route, levels } from './network';
import { describe } from './analysis';

export function Lab({ n, apply }: { n: Net; apply: (net: Net, msg: string) => void }) {
  const [idx, pick] = useState(
    Math.max(
      0,
      n.links.findIndex((l) => l.a === 6 && l.b === 3),
    ),
  );
  const [pct, reduce] = useState(0);
  const [flow, choose] = useState(0);
  const [factor, multiply] = useState(1);
  const label = (i: number) => n.sites[n.links[i].a].name + ' – ' + n.sites[n.links[i].b].name;
  const net = {
    ...n,
    links: n.links.map((l, i) => (i === idx ? { ...l, pct } : l)),
    flows: n.flows.map((v, i) => (i === flow ? { ...v, mb: Math.min(100000, v.mb * factor) } : v)),
  };
  const original = route(n).rows;
  const preview = route(net).rows;
  return (
    <div className="lab">
      <p>
        Experiment with capacity and traffic. Preview the first routing decision before any overload
        trips. Your network only changes when you apply the test.
      </p>
      <div className="pair">
        <label>
          Cable
          <select
            aria-label="Test cable"
            value={idx}
            onChange={(e) => {
              pick(+e.target.value);
              reduce(0);
            }}
          >
            {n.links.map((_, i) => (
              <option value={i} key={i}>
                {label(i)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Service
          <select
            aria-label="Stress service"
            value={flow}
            onChange={(e) => choose(+e.target.value)}
          >
            {n.flows.map((v, i) => (
              <option value={i} key={i}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Capacity · {pct}%
          <input
            aria-label="Cable capacity"
            type="range"
            min="0"
            max="100"
            value={pct}
            onChange={(e) => reduce(+e.target.value)}
          />
        </label>
        <label>
          Traffic · {factor}×
          <input
            aria-label="Demand multiplier"
            type="range"
            min="1"
            max="5"
            value={factor}
            onChange={(e) => multiply(+e.target.value)}
          />
        </label>
      </div>
      <div className="actions">
        <button onClick={() => reduce(0)}>
          <Scissors />
          Cut
        </button>
        <button
          onClick={() => {
            reduce(100);
            multiply(1);
          }}
        >
          Full capacity
        </button>
        <button
          onClick={() => {
            pick(Math.floor(Math.random() * n.links.length));
            choose(Math.floor(Math.random() * n.flows.length));
            reduce(25 * Math.floor(Math.random() * 4));
            multiply(2 + Math.floor(Math.random() * 3));
          }}
        >
          <Shuffle />
          Randomize
        </button>
      </div>
      <section aria-live="polite">
        <h3>
          {preview.filter((r) => r.success).length} of {preview.length} services meet targets
        </h3>
        {preview.map((r, i) => (
          <details key={r.id}>
            <summary>
              <span>{r.f.name}</span>
              <span className={r.mb === r.f.mb ? 'ok' : 'bad'}>
                {+original[i].mb.toFixed(2)} → {+r.mb.toFixed(2)} Mbps
              </span>
            </summary>
            <div className="meter">
              <div
                style={{
                  width: (r.mb / r.f.mb) * 100 + '%',
                  background: r.success ? '#0dba99' : '#f03b66',
                }}
              />
            </div>
            <small>
              {levels[r.f.p]} · Target ≥ {r.min} Mbps within {r.max} ms · {describe(net, r)} ·{' '}
              {r.ms || '—'} ms
            </small>
            <p>{r.reason}</p>
          </details>
        ))}
      </section>
      <button
        className="primary"
        onClick={() =>
          apply(net, label(idx) + ' at ' + pct + '% · ' + n.flows[flow].name + ' ×' + factor)
        }
      >
        <FlaskConical />
        Apply test
      </button>
    </div>
  );
}
