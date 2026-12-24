import { describe, expect, it } from 'vitest'
import type { BackupPort } from '../core/ports/backup'
import type { KeyValueStore } from '../core/ports/storage'
import { migrateAppState } from '../infrastructure/storage/migrations'
import { createBackupService } from './backupService'

interface TestState {
  schemaVersion: number
  tasks: { id: string; title: string; deleted?: boolean; updatedAt: number }[]
  events: { id: string; title: string }[]
  tombstones: Record<string, number>
  resetAt: number
}

function memoryStorage(): KeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    get: async (k) => map.get(k),
    set: async (k, v) => { map.set(k, v) },
    remove: async (k) => { map.delete(k) },
  }
}

function fakeBackup(importPayload: string | null): BackupPort {
  return {
    exportText: async () => {},
    importText: async () => importPayload,
  }
}

function parseBackup(raw: unknown): TestState {
  const { data } = migrateAppState(raw)
  if (!Array.isArray(data.tasks)) throw new Error('bad file')
  return {
    schemaVersion: Number(data.schemaVersion),
    tasks: data.tasks as TestState['tasks'],
    events: Array.isArray(data.events) ? (data.events as TestState['events']) : [],
    tombstones: (data.tombstones as Record<string, number>) ?? {},
    resetAt: typeof data.resetAt === 'number' ? data.resetAt : 0,
  }
}

describe('createBackupService', () => {
  it('migrates a v1 backup with occasions and deleted records, saves pre-restore snapshot in kv, and durably saves', async () => {
    const storage = memoryStorage()
    let state: TestState = {
      schemaVersion: 2,
      tasks: [{ id: 'cur', title: 'فعلی', updatedAt: 1 }],
      events: [],
      tombstones: {},
      resetAt: 0,
    }
    let saved: TestState | undefined

    const v1Backup = JSON.stringify({
      schemaVersion: 1,
      lists: [{ id: 'inbox', name: 'پیش‌فرض', color: '#8d8d8d', sortOrder: 0, createdAt: 1, updatedAt: 1, deleted: false }],
      tasks: [
        { id: 't1', title: 'زنده', listId: 'inbox', priority: 0, done: false, subtasks: [], createdAt: 1, updatedAt: 2, deleted: false },
        { id: 't2', title: 'حذف‌شده', listId: 'inbox', priority: 0, done: false, subtasks: [], createdAt: 1, updatedAt: 500, deleted: true },
      ],
      habits: [],
      habitChecks: {},
      occasions: [{ id: 'e1', title: 'تولد', date: '1385-06-22', repeatYear: true, createdAt: 1, updatedAt: 1, deleted: false }],
    })

    const svc = createBackupService<TestState>({
      backup: fakeBackup(v1Backup),
      storage,
      getCurrentState: () => state,
      parseBackup,
      applyState: (next) => { state = next },
      saveState: async (next) => { saved = next },
    })

    const res = await svc.restoreBackup()
    expect(res).toEqual({ ok: true })
    // همان state ای که به store داده شده باید روی مخزن نوشته شده باشد
    expect(saved).toBe(state)
    expect(state.schemaVersion).toBe(2)
    expect(state.events.map((e) => e.id)).toEqual(['e1'])
    expect(state.tasks.map((t) => t.id)).toEqual(['t1'])
    expect(state.tombstones).toEqual({ 'task:t2': 500 })

    const preRestore = JSON.parse(storage.map.get('cheshmak:backup:pre-restore')!) as TestState
    expect(preRestore.tasks.map((t) => t.id)).toEqual(['cur'])
  })

  it('rejects backups from a newer schemaVersion without touching current state', async () => {
    let state: TestState = { schemaVersion: 2, tasks: [], events: [], tombstones: {}, resetAt: 0 }
    const svc = createBackupService<TestState>({
      backup: fakeBackup(JSON.stringify({ schemaVersion: 99, tasks: [] })),
      parseBackup,
      applyState: (next) => { state = next },
      saveState: async () => {},
    })

    const res = await svc.restoreBackup()
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.message).toMatch(/جدیدتر/)
    expect(state.schemaVersion).toBe(2)
  })

  it('exports raw backup text unchanged without parsing or migrating', async () => {
    const exported: Array<{ filename: string; content: string }> = []
    const svc = createBackupService<TestState>({
      backup: {
        exportText: async (filename, content) => { exported.push({ filename, content }) },
        importText: async () => null,
      },
      parseBackup,
      applyState: () => {},
      saveState: async () => {},
    })

    const raw = '{"schemaVersion":9,"tasks":[{"id":"keep"}]}'
    await svc.exportRawBackup(raw, 'v9')
    expect(exported).toHaveLength(1)
    expect(exported[0].filename).toMatch(/^cheshmak-backup-v9-.*\.json$/)
    expect(exported[0].content).toBe(raw)
  })

  it('returns failure and keeps the previous state when the durable save of the restored state fails', async () => {
    let state: TestState = {
      schemaVersion: 2,
      tasks: [{ id: 'cur', title: 'cur-title', updatedAt: 1 }],
      events: [],
      tombstones: {},
      resetAt: 0,
    }
    const storage = memoryStorage()
    const svc = createBackupService<TestState>({
      backup: fakeBackup(JSON.stringify({
        schemaVersion: 2,
        tasks: [{ id: 'restored', title: 'restored-title', updatedAt: 2 }],
        events: [],
        tombstones: {},
        resetAt: 0,
      })),
      storage,
      getCurrentState: () => state,
      parseBackup,
      applyState: (next) => { state = next },
      saveState: async () => { throw new Error('disk full') },
    })

    const res = await svc.restoreBackup()
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.message).toMatch(/ناموفق/)
    // state قبلی دست‌نخورده مانده و کپی پیش از بازیابی برای بازیابی اضطراری در دسترس است
    expect(state.tasks.map((t) => t.id)).toEqual(['cur'])
    const preRestore = JSON.parse(storage.map.get('cheshmak:backup:pre-restore')!) as TestState
    expect(preRestore.tasks.map((t) => t.id)).toEqual(['cur'])
  })

  it('returns failure with an empty message when the user cancels the file picker', async () => {
    const applied: TestState[] = []
    const svc = createBackupService<TestState>({
      backup: fakeBackup(null),
      parseBackup,
      applyState: (next) => { applied.push(next) },
      saveState: async () => {},
    })

    expect(await svc.restoreBackup()).toEqual({ ok: false, message: '' })
    expect(applied).toEqual([])
  })

  it('never applies the restored state when its durable save fails', async () => {
    let state: TestState = {
      schemaVersion: 2,
      tasks: [{ id: 'cur', title: 'cur-title', updatedAt: 1 }],
      events: [],
      tombstones: {},
      resetAt: 0,
    }
    const applied: string[] = []
    const svc = createBackupService<TestState>({
      backup: fakeBackup(JSON.stringify({
        schemaVersion: 2,
        tasks: [{ id: 'restored', title: 'restored-title', updatedAt: 2 }],
        events: [],
        tombstones: {},
        resetAt: 0,
      })),
      getCurrentState: () => state,
      parseBackup,
      applyState: (next) => {
        applied.push(...next.tasks.map((t) => t.id))
        state = next
      },
      saveState: async () => { throw new Error('disk full') },
    })

    const res = await svc.restoreBackup()
    expect(res.ok).toBe(false)
    // state بازیابی‌شده هرگز به store داده نمی‌شود
    expect(applied).toEqual([])
    expect(state.tasks.map((t) => t.id)).toEqual(['cur'])
  })
})
