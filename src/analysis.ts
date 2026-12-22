import { route, clean, cut, cascade, type Net } from './network';
export type Row = ReturnType<typeof route>['rows'][number];
export function describe(n: Net, r: Row) {
  if (!r.ids.length) return 'No route';
  const nodes = [r.f.a];
  for (const i of r.ids) {
    const l = n.links[i];
    nodes.push(l.a === nodes.at(-1) ? l.b : l.a);
  }
  return nodes.map((i) => n.sites[i].name).join(' → ');
}
export const faults = [
  'Double cut',
  'Cable cut',
  'Router outage',
  'Service outage',
  'Bandwidth reduction',
  'Traffic surge',
  'Cut + surge',
  'Mixed',
];
export function trials(input: Net, seed: number, count: number, kind: string) {
  const n = clean(input);
  const pick = (length: number) =>
    Math.floor(((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * length);
  return Array.from({ length: count }, () => {
    const mode = kind === 'Mixed' ? faults[pick(faults.length - 1)] : kind;
    const i = pick(n.links.length),
      site = mode === 'Router outage' ? pick(n.sites.length) : 0,
      id = ['Service outage', 'Traffic surge', 'Cut + surge'].includes(mode)
        ? pick(n.flows.length)
        : 0;
    const l = n.links[i];
    const cable = n.sites[l.a].name + ' – ' + n.sites[l.b].name;
    switch (mode) {
      case 'Cable cut':
        return { n: cut(n, i), msg: 'Cut ' + cable };
      case 'Router outage':
        return {
          n: { ...n, sites: n.sites.map((v, j) => (j === site ? { ...v, down: true } : v)) },
          msg: 'Router down · ' + n.sites[site].name,
        };
      case 'Service outage':
        return {
          n: { ...n, flows: n.flows.map((v, j) => (j === id ? { ...v, down: true } : v)) },
          msg: 'Endpoint down · ' + n.flows[id].name,
        };
      case 'Bandwidth reduction':
        return {
          n: { ...n, links: n.links.map((v, j) => (j === i ? { ...v, pct: 25 } : v)) },
          msg: '25% capacity · ' + cable,
        };
      case 'Cut + surge':
      case 'Traffic surge':
        return {
          n: {
            ...(mode === 'Cut + surge' ? cut(n, i) : n),
            flows: n.flows.map((v, j) => (j === id ? { ...v, mb: v.mb * 3 } : v)),
          },
          msg:
            (mode === 'Cut + surge' ? 'Cut ' + cable + ' · ' : '') +
            '3× traffic · ' +
            n.flows[id].name,
        };
      default: {
        const j = (i + 1 + pick(n.links.length - 1)) % n.links.length,
          b = n.links[j];
        return {
          n: cut(n, i, j),
          msg: 'Cut ' + cable + ' and ' + n.sites[b.a].name + ' – ' + n.sites[b.b].name,
        };
      }
    }
  });
}
export function assess(before: Net, n: Net, priority = true, trips = false) {
  const steps = trips ? cascade(n, priority) : [];
  const final = steps.at(-1) ?? n;
  const initial = route(before, priority).rows;
  const result = route(final, priority);
  const decisions = result.rows.map((r) => {
    const old = initial.find((x) => x.id === r.id && x.f.name === r.f.name);
    const changed = !!old && String(old.ids) !== String(r.ids);
    const recovered = changed && r.success;
    const recovery = recovered ? 150 + steps.length * 1000 + 20 * r.ids.length + 2 * r.ms : null;
    const disrupted = !!old && old.success && !r.success;
    const broken = old?.ids
      .map((i) => final.links[i])
      .filter((l) => l && (!l.pct || final.sites[l.a].down || final.sites[l.b].down));
    const cause = broken?.length
      ? 'Unavailable links include ' +
        broken.map((l) => final.sites[l.a].name + ' – ' + final.sites[l.b].name).join(', ') +
        '. '
      : old && changed && old.ms && old.ms > r.max
        ? 'The previous path exceeds the delay limit. '
        : '';
    return { ...r, old, changed, recovery, disrupted, cause };
  });
  const lost = [0, 0, 0];
  for (const r of decisions) lost[r.f.p] += r.f.mb - r.mb;
  const critical = decisions.filter((r) => !r.f.p);
  const success = (a: Row[]) =>
    a.length ? (100 * a.filter((r) => r.success).length) / a.length : null;
  const mean = (values: number[]) =>
    values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const times = decisions.flatMap((r) => (r.recovery === null ? [] : [r.recovery]));
  const metrics = {
    'Flow success (%)': success(decisions),
    'Emergency success (%)': success(critical),
    'Mean delay (ms)': mean(decisions.filter((r) => r.mb).map((r) => r.ms)),
    'Recovery (ms)': mean(times),
    'Recovered flows': times.length,
    'Lost service targets': decisions.filter((r) => r.disrupted).length,
    'Offline services': decisions.filter((r) => !r.mb).length,
    'Dropped (Mbps)': lost.reduce((a, b) => a + b, 0),
    'Emergency loss (Mbps)': lost[0],
    'Essential loss (Mbps)': lost[1],
    'Normal loss (Mbps)': lost[2],
    'Overload trips': steps.length,
    'Resilience (%)': decisions.length
      ? (100 * decisions.reduce((a, r) => a + (r.success ? r.mb : 0) * [4, 2, 1][r.f.p], 0)) /
        decisions.reduce((a, r) => a + r.f.mb * [4, 2, 1][r.f.p], 0)
      : null,
  };
  return { metrics, decisions, steps, final };
}
export type Metric = keyof ReturnType<typeof assess>['metrics'];
export function benchmark(n: Net, seed: number, count: number, kind: string, trips: boolean) {
  const base = clean(n),
    cases = trials(n, seed, count, kind);
  const reports = cases.map((t) =>
    [true, false].map((mode) => assess(base, t.n, mode, trips).metrics),
  );
  const keys = Object.keys(reports[0][0]) as Metric[];
  const averages = keys.map((key) => ({
    key,
    values: [0, 1].map((i) => {
      const values = reports.map((pair) => pair[i][key]).filter((x): x is number => x !== null);
      return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    }),
  }));
  return { cases, reports, averages, keys };
}
