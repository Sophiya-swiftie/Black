import { Lab } from './Lab';
import { FlaskConical, MousePointer2 } from 'lucide-react';
import { Impact, Decisions, Limits, Compare } from './Insights';
import { assess, describe } from './analysis';
import { RadioTower, Zap } from 'lucide-react';
import { useState, useEffect, useRef, useMemo } from 'react';
import {
  Globe2,
  Network,
  ChartNoAxesColumn,
  Plus,
  RotateCcw,
  ShieldCheck,
  GraduationCap,
  HeartPulse,
  Wifi,
  BookOpen,
  Files,
  ChevronRight,
  X,
  Scissors,
  Play,
  Pause,
  ChevronLeft,
  History,
  Unplug,
  SlidersHorizontal,
  Clock3,
} from 'lucide-react';
import {
  sample,
  route,
  check,
  clean,
  cut,
  cable,
  capacity,
  cascade,
  levels,
  type Net,
  type Cable,
} from './network';
import Building from './Building';
import '@fontsource-variable/manrope';
import './life.css';
const icons = [Wifi, BookOpen, Files, GraduationCap, HeartPulse];
const fmt = (x: number) => Number(x.toFixed(2));
const summary = (xs: number[]) =>
  xs
    .map((x, i) => (x ? fmt(x) + ' Mbps ' + levels[i].toLowerCase() : ''))
    .filter(Boolean)
    .join(', ') || 'No loss';
