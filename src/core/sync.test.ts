import { describe, expect, it } from 'vitest'
import {
  finalizeTombstones,
  mergeLiveRecords,
  mergeRecords,
  mergeTombstones,
  tombstoneKey,
} from './sync'

interface Item {
  id: string
  title: string
  updatedAt: number
}

const rec = (id: string, updatedAt: number, title = id): Item => ({ id, title, updatedAt })

describe('tombstone helpers', () => {
  it('builds canonical tombstone keys', () => {
    expect(tombstoneKey('task', 't1')).toBe('task:t1')
    expect(tombstoneKey('habit', 'h1')).toBe('habit:h1')
  })

  it('mergeTombstones keeps max positive finite timestamps and ignores invalid values', () => {
    const merged = mergeTombstones(
      { 'task:a': 100, 'task:b': 300, 'task:bad1': -5, 'task:nan': Number.NaN, 'task:inf': Number.POSITIVE_INFINITY },
      { 'task:a': 250, 'task:c': 50, 'task:zero': 0 },
    )
    expect(merged).toEqual({ 'task:a': 250, 'task:b': 300, 'task:c': 50 })
  })

  it('finalizeTombstones removes entries at or before resetAt and revived keys', () => {
    const out = finalizeTombstones(
      { 'task:old': 100, 'task:eq': 200, 'task:revived': 300, 'task:keep': 400 },
      200,
      new Set(['task:revived']),
    )
    expect(out).toEqual({ 'task:keep': 400 })
  })
})

describe('mergeLiveRecords', () => {
  it('keeps newer updatedAt, lets b win ties, lets tombstones win ties, and revives on strictly newer edits', () => {
    const a = [rec('tie', 100, 'از A'), rec('older', 100, 'قدیمی'), rec('del-tie', 200), rec('revive', 250, 'جدید')]
    const b = [rec('tie', 100, 'از B'), rec('older', 150, 'جدیدتر'), rec('del-tie', 200), rec('revive', 250, 'جدید')]

    const res = mergeLiveRecords(a, b, {
      type: 'task',
      tombstones: { 'task:del-tie': 200, 'task:revive': 200 },
    })

    const byId = Object.fromEntries(res.records.map((r) => [r.id, r]))
    expect(byId.tie.title).toBe('از B')
    expect(byId.older.title).toBe('جدیدتر')
    expect(byId['del-tie']).toBeUndefined()
    expect(byId.revive.title).toBe('جدید')
    expect(res.revivedKeys).toEqual(['task:revive'])
  })

  it('drops records at or before resetAt except those matched by keep', () => {
    const a = [rec('inbox', 50, 'پیش‌فرض'), rec('old', 100), rec('eq', 200), rec('fresh', 300)]
    const res = mergeLiveRecords(a, [], {
      type: 'list',
      resetAt: 200,
      keep: (x) => x.id === 'inbox',
    })
    expect(res.records.map((r) => r.id).sort()).toEqual(['fresh', 'inbox'])
  })

  it('does not revive a record whose updatedAt is strictly greater than resetAt even if a tombstone existed before resetAt', () => {
    // رکوردی که بعد از resetAt ساخته شده ولی tombstone قدیمی‌تر از resetAt دارد زنده می‌ماند
    const res = mergeLiveRecords([rec('post', 500)], [], {
      type: 'task',
      resetAt: 200,
      tombstones: { 'task:post': 100 },
    })
    expect(res.records.map((r) => r.id)).toEqual(['post'])
    expect(res.revivedKeys).toEqual(['task:post'])
  })
})

describe('mergeRecords', () => {
  it('merges two lists keeping newer timestamps and preferring b on ties', () => {
    const out = mergeRecords(
      [rec('1', 100, 'a1'), rec('2', 200, 'a2')],
      [rec('1', 100, 'b1'), rec('2', 150, 'b2'), rec('3', 50, 'b3')],
    )
    expect(Object.fromEntries(out.map((r) => [r.id, r.title]))).toEqual({
      '1': 'b1',
      '2': 'a2',
      '3': 'b3',
    })
  })
})
