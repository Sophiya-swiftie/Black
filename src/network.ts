export type Site = { name: string; x: number; y: number; down?: boolean };
export type Cable = { a: number; b: number; mb: number; ms: number; pct: number };
export type Flow = {
  name: string;
  a: number;
  b: number;
  mb: number;
  p: number;
  min?: number;
  max?: number;
  down?: boolean;
};
export const limits = (f: Flow) => ({
  min: f.min ?? Math.ceil(f.mb * [0.4, 0.3, 0.1][f.p]),
  max: f.max ?? [25, 60, 150][f.p],
});
export type Net = { sites: Site[]; links: Cable[]; flows: Flow[] };
export const levels = ['Emergency', 'Essential', 'Normal'];
export const cable = (a: number, b: number, mb = 100, ms = 4): Cable => ({
  a,
  b,
  mb,
  ms,
  pct: 100,
});
export const sample: Net = {
  sites: [
    'Exam Hall',
    'Health Centre',
    'Library',
    'Server Room',
    'Administration',
    'Residence',
    'Block A',
  ].map((name, i) => ({
    name,
    x: [105, 270, 610, 775, 610, 270, 440][i],
    y: [278, 90, 90, 278, 464, 464, 278][i],
  })),
  links: [
    cable(0, 6),
    cable(1, 6),
    cable(1, 2),
    cable(2, 3),
    cable(6, 3, 150, 5),
    cable(6, 5),
    cable(5, 4),
    cable(4, 3),
  ],
  flows: [
    { name: 'Guest Wi-Fi', a: 5, b: 3, p: 2, mb: 70 },
    { name: 'Library access', a: 2, b: 3, p: 2, mb: 35 },
    { name: 'Student records', a: 4, b: 3, p: 1, mb: 25 },
    { name: 'Online exams', a: 0, b: 3, p: 0, mb: 60 },
    { name: 'Emergency desk', a: 1, b: 3, p: 0, mb: 35 },
  ],
};
export const capacity = (l: Cable) => (l.mb * l.pct) / 100;
// Dijkstra with a residual bandwidth threshold. A zero threshold allows partial service.
export function route(n: Net, priority = true) {
  const used = n.links.map(() => 0),
    pressure = [...used];
  function path(f: Flow, min: number, empty = false) {
    const d = n.sites.map(() => Infinity),
      prev: number[] = [],
      seen = new Set<number>();
    if (n.sites[f.a].down) return [];
    d[f.a] = 0;
    while (true) {
      let u = -1;
      for (let i = 0; i < d.length; i++) if (!seen.has(i) && d[i] < (d[u] ?? Infinity)) u = i;
      if (u < 0) return [];
      if (u === f.b) break;
      seen.add(u);
      n.links.forEach((l, i) => {
        const v = l.a === u ? l.b : l.b === u ? l.a : -1;
        const room = capacity(l) - (empty ? 0 : used[i]);
        if (v < 0 || n.sites[v].down || room <= 0 || room < min) return;
        if (d[u] + l.ms < d[v]) {
          prev[v] = i;
          d[v] = d[u] + l.ms;
        }
      });
    }
    const ids: number[] = [];
    for (let v = f.b; v !== f.a;) {
      const i = prev[v];
      ids.unshift(i);
      const l = n.links[i];
      v = l.a === v ? l.b : l.a;
    }
    return ids;
  }
  const delay = (ids: number[]) => ids.reduce((t, i) => t + n.links[i].ms, 0);
  const owners = n.links.map(() => [] as string[]);
  const rows = n.flows
    .map((f, id) => ({ f, id }))
    .sort((a, b) => (priority ? a.f.p - b.f.p : 0))
    .map(({ f, id }) => {
      const { min, max } = limits(f);
      const direct = path(f, 0, true);
      const first = path(f, priority ? f.mb : 0);
      let ids = first;
      if (priority && (!first.length || delay(first) > max)) {
        // The best feasible rate must be a residual capacity or the requested rate.
        const rates = [
          ...new Set(
            n.links.map((l, i) => capacity(l) - used[i]).filter((x) => x >= min && x < f.mb),
          ),
        ].sort((a, b) => b - a);
        ids = [];
        for (const rate of rates) {
          const candidate = path(f, rate);
          if (candidate.length && delay(candidate) <= max) {
            ids = candidate;
            break;
          }
        }
      }
      if (f.down) ids = [];
      const mb = ids.length ? Math.min(f.mb, ...ids.map((i) => capacity(n.links[i]) - used[i])) : 0;
      const ms = delay(ids);
      const success = mb >= min && ms <= max;
      const short = path(f, min);
      const binding = ids.length && mb < f.mb ? ids : direct;
      const tight = binding
        .slice()
        .sort((a, b) => capacity(n.links[a]) - used[a] - (capacity(n.links[b]) - used[b]))[0];
      const link = n.links[tight];
      const constraint = link
        ? `${n.sites[link.a].name} – ${n.sites[link.b].name} has ${+(capacity(link) - used[tight]).toFixed(2)} Mbps free${owners[tight].length ? ' after ' + owners[tight].join(', ') : ''}.`
        : '';
      const reason = f.down
        ? 'The service endpoint is offline.'
        : n.sites[f.a].down || n.sites[f.b].down
          ? 'An endpoint router is offline.'
          : !direct.length
            ? 'No working cable path connects the endpoints.'
            : !ids.length && short.length
              ? `The fastest path with ${min} Mbps needs ${delay(short)} ms, above the ${max} ms limit. ${constraint}`
              : !ids.length
                ? `No path has the minimum ${min} Mbps. ${constraint}`
                : !success
                  ? 'This shortest path misses the service requirements.'
                  : mb < f.mb
                    ? `Reduced by ${+(f.mb - mb).toFixed(2)} Mbps to fit the available capacity within ${max} ms. ${constraint}`
                    : String(ids) !== String(direct)
                      ? `The faster path lacks capacity. ${constraint} This route meets both targets.`
                      : 'Fastest available path with the requested bandwidth.';
      for (const i of ids) {
        used[i] += mb;
        pressure[i] += f.mb;
        owners[i].push(f.name + ' (' + levels[f.p] + ', ' + Number(mb.toFixed(2)) + ' Mbps)');
      }
      return { f, id, ids, mb, ms, success, reason, min, max };
    });
  return { rows, used, pressure };
}
export function clean(n: Net): Net {
  return {
    ...n,
    flows: n.flows.map((f) => ({ ...f, down: false })),
    sites: n.sites.map((s) => ({ ...s, down: false })),
    links: n.links.map((l) => ({ ...l, pct: 100 })),
  };
}
export function cut(n: Net, ...ids: number[]): Net {
  return { ...n, links: n.links.map((l, i) => (ids.includes(i) ? { ...l, pct: 0 } : l)) };
}
export function loss(n: Net, priority = true) {
  const lost = [0, 0, 0];
  for (const { f, mb } of route(n, priority).rows) lost[f.p] += f.mb - mb;
  return lost;
}
const compare = (a: number[], b: number[]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
export function check(input: Net) {
  const n = clean(input);
  const singles = (net: Net) =>
    net.links
      .map((_, i) => ({ i, lost: loss(cut(net, i)) }))
      .sort((a, b) => compare(b.lost, a.lost));
  const risks = singles(n);
  let pair = { ids: [] as number[], lost: [0, 0, 0] };
  n.links.forEach((_, i) => {
    for (let j = 0; j < i; j++) {
      const lost = loss(cut(n, i, j));
      if (!pair.ids.length || compare(lost, pair.lost) > 0) pair = { ids: [j, i], lost };
    }
  });
  const totals = (net: Net) =>
    singles(net).reduce((acc, r) => acc.map((x, k) => x + r.lost[k]), [0, 0, 0]);
  let best = totals(n),
    fix: Cable | undefined;
  n.sites.forEach((_, a) => {
    for (let b = a + 1; b < n.sites.length; b++) {
      if (n.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) continue;
      const l = cable(a, b, 100, 6);
      const next = { ...n, links: [...n.links, l] };
      const score = totals(next);
      if (compare(score, best) < 0 && compare(loss(next), loss(n)) <= 0) {
        best = score;
        fix = l;
      }
    }
  });
  return { risks, pair, fix, best };
}
export function compareRuns(input: Net, seed: number, count = 100) {
  const n = clean(input);
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const trials = Array.from({ length: count }, () => {
    const i = Math.floor(rand() * n.links.length);
    return cut(n, i, (i + 1 + Math.floor(rand() * (n.links.length - 1))) % n.links.length);
  });
  return [true, false].map((mode) =>
    trials.reduce((sum, t) => loss(t, mode).map((v, i) => sum[i] + v / count), [0, 0, 0]),
  );
}
export function cascade(n: Net, priority = true) {
  const steps: Net[] = [];
  while (true) {
    const { pressure } = route(n, priority);
    const i = pressure.findIndex((p, j) => p > capacity(n.links[j]));
    if (i < 0) return steps;
    n = cut(n, i);
    steps.push(n);
  }
}
