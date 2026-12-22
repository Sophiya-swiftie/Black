const names = ['A', 'B', 'C'];
const standard = [
  ['Local', 'B'],
  ['Local', 'C'],
  ['Emergency', 'C'],
  ['Emergency', 'B'],
  ['Essential', 'C'],
  ['Essential', 'B'],
  ['Essential', null],
  ...Array.from({ length: 5 }, () => ['Normal', null]),
];
// Reserve one slot at every hop before admitting a request. Shorter paths
// win, then the path with more free slots. The two local reads go first.
export function allocate(cap, down, cut, extra = 0, normalFirst = false) {
  const cuts = Array.isArray(cut) ? cut : cut ? ['AC'] : [];
  const plan = [...standard, ...Array.from({ length: extra }, () => ['Normal', null])];
  if (normalFirst) plan.splice(2, 0, ...plan.splice(7));

  const used = { A: 0, B: 0, C: 0 };
  const available = names.filter((n) => !down || n !== 'A');
  const jobs = plan.map(([tier, target]) => {
    const queue = tier === 'Local' ? [target] : down ? ['B', 'C'] : ['A'];
    const routes = [];
    while (queue.length) {
      const path = queue.shift();
      const last = path.at(-1);
      if (used[last] >= cap[last]) continue;
      if (!target || last === target) {
        routes.push(path);
        continue;
      }
      for (const n of available) {
        if (path.includes(n) || cuts.includes([last, n].sort().join(''))) continue;
        queue.push(path + n);
      }
    }
    const free = (path) => Math.min(...[...path].map((n) => cap[n] - used[n]));
    const route = routes.sort((a, b) => a.length - b.length || free(b) - free(a))[0] || '';
    for (const n of route) used[n]++;
    return { tier, target, route };
  });
  return { jobs, used };
}
