import { describe, expect, it } from 'vitest'
import { MigrationError, SchemaVersionError } from '../../../core/errors'
import { createMigrator, migrateAppState, type MigrationStep } from './index'
import { migrateV1ToV2 } from './v1_to_v2'

describe('createMigrator', () => {
  it('passes through data already at target version without migrating', () => {
    const migrate = createMigrator([], 1)
    const input = { schemaVersion: 1, tasks: [{ id: 'a' }] }
    const res = migrate(input)
    expect(res.migrated).toBe(false)
    expect(res.fromVersion).toBe(1)
    expect(res.toVersion).toBe(1)
    expect(res.data).toEqual(input)
  })

  it('runs sequential migration steps in order without mutating input', () => {
    const steps: MigrationStep[] = [
      {
        from: 1,
        to: 2,
        up(d) {
          const tasks = (d.tasks as Record<string, unknown>[]).map((t) => ({ ...t, estimatedDuration: 30 }))
          return { ...d, tasks }
        },
      },
      {
        from: 2,
        to: 3,
        up(d) {
          return { ...d, tags: [] }
        },
      },
    ]
    const migrate = createMigrator(steps, 3)
    const original = { schemaVersion: 1, tasks: [{ id: 't1', title: 'تست' }] }
    const snapshot = structuredClone(original)

    const res = migrate(original)
    expect(res.migrated).toBe(true)
    expect(res.fromVersion).toBe(1)
    expect(res.toVersion).toBe(3)
    expect(res.data).toEqual({
      schemaVersion: 3,
      tasks: [{ id: 't1', title: 'تست', estimatedDuration: 30 }],
      tags: [],
    })
    expect(original).toEqual(snapshot)
  })

  it('blocks data from a newer schema version with SchemaVersionError', () => {
    expect(() => migrateAppState({ schemaVersion: 3, tasks: [] })).toThrow(SchemaVersionError)
    try {
      migrateAppState({ schemaVersion: 5, tasks: [] })
    } catch (e) {
      expect(e).toBeInstanceOf(SchemaVersionError)
      expect((e as SchemaVersionError).foundVersion).toBe(5)
      expect((e as SchemaVersionError).supportedVersion).toBe(2)
    }
  })

  it('throws MigrationError on non-object input or missing step or failing step', () => {
    const migrate = createMigrator([], 2)
    expect(() => migrate(null)).toThrow(MigrationError)
    expect(() => migrate([])).toThrow(MigrationError)
    expect(() => migrate({ schemaVersion: 1 })).toThrow(MigrationError)

    const failing = createMigrator([{ from: 1, to: 2, up() { throw new Error('boom') } }], 2)
    expect(() => failing({ schemaVersion: 1 })).toThrow(MigrationError)
  })
})

describe('migrateV1ToV2 & migrateAppState', () => {
  const realisticV1Fixture = {
    schemaVersion: 1,
    lists: [
      { id: 'inbox', name: 'پیش‌فرض', color: '#8d8d8d', sortOrder: 0, createdAt: 100, updatedAt: 100, deleted: false },
      { id: 'l-old', name: 'قدیمی', color: '#f00', sortOrder: 1, createdAt: 100, updatedAt: 500, deleted: true },
    ],
    tasks: [
      { id: 't1', title: 'زنده', listId: 'inbox', priority: 1, done: false, subtasks: [], createdAt: 100, updatedAt: 200, deleted: false },
      { id: 't-del', title: 'حذف‌شده', listId: 'inbox', priority: 0, done: false, subtasks: [], createdAt: 100, updatedAt: 700, deleted: true },
    ],
    habits: [
      { id: 'h1', name: 'آب', color: '#0090ff', targetPerWeek: 7, archived: false, createdAt: 100, updatedAt: 100, deleted: false },
      { id: 'h-del', name: 'ورزش', color: '#46a758', targetPerWeek: 3, archived: false, createdAt: 100, updatedAt: 800, deleted: true },
    ],
    habitChecks: { h1: { '1405-09-22': 300 } },
    habitEvents: {},
    habitUndone: {},
    occasions: [
      { id: 'e1', title: 'تولد', date: '1385-06-22', repeatYear: true, type: 'birthday', createdAt: 100, updatedAt: 100, deleted: false },
      { id: 'e-del', title: 'قدیمی', date: '1400-01-01', repeatYear: false, type: 'other', createdAt: 100, updatedAt: 900, deleted: true },
    ],
    settings: { theme: 'dark', weekStart: 0, showCompletedToday: true },
    customFutureProofField: 'keep-me',
  }

  it('migrates a realistic v1 payload to v2 without mutating input', () => {
    const snapshot = structuredClone(realisticV1Fixture)
    const res = migrateAppState(realisticV1Fixture)

    expect(res.migrated).toBe(true)
    expect(res.fromVersion).toBe(1)
    expect(res.toVersion).toBe(2)
    expect(realisticV1Fixture).toEqual(snapshot)

    expect('occasions' in res.data).toBe(false)
    expect((res.data.events as { id: string }[]).map((e) => e.id)).toEqual(['e1'])
    expect((res.data.lists as { id: string }[]).map((l) => l.id)).toEqual(['inbox'])
    expect((res.data.tasks as { id: string }[]).map((t) => t.id)).toEqual(['t1'])
    expect((res.data.habits as { id: string }[]).map((h) => h.id)).toEqual(['h1'])
    expect(res.data.tombstones).toEqual({
      'list:l-old': 500,
      'task:t-del': 700,
      'habit:h-del': 800,
      'event:e-del': 900,
    })
    expect(res.data.resetAt).toBe(0)
    expect(res.data.customFutureProofField).toBe('keep-me')
  })

  it('is idempotent when re-run on already migrated v2 data or mixed events+occasions', () => {
    const first = migrateAppState(realisticV1Fixture)
    const second = migrateAppState(first.data)
    expect(second.migrated).toBe(false)
    expect(second.data).toEqual(first.data)

    // فایل نیمه‌مهاجرت‌شده با هر دو کلید events و occasions
    const mixed = {
      schemaVersion: 1,
      occasions: [{ id: 'e1', title: 'قدیمی', date: '1385-06-22', repeatYear: true, createdAt: 1, updatedAt: 100 }],
      events: [{ id: 'e1', title: 'جدیدتر', date: '1385-06-22', repeatYear: true, createdAt: 1, updatedAt: 200 }],
      tasks: [],
    }
    const resMixed = migrateV1ToV2(mixed)
    expect('occasions' in resMixed).toBe(false)
    expect((resMixed.events as { title: string }[])[0].title).toBe('جدیدتر')
    expect(resMixed.tombstones).toEqual({})
    expect(resMixed.resetAt).toBe(0)
  })

  it('rejects malformed v1 collection shapes with MigrationError', () => {
    expect(() => migrateAppState({ schemaVersion: 1, tasks: 'not-an-array' })).toThrow(MigrationError)
    expect(() => migrateAppState({ schemaVersion: 1, tombstones: [] })).toThrow(MigrationError)
    expect(() => migrateAppState({ schemaVersion: 1, occasions: [{ noId: true }] })).toThrow(MigrationError)
  })
})
