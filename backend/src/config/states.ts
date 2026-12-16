export interface AquaState {
  code: string;
  name: string;
  offsetDelta: number;
}

export const AQUA_STATES: readonly AquaState[] = [
  { code: 'AP', name: 'Andhra Pradesh', offsetDelta: 0 },
  { code: 'KA', name: 'Karnataka', offsetDelta: 10 },
  { code: 'TG', name: 'Telangana', offsetDelta: -5 },
  { code: 'TN', name: 'Tamil Nadu', offsetDelta: 5 },
  { code: 'KL', name: 'Kerala', offsetDelta: 15 },
  { code: 'OD', name: 'Odisha', offsetDelta: -10 },
  { code: 'GJ', name: 'Gujarat', offsetDelta: 8 },
  { code: 'WB', name: 'West Bengal', offsetDelta: -8 },
] as const;

export function normalizeRegion(region?: string): string {
  const cleaned = region?.trim().toUpperCase();
  return cleaned || 'AP';
}
