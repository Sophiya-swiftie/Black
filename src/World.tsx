import { useState, useEffect } from 'react';
import {
  Activity,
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
const title = (name: string) =>
  name === 'SILENT ATLANTIC'
    ? 'Silent Atlantic'
    : name === 'dns'
      ? 'DNS'
      : name[0].toUpperCase() + name.slice(1).toLowerCase();
function focus(id: string) {
  const edge = edgeById(id);
  const a = nodeById(edge?.from ?? id);
  if (!a) return;
  const b = nodeById(edge?.to ?? id) ?? a;
  const delta = ((b.lon - a.lon + 540) % 360) - 180;
  useBlackout.getState().requestFocus(a.lon + delta / 2, (a.lat + b.lat) / 2);
}
export function World() {
  const s = useBlackout();
  const [tab, change] = useState('Scenarios'),
    [query, search] = useState(''),
    [share, toggle] = useState(false);
  const { metrics: m, events, edges, nodes } = s.snapshot;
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
    if (name === 'Settings')
      document.querySelector('.world nav')?.scrollIntoView({ block: 'nearest' });
  }
  return (
    <div className="world">
      <header>
        <a href="./" className="identity">
          <Activity />
          LifeLine Net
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
          <GlobeView />
          <div className="heading">
            <h1>Global network</h1>
            <p>
              {NODES.length} sites · {EDGES.length} routes · Synthetic data
            </p>
          </div>
          <div className="key">
            <span>Active</span>
            <span>Rerouted</span>
            <span>Strained</span>
            <span>Failed</span>
          </div>
        </div>
        <div className="transport">
          <button aria-label={s.playing ? 'Pause' : 'Play'} className="blue" onClick={play}>
            {s.playing ? <Pause /> : <Play />}
          </button>
          <button
            aria-label="Reset"
            onClick={() => {
              s.reset();
              go('Scenarios');
              s.requestFocus(26, 18);
              window.scrollTo(0, 0);
            }}
          >
            <RotateCcw />
          </button>
          <div>
            <b>
              {current
                ? title(current.title)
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
          <select aria-label="Speed" value={s.speed} onChange={(e) => s.setSpeed(+e.target.value)}>
            {[0.5, 1, 2, 4].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
        </div>
      </main>
      <aside>
        <section className="pulse">
          <h2>
            Network health{' '}
            <em className={m.failedRoutes || m.strainedRoutes ? 'alert' : ''}>
              {m.failedRoutes ? 'Disrupted' : m.strainedRoutes ? 'Strained' : 'Healthy'}
            </em>
          </h2>
          <div className="figures">
            <div>
              <strong>{fmtPct01(m.connectivity)}</strong>Demand served
            </div>
            <div>
              <strong>{m.failedRoutes}</strong>Failed routes
            </div>
            <div>
              <strong>{fmtPct01(m.reroutedShare)}</strong>Rerouted
            </div>
          </div>
        </section>
        <nav>
          {['Scenarios', 'Explore', 'Activity'].map((t) => (
            <button key={t} aria-label={t} aria-pressed={tab === t && !pick} onClick={() => go(t)}>
              {t}
              {t === 'Activity' && events.length ? ' · ' + events.length : ''}
            </button>
          ))}
        </nav>
        <section className="scroll" key={pick?.id || tab}>
          {pick && item ? (
            <div className="detail">
              <h2>
                {item.label}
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
                  {edge.latencyMs} ms delay · {fmtPct01(edges[edge.id].util)} utilized
                </p>
              )}
              <p>
                {item.demand} units of demand · {item.capacity} capacity
              </p>
              <div className="row">
                <button
                  className="blue"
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
              {edge && [edge.from, edge.to].some((i) => nodes[i] === 'failed') && (
                <p>Restore the failed endpoint to reopen this route.</p>
              )}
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
              <p>Choose a scenario to start a simulation.</p>
              {SCENARIOS.map((sc, i) => {
                const Icon = icons[i] ?? Globe2;
                return (
                  <button
                    className="entry"
                    key={sc.id}
                    aria-pressed={s.scenarioId === sc.id}
                    onClick={() => {
                      s.loadScenario(sc.id);
                      s.setPlaying(true);
                      const first = scenarioSteps(sc.id)[0];
                      if (first) focus(first.id);
                      if (matchMedia('(max-width:850px)').matches) window.scrollTo(0, 0);
                    }}
                  >
                    <i>
                      <Icon />
                    </i>
                    <div>
                      {title(sc.title)}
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
