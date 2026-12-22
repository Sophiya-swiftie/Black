import { buildAdjacency, shortestPath } from './core/graph';
import { Maximize2, Minimize2, ArrowLeftRight, LocateFixed } from 'lucide-react';
import { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Globe2,
  Share2,
  RotateCcw,
  Play,
  Pause,
  Search,
  ChevronRight,
  X,
  Route,
  MapPin,
  Cloud,
  Network,
  RadioTower,
  Waves,
  Unplug,
  Shuffle,
  ShieldCheck,
  Zap,
  Settings2,
  Scissors,
  Wrench,
} from 'lucide-react';
import { GlobeView } from './scene/Globe';
import { useBlackout } from './state/store';
import { EDGES, NODES, edgeById, nodeById } from './data/topology';
import { SCENARIOS, getScenario, scenarioSteps } from './data/scenarios';
import { REGION_LABEL } from './core/types';
import { ShareMenu } from './ui/ShareMenu';
import { fmtTime, fmtPct01 } from './ui/format';
import '@fontsource-variable/manrope';
import './world.css';

const icons = [Waves, Unplug, Network, Cloud, RadioTower, Route, Globe2, Zap, ShieldCheck, Shuffle];
const names: Record<string, string> = {
  'single-cable': 'Atlantic cable cut',
  'dual-cable': 'Two cables fail',
  gateway: 'London exchange outage',
  'cloud-region': 'Cloud outage in Europe',
  dns: 'DNS outage in Europe',
  'bgp-leak': 'Routing error',
  isolation: 'Sydney cable cuts',
  cascade: 'Chain reaction in Asia',
  recovery: 'Cable repair',
  chaos: 'Random failures',
};
function place(id: string) {
  return (
    nodeById(id)
      ?.label.split(' · ')[0]
      .replace(/ (Landing|Exchange|Hub)$/, '') ?? id
  );
}
function routeName(id: string) {
  const edge = edgeById(id);
  return edge ? place(edge.from) + ' – ' + place(edge.to) : place(id);
}
const title = (name: string) =>
  name === 'SILENT ATLANTIC'
    ? 'Silent Atlantic'
    : name === 'dns'
      ? 'DNS'
      : name[0].toUpperCase() + name.slice(1).toLowerCase();
