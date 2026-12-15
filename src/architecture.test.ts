import { readdirSync, readFileSync, statSync } from 'node:fs'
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
})
