import { describe, expect, it } from 'vitest'
import { join, relative } from 'node:path'
import { reachableFrom, SRC } from '../testing/importGraph'

const rel = (f: string) => relative(SRC, f).replace(/\\/g, '/')

describe('import graph follows the platform alias', () => {
  it('follows #platform-adapter to the web adapter by default (what typecheck and tests see)', () => {
    const rels = [...reachableFrom(join(SRC, 'platform', 'index.ts'))].map(rel)

    // باید از index از طریق alias به آداپتور وب و ماژول‌های آن رسیده باشد
    expect(rels).toContain('platform/adapters.web.ts')
    expect(rels).toContain('platform/web/storage.web.ts')
    expect(rels).toContain('platform/shared/backStack.ts')
    // و هرگز به آداپتور Capacitor نرسیده باشد
    expect(rels).not.toContain('platform/adapters.capacitor.ts')
  })

  it('can follow the graph of the Capacitor build when given its alias', () => {
    const rels = [...reachableFrom(join(SRC, 'platform', 'index.ts'), { '#platform-adapter': 'platform/adapters.capacitor.ts' })].map(rel)
    expect(rels).toContain('platform/adapters.capacitor.ts')
    expect(rels).not.toContain('platform/adapters.web.ts')
  })
})