function focus(id: string, destination?: string) {
  const edge = edgeById(id);
  const a = nodeById(edge?.from ?? id);
  if (!a) return;
  const b = nodeById(destination ?? edge?.to ?? id) ?? a;
  const delta = ((b.lon - a.lon + 540) % 360) - 180;
  useBlackout.getState().requestFocus(a.lon + delta / 2, (a.lat + b.lat) / 2);
}
export function World() {
  const s = useBlackout();
  const [tab, change] = useState('Scenarios'),
    [query, search] = useState(''),
    [share, toggle] = useState(false);
  const { metrics: m, edges, nodes, detours } = s.snapshot;
  const events = s.snapshot.events.filter((event) => event.t <= s.simT);
  const last = s.failures
    .filter((f) => f.at <= s.simT)
    .sort((a, b) => a.at - b.at)
    .at(-1);
  const idle = !s.failures.length;
  const busy = m.strainedRoutes + m.overloadedRoutes;
  const demo = s.scenarioId === 'single-cable';
  const cut = edges['e-tat-n1'].status === 'failed';
  function start(id: string) {
    go('Scenarios');
    s.notify(null);
    record([]);
    s.loadScenario(id);
    s.setPlaying(true);
    const first = scenarioSteps(id)[0];
    if (first) focus(first.id);
    if (matchMedia('(max-width:850px)').matches) window.scrollTo(0, 0);
  }
  const [from, source] = useState('newyork'),
    [to, target] = useState('dublin');
  const [cinema, expand] = useState(false);
  const [cuts, record] = useState<string[]>([]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, []);
  const eligible = EDGES.filter(
    (e) =>
      s.layers[e.kind] &&
      edges[e.id].status !== 'failed' &&
      [e.from, e.to].every(
        (id) => id === from || id === to || !['cloud', 'dns'].includes(nodeById(id)!.kind),
      ),
  );
  const path =
    tab === 'Routes' && from !== to ? shortestPath(buildAdjacency(eligible), from, to) : null;
  const lastCut = cuts.filter((id) => edges[id]?.status === 'failed').at(-1);
  const cities = NODES.slice()
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((n) => (
      <option key={n.id} value={n.id}>
        {n.label}
      </option>
    ));
  const current = getScenario(s.scenarioId);
  const pick = s.selection;
  useEffect(() => {
    if (pick && matchMedia('(max-width:850px)').matches)
      document.querySelector('.world nav')?.scrollIntoView();
  }, [pick]);
  const edge = pick?.kind === 'edge' ? edgeById(pick.id) : undefined;
  const node = pick?.kind === 'node' ? nodeById(pick.id) : undefined;
  const item = edge ?? node;
  const status = edge ? edges[edge.id].status : node ? nodes[node.id] : '';
  const offline = status === 'failed';
  const blocked = edge && [edge.from, edge.to].find((id) => nodes[id] === 'failed');
  const list = [...NODES, ...EDGES].filter((v) =>
    [v.label, v.kind, 'region' in v ? REGION_LABEL[v.region] : v.corridor]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function play() {
    if (s.simT >= s.horizon) s.setSimT(0);
    s.setPlaying(!s.playing);
  }
  function go(name: string) {
    s.select(null);
    change(name);
    if (name === 'Routes') focus(from, to);
    if (name === 'Settings')
      document.querySelector('.world nav')?.scrollIntoView({ block: 'nearest' });
  }
  return (
    <div className={cinema ? 'world cinema' : 'world'}>
      <header>
        <a href="./" className="identity">
          <img className="brandSymbol" alt="" src="./blankin.svg" />
          BLANKIN
        </a>
        <a href="./">
          <ArrowLeft />
          Campus
        </a>
        <button onClick={() => toggle(!share)}>
          <Share2 />
          Share
        </button>
        <button aria-label="Settings" onClick={() => go('Settings')}>
          <Settings2 />
        </button>
        {share && <ShareMenu onClose={() => toggle(false)} />}
      </header>
      <main id="bo-main">
        <div className="sky">
          {s.notice && (
            <button className="message" onClick={() => s.notify(null)}>
              {s.notice}
              <X />
            </button>
          )}
          <GlobeView trace={!pick ? path?.edgeIds : undefined} />
          <div className="flight">
            <button
              aria-label={cinema ? 'Exit focus mode' : 'Focus mode'}
              title="Focus mode"
              onClick={() => expand(!cinema)}
            >
              {cinema ? <Minimize2 /> : <Maximize2 />}
            </button>
            <button
              title="Recenter"
              aria-label="Recenter globe"
              onClick={() => s.requestFocus(26, 18)}
            >
              <LocateFixed />
            </button>
          </div>
          <div className="flyto">
            {['mumbai', 'london', 'newyork', 'tokyo', 'sydney'].map((id) => (
              <button
                key={id}
                onClick={() => {
                  focus(id);
                  if (!cinema) {
                    go('Explore');
                    s.select({ kind: 'node', id });
                  }
                }}
              >
                {place(id)}
              </button>
            ))}
          </div>
          <div className="heading">
            <h1>Global network</h1>
            <p>
              {NODES.length} sites · {EDGES.length} routes · Synthetic data
            </p>
          </div>
          <div className="key">
            <span>Normal</span>
            <span>Backup</span>
            <span>Busy</span>
            <span>Offline</span>
          </div>
        </div>
        {idle ? (
          <section className="transport intro">
            <div>
              <b>What if a cable breaks?</b>
              <small>Cut the New York–Dublin cable and watch traffic find another way.</small>
            </div>
            <button className="blue" onClick={() => start('single-cable')}>
              <Scissors />
              Cut cable
            </button>
          </section>
        ) : (
          <div className="transport">
            <button aria-label={s.playing ? 'Pause' : 'Play'} className="blue" onClick={play}>
              {s.playing ? <Pause /> : <Play />}
            </button>
            <button
              aria-label="Reset"
              onClick={() => {
                record([]);
                s.reset();
                go('Scenarios');
                s.requestFocus(26, 18);
                s.notify(null);
                window.scrollTo(0, 0);
              }}
            >
              <RotateCcw />
            </button>
            <div>
              <b>
                {current
                  ? names[current.id]
                  : s.failures.length
                    ? 'Manual test'
                    : 'Free exploration'}
              </b>
              <small>
                {fmtTime(s.simT)} / {fmtTime(s.horizon)}
              </small>
            </div>
            <input
              type="range"
              aria-label="Simulation time"
              value={s.simT}
              max={s.horizon}
              step=".1"
              onChange={(e) => {
                s.setPlaying(false);
                s.setSimT(+e.target.value);
              }}
            />
            <select
              aria-label="Speed"
              value={s.speed}
              onChange={(e) => s.setSpeed(+e.target.value)}
            >
              {[0.5, 1, 2, 4].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </div>
        )}
      </main>
      <aside>
        <section className="pulse">
          <h2>
            Network health{' '}
            <em className={m.failedRoutes || busy ? 'alert' : ''}>
              {m.unservedShare > 0
                ? 'Disrupted'
                : m.failedRoutes
                  ? 'On backup'
                  : busy
                    ? 'Busy'
                    : 'Healthy'}
            </em>
          </h2>
          <div className="figures">
            <div>
              <strong>{fmtPct01(m.connectivity)}</strong>Traffic delivered
            </div>
            <div>
              <strong>{m.failedRoutes}</strong>Routes offline
            </div>
            <div>
              <strong>{fmtPct01(m.reroutedShare)}</strong>On backups
            </div>
          </div>
          <div className="delivery">
            <div style={{ width: fmtPct01(m.connectivity - m.reroutedShare) }} />
            <div style={{ width: fmtPct01(m.reroutedShare) }} />
          </div>
          {idle ? (
            <p>Drag to rotate. Select a city or cable to test a failure.</p>
          ) : (
            <div className="explanation" aria-live="polite">
              <b>
                {last
                  ? routeName(last.id) +
                    (last.kind.startsWith('recover')
                      ? ' restored'
                      : last.kind === 'surge'
                        ? ' traffic surge'
                        : ' offline')
                  : 'Waiting for the first failure'}
              </b>
              <p>
                {m.unservedShare > 0
                  ? fmtPct01(m.unservedShare) + ' of traffic can’t reach its destination.'
                  : detours.length
                    ? 'All traffic still gets through on backup routes.'
                    : 'All traffic is reaching its destination.'}
                {busy > 0
                  ? ' ' + busy + (busy === 1 ? ' route is' : ' routes are') + ' at least 80% full.'
                  : ''}
              </p>
              {demo && cut && s.failures.length === 1 && (
                <button
                  className="repair"
                  onClick={() => {
                    if (s.simT < 2) s.setSimT(2);
                    s.recover('edge', 'e-tat-n1');
                  }}
                >
                  <Wrench />
                  Repair cable
                </button>
              )}
              {demo && !cut && m.failedRoutes === 0 && (
                <p>Traffic is back on the direct {edgeById('e-tat-n1')!.latencyMs} ms route.</p>
              )}
            </div>
          )}
        </section>
        <nav>
          {['Scenarios', 'Explore', 'Routes', 'Activity'].map((t) => (
            <button key={t} aria-label={t} aria-pressed={tab === t && !pick} onClick={() => go(t)}>
              {t}
              {t === 'Activity' && events.length ? ' · ' + events.length : ''}
            </button>
          ))}
        </nav>
        <section className="scroll" key={pick?.id || tab}>
          {detours.some((p) => !edge || edge.id === p.source) &&
            ((tab === 'Activity' && !pick) ||
              (tab === 'Scenarios' && !pick) ||
              (edge && offline)) && (
              <div className="backups">
                <h3>Where traffic went</h3>
                {detours
                  .filter((p) => !edge || edge.id === p.source)
                  .slice(0, tab === 'Activity' ? detours.length : 3)
                  .map((p, i) => (
                    <div className="path" key={i}>
                      <div>
                        {p.via.map(place).join(' → ')}
                        <small>
                          {Math.round((100 * p.amount) / edgeById(p.source)!.demand)}% of the
                          original route’s traffic
                        </small>
                      </div>
                      <b>
                        {p.latencyMs} ms
                        <small>
                          {p.latencyMs >= edgeById(p.source)!.latencyMs ? '+' : ''}
                          {p.latencyMs - edgeById(p.source)!.latencyMs} ms
                        </small>
                      </b>
                    </div>
                  ))}
                {tab !== 'Activity' && detours.length > 3 && (
                  <button onClick={() => go('Activity')}>All backup paths</button>
                )}
              </div>
            )}
          {pick && item ? (
            <div className="detail">
              <h2>
                {routeName(item.id)}
                <button aria-label="Close" onClick={() => s.select(null)}>
                  <X />
                </button>
              </h2>
              <p>
                {title(item.kind)} · {title(status)}
              </p>
              <p>{edge ? edge.corridor : node && REGION_LABEL[node.region]}</p>
              {edge && (
                <p>
                  {edge.latencyMs} ms normal delay · {fmtPct01(edges[edge.id].util)} capacity used
                </p>
              )}
              <p>
                Normal load is {item.demand} of {item.capacity} simulated traffic units.
              </p>
              <div className="row">
                <button
                  className="blue"
                  disabled={!!blocked}
                  onClick={() =>
                    offline ? s.recover(pick.kind, pick.id) : s.takeOffline(pick.kind, pick.id)
                  }
                >
                  {offline ? 'Restore' : 'Take offline'}
                </button>
                {edge && !offline && (
                  <button onClick={() => s.surge(edge.id, edge.capacity)}>
                    Surge +{edge.capacity}
                  </button>
                )}
              </div>
              {blocked && <p>Restore {place(blocked)} first to reopen this route.</p>}
              <h3>{node ? 'Connected routes' : 'Endpoints'}</h3>
              {(node
                ? EDGES.filter((e) => e.from === node.id || e.to === node.id)
                : NODES.filter((n) => n.id === edge?.from || n.id === edge?.to)
              ).map((v) => (
                <button
                  className="entry"
                  key={v.id}
                  onClick={() => {
                    s.select({ kind: node ? 'edge' : 'node', id: v.id });
                    focus(v.id);
                  }}
                >
                  {v.label}
                  <ChevronRight />
                </button>
              ))}
            </div>
          ) : tab === 'Routes' ? (
            <div className="detail planner">
              <h2>Find a route</h2>
              <p>
                Trace the fastest visible working links. Delays are estimates before congestion.
              </p>
              <label>
                From
                <select
                  aria-label="Origin city"
                  value={from}
                  onChange={(e) => {
                    source(e.target.value);
                    focus(e.target.value, to);
                  }}
                >
                  {cities}
                </select>
              </label>
              <button
                aria-label="Swap cities"
                onClick={() => {
                  source(to);
                  target(from);
                  focus(to, from);
                }}
              >
                <ArrowLeftRight />
                Swap cities
              </button>
              <label>
                To
                <select
                  aria-label="Destination city"
                  value={to}
                  onChange={(e) => {
                    target(e.target.value);
                    focus(from, e.target.value);
                  }}
                >
                  {cities}
                </select>
              </label>
              {path ? (
                <>
                  <h3 aria-live="polite">
                    {path.cost} ms · {path.edgeIds.length}{' '}
                    {path.edgeIds.length === 1 ? 'link' : 'links'}
                  </h3>
                  <p>{path.nodes.map(place).join(' → ')}</p>
                  {path.edgeIds.map((id, i) => (
                    <div className="hopRow" key={id}>
                      <button onClick={() => focus(id)}>
                        <MapPin />
                        {place(path.nodes[i])} → {place(path.nodes[i + 1])}
                        <small>{edgeById(id)?.latencyMs} ms</small>
                      </button>
                      <button
                        aria-label={'Cut ' + routeName(id)}
                        title="Cut this link"
                        onClick={() => {
                          focus(id);
                          record([...cuts, id]);
                          s.takeOffline('edge', id);
                        }}
                      >
                        <Scissors />
                      </button>
                    </div>
                  ))}
                  <p>Select a segment to center the globe. Cut it to test the next fastest path.</p>
                </>
              ) : (
                <p>
                  {from === to
                    ? 'Choose two different sites.'
                    : 'No route through the active layers. Check the endpoints or restore a connection.'}
                </p>
              )}
              {lastCut && (
                <button
                  className="repair"
                  onClick={() => {
                    s.recover('edge', lastCut);
                    record(cuts.filter((x) => x !== lastCut));
                  }}
                >
                  <Wrench />
                  Restore {routeName(lastCut)}
                </button>
              )}
            </div>
          ) : tab === 'Settings' ? (
            <div className="detail">
              <h2>Display settings</h2>
              <label>
                Globe layer
                <select value={s.view} onChange={(e) => s.setView(e.target.value as typeof s.view)}>
                  <option value="network">Network</option>
                  <option value="orbit">Orbit</option>
                  <option value="hybrid">Both</option>
                </select>
              </label>
              <label>
                Reduce motion
                <input
                  type="checkbox"
                  checked={s.reducedMotion}
                  onChange={() => s.setReducedMotion(!s.reducedMotion)}
                />
              </label>
              {(Object.keys(s.layers) as (keyof typeof s.layers)[]).map((k) => (
                <label key={k}>
                  {title(k)} routes
                  <input type="checkbox" checked={s.layers[k]} onChange={() => s.toggleLayer(k)} />
                </label>
              ))}
              <a href={new URLSearchParams(location.search).has('lite') ? '?globe' : '?globe&lite'}>
                {new URLSearchParams(location.search).has('lite')
                  ? 'Open 3D globe'
                  : 'Open lightweight globe'}
              </a>
              <a href="?globe&advanced">
                Advanced console <ArrowUpRight />
              </a>
              <p>Open a separate simulation with detailed satellite and routing diagnostics.</p>
            </div>
          ) : tab === 'Explore' ? (
            <>
              <label className="search">
                <Search />
                <input
                  placeholder="Search sites, regions or routes"
                  aria-label="Search network"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              {!list.length && <p>No matches. Try a city or region.</p>}
              {list.map((v) => {
                const site = 'region' in v,
                  Icon = site ? MapPin : Route;
                return (
                  <button
                    className="entry"
                    key={v.id}
                    onClick={() => {
                      s.select({ kind: site ? 'node' : 'edge', id: v.id });
                      focus(v.id);
                    }}
                  >
                    <Icon />
                    <div>
                      {v.label}
                      <small>
                        {site ? REGION_LABEL[v.region] : v.latencyMs + ' ms'} ·{' '}
                        {site ? nodes[v.id] : edges[v.id].status}
                      </small>
                    </div>
                    <ChevronRight />
                  </button>
                );
              })}
            </>
          ) : tab === 'Activity' ? (
            <div className="detail">
              <h2>Regional impact</h2>
              {m.regionImpact.map((v) => (
                <label key={v.region}>
                  {REGION_LABEL[v.region]}
                  <span>{fmtPct01(v.impact)} affected</span>
                </label>
              ))}
              <h3>Events</h3>
              {!events.length && (
                <p>Start a scenario or take a route offline to see changes here.</p>
              )}
              {events
                .slice()
                .reverse()
                .map((v, i) => (
                  <p key={i}>
                    <b>{fmtTime(v.t)}</b> {v.message}
                  </p>
                ))}
            </div>
          ) : (
            <>
              <p>{idle ? 'Choose a failure to simulate.' : 'Start another simulation'}</p>
              {SCENARIOS.map((sc, i) => {
                const Icon = icons[i] ?? Globe2;
                return (
                  <button
                    className="entry"
                    key={sc.id}
                    aria-pressed={s.scenarioId === sc.id}
                    onClick={() => start(sc.id)}
                  >
                    <i>
                      <Icon />
                    </i>
                    <div>
                      {names[sc.id]}
                      <small>{sc.premise}</small>
                    </div>
                    <Play />
                  </button>
                );
              })}
            </>
          )}
        </section>
      </aside>
    </div>
  );
}
