// ─── قرارداد ثبت لاگ و خطاها ──────────────────────────────────────────────────

export interface LoggerPort {
  debug(message: string, context?: unknown): void
  warn(message: string, context?: unknown): void
  error(message: string, context?: unknown): void
}