type Frame = { n: Net; msg: string; baseline?: boolean };
const start = { baseline: true, n: sample, msg: 'Campus network loaded' };
function sequence(n: Net, msg: string): Frame[] {
  return [
    { n, msg },
    ...cascade(n).map((s, i) => ({
      n: s,
      msg:
        'Overload trip ' +
        (i + 1) +
        ' · ' +
        s.links
          .map((l, j) =>
            l.pct === 0 && n.links[j].pct > 0 ? s.sites[l.a].name + ' – ' + s.sites[l.b].name : '',
          )
          .filter(Boolean)
          .join(', '),
    })),
  ];
}
export default function Life() {
  const [frames, setFrames] = useState<Frame[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('lifeline1') || 'null') || [start];
    } catch {
      return [start];
    }
  });
  const [at, seek] = useState(frames.length - 1),
    [playing, play] = useState(false);
  const [panel, show] = useState(''),
    [id, select] = useState(0);
  const [pos, place] = useState([100, 90]);
  const [quick, quickMode] = useState(false);
  const [trips, setTrips] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { n, msg } = frames[at],
    { sites, links, flows } = n;
  const { rows, used, pressure } = route(n);
  const base = useMemo(() => clean(n), [n]);
  const previous = frames[at - 1]?.n;
  const before = frames[at].baseline
    ? n
    : previous &&
        previous.sites.every((v, i) => sites[i]?.name === v.name) &&
        previous.links.length <= links.length
      ? previous
      : base;
  const data = useMemo(() => assess(before, n), [before, n]);
  const switched = data.decisions.filter((r) => r.recovery !== null);
  const [highlight, trace] = useState<number | null>(null);
  const [phase, setPhase] = useState('');
  useEffect(() => {
    trace(null);
    if (!at) {
      setPhase('');
      return;
    }
    const recovery = Math.max(0, ...switched.map((r) => r.recovery ?? 0));
    if (!recovery) {
      setPhase('');
      return;
    }
    setPhase('Path change detected');
    const first = setTimeout(() => setPhase('Switching paths'), 520);
    const done = setTimeout(() => setPhase('Confirmed · ' + recovery + ' ms'), 1100);
    const end = setTimeout(() => setPhase(''), 3400);
    return () => {
      clearTimeout(first);
      clearTimeout(done);
      clearTimeout(end);
    };
  }, [at, n]);
  const tracing = highlight === null ? switched : rows.filter((r) => r.id === highlight);
  const traced = tracing.flatMap((r) => r.ids);
  function demo() {
    setTrips(false);
    append(
      [
        { baseline: true, n: sample, msg: 'Ready · exams on the direct path' },
        { n: cut(sample, 4), msg: 'Block A – Server Room cut · backup active' },
      ],
      true,
    );
  }
  function readLimits(form: FormData, mb: number) {
    const min = Number(form.get('minRate')) || undefined,
      max = Number(form.get('deadline')) || undefined;
    if (min && min > mb) {
      alert('Minimum bandwidth cannot exceed the requested rate.');
      return null;
    }
    return { min, max };
  }
  const label = (l: Cable) => sites[l.a].name + ' – ' + sites[l.b].name;
  const full = rows.filter((r) => r.mb === r.f.mb).length;
  const lost = rows.filter((r) => !r.mb);
  const report = useMemo(() => (panel === 'Health check' ? check(n) : null), [panel, n]);
  const l = links[id],
    s = sites[id],
    r = rows.find((row) => row.id === id);
  useEffect(() => {
    try {
      localStorage.setItem('lifeline1', JSON.stringify(frames));
    } catch {
      /* Private storage may be unavailable */
    }
  }, [frames]);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  useEffect(() => {
    if (!playing) return;
    if (at === frames.length - 1) {
      play(false);
      return;
    }
    const t = setTimeout(() => seek(at + 1), 1700);
    return () => clearTimeout(t);
  }, [playing, at, frames]);
  function open(name: string, i = 0) {
    play(false);
    place([100, 90]);
    select(i);
    show(name);
  }
  function append(next: Frame[], replay = false) {
    const all = [...frames.slice(0, at + 1), ...next].slice(-100);
    setFrames(all);
    seek(Math.max(0, all.length - (replay ? next.length : 1)));
    play(replay);
    show('');
  }
  function change(net: Net, title: string, allow = true) {
    const next = trips && allow ? sequence(net, title) : [{ n: net, msg: title }];
    append(next, next.length > 1);
  }
  function interact(i: number) {
    if (!quick) {
      open('Cable', i);
      return;
    }
    const pct = links[i].pct ? 0 : 100;
    change(
      { ...n, links: links.map((v, j) => (i === j ? { ...v, pct } : v)) },
      label(links[i]) + (pct ? ' restored' : ' cut'),
    );
  }
  function editLink(pct: number) {
    change(
      { ...n, links: links.map((x, i) => (i === id ? { ...x, pct } : x)) },
      label(l) + ' · ' + pct + '% capacity',
    );
  }
  const editFlow = (i: number, key: 'p' | 'mb', value: number) =>
    change(
      { ...n, flows: flows.map((x, j) => (i === j ? { ...x, [key]: value } : x)) },
      flows[i].name + ' · ' + (key === 'p' ? levels[value] : value + ' Mbps'),
    );
  const endpoints = (
    <>
      {['From', 'To'].map((x, k) => (
        <label key={x}>
          {x}
          <select aria-label={x} required name={x} defaultValue={k}>
            {sites.map((site, i) => (
              <option key={i} value={i}>
                {site.name}
              </option>
            ))}
          </select>
        </label>
      ))}
    </>
  );
  const bandwidth = (
    <label>
      Bandwidth (Mbps)
      <input required type="number" name="mb" min="1" max="100000" defaultValue="100" />
    </label>
  );
  function recovery(i: number) {
    let last = at - 1;
    while (
      last >= 0 &&
      frames[last].n.flows[i] &&
      route(frames[last].n).rows.find((x) => x.id === i)?.mb === 0
    )
      last--;
    return at - last - 1;
  }
  return (
    <>
      <header>
        <strong>
          <img className="brandSymbol" alt="" src="./blankin.svg" />
          BLANKIN
        </strong>
        <nav>
          <button className="active" onClick={() => show('')}>
            <Network />
            Simulator
          </button>
          <button onClick={() => open('Compare routing')}>
            <ChartNoAxesColumn />
            Compare
          </button>
          <a href="?globe">
            <Globe2 />
            Global view
          </a>
        </nav>
        <button onClick={() => open('History')}>
          <History />
          History
        </button>
      </header>
      <main>
        <section className="title">
          <div>
            <h1>Campus network</h1>
            <small>
              {sites.length} buildings / {links.length} cables / {flows.length} services · <a href="?brief">Present case study ↗</a> · <a href="?lab">HTTP lab ↗</a>
            </small>
          </div>
          <div className="actions">
            <button className="demo" onClick={demo}>
              <Zap />
              Run outage demo
            </button>
            <button onClick={() => change(base, 'All connections restored', false)}>
              <RotateCcw />
              Restore
            </button>
            <button onClick={() => open('Edit network')}>
              <Plus />
              Edit network
            </button>
            <button className="primary" onClick={() => open('Health check')}>
              <ShieldCheck />
              Health check
            </button>
          </div>
        </section>
        <Impact data={data} open={() => open('Routing decisions')} />
        <div className="layout">
          <article className={quick ? 'quick' : ''}>
            <div className="tools">
              <span className={full === flows.length ? 'ok' : 'bad'}>
                ●{' '}
                {full === flows.length
                  ? 'Network online'
                  : lost.length
                    ? lost.length + ' offline'
                    : 'Degraded'}
              </span>
              <button onClick={() => open('Failure settings')}>
                <SlidersHorizontal />
                Cascade {trips ? 'on' : 'off'}
              </button>
            </div>
            <div className="map">
              {phase && (
                <div className="phase" aria-live="polite">
                  <RadioTower />
                  {phase}
                </div>
              )}
              <svg viewBox="0 -20 880 565" aria-label="Interactive campus">
                {links.map((link, i) => {
                  const a = sites[link.a],
                    b = sites[link.b],
                    x = (a.x + b.x) / 2,
                    y = (a.y + b.y) / 2;
                  const bend = links
                    .slice(0, i)
                    .some(
                      (v) =>
                        (v.a === link.a && v.b === link.b) || (v.b === link.a && v.a === link.b),
                    )
                    ? 120
                    : sites.some((c) => c !== a && c !== b && Math.hypot(c.x - x, c.y - y) < 90)
                      ? -260
                      : 0;
                  const d = `M${a.x} ${a.y} Q${x} ${y + bend} ${b.x} ${b.y}`;
                  const off = !link.pct || a.down || b.down;
                  const active = traced.includes(i) && !off;
                  const carrier =
                    tracing.find((r) => r.ids.includes(i)) ?? rows.find((r) => r.ids.includes(i));
                  const hop = carrier?.ids.indexOf(i) ?? -1;
                  const source = carrier?.ids
                    .slice(0, hop)
                    .reduce(
                      (node, j) => (links[j].a === node ? links[j].b : links[j].a),
                      carrier.f.a,
                    );
                  const reverse = source === link.b;
                  const color = off
                    ? '#ff5379'
                    : active
                      ? '#29f5bf'
                      : link.pct < 100 || pressure[i] > capacity(link)
                        ? '#ffb64b'
                        : used[i]
                          ? '#4caeff'
                          : '#597393';
                  return (
                    <g
                      key={i}
                      className={active ? 'lit' : off ? 'broken' : ''}
                      role="button"
                      tabIndex={0}
                      aria-label={label(link)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') interact(i);
                      }}
                      onClick={() => interact(i)}
                    >
                      <path d={d} fill="none" stroke="transparent" strokeWidth="26" />
                      <path
                        className="wire"
                        d={d}
                        fill="none"
                        stroke={color}
                        strokeWidth={active ? 6 : 4}
                        strokeDasharray={off || !used[i] ? '7 6' : ''}
                      />
                      {!!used[i] && (
                        <path
                          className="flow"
                          style={{ animationDirection: reverse ? 'reverse' : 'normal' }}
                          fill="none"
                          d={d}
                          stroke="white"
                          strokeWidth="2"
                          strokeDasharray={active ? '8 22' : '5 30'}
                        />
                      )}
                      {active && (
                        <g className="hop" transform={`translate(${x} ${y + bend / 2 - 27})`}>
                          <circle r="11" fill="#29f5bf" />
                          <text y="4" fontSize="13" fill="#062747">
                            {hop + 1}
                          </text>
                        </g>
                      )}
                      {off && (
                        <circle
                          className="shock"
                          cx={x}
                          cy={y + bend / 2}
                          r="20"
                          fill="none"
                          stroke={color}
                        />
                      )}
                      <g transform={`translate(${x} ${y + bend / 2})`}>
                        <rect
                          x="-23"
                          y="-12"
                          width="46"
                          height="24"
                          rx="7"
                          stroke={color}
                          fill="#0d2341"
                        />
                        <text y="4" fill={color}>
                          {off ? 'Cut' : Math.round((used[i] / capacity(link)) * 100) + '%'}
                        </text>
                      </g>
                    </g>
                  );
                })}
                {sites.map((site, i) => (
                  <g
                    key={i}
                    transform={`translate(${site.x} ${site.y})`}
                    role="button"
                    tabIndex={0}
                    aria-label={site.name}
                    onClick={() => open('Building', i)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') open('Building', i);
                    }}
                  >
                    {tracing.some((r) =>
                      r.ids.some((j) => links[j].a === i || links[j].b === i),
                    ) && (
                      <ellipse
                        className="signal"
                        cy="4"
                        rx="66"
                        ry="33"
                        fill="none"
                        stroke="#2fffd1"
                        strokeWidth="2"
                      />
                    )}
                    <ellipse
                      cy="4"
                      rx="63"
                      ry="31"
                      fill={site.down ? '#ff446b33' : '#478aff33'}
                      stroke={
                        site.down
                          ? '#ff5379'
                          : tracing.some((r) => r.f.b === i || r.f.a === i)
                            ? '#2fffd1'
                            : '#4087d7'
                      }
                    />
                    <g opacity={site.down ? 0.35 : 1}>
                      <Building i={i} />
                    </g>
                    <rect
                      y="35"
                      x="-76"
                      width="152"
                      height="29"
                      rx="8"
                      fill={site.down ? '#d73955' : 'white'}
                      stroke="#cbd9ec"
                    />
                    <text
                      className={site.down ? 'down' : ''}
                      y="54"
                      fill={site.down ? 'white' : '#162e52'}
                      fontSize="14"
                    >
                      {site.name}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
            <div className="workbench">
              <button disabled={!links.length || !flows.length} onClick={() => open('What-if lab')}>
                <FlaskConical />
                What-if lab
              </button>
              <button aria-pressed={quick} onClick={() => quickMode(!quick)}>
                {quick ? <MousePointer2 /> : <Scissors />}
                {quick ? 'Exit quick cut' : 'Quick cut'}
              </button>
              <span>
                {quick
                  ? 'Tap a cable to cut it or bring it back.'
                  : 'Preview a fault or test cables with one click.'}
              </span>
            </div>
            <div className="legend">
              <span>Active</span>
              <span>Idle</span>
              <span>Limited</span>
              <span>Offline</span>
              <span className="focusKey">Path order</span>
              <small>% cable use</small>
            </div>
          </article>
          <aside>
            <h2>
              Services{' '}
              <small>
                {full}/{flows.length} at full rate
              </small>
            </h2>
            {rows.map(({ f, id: i, mb, ms }) => {
              const Icon = icons[i] || Network;
              return (
                <button
                  className={'service ' + (tracing.some((x) => x.id === i) ? 'traced' : '')}
                  key={i}
                  onMouseEnter={() => trace(i)}
                  onMouseLeave={() => trace(null)}
                  onFocus={() => trace(i)}
                  onBlur={() => trace(null)}
                  onClick={() => open('Service', i)}
                >
                  <i>
                    <Icon />
                  </i>
                  <div>
                    {f.name}
                    <small className={'p' + f.p}>{levels[f.p]}</small>
                  </div>
                  <div className={mb === f.mb ? 'ok' : 'bad'}>
                    {mb === f.mb ? 'Online' : mb ? 'Slowed' : 'Offline'}
                    <small>
                      {mb ? ms + ' ms' : '—'}
                      {mb !== f.mb ? ' · ' + fmt(mb) + ' Mbps' : ''}
                    </small>
                  </div>
                  <ChevronRight />
                </button>
              );
            })}
            <button className="add" onClick={() => open('Add service')}>
              <Plus />
              Add service
            </button>
            <div className="stats">
              <div>
                Delivered<b>{fmt(rows.reduce((t, x) => t + x.mb, 0))} Mbps</b>
              </div>
              <div>
                Mean delay
                <b>
                  {fmt(rows.reduce((t, x) => t + x.ms, 0) / (rows.length - lost.length || 1))} ms
                </b>
              </div>
            </div>
          </aside>
        </div>
        <section className="timeline">
          <button
            aria-label="Previous"
            disabled={!at}
            onClick={() => {
              play(false);
              seek(at - 1);
            }}
          >
            <ChevronLeft />
          </button>
          <button
            aria-label="Replay"
            className="primary"
            disabled={frames.length === 1}
            onClick={() => {
              if (at === frames.length - 1) seek(0);
              play(!playing);
            }}
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <button
            aria-label="Next"
            disabled={at === frames.length - 1}
            onClick={() => seek(at + 1)}
          >
            <ChevronRight />
          </button>
          <Clock3 /> {at}s{' '}
          <input
            aria-label="Timeline"
            type="range"
            min={0}
            max={frames.length - 1}
            value={at}
            onChange={(e) => {
              play(false);
              seek(+e.target.value);
            }}
          />
          <span aria-live="polite">{msg}</span>
        </section>
        <footer>
          Choose a cable or building to simulate a failure. Hover over a service to trace its path.
          Select it to change limits or fail its endpoint. · Simulated data
        </footer>
      </main>
      <dialog
        className={panel === 'Compare routing' || panel === 'Routing decisions' ? 'wide' : ''}
        ref={dialog}
        onCancel={() => show('')}
      >
        <h2>
          {panel}
          <button aria-label="Close" onClick={() => show('')}>
            <X />
          </button>
        </h2>
        {panel === 'Routing decisions' && <Decisions data={data} n={n} before={before} />}
        {panel === 'Cable' && l && (
          <>
            <h3>{label(l)}</h3>
            <p>
              {fmt(used[id])} of {fmt(capacity(l))} Mbps used · {l.ms} ms delay
            </p>
            <p>
              {rows
                .filter((x) => x.ids.includes(id))
                .map((x) => x.f.name)
                .join(', ') || 'No active services'}
            </p>
            <div className="actions">
              {[0, 25, 50, 75, 100].map((x) => (
                <button key={x} disabled={l.pct === x} onClick={() => editLink(x)}>
                  {x === 0 ? (
                    <>
                      <Scissors />
                      Cut cable
                    </>
                  ) : x === 100 ? (
                    'Restore'
                  ) : (
                    x + '%'
                  )}
                </button>
              ))}
            </div>
          </>
        )}
        {panel === 'Building' && s && (
          <>
            <h3>{s.name}</h3>
            <button
              onClick={() =>
                change(
                  { ...n, sites: sites.map((v, i) => (i === id ? { ...v, down: !v.down } : v)) },
                  s.name + (s.down ? ' restored' : ' router failed'),
                )
              }
            >
              <Unplug />
              {s.down ? 'Restore router' : 'Fail router'}
            </button>
            {links.map((v, i) =>
              v.a === id || v.b === id ? (
                <button key={i} onClick={() => open('Cable', i)}>
                  {label(v)}
                </button>
              ) : null,
            )}
          </>
        )}
        {panel === 'Service' && r && (
          <>
            <h3>
              {r.f.name} · {fmt(r.mb)} / {r.f.mb} Mbps
            </h3>
            <p>
              {sites[r.f.a].name} → {sites[r.f.b].name}
            </p>
            <p>
              {data.decisions.find((x) => x.id === id)?.cause}
              {r.reason}
            </p>
            <p>
              {describe(n, r)} · {r.ms || '—'} ms
            </p>
            {data.decisions.find((x) => x.id === id)?.recovery != null && (
              <p>Modeled recovery · {data.decisions.find((x) => x.id === id)?.recovery} ms</p>
            )}
            <p>
              Targets · At least {r.min} Mbps within {r.max} ms · {r.success ? 'Met' : 'Missed'}
            </p>
            <button
              onClick={() =>
                change(
                  { ...n, flows: flows.map((f, j) => (j === id ? { ...f, down: !f.down } : f)) },
                  r.f.name + (r.f.down ? ' restored' : ' endpoint down'),
                )
              }
            >
              <Unplug />
              {r.f.down ? 'Restore endpoint' : 'Fail endpoint'}
            </button>
            <button
              onClick={() => {
                show('');
                trace(id);
              }}
            >
              Trace on map
            </button>
            {r.ids.map((i) => (
              <p key={i}>
                {label(links[i])} · {links[i].ms} ms
              </p>
            ))}
            {!!recovery(id) && (
              <p>
                {r.mb ? 'Previously offline for' : 'Earlier offline steps'} {recovery(id)} s on the
                event timeline
              </p>
            )}
            <label>
              Priority
              <select value={r.f.p} onChange={(e) => editFlow(id, 'p', +e.target.value)}>
                {levels.map((v, i) => (
                  <option value={i} key={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget),
                  mb = Number(form.get('rate'));
                const changes = readLimits(form, mb);
                if (changes)
                  change(
                    { ...n, flows: flows.map((f, j) => (j === id ? { ...f, ...changes, mb } : f)) },
                    r.f.name + ' requirements updated',
                  );
              }}
            >
              <label>
                Demand (Mbps)
                <input
                  type="number"
                  name="rate"
                  min="1"
                  max="100000"
                  defaultValue={r.f.mb}
                  required
                />
              </label>
              <Limits key={id} flow={r.f} />
              <small>
                Leave limits blank for class defaults. Emergency needs 40% within 25 ms, essential
                30% within 60 ms and normal 10% within 150 ms.
              </small>
              <button>Save requirements</button>
              <button
                type="button"
                onClick={() => editFlow(id, 'mb', Math.min(100000, r.f.mb * 3))}
              >
                Surge ×3
              </button>
            </form>
          </>
        )}
        {panel === 'Failure settings' && (
          <>
            <p>
              After each change, trip the first cable where requested traffic exceeds capacity.
              Recalculate routes every simulated second until stable. Keep this off to throttle
              traffic instead.
            </p>
            <button
              onClick={() => {
                setTrips(!trips);
                if (!trips) {
                  const steps = sequence(n, 'Cascade enabled');
                  append(steps, steps.length > 1);
                } else show('');
              }}
            >
              {trips ? 'Disable' : 'Enable'} cascade
            </button>
          </>
        )}
        {panel === 'History' &&
          frames.map((x, i) => (
            <button
              key={i}
              onClick={() => {
                seek(i);
                show('');
              }}
            >
              {i}s · {x.msg}
            </button>
          ))}
        {panel === 'What-if lab' && <Lab n={n} apply={change} />}
        {panel === 'Edit network' && (
          <>
            <p>Changes save in this browser. Use History to revisit an earlier network.</p>
            {['Add building', 'Add cable', 'Add service'].map((x) => (
              <button key={x} onClick={() => open(x)}>
                {x}
              </button>
            ))}
            <button onClick={() => append([start])}>Reload campus</button>
            <button onClick={() => change({ sites: [], links: [], flows: [] }, 'New network')}>
              Start empty
            </button>
          </>
        )}
        {panel.startsWith('Add') && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget),
                get = (k: string) => Number(data.get(k)),
                name = String(data.get('name')).trim(),
                a = get('From'),
                b = get('To'),
                mb = get('mb');
              if (panel === 'Add building') {
                if (
                  !name ||
                  sites.some(
                    (x) => x.name === name || Math.hypot(x.x - get('x'), x.y - get('y')) < 135,
                  )
                )
                  return alert(
                    'Choose a unique name and a position at least 135 units from another building.',
                  );
                change(
                  { ...n, sites: [...sites, { name, x: get('x'), y: get('y') }] },
                  'Added ' + name,
                );
                return;
              }
              if (a === b) return alert('Choose different endpoints.');
              if (panel === 'Add cable')
                change({ ...n, links: [...links, cable(a, b, mb, get('ms'))] }, 'Cable added');
              else if (name) {
                const changes = readLimits(data, mb);
                if (!changes) return;
                change(
                  { ...n, flows: [...flows, { name, a, b, mb, p: get('p'), ...changes }] },
                  'Added ' + name,
                );
              }
            }}
          >
            {panel !== 'Add cable' && (
              <label>
                Name
                <input name="name" maxLength={16} required pattern=".*\S.*" />
              </label>
            )}
            {panel === 'Add building' ? (
              <>
                <p>Tap the map to place your building or enter coordinates.</p>
                <svg
                  className="picker"
                  viewBox="0 0 880 555"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    place([
                      Math.min(
                        800,
                        Math.max(80, Math.round(((e.clientX - rect.left) * 880) / rect.width)),
                      ),
                      Math.min(
                        470,
                        Math.max(85, Math.round(((e.clientY - rect.top) * 555) / rect.height)),
                      ),
                    ]);
                  }}
                >
                  {sites.map((v, i) => (
                    <circle key={i} cx={v.x} cy={v.y} r="55" fill="#a2b7d9" />
                  ))}
                  <circle cx={pos[0]} cy={pos[1]} r="50" fill="#215dea" />
                </svg>
                <label>
                  Horizontal position (80–800)
                  <input
                    name="x"
                    type="number"
                    min="80"
                    max="800"
                    value={pos[0] || ''}
                    onChange={(e) => place([+e.target.value, pos[1]])}
                    required
                  />
                </label>
                <label>
                  Vertical position (85–470)
                  <input
                    name="y"
                    type="number"
                    min="85"
                    max="470"
                    value={pos[1] || ''}
                    onChange={(e) => place([pos[0], +e.target.value])}
                    required
                  />
                </label>
              </>
            ) : (
              <>
                {endpoints}
                {bandwidth}
                {panel === 'Add cable' ? (
                  <label>
                    Delay (ms)
                    <input type="number" name="ms" required min="1" max="10000" defaultValue="4" />
                  </label>
                ) : (
                  <label>
                    Priority
                    <select name="p">
                      {levels.map((x, i) => (
                        <option key={x} value={i}>
                          {x}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
            {panel === 'Add service' && <Limits />}
            <button className="primary">{panel}</button>
          </form>
        )}
        {report &&
          (() => {
            const { risks, pair, fix } = report;
            if (!risks.length) return <p>Add a cable first.</p>;
            const i = risks[0].i,
              before = cut(base, i),
              after = fix ? { ...before, links: [...before.links, fix] } : before;
            const affected = (net: Net) =>
              route(net)
                .rows.filter((x) => x.mb < x.f.mb)
                .map((x) => x.f.name + (x.mb ? ' — slowed' : ' — offline'))
                .join(', ') || 'All services stay online at full speed.';
            return (
              <>
                <p>Testing each cable from a fully restored network, with overload trips off.</p>
                <h3>Worst cut · {label(links[i])}</h3>
                <p>{affected(before)}</p>
                <button
                  onClick={() => {
                    setTrips(false);
                    change(before, 'Cut ' + label(links[i]), false);
                  }}
                >
                  Test worst cut
                </button>
                {fix ? (
                  <>
                    <h3>Recommended backup</h3>
                    <p>{label(fix)} · 100 Mbps · 6 ms</p>
                    <p>After the same cut — {affected(after)}</p>
                    <button
                      className="primary"
                      onClick={() => {
                        setTrips(false);
                        append(
                          [
                            { n: base, msg: 'Restored network' },
                            { n: before, msg: 'Before · ' + affected(before) },
                            {
                              n: { ...base, links: [...base.links, fix] },
                              msg: 'Added ' + label(fix),
                            },
                            { n: after, msg: 'Same cut · ' + affected(after) },
                          ],
                          true,
                        );
                      }}
                    >
                      <Play />
                      Apply fix & replay
                    </button>
                  </>
                ) : (
                  <p>No new direct connection improved total single-cut loss.</p>
                )}
                {pair.ids.length > 0 && (
                  <>
                    <h3>Worst double cut</h3>
                    <p>
                      {pair.ids.map((j) => label(links[j])).join(' and ')} · {summary(pair.lost)}
                    </p>
                    <button
                      onClick={() => {
                        setTrips(false);
                        change(cut(base, ...pair.ids), 'Double cut', false);
                      }}
                    >
                      Test both cuts
                    </button>
                  </>
                )}
                <h3>Single cuts · unmet demand</h3>
                {risks.map((x) => (
                  <p key={x.i}>
                    {label(links[x.i])} · {summary(x.lost)}
                  </p>
                ))}
                <h3>Pause first</h3>
                <p>
                  {rows
                    .filter((x) => x.f.p === 2)
                    .sort((a, b) => b.f.mb - a.f.mb)
                    .map((x) => x.f.name)
                    .join(', ') || 'No normal traffic'}
                </p>
              </>
            );
          })()}
        {panel === 'Compare routing' &&
          (links.length < 2 || !flows.length ? (
            <p>Add two cables and one service first.</p>
          ) : (
            <Compare
              n={n}
              run={(net, title, c) => {
                setTrips(c);
                append(
                  [
                    { baseline: true, n: base, msg: 'Restored trial' },
                    ...(c ? sequence(net, title) : [{ n: net, msg: title }]),
                  ],
                  true,
                );
              }}
            />
          ))}
      </dialog>
    </>
  );
}
