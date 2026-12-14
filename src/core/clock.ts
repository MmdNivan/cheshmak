// ─── ساعت سیستم به‌صورت قابل تزریق ( برای تست‌های قطعی ) ────────────────────────

export interface Clock {
  now(): number
}

export const systemClock: Clock = {
  now: () => Date.now(),
}

export function now(): number {
  return systemClock.now()
}
