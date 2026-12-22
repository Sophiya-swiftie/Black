import { expect, it } from 'vitest';
import { sample, clean, route, loss, cut, check, cascade, compareRuns, capacity } from './network';
it('identifies the exam cut and protects all single failures', () => {
  const { risks, fix, pair } = check(sample);
  expect(risks[0]).toEqual({ i: 0, lost: [60, 0, 0] });
  expect(pair.lost[0]).toBe(60);
  expect(fix).toMatchObject({ a: 0, b: 3 });
  const fixed = { ...sample, links: [...sample.links, fix!] };
  fixed.links.forEach((_, i) => expect(loss(cut(fixed, i))).toEqual([0, 0, 0]));
});
it('honors delays, partial capacity and router failures', () => {
  const n = clean(sample);
  expect(route(n).rows[0].ms).toBe(9);
  n.links[0].pct = 25;
  expect(route(n).rows[0].mb).toBe(25);
  n.sites[6].down = true;
  expect(route(n).rows[0].mb).toBe(0);
  expect(loss(clean(n))).toEqual([0, 0, 0]);
});
it('keeps allocations feasible under every pair of cuts', () => {
  sample.links.forEach((_, i) =>
    sample.links.forEach((_, j) => {
      const n = cut(sample, i, j);
      route(n).used.forEach((v, k) => expect(v).toBeLessThanOrEqual(capacity(n.links[k])));
    }),
  );
});
it('makes repeatable sacrifices for emergency traffic', () => {
  const result = compareRuns(sample, 42);
  expect(result).toEqual(compareRuns(sample, 42));
  expect(result[0][0]).toBeLessThan(result[1][0]);
  expect(result[0][2]).toBeGreaterThan(result[1][2]);
});
it('shows a multi-step overload cascade and stops', () => {
  const n = structuredClone(sample);
  n.flows[0].mb *= 3;
  const steps = cascade(n);
  let prev = n;
  expect(
    steps.map((step) => {
      const i = step.links.findIndex((l, j) => !l.pct && prev.links[j].pct > 0);
      expect(route(prev).pressure[i]).toBeGreaterThan(capacity(prev.links[i]));
      prev = step;
      return i;
    }),
  ).toEqual([4, 3, 5, 6]);
  expect(cascade(prev)).toEqual([]);
});
