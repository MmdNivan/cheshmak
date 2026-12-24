// ─── تست‌های ثابت و صریح برای سیاست‌های merge که property test عمداً آن‌ها را تولید نمی‌کند ────
// این فایل رفتارهای «نامتقارن» را مستند و قفل می‌کند تا تغییر ناخواسته در tie-break مشخص شود.

import { describe, expect, it } from 'vitest'
import { makeTask } from '../../features/tasks/domain/types'
import { mergeStates } from './mergeStates'
import { emptyState } from './rootReducer'
import type { AppState } from './types'

const list = (id: string, updatedAt: number) => ({
  id,
  name: `لیست ${id}`,
  color: '#0090ff',
  sortOrder: 1,
  createdAt: 1,
  updatedAt,
})

const state = (s: Partial<AppState>): AppState => ({ ...emptyState(), tombstones: {}, resetAt: 0, ...s })

describe('merge tie-break policy (remote wins on equal updatedAt)', () => {
  it('keeps the remote version of a task when updatedAt is equal and content differs', () => {
    const local = state({
      lists: [list('inbox', 1)],
      tasks: [makeTask({ id: 't1', title: 'local', done: false, listId: 'inbox', updatedAt: 100 })],
    })
    const remote = state({
      lists: [list('inbox', 1)],
      tasks: [makeTask({ id: 't1', title: 'remote', done: true, listId: 'inbox', updatedAt: 100 })],
    })

    const merged = mergeStates(local, remote)
    expect(merged.tasks[0].title).toBe('remote')
    expect(merged.tasks[0].done).toBe(true)

    // و برعکس: همیشه نسخه‌ی سمت دوم ( remote ) برنده است
    expect(mergeStates(remote, local).tasks[0].title).toBe('local')
  })

  it('lets an edit win over an older tombstone but lets a tombstone win an equal-time tie', () => {
    const base = state({ lists: [list('inbox', 1)] })
    const edited = state({
      lists: [list('inbox', 1)],
      tasks: [makeTask({ id: 't1', title: 'edited', listId: 'inbox', updatedAt: 200 })],
    })
    const deletedLater = state({ lists: [list('inbox', 1)], tombstones: { 'task:t1': 200 } })

    // حذف هم‌زمان با ویرایش: tombstone برنده است
    expect(mergeStates(edited, deletedLater).tasks).toEqual([])

    const deletedEarlier = state({ lists: [list('inbox', 1)], tombstones: { 'task:t1': 150 } })
    expect(mergeStates(deletedEarlier, edited).tasks.map((t) => t.title)).toEqual(['edited'])
    expect(mergeStates(deletedEarlier, base).tombstones['task:t1']).toBe(150)
  })

  it('is order-dependent for task listId when two devices hold different listIds with the same updatedAt', () => {
    // محدودیت شناخته‌شده: در اپ واقعی هر جابجایی تسک بین لیست‌ها updatedAt را جلو می‌برد،
    // پس این حالت فقط با تداخل ساعت دو دستگاه در همان میلی‌ثانیه رخ می‌دهد.
    const inInbox = state({
      lists: [list('inbox', 1)],
      tasks: [makeTask({ id: 't1', listId: 'inbox', updatedAt: 100 })],
    })
    const inL2 = state({
      lists: [list('inbox', 1), list('l2', 2)],
      tasks: [makeTask({ id: 't1', listId: 'l2', updatedAt: 100 })],
    })

    expect(mergeStates(inInbox, inL2).tasks[0].listId).toBe('l2')
    expect(mergeStates(inL2, inInbox).tasks[0].listId).toBe('inbox')

    // در هر دو جهت تسک گم نمی‌شود و به لیستی که در نتیجه زنده است وصل می‌ماند
    for (const m of [mergeStates(inInbox, inL2), mergeStates(inL2, inInbox)]) {
      expect(m.tasks).toHaveLength(1)
      expect(m.lists.some((l) => l.id === m.tasks[0].listId)).toBe(true)
    }
  })
})

describe('three-way list delete / task edit conflict', () => {
  it('keeps the task and converges after another merge regardless of merge order', () => {
    const ts = 1_700_000_000_000
    // A: لیست l1 زنده با تسک
    const a = state({
      lists: [list('inbox', ts), list('l1', ts + 2)],
      tasks: [makeTask({ id: 't1', listId: 'l1', updatedAt: ts + 1002 })],
    })
    // B: لیست l1 حذف شده
    const b = state({
      lists: [list('inbox', ts)],
      tombstones: { 'list:l1': ts + 3 },
    })
    // C: لیست l1 زنده ( هنوز حذف را ندیده )
    const c = state({
      lists: [list('inbox', ts), list('l1', ts + 2)],
      tasks: [makeTask({ id: 't1', listId: 'l1', updatedAt: ts + 1002 })],
    })

    const left = mergeStates(mergeStates(a, b), c)
    const right = mergeStates(a, mergeStates(b, c))
    const listIds = [left.tasks[0]?.listId, right.tasks[0]?.listId]

    // هیچ تسکی گم نمی‌شود و هیچ تسکی به لیست حذف‌شده وصل نمی‌ماند
    expect(left.tasks.map((t) => t.id)).toEqual(['t1'])
    expect(right.tasks.map((t) => t.id)).toEqual(['t1'])
    for (const m of [left, right]) {
      const alive = new Set(m.lists.map((l) => l.id))
      for (const t of m.tasks) expect(alive.has(t.listId)).toBe(true)
    }

    // listId می‌تواند به ترتیب merge وابسته باشد؛ این رفتار شناخته‌شده و قابل‌قبول است
    for (const id of listIds) expect(['inbox', 'l1']).toContain(id)

    // و پس از یک همگام‌سازی دیگر هر دو دستگاه روی یک نتیجه ثابت می‌مانند
    const converged = mergeStates(left, right)
    expect(converged.tasks.map((t) => t.id)).toEqual(['t1'])
    const alive = new Set(converged.lists.map((l) => l.id))
    expect(alive.has(converged.tasks[0].listId)).toBe(true)
    expect(mergeStates(converged, converged)).toEqual(converged)
  })
})
