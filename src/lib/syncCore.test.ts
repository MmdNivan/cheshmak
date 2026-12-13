import { describe, expect, it } from 'vitest'
import { AuthError, ConflictError, NotFoundError } from './github'
import { describeError, runSync } from './syncCore'
import { emptyState, type AppState, type Task } from './types'

const t = (id: string, updatedAt = 1, extra: Partial<Task> = {}): Task =>
  ({ id, title: id, listId: 'inbox', priority: 0, done: false, subtasks: [], createdAt: updatedAt, updatedAt, deleted: false, ...extra })

function withTasks(tasks: Task[]): AppState {
  return { ...emptyState(), tasks }
}

/** یک گیت‌هاب ساختگی: فایل + شمارنده‌ی sha + نسخه‌ای که هر read برمی‌گرداند */
function fakeRemote(initial: AppState | null) {
  let remote = initial
  let version = 0
  const log: string[] = []
  return {
    log,
    get: () => remote,
    read: async () => {
      log.push('read')
      if (!remote) throw new NotFoundError()
      return { content: JSON.stringify(remote), sha: `v${version}` }
    },
    write: async (json: string, _sha: string | undefined) => {
      log.push('write')
      remote = JSON.parse(json) as AppState
      version++
      return { sha: `v${version}` }
    },
  }
}

describe('runSync', () => {
  it('pushes local data when the remote file does not exist', async () => {
    const local = withTasks([t('a')])
    const remote = fakeRemote(null)
    const out = await runSync({ getLocal: () => local, apply: () => {}, read: remote.read, write: remote.write })
    expect(out.kind).toBe('pushed')
    expect(remote.get()?.tasks.map((x) => x.id)).toEqual(['a'])
  })

  it('does not write when both sides already match', async () => {
    const local = withTasks([t('a')])
    const remote = fakeRemote(withTasks([t('a')]))
    const out = await runSync({ getLocal: () => local, apply: () => {}, read: remote.read, write: remote.write })
    expect(out.kind).toBe('noop')
    expect(remote.log).toEqual(['read'])
  })

  it('merges tasks added on two devices and pushes the union', async () => {
    let local = withTasks([t('a')])
    const remote = fakeRemote(withTasks([t('b')]))
    const out = await runSync({ getLocal: () => local, apply: (s) => { local = s }, read: remote.read, write: remote.write })
    expect(out.kind).toBe('pushed')
    expect(local.tasks.map((x) => x.id).sort()).toEqual(['a', 'b'])
    expect(remote.get()?.tasks.map((x) => x.id).sort()).toEqual(['a', 'b'])
  })

  it('takes the newer version on a real conflict', async () => {
    let local = withTasks([t('x', 100, { title: 'قدیمی' })])
    const remote = fakeRemote(withTasks([t('x', 500, { title: 'تازه' })]))
    await runSync({ getLocal: () => local, apply: (s) => { local = s }, read: remote.read, write: remote.write })
    expect(local.tasks[0].title).toBe('تازه')
  })

  it('retries on 409 and eventually succeeds', async () => {
    let local = withTasks([t('a')])
    const remote = fakeRemote(withTasks([]))
    let conflicts = 2
    const write = async (json: string, sha: string | undefined) => {
      if (conflicts-- > 0) {
        // هم‌زمان دستگاه دیگری چیزی نوشته
        await remote.write(JSON.stringify(withTasks([t('other')])), 'v0')
        throw new ConflictError()
      }
      return remote.write(json, sha)
    }
    const out = await runSync({ getLocal: () => local, apply: (s) => { local = s }, read: remote.read, write })
    expect(out.kind).toBe('pushed')
    expect(local.tasks.map((x) => x.id).sort()).toEqual(['a', 'other'])
    expect(remote.log.filter((x) => x === 'read')).toHaveLength(3)
  })

  it('gives up after MAX_ATTEMPTS conflicts', async () => {
    const local = withTasks([t('a')])
    const remote = fakeRemote(withTasks([]))
    const write = async () => { throw new ConflictError() }
    const out = await runSync({ getLocal: () => local, apply: () => {}, read: remote.read, write })
    expect(out.kind).toBe('failed')
  })

  it('reports a broken remote file without touching the local data', async () => {
    const local = withTasks([t('a')])
    let applied: AppState | null = null
    const out = await runSync({
      getLocal: () => local,
      apply: (s) => { applied = s },
      read: async () => ({ content: '{not json', sha: 'v1' }),
      write: async () => { throw new Error('must not write') },
    })
    expect(out.kind).toBe('failed')
    expect(applied).toBeNull()
  })

  it('stops on an auth error', async () => {
    const out = await runSync({
      getLocal: () => emptyState(), apply: () => {},
      read: async () => { throw new AuthError() },
      write: async () => { throw new Error('must not write') },
    })
    expect(out).toMatchObject({ kind: 'failed', message: 'توکن یا دسترسی به ریپو درست نیست' })
  })

  it('does not let a deletion on one device revive an older task on the other', async () => {
    let local = withTasks([t('x', 100)])
    const remote = fakeRemote(withTasks([t('x', 900, { deleted: true })]))
    await runSync({ getLocal: () => local, apply: (s) => { local = s }, read: remote.read, write: remote.write })
    expect(local.tasks[0].deleted).toBe(true)
  })
})

describe('describeError', () => {
  it('maps known errors to Persian messages', () => {
    expect(describeError(new ConflictError())).toMatch(/عوض شد/)
    expect(describeError(new NotFoundError())).toMatch(/نیست/)
    expect(describeError(new TypeError('Failed to fetch'))).toMatch(/اینترنت/)
    expect(describeError(new SyntaxError('bad'))).toMatch(/معتبر/)
    expect(describeError(new Error('boom'))).toBe('boom')
  })
})
