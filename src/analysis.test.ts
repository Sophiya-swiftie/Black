import { expect, it } from 'vitest';
import { assess, benchmark, describe, faults, trials } from './analysis';
import { cable, cut, route, sample, type Net } from './network';
it('explains rerouting and identifies the sacrificed flow', () => {
  const n = cut(sample, 4);
  const result = assess(sample, n);
  const exam = result.decisions[0];
  expect(describe(n, exam)).toBe('Exam Hall → Block A → Health Centre → Library → Server Room');
  expect(exam.recovery).toBe(262);
  expect(result.decisions.find((r) => r.id === 1)).toMatchObject({
    mb: 5,
    success: true,
    reason: expect.stringContaining('Online exams'),
  });
  expect(result.metrics['Emergency success (%)']).toBe(100);
  expect(result.metrics['Dropped (Mbps)']).toBe(30);
});
it('selects a lower rate within the deadline and refuses unusable paths', () => {
  const n: Net = {
    sites: sample.sites.slice(0, 3),
    links: [cable(0, 1, 100, 90), cable(0, 2, 30, 8), cable(2, 1, 30, 8)],
    flows: [{ a: 0, b: 1, name: 'Call', mb: 45, min: 20, max: 25, p: 0 }],
  };
  expect(route(n).rows[0]).toMatchObject({ ids: [1, 2], mb: 30, success: true });
  n.flows[0].min = 40;
  expect(route(n).rows[0]).toMatchObject({
    mb: 0,
    success: false,
    reason: expect.stringContaining('90 ms'),
  });
  expect(route(n, false).rows[0].success).toBe(false);
  n.flows[0].max = 100;
  expect(route(n).rows[0].mb).toBe(45);
});
it('isolates a service failure from other services using the same router', () => {
  const n = structuredClone(sample);
  n.flows[3].down = true;
  expect(
    route(n)
      .rows.filter((r) => !r.success)
      .map((r) => r.id),
  ).toEqual([3]);
  expect(assess(n, sample).decisions[0].recovery).toBe(208);
});
it('matches both strategies to the same trials across all fault modes', () => {
  for (const fault of faults) {
    const result = benchmark(sample, 23, 10, fault, true);
    expect(result.cases).toEqual(trials(sample, 23, 10, fault));
    result.cases.forEach(({ n }, i) =>
      [true, false].forEach((mode, j) => {
        const row = assess(sample, n, mode, true);
        expect(result.reports[i][j]).toEqual(row.metrics);
        expect(row.metrics['Resilience (%)']).toBeLessThanOrEqual(100);
      }),
    );
  }
});
it('uses the same original seed 42 cut sequence', () => {
  const rows = benchmark(sample, 42, 100, 'Double cut', false).averages;
  const metric = rows.find((x) => x.key === 'Emergency loss (Mbps)')!;
  expect(metric.values[0]).toBeCloseTo(15.3);
  expect(metric.values[1]).toBeCloseTo(42.95);
});
