// ─── لاگر وب ──────────────────────────────────────────────────────────────────

import type { LoggerPort } from '../../core/ports/logger'

export function createWebLogger(): LoggerPort {
  return {
    debug(message, context) {
      if (context !== undefined) console.debug(message, context)
      else console.debug(message)
    },
    warn(message, context) {
      if (context !== undefined) console.warn(message, context)
      else console.warn(message)
    },
    error(message, context) {
      if (context !== undefined) console.error(message, context)
      else console.error(message)
    },
  }
}
