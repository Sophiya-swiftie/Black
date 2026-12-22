import { useState, useEffect, useRef, useMemo } from 'react';
import {
  Activity,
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
  compareRuns,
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
type Frame = { n: Net; msg: string };
const start = { n: sample, msg: 'Campus network loaded' };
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
    [id, select] = useState(0),
    [seed, setSeed] = useState(42);
  const [pos, place] = useState([100, 90]);
  const [trips, setTrips] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { n, msg } = frames[at],
    { sites, links, flows } = n;
  const { rows, used, pressure } = route(n);
  const base = clean(n),
    normal = route(base);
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
          <Activity size={26} />
          LifeLine Net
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
              {sites.length} buildings / {links.length} cables / {flows.length} services
            </small>
          </div>
          <div className="actions">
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
        <div className="layout">
          <article>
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
                  const color = off
                    ? '#e8435d'
                    : link.pct < 100 || pressure[i] > capacity(link)
                      ? '#d8830a'
                      : used[i]
                        ? '#2765eb'
                        : '#869cb9';
                  return (
                    <g
                      key={i}
                      role="button"
                      tabIndex={0}
                      aria-label={label(link)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') open('Cable', i);
                      }}
                      onClick={() => open('Cable', i)}
                    >
                      <path d={d} fill="none" stroke="transparent" strokeWidth="26" />
                      <path
                        className="wire"
                        d={d}
                        fill="none"
                        stroke={color}
                        strokeWidth="4"
                        strokeDasharray={off || !used[i] ? '7 6' : ''}
                      />
                      {!!used[i] && (
                        <path
                          className="flow"
                          fill="none"
                          d={d}
                          stroke="white"
                          strokeWidth="2"
                          strokeDasharray="5 30"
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
                          fill="white"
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
                    <text y="54" fill={site.down ? 'white' : '#162e52'} fontSize="14">
                      {site.name}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
            <div className="legend">
              <span>Active</span>
              <span>Idle</span>
              <span>Limited</span>
              <span>Offline</span>
              <small>% cable use</small>
            </div>
          </article>
          <aside>
            <h2>
              Services{' '}
              <small>
                {full}/{flows.length} healthy
              </small>
            </h2>
            {rows.map(({ f, id: i, mb, ms }) => {
              const Icon = icons[i] || Network;
              return (
                <button className="service" key={i} onClick={() => open('Service', i)}>
                  <i>
                    <Icon />
                  </i>
                  <div>
                    {f.name}
                    <small className={'p' + f.p}>{levels[f.p]}</small>
                  </div>
                  <div className={mb === f.mb ? 'ok' : 'bad'}>
                    {mb === f.mb ? 'Online' : mb ? 'Slowed' : 'Offline'}
                    <small>{mb ? ms + ' ms' : '—'}</small>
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
          Choose a cable or building to simulate a failure. Select a service to inspect its route. ·
          Simulated data
        </footer>
      </main>
      <dialog ref={dialog} onCancel={() => show('')}>
        <h2>
          {panel}
          <button aria-label="Close" onClick={() => show('')}>
            <X />
          </button>
        </h2>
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
              {!r.mb
                ? 'Offline. No working path with free bandwidth.'
                : r.mb < r.f.mb
                  ? 'Slowed. No route has enough remaining capacity after earlier allocations.'
                  : String(r.ids) !== String(normal.rows.find((x) => x.id === id)?.ids)
                    ? 'Rerouted. The original path failed or has insufficient free capacity.'
                    : 'Using the fastest available path with enough capacity.'}
            </p>
            {!r.mb && (
              <p>
                {sites[r.f.a].down || sites[r.f.b].down
                  ? 'An endpoint router is down.'
                  : route({ ...n, flows: [r.f] }).rows[0].mb
                    ? 'Earlier allocations consumed the available capacity.'
                    : 'Cable or router failures have disconnected the endpoints.'}
              </p>
            )}
            {r.ids.map((i) => (
              <p key={i}>
                {label(links[i])} · {links[i].ms} ms
              </p>
            ))}
            {!!recovery(id) && (
              <p>
                {r.mb ? 'Recovered after' : 'Offline for'} {recovery(id)} simulated seconds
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
                editFlow(id, 'mb', Number(new FormData(e.currentTarget).get('rate')));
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
              <button>Set traffic</button>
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
              else if (name)
                change(
                  { ...n, flows: [...flows, { name, a, b, mb, p: get('p') }] },
                  'Added ' + name,
                );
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
          (links.length < 2 ? (
            <p>Add at least two cables.</p>
          ) : (
            <>
              <p>
                Average unmet demand over 100 identical seeded double cuts for both methods. Each
                trial starts fully restored, with overload trips off.
              </p>
              <label>
                Random seed
                <input type="number" value={seed} onChange={(e) => setSeed(+e.target.value)} />
              </label>
              {compareRuns(n, seed).map((v, i) => (
                <div key={i}>
                  <h3>{i ? 'Shortest path · arrival order' : 'LifeLine · priority first'}</h3>
                  <p>{summary(v)}</p>
                  <p>
                    Current network ·{' '}
                    {summary(
                      route(n, !i).rows.reduce(
                        (a, x) => {
                          a[x.f.p] += x.f.mb - x.mb;
                          return a;
                        },
                        [0, 0, 0],
                      ),
                    )}
                  </p>
                </div>
              ))}
            </>
          ))}
      </dialog>
    </>
  );
}
