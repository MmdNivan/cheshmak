import { describe, expect, it } from 'vitest'
import { AuthError, ConflictError, NotFoundError, RateLimitError, SchemaVersionError, ServerError, TimeoutError, UnprocessableError } from '../../core/errors'
import { createMigrator, migrateAppState } from '../storage/migrations'
import type { MigrationStep } from '../storage/migrations'
import { describeError, runSync, type SyncCodec } from './syncRunner'

interface FakeState {
  schemaVersion: number
  items: { id: string; title: string; updatedAt: number; deleted: boolean; duration?: number }[]
}

function makeCodec(steps: MigrationStep[] = [], targetVersion = 1): SyncCodec<FakeState> {
  const migrate = createMigrator(steps, targetVersion)
  return {
    migrate,
    normalize: (raw) => ({
      schemaVersion: Number(raw.schemaVersion ?? 1),
      items: Array.isArray(raw.items) ? (raw.items as FakeState['items']) : [],
    }),
    merge: (local, remote) => {
      const byId = new Map(local.items.map((x) => [x.id, x]))
      for (const r of remote.items) {
        const cur = byId.get(r.id)
        if (!cur || r.updatedAt >= cur.updatedAt) byId.set(r.id, r)
      }
      return { schemaVersion: targetVersion, items: [...byId.values()] }
    },
    sameData: (a, b) => {
      const sort = (arr: FakeState['items']) => [...arr].sort((x, y) => x.id.localeCompare(y.id))
      return JSON.stringify(sort(a.items)) === JSON.stringify(sort(b.items))
    },
  }
}

const item = (id: string, updatedAt = 1, extra: Partial<FakeState['items'][number]> = {}) =>
  ({ id, title: id, updatedAt, deleted: false, ...extra })

function fakeRemote(initial: unknown | null) {
  let remote = initial
  let version = 0
  const log: string[] = []
  return {
    log,
    get: () => remote,
    read: async () => {
      log.push('read')
      if (!remote) throw new NotFoundError()
      return { content: typeof remote === 'string' ? remote : JSON.stringify(remote), sha: `v${version}` }
    },
    write: async (json: string, _sha: string | undefined) => {
      log.push('write')
      remote = JSON.parse(json)
      version++
      return { sha: `v${version}` }
    },
  }
}

