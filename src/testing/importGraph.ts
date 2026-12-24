// ─── ابزار تحلیل گراف import برای تست‌های معماری و جداسازی پلتفرم ───────────────
// فقط برای تست‌ها استفاده می‌شود و در باندل نهایی راه ندارد.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

export const SRC = resolve(import.meta.dirname, '..')

/** نقشه‌ی aliasهای تعریف‌شده در tsconfig/vite به مسیر فایل‌های سورس */
const SOURCE_ALIASES: Record<string, string> = {
  '#platform-adapter': 'platform/adapters.web.ts',
}

export function walkTs(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...walkTs(full))
    else if ((entry.endsWith('.ts') || entry.endsWith('.tsx')) && !entry.endsWith('.test.ts') && !entry.endsWith('.test.tsx')) {
      out.push(full)
    }
  }
  return out
}

/** کامنت‌ها را حذف می‌کند تا فقط کد واقعی بررسی شود */
export function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}

/** متن خام فایل بدون کامنت‌ها ( برای بررسی کد واقعی و قوانین معماری ) */
export function readSource(file: string): string {
  return stripComments(readFileSync(file, 'utf8'))
}

export function importsOf(file: string): string[] {
  const text = readSource(file)
  const specs: string[] = []
  const re = /(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) specs.push(m[1])
  return specs
}

export function resolvedImports(file: string): string[] {
  const dir = resolve(file, '..')
  return importsOf(file)
    .filter((s) => s.startsWith('.'))
    .map((s) => relative(SRC, resolve(dir, s)).replace(/\\/g, '/'))
}

/** مسیر واقعی یک import نسبی یا alias داخلی را با پسوند پیدا می‌کند */
export function resolveImport(file: string, spec: string): string | null {
  const aliased = SOURCE_ALIASES[spec]
  if (aliased) return join(SRC, aliased)
  if (!spec.startsWith('.')) return null
  const base = resolve(resolve(file, '..'), spec)
  const candidates = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]
  for (const c of candidates) {
    if (existsSync(c) && statSync(c).isFile()) return c
  }
  return null
}

/**
 * همه‌ی فایل‌های src که از یک نقطه‌ی ورود قابل دسترسی‌اند ( شامل خود فایل ).
 * اگر aliasMap بدهی، می‌توانی گراف بیلد Capacitor را هم دنبال کنی.
 */
export function reachableFrom(entry: string, aliasMap: Record<string, string> = SOURCE_ALIASES): Set<string> {
  const seen = new Set<string>()
  const stack = [entry]
  while (stack.length) {
    const file = stack.pop()!
    if (seen.has(file)) continue
    seen.add(file)
    for (const spec of importsOf(file)) {
      const target = aliasMap[spec] ? join(SRC, aliasMap[spec]) : resolveImport(file, spec)
      if (target && target.startsWith(SRC)) stack.push(target)
    }
  }
  return seen
}
