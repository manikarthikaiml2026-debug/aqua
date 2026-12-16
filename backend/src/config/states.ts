export interface AquaState {
  code: string;
  name: string;
}

export const DEFAULT_STATE: AquaState = {
  code: 'KA',
  name: 'Karnataka',
};

export const AQUA_STATES: readonly AquaState[] = [DEFAULT_STATE] as const;

export function normalizeRegion(_region?: string): string {
  return DEFAULT_STATE.code;
}