describe('runSync', () => {
  it('pushes local data when the remote file does not exist', async () => {
    let local: FakeState = { schemaVersion: 1, items: [item('a')] }
    const remote = fakeRemote(null)
    const out = await runSync({ codec: makeCodec(), getLocal: () => local, apply: (s) => { local = s }, read: remote.read, write: remote.write })
    expect(out.kind).toBe('pushed')
    expect((remote.get() as FakeState).items.map((x) => x.id)).toEqual(['a'])
  })

  it('does not call apply or write when both sides already match', async () => {
    const local: FakeState = { schemaVersion: 1, items: [item('a')] }
    const remote = fakeRemote({ schemaVersion: 1, items: [item('a')] })
    let applied = false
    const out = await runSync({ codec: makeCodec(), getLocal: () => local, apply: () => { applied = true }, read: remote.read, write: remote.write })
    expect(out.kind).toBe('noop')
    expect(applied).toBe(false)
    expect(remote.log).toEqual(['read'])
  })

  it('returns pulled without writing when only remote changed and local had nothing new', async () => {
    let local: FakeState = { schemaVersion: 1, items: [item('a', 100, { title: 'قدیمی' })] }
    const remote = fakeRemote({ schemaVersion: 1, items: [item('a', 500, { title: 'تازه' })] })
    const out = await runSync({ codec: makeCodec(), getLocal: () => local, apply: (s) => { local = s }, read: remote.read, write: remote.write })
    expect(out.kind).toBe('pulled')
    expect(local.items[0].title).toBe('تازه')
    expect(remote.log).toEqual(['read'])
  })

  it('merges concurrent additions on two devices and pushes the union', async () => {
    let local: FakeState = { schemaVersion: 1, items: [item('a')] }
    const remote = fakeRemote({ schemaVersion: 1, items: [item('b')] })
    const out = await runSync({ codec: makeCodec(), getLocal: () => local, apply: (s) => { local = s }, read: remote.read, write: remote.write })
    expect(out.kind).toBe('pushed')
    expect(local.items.map((x) => x.id).sort()).toEqual(['a', 'b'])
    expect((remote.get() as FakeState).items.map((x) => x.id).sort()).toEqual(['a', 'b'])
  })

  it('migrates older remote payload and upgrades remote file on push', async () => {
    const steps: MigrationStep[] = [{
      from: 1,
      to: 2,
      up: (d) => ({ ...d, items: (d.items as FakeState['items']).map((x) => ({ ...x, duration: 25 })) }),
    }]
    let local: FakeState = { schemaVersion: 2, items: [item('a', 100, { duration: 25 })] }
    const remote = fakeRemote({ schemaVersion: 1, items: [item('a', 100)] })
    const out = await runSync({ codec: makeCodec(steps, 2), getLocal: () => local, apply: (s) => { local = s }, read: remote.read, write: remote.write })
    expect(out.kind).toBe('pushed')
    expect((remote.get() as FakeState).schemaVersion).toBe(2)
    expect((remote.get() as FakeState).items[0].duration).toBe(25)
  })

  it('refuses to overwrite when remote schemaVersion is newer than supported', async () => {
    let local: FakeState = { schemaVersion: 1, items: [item('local')] }
    const remote = fakeRemote({ schemaVersion: 9, items: [item('future', 1, { duration: 60 })] })
    const out = await runSync({ codec: makeCodec([], 1), getLocal: () => local, apply: (s) => { local = s }, read: remote.read, write: remote.write })
    expect(out.kind).toBe('failed')
    if (out.kind === 'failed') expect(out.error).toBeInstanceOf(SchemaVersionError)
    expect(remote.log).toEqual(['read'])
    expect(local.items[0].id).toBe('local')
  })

  it('retries on 409 conflict and eventually succeeds', async () => {
    let local: FakeState = { schemaVersion: 1, items: [item('a')] }
    const remote = fakeRemote({ schemaVersion: 1, items: [] })
    let conflicts = 2
    const write = async (json: string, sha: string | undefined) => {
      if (conflicts-- > 0) {
        await remote.write(JSON.stringify({ schemaVersion: 1, items: [item('other')] }), 'v0')
        throw new ConflictError()
      }
      return remote.write(json, sha)
    }
    const out = await runSync({ codec: makeCodec(), getLocal: () => local, apply: (s) => { local = s }, read: remote.read, write })
    expect(out.kind).toBe('pushed')
    expect(local.items.map((x) => x.id).sort()).toEqual(['a', 'other'])
    expect(remote.log.filter((x) => x === 'read')).toHaveLength(3)
  })

  it('stops immediately on 422 UnprocessableError without retrying', async () => {
    const local: FakeState = { schemaVersion: 1, items: [item('a')] }
    const remote = fakeRemote(null)
    let writes = 0
    const out = await runSync({
      codec: makeCodec(),
      getLocal: () => local,
      apply: () => {},
      read: remote.read,
      write: async () => { writes++; throw new UnprocessableError('فایل بیش از حد بزرگ است') },
    })
    expect(out).toMatchObject({ kind: 'failed', message: 'فایل بیش از حد بزرگ است' })
    expect(writes).toBe(1)
  })

  it('reports broken JSON without touching local state', async () => {
    const local: FakeState = { schemaVersion: 1, items: [item('a')] }
    const remote = fakeRemote('{not json')
    let applied: FakeState | null = null
    const out = await runSync({
      codec: makeCodec(),
      getLocal: () => local,
      apply: (s) => { applied = s },
      read: remote.read,
      write: async () => { throw new Error('must not write') },
    })
    expect(out.kind).toBe('failed')
    expect(applied).toBeNull()
  })

  it('stops on an auth error', async () => {
    const out = await runSync({
      codec: makeCodec(),
      getLocal: () => ({ schemaVersion: 1, items: [] }),
      apply: () => {},
      read: async () => { throw new AuthError() },
      write: async () => { throw new Error('must not write') },
    })
    expect(out).toMatchObject({ kind: 'failed', message: 'توکن یا دسترسی به ریپو درست نیست' })
  })

  it('upgrades legacy v1 remote file with occasions and deleted records via migrateAppState', async () => {
    const remote = fakeRemote({
      schemaVersion: 1,
      tasks: [{ id: 't1', title: 'حذف‌شده', updatedAt: 500, deleted: true }],
      occasions: [{ id: 'e1', title: 'تولد', updatedAt: 100, deleted: false }],
    })
    const written: string[] = []
    const out = await runSync({
      codec: {
        migrate: migrateAppState,
        normalize: (raw) => ({
          schemaVersion: Number(raw.schemaVersion),
          items: [
            ...((raw.tasks as FakeState['items']) ?? []),
            ...((raw.events as FakeState['items']) ?? []),
          ],
        }),
        merge: (local, rem) => ({ schemaVersion: 2, items: [...local.items, ...rem.items] }),
        sameData: () => false,
      },
      getLocal: () => ({ schemaVersion: 2, items: [] }),
      apply: () => {},
      read: remote.read,
      write: async (json) => {
        written.push(json)
        return { sha: 'v2' }
      },
    })
    expect(out.kind).toBe('pushed')
    const pushed = JSON.parse(written[0]) as { schemaVersion: number; items: { id: string; deleted?: boolean }[] }
    expect(pushed.schemaVersion).toBe(2)
    expect(pushed.items.map((x) => x.id)).toEqual(['e1'])
  })

  it('does not let a deletion on one device revive an older item on the other', async () => {
    let local: FakeState = { schemaVersion: 1, items: [item('x', 100)] }
    const remote = fakeRemote({ schemaVersion: 1, items: [item('x', 900, { deleted: true })] })
    await runSync({ codec: makeCodec(), getLocal: () => local, apply: (s) => { local = s }, read: remote.read, write: remote.write })
    expect(local.items[0].deleted).toBe(true)
  })

  it('re-reads remote after an ambiguous push timeout and succeeds without writing again when remote already persisted', async () => {
    let local: FakeState = { schemaVersion: 1, items: [item('a')] }
    const remote = fakeRemote({ schemaVersion: 1, items: [] })
    let writes = 0
    const write = async (json: string, sha: string | undefined) => {
      writes++
      if (writes === 1) {
        // سرور ذخیره کرده ولی پاسخ به دلیل قطع شبکه به کلاینت نرسیده است
        await remote.write(json, sha)
        throw new TimeoutError()
      }
      return remote.write(json, sha)
    }

    const out = await runSync({
      codec: makeCodec(),
      getLocal: () => local,
      apply: (s) => { local = s },
      read: remote.read,
      write,
    })

    expect(out.kind).toBe('pushed')
    expect(writes).toBe(1)
    expect(remote.log).toEqual(['read', 'write', 'read'])
  })

  it('re-reads remote after an ambiguous push network/5xx error and pushes with fresh sha when remote did not persist', async () => {
    let local: FakeState = { schemaVersion: 1, items: [item('a')] }
    const remote = fakeRemote({ schemaVersion: 1, items: [] })
    let writes = 0
    const seenShas: Array<string | undefined> = []
    const write = async (json: string, sha: string | undefined) => {
      writes++
      seenShas.push(sha)
      if (writes === 1) {
        // دستگاه دیگری هم‌زمان نوشته و پاسخ این کلاینت با خطای ۵۰۲ قطع شده است
        await remote.write(JSON.stringify({ schemaVersion: 1, items: [item('b')] }), sha)
        throw new ServerError(502)
      }
      return remote.write(json, sha)
    }

    const out = await runSync({
      codec: makeCodec(),
      getLocal: () => local,
      apply: (s) => { local = s },
      read: remote.read,
      write,
    })

    expect(out.kind).toBe('pushed')
    expect(writes).toBe(2)
    expect(seenShas).toEqual(['v0', 'v1'])
    expect(local.items.map((x) => x.id).sort()).toEqual(['a', 'b'])
    expect((remote.get() as FakeState).items.map((x) => x.id).sort()).toEqual(['a', 'b'])
  })
})

describe('describeError', () => {
  it('maps known errors to Persian messages', () => {
    expect(describeError(new ConflictError())).toMatch(/عوض شد/)
    expect(describeError(new NotFoundError())).toMatch(/نیست/)
    expect(describeError(new UnprocessableError('حجم زیاد'))).toBe('حجم زیاد')
    expect(describeError(new AuthError('توکن منقضی است'))).toBe('توکن منقضی است')
    expect(describeError(new RateLimitError())).toMatch(/محدودیت/)
    expect(describeError(new TimeoutError())).toMatch(/ناتمام/)
    expect(describeError(new ServerError(503))).toMatch(/سرور/)
    expect(describeError(new SchemaVersionError(2, 1))).toMatch(/جدیدتر/)
    expect(describeError(new TypeError('Failed to fetch'))).toMatch(/اینترنت/)
    expect(describeError(new SyntaxError('bad'))).toMatch(/معتبر/)
    expect(describeError(new Error('boom'))).toBe('boom')
  })
})
