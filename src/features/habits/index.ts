// ─── API عمومی فیچر عادت‌ها ───────────────────────────────────────────────────

export { HabitsPage } from './HabitsPage'
export { TodayHabitRow } from './components/TodayHabitRow'
export {
  addEvent, canLogMore, canLogToday, dailyTarget, dayComplete, daysLeft,
  elapsedDays, eventCount, inRange, isFinished, isPerDay, isScheduled,
  todayCount, totalDays,
} from './domain/habitCore'
export { habitsReducer, mergeEvents, mergeHabitChecks, mergeHabitsSlice, selectHabitReminders } from './domain/habitSlice'
export { bestStreak, currentStreak, isChecked, weekCount, weeklyTarget } from './domain/streaks'
export { initialHabitsState, makeHabit } from './domain/types'
export type { Habit, HabitChecks, HabitEvents, HabitsAction, HabitsState } from './domain/types'
