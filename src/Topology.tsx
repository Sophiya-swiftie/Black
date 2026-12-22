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
const point = { A: [240, 59], B: [86, 214], C: [394, 214] };
export function Topology({
  phase,
  cap,
  live,
  cuts,
  toggle,
  trace,
}: {
  phase?: Pick<Phase, 'down' | 'cut' | 'paths' | 'used'>;
  cap: Slots;
  live: boolean;
  cuts?: string[];
  toggle?: (edge: string) => void;
  trace?: string;
}) {
  const hit = phase?.down;
  return (
    <svg
      className="diagram"
      viewBox="0 0 480 279"
      role={toggle ? 'group' : 'img'}
      aria-label={
        toggle
          ? 'Click a link to cut or restore it'
          : hit
            ? 'A stopped, gateway connected to B and C'
            : phase?.cut
              ? 'A to C via B'
              : 'Direct A to B and C'
      }
    >
      {(['AB', 'AC', 'BC'] as const).map((edge) => {
        const [x, y] = point[edge[0] as Name],
          [u, v] = point[edge[1] as Name];
        const broken =
          (hit && edge.includes('A')) || (cuts ? cuts.includes(edge) : phase?.cut && edge === 'AC');
        const interactive = toggle && !hit;
        const has = (route: string) => route.includes(edge) || route.includes(edge[1] + edge[0]);
        const total = Object.entries(phase?.paths ?? {}).reduce(
          (s, [path, n]) => s + (has(path) ? n : 0),
          0,
        );
        const d = 'M' + x + ' ' + y + ' L' + u + ' ' + v;
        return (
          <g
            key={edge}
            className={interactive ? 'wire' : ''}
            role={interactive ? 'button' : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-label={
              interactive ? (broken ? 'Restore ' : 'Cut ') + edge[0] + '–' + edge[1] : undefined
            }
            onClick={() => interactive && toggle(edge)}
            onKeyDown={(e) => {
              if (interactive && ['Enter', ' '].includes(e.key)) {
                e.preventDefault();
                toggle(edge);
              }
            }}
          >
            <path d={d} stroke="transparent" strokeWidth="32" />
            <path
              d={d}
              stroke={
                broken ? '#ff8b8b' : trace && has(trace) ? '#ffde84' : total ? '#44dfda' : '#385676'
              }
              strokeDasharray={broken ? '6 6' : undefined}
              strokeWidth={3}
            />
            {!broken && total > 0 && live && (!trace || has(trace)) && (
              <circle r="5" fill="#fafba3">
                <animateMotion
                  path={
                    Object.keys(phase?.paths ?? {}).some((r) => r.includes(edge[1] + edge[0]))
                      ? 'M' + u + ' ' + v + ' L' + x + ' ' + y
                      : d
                  }
                  dur="1.4s"
                  repeatCount="indefinite"
                />
              </circle>
            )}
            <g transform={'translate(' + (x + u) / 2 + ' ' + (y + v) / 2 + ')'}>
              <rect x="-37" y="-13" width="74" height="26" rx="10" fill="#061426" />
              <text fill={broken ? '#ff9797' : '#c1d9f0'} y="5">
                {broken ? 'Cut' : total ? total + (cuts ? ' reads' : ' GETs') : 'Idle'}
              </text>
            </g>
          </g>
        );
      })}
      <text x="240" y="166" fill="#82e9df">
        {hit
          ? 'Direct to B + C'
          : cuts
            ? trace?.split('').join(' → ') || ''
            : phase?.cut
              ? 'A → B → C'
              : 'A → B / C'}
      </text>
      {names.map((n) => (
        <g key={n} transform={'translate(' + point[n].join(' ') + ')'}>
          <rect
            x="-56"
            y="-38"
            width="112"
            height="76"
            rx="20"
            stroke={n === 'A' && hit ? '#ff8888' : trace?.includes(n) ? '#ffde84' : '#648dfd'}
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
