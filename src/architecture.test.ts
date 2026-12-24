import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = resolve(import.meta.dirname)

function walkTs(dir: string): string[] {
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
function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}

function importsOf(file: string): string[] {
  const text = stripComments(readFileSync(file, 'utf8'))
  const specs: string[] = []
  const re = /(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) specs.push(m[1])
  return specs
}

function resolvedImports(file: string): string[] {
  const dir = resolve(file, '..')
  return importsOf(file)
    .filter((s) => s.startsWith('.'))
    .map((s) => relative(SRC, resolve(dir, s)).replace(/\\/g, '/'))
}

/** مسیر واقعی یک import نسبی را با پسوند پیدا می‌کند ( '../x' → '../x.ts' یا '../x/index.ts' ) */
function resolveImport(file: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null
  const base = resolve(resolve(file, '..'), spec)
  const candidates = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]
  for (const c of candidates) {
    if (existsSync(c) && statSync(c).isFile()) return c
  }
  return null
}

/** همه‌ی فایل‌های src که از یک فایل، مستقیم یا غیرمستقیم، قابل دسترسی‌اند ( شامل خود فایل ) */
function reachableFrom(entry: string): Set<string> {
  const seen = new Set<string>()
  const stack = [entry]
  while (stack.length) {
    const file = stack.pop()!
    if (seen.has(file)) continue
    seen.add(file)
    for (const spec of importsOf(file)) {
      const target = resolveImport(file, spec)
      if (target && target.startsWith(SRC)) stack.push(target)
    }
  }
  return seen
}

describe('architecture boundaries', () => {
  it('core has zero imports from outer layers or browser globals', () => {
    for (const file of walkTs(join(SRC, 'core'))) {
      for (const imp of resolvedImports(file)) {
        expect(imp, `${relative(SRC, file)} imports ${imp}`).toMatch(/^core\//)
      }
      const code = stripComments(readFileSync(file, 'utf8'))
      expect(code, `${relative(SRC, file)} must not import react`).not.toMatch(/from\s+['"]react['"]/)
      expect(code, `${relative(SRC, file)} must not touch localStorage`).not.toMatch(/\blocalStorage\b/)
      expect(code, `${relative(SRC, file)} must not touch indexedDB`).not.toMatch(/\bindexedDB\b/)
      expect(code, `${relative(SRC, file)} must not touch window`).not.toMatch(/\bwindow\b/)
      expect(code, `${relative(SRC, file)} must not touch document`).not.toMatch(/\bdocument\b/)
    }
  })

  it('application never imports platform, infrastructure implementations, or react', () => {
    for (const file of walkTs(join(SRC, 'application'))) {
      for (const imp of resolvedImports(file)) {
        expect(imp, `${relative(SRC, file)} imports ${imp}`).not.toMatch(/^platform\//)
        expect(imp, `${relative(SRC, file)} imports ${imp}`).not.toMatch(/^infrastructure\/sync\/github\//)
        expect(imp, `${relative(SRC, file)} imports ${imp}`).not.toMatch(/^infrastructure\/storage\/stateRepository/)
        expect(imp, `${relative(SRC, file)} imports ${imp}`).not.toMatch(/^features\//)
      }
      const code = stripComments(readFileSync(file, 'utf8'))
      expect(code, `${relative(SRC, file)} must not import react`).not.toMatch(/from\s+['"]react['"]/)
    }
  })

  it('infrastructure never imports platform implementations or react', () => {
    for (const file of walkTs(join(SRC, 'infrastructure'))) {
      for (const imp of resolvedImports(file)) {
        expect(imp, `${relative(SRC, file)} imports ${imp}`).not.toMatch(/^platform\//)
        expect(imp, `${relative(SRC, file)} imports ${imp}`).not.toMatch(/^features\//)
        expect(imp, `${relative(SRC, file)} imports ${imp}`).not.toMatch(/^app\//)
      }
      const code = stripComments(readFileSync(file, 'utf8'))
      expect(code, `${relative(SRC, file)} must not import react`).not.toMatch(/from\s+['"]react['"]/)
    }
  })

  it('feature domain slices stay pure and isolated from other features and outer layers', () => {
    const dataFeatures = ['tasks', 'habits', 'events']
    for (const feature of dataFeatures) {
      for (const file of walkTs(join(SRC, 'features', feature, 'domain'))) {
        const ownPrefix = `features/${feature}/domain/`
        for (const imp of resolvedImports(file)) {
          const ok = imp.startsWith('core/') || imp.startsWith(ownPrefix)
          expect(ok, `${relative(SRC, file)} imports forbidden target ${imp}`).toBe(true)
        }
        const code = stripComments(readFileSync(file, 'utf8'))
        expect(code, `${relative(SRC, file)} must not import react`).not.toMatch(/from\s+['"]react['"]/)
      }
    }
  })

  it('cross-cutting features (today, calendar) only use public feature barrels, never internal domain files', () => {
    for (const view of ['today', 'calendar']) {
      for (const file of walkTs(join(SRC, 'features', view))) {
        for (const imp of resolvedImports(file)) {
          expect(imp, `${relative(SRC, file)} must use public API of other features`).not.toMatch(/^features\/(tasks|habits|events)\/domain\//)
        }
      }
    }
  })

  it('@capacitor/* packages may only be imported inside platform/', () => {
    for (const file of walkTs(SRC)) {
      const rel = relative(SRC, file).replace(/\\/g, '/')
      if (rel.startsWith('platform/')) continue
      for (const spec of importsOf(file)) {
        expect(spec, `${rel} must not import ${spec} outside platform/`).not.toMatch(/^@capacitor\//)
      }
    }
  })

  it('the web entry point never reaches @capacitor/* through the import graph', () => {
    const capacitorDir = join(SRC, 'platform', 'capacitor')
    // تا وقتی آداپتور بومی ساخته نشده، فقط قانون «هیچ import مستقیم بیرون platform/» برقرار است
    if (!existsSync(capacitorDir)) {
      for (const file of walkTs(SRC)) {
        for (const spec of importsOf(file)) {
          expect(spec, `${relative(SRC, file)} imports ${spec}`).not.toMatch(/^@capacitor\//)
        }
      }
      return
    }
    expect(walkTs(capacitorDir).length).toBeGreaterThan(0)

    // هر فایلی که از نقطه‌ی ورود وب reachable است نباید ( حتی غیرمستقیم ) به @capacitor/* برسد
    const reachable = reachableFrom(join(SRC, 'platform', 'index.ts'))
    const offenders = [...reachable].filter((f) => {
      const rel = relative(SRC, f).replace(/\\/g, '/')
      return !rel.startsWith('platform/capacitor/') && importsOf(f).some((spec) => spec.startsWith('@capacitor/'))
    })
    expect(offenders.map((f) => relative(SRC, f).replace(/\\/g, '/'))).toEqual([])
  })

  it('reachableFrom follows relative imports transitively, including index.ts barrels', () => {
    // با فایل‌های واقعی پروژه: main.tsx باید از طریق bootstrap به core/errors برسد
    const reached = reachableFrom(join(SRC, 'main.tsx'))
    const rels = [...reached].map((f) => relative(SRC, f).replace(/\\/g, '/'))
    expect(rels).toContain('app/bootstrap.ts')
    expect(rels).toContain('core/errors.ts')
    // و ایمپورت غیرنسبی ( مثل 'react' ) دنبال نمی‌شود
    expect(rels.some((r) => r.includes('node_modules'))).toBe(false)
  })
})
