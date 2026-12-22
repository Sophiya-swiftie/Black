import { expect, it } from 'vitest';
import { benchmark } from './analysis';
import { sample, route, check, cut } from './network';

it('reproduces the service trade and the independent backup experiment', () => {
  const n = cut(sample, 4);
  for (const priority of [false, true]) {
    const { rows } = route(n, priority);
    expect(rows.reduce((v, r) => v + r.mb, 0)).toBe(195);
    expect(rows.find((r) => r.f.name === 'Emergency desk')).toMatchObject({
      mb: priority ? 35 : 5,
      success: priority,
      min: 14,
    });
    expect(rows.find((r) => r.f.name === 'Library access')).toMatchObject({
      mb: priority ? 5 : 35,
      success: true,
      min: 4,
    });
  }
  const { risks, fix } = check(sample);
  expect(risks[0].i).toBe(0);
  expect(fix).toMatchObject({ a: 0, b: 3 });
  for (const priority of [false, true]) {
    for (const added of [false, true]) {
      const net = added ? { ...sample, links: [...sample.links, fix!] } : sample;
      const exams = route(cut(net, 0), priority).rows.find((r) => r.f.name === 'Online exams');
      expect(exams).toMatchObject({ mb: added ? 60 : 0, ms: added ? 6 : 0 });
    }
  }
});
it('reproduces the paired trial results cited in the talk', () => {
  const { averages } = benchmark(sample, 42, 100, 'Mixed', false);
  expect(averages.find((a) => a.key === 'Emergency success (%)')?.values).toEqual([83.5, 77.5]);
  expect(averages.find((a) => a.key === 'Normal loss (Mbps)')?.values).toEqual([29.85, 21]);
});
