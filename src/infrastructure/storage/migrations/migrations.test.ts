import { describe, expect, it } from 'vitest'
import { MigrationError, SchemaVersionError } from '../../../core/errors'
import { createMigrator, type MigrationStep } from './index'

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
    // ورودی اصلی دست‌نخورده مانده است
    expect(original).toEqual(snapshot)
  })

  it('blocks data from a newer schema version with SchemaVersionError', () => {
    const migrate = createMigrator([], 1)
    expect(() => migrate({ schemaVersion: 2, tasks: [] })).toThrow(SchemaVersionError)
    try {
      migrate({ schemaVersion: 5, tasks: [] })
    } catch (e) {
      expect(e).toBeInstanceOf(SchemaVersionError)
      expect((e as SchemaVersionError).foundVersion).toBe(5)
      expect((e as SchemaVersionError).supportedVersion).toBe(1)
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
