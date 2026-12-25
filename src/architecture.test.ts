import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SRC, importsOf, reachableFrom, readSource, resolvedImports, walkTs } from './testing/importGraph'

describe('architecture boundaries', () => {
  it('core has zero imports from outer layers or browser globals', () => {
    for (const file of walkTs(join(SRC, 'core'))) {
      for (const imp of resolvedImports(file)) {
        expect(imp, `${relative(SRC, file)} imports ${imp}`).toMatch(/^core\//)
      }
      const code = readSource(file)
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
      const code = readSource(file)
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
      const code = readSource(file)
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
        const code = readSource(file)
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

  it('@capacitor/* packages may only be imported inside platform/capacitor/', () => {
    // کد وب ( حتی داخل platform/web/ ) هرگز نباید وابستگی بومی داشته باشد
    for (const file of walkTs(SRC)) {
      const rel = relative(SRC, file).replace(/\\/g, '/')
      if (rel.startsWith('platform/capacitor/')) continue
      for (const spec of importsOf(file)) {
        expect(spec, `${rel} must not import ${spec} outside platform/capacitor/`).not.toMatch(/^@capacitor\//)
      }
    }
  })

  it('the web entry point never reaches @capacitor/* or the Capacitor adapter through the import graph', () => {
    // نقطه‌ی ورود وب: platform/index.ts که با alias به آداپتور وب وصل است
    const reachable = [...reachableFrom(join(SRC, 'platform', 'index.ts'))].map((f) => relative(SRC, f).replace(/\\/g, '/'))

    // اثبات اینکه گراف واقعاً دنبال شده و به آداپتور وب رسیده است ( وگرنه این تست چیزی را ثابت نمی‌کند )
    expect(reachable).toContain('platform/adapters.web.ts')
    expect(reachable).toContain('platform/web/storage.web.ts')

    // هیچ فایل reachable نباید @capacitor/* را import کند یا به آداپتور/پوشه‌ی Capacitor برسد
    const offenders = reachable.filter((r) => r.startsWith('platform/capacitor/') || r === 'platform/adapters.capacitor.ts')
    expect(offenders).toEqual([])
    const capacitorImports = reachable.filter((r) => importsOf(join(SRC, r)).some((spec) => spec.startsWith('@capacitor/')))
    expect(capacitorImports).toEqual([])
  })

  it('the Capacitor build reaches the Capacitor adapter but never the web adapter', () => {
    // گراف بیلد Capacitor: همان alias با مقدار متفاوت
    const reachable = [...reachableFrom(join(SRC, 'platform', 'index.ts'), { '#platform-adapter': 'platform/adapters.capacitor.ts' })]
      .map((f) => relative(SRC, f).replace(/\\/g, '/'))
    expect(reachable).toContain('platform/adapters.capacitor.ts')
    // فعلاً آداپتور Capacitor برای پورت‌های وب از ماژول‌های web/ استفاده می‌کند؛ این اشتراک مجاز است
    expect(reachable.some((r) => r === 'platform/adapters.web.ts')).toBe(false)
  })

  it('the Capacitor build never reaches the browser Notification API ( until native notifications exist )', () => {
    // WebView اندروید رفتار یکسانی با Chrome ندارد ( روی بعضی دستگاه‌ها Notification تعریف
    // نمی‌شود و روی بعضی تعریف می‌شود ولی اعلانی نشان نمی‌دهد ). تا اعلان بومی بیاید، هیچ
    // فایل reachable نباید به آن دست بزند؛ در فاز ۲ این تست عوض می‌شود.
    const reachable = [...reachableFrom(join(SRC, 'platform', 'index.ts'), { '#platform-adapter': 'platform/adapters.capacitor.ts' })]

    expect(reachable).toContain(join(SRC, 'platform', 'capacitor', 'notifications.capacitor.ts'))
    expect(reachable).not.toContain(join(SRC, 'platform', 'web', 'notifications.web.ts'))

    // و خود آداپتورِ «پشتیبانی نمی‌شود» هم واقعاً سراغ Notification جهانی نمی‌رود
    const offenders = reachable
      .map((f) => relative(SRC, f).replace(/\\/g, '/'))
      .filter((r) => r.startsWith('platform/') && /\bnew Notification\b|\bNotification\.(permission|requestPermission)\b/.test(readSource(join(SRC, r))))
    expect(offenders).toEqual([])
  })

  it('reachableFrom follows relative imports transitively, including index.ts barrels', () => {
    // با فایل‌های واقعی پروژه: main.tsx باید از طریق bootstrap به core/errors برسد
    const rels = [...reachableFrom(join(SRC, 'main.tsx'))].map((f) => relative(SRC, f).replace(/\\/g, '/'))
    expect(rels).toContain('app/bootstrap.ts')
    expect(rels).toContain('core/errors.ts')
    // و ایمپورت غیرنسبی ( مثل 'react' ) دنبال نمی‌شود
    expect(rels.some((r) => r.includes('node_modules'))).toBe(false)
  })
})