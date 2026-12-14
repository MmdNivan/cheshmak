// ─── API عمومی فیچر رویدادها ( مناسبت‌ها ) ────────────────────────────────────

export { EventsPage } from './EventsPage'
export { EVENT_ICONS, EVENT_TYPE_LABEL, EventRow, EventSheet, QuickEvent, eventWhen, eventYearsLabel } from './components/Event'
export { eventList, isPastEvent, nextEventDate } from './domain/eventLogic'
export type { EventView } from './domain/eventLogic'
export { eventsReducer, mergeEventsSlice } from './domain/eventSlice'
export { initialEventsState, makeEvent } from './domain/types'
export type { AppEvent, EventsAction, EventsState, EventType } from './domain/types'
