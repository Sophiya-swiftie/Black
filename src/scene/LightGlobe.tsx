import { useMemo, useRef, useState } from 'react';
import { EDGES, NODES } from '../data/topology';
import { useBlackout } from '../state/store';
import land from '../data/landDots.json';
import { latLonToVec3, arcCurve } from './geo';

const points = land.dots.map(([lon, lat]) => latLonToVec3(lat, lon));
const sites = new Map(NODES.map((n) => [n.id, latLonToVec3(n.lat, n.lon)]));
const routes = EDGES.map((e) => arcCurve(sites.get(e.from)!, sites.get(e.to)!).getPoints(40));

export default function LightGlobe({
  interact,
  trace,
}: {
  interact: () => void;
  trace?: string[];
}) {
  const focus = useBlackout((s) => s.focus);
  const snapshot = useBlackout((s) => s.snapshot);
  const layers = useBlackout((s) => s.layers);
  const select = useBlackout((s) => s.select);
  const [angle, rotate] = useState({ lat: 18, lon: 27, nonce: 0 });
  const drag = useRef<{ x: number; y: number; lon: number; lat: number; moved: boolean } | null>(
    null,
  );
  const { lon, lat } = focus && focus.nonce !== angle.nonce ? focus : angle;
  const { dots, paths, nodes } = useMemo(() => {
    const forward = latLonToVec3(lat, lon),
      east = latLonToVec3(0, lon + 90),
      north = forward.clone().cross(east);
    const project = (v: typeof forward) => ({
      x: +(400 + 305 * v.dot(east)).toFixed(1),
      y: +(370 - 305 * v.dot(north)).toFixed(1),
      visible: v.dot(forward) > 0,
    });
    const dots = points
      .map(project)
      .filter((p) => p.visible)
      .map((p) => 'M' + p.x + ' ' + p.y + 'h.1')
      .join('');
    const nodes = NODES.map((n) => ({ ...n, ...project(sites.get(n.id)!) })).filter(
      (n) => n.visible,
    );
    const paths = routes.map((line) =>
      line
        .map(project)
        .map((v, i, all) =>
          v.visible ? (i && all[i - 1].visible ? 'L' : 'M') + v.x + ' ' + v.y : '',
        )
        .join(''),
    );
    return { dots, nodes, paths };
  }, [lat, lon]);
  const stops = new Set(EDGES.filter((e) => trace?.includes(e.id)).flatMap((e) => [e.from, e.to]));
  const ordered = trace
    ? [...nodes].sort((a, b) => Number(stops.has(b.id)) - Number(stops.has(a.id)))
    : nodes;
  const named: typeof nodes = [];
  return (
    <svg
      className="light-earth"
      viewBox="0 0 800 740"
      aria-label="Interactive lightweight network globe"
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, y: e.clientY, lon, lat, moved: false };
      }}
      onPointerMove={(e) => {
        const p = drag.current;
        if (!p || !e.buttons) return;
        const dx = e.clientX - p.x,
          dy = e.clientY - p.y;
        if (Math.hypot(dx, dy) < 5 && !p.moved) return;
        if (!p.moved) {
          p.moved = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          interact();
        }
        const k = 160 / e.currentTarget.getBoundingClientRect().height;
        rotate({
          lon: p.lon - dx * k,
          lat: Math.max(-85, Math.min(85, p.lat + dy * k)),
          nonce: focus?.nonce ?? 0,
        });
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onPointerUp={() => {
        if (drag.current && !drag.current.moved) drag.current = null;
      }}
    >
      <defs>
        <radialGradient id="sea" cx=".37" cy=".32" r=".72">
          <stop stopColor="#1c5395" />
          <stop offset=".8" stopColor="#082449" />
          <stop offset="1" stopColor="#061126" />
        </radialGradient>
        <radialGradient id="air">
          <stop offset=".86" stopColor="#469fff" stopOpacity="0" />
          <stop offset=".92" stopColor="#389bff" stopOpacity=".55" />
          <stop offset="1" stopColor="#007cff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="400" cy="370" r="330" fill="url(#air)" />
      <circle cx="400" cy="370" r="305" fill="url(#sea)" stroke="#77beff" strokeWidth="3" />
      <path d={dots} stroke="#5b9ce3" strokeLinecap="round" strokeWidth="3" opacity=".75" />
      {EDGES.map((e, i) => {
        const rt = snapshot.edges[e.id];
        if (!paths[i] || !layers[e.kind]) return null;
        const color =
          rt.status === 'failed'
            ? '#ff526a'
            : rt.status !== 'healthy'
              ? '#ffb760'
              : rt.diverted
                ? '#40ffd2'
                : '#63e7ff';
        return (
          <g
            key={e.id}
            fill="none"
            onClick={() => {
              if (!drag.current?.moved) select({ kind: 'edge', id: e.id });
            }}
          >
            <path d={paths[i]} stroke="transparent" strokeWidth="13" />
            <path
              d={paths[i]}
              stroke={trace?.includes(e.id) ? '#fff482' : color}
              opacity={trace && !trace.includes(e.id) && rt.status !== 'failed' ? 0.24 : 1}
              strokeWidth={
                trace?.includes(e.id) ? 5 : rt.status === 'healthy' && !rt.diverted ? 1.6 : 4
              }
              strokeDasharray={rt.status === 'failed' ? '8 5' : undefined}
            />
          </g>
        );
      })}
      {ordered.map((n) => {
        const label =
          (stops.has(n.id) || (n.kind !== 'dns' && n.kind !== 'cloud')) &&
          named.every((v) => Math.abs(v.x - n.x) > 115 || Math.abs(v.y - n.y) > 56) &&
          named.length < 8;
        if (label) named.push(n);
        return (
          <g
            key={n.id}
            transform={`translate(${n.x} ${n.y})`}
            onClick={() => {
              if (!drag.current?.moved) select({ kind: 'node', id: n.id });
            }}
          >
            <circle r="12" fill="#ffffff22" />
            <circle r="5" fill={snapshot.nodes[n.id] === 'failed' ? '#ff4864' : 'white'} />
            {label && (
              <text
                y="27"
                fill="white"
                stroke="#061126"
                strokeWidth="5"
                paintOrder="stroke"
                textAnchor="middle"
                fontSize="16"
              >
                {n.label.split(' · ')[0].replace(/ (Landing|Exchange|Hub)$/, '')}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
