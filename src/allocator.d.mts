type Slots = Record<'A' | 'B' | 'C', number>;
export function allocate(
  cap: Slots,
  down: boolean,
  cut: boolean | string[],
  extra?: number,
  normalFirst?: boolean,
): {
  used: Slots;
  jobs: { tier: string; target: string | null; route: string }[];
};
