// ─── Composition Root: تنها محل ساخت و سیم‌کشی وابستگی‌های پلتفرم، Infra و App ─

import { createBackupService } from '../application/backupService'
import { createReminderService } from '../application/reminderService'
import { createStore } from '../application/state/appStore'
import { createStatePersistence } from '../application/state/statePersistence'
import { createSyncService } from '../application/syncService'
import { AuthError, NotFoundError, RateLimitError } from '../core/errors'
import { checkRepo, pull, push, type GithubConfig } from '../infrastructure/sync/github/githubClient'
import { describeError, runSync } from '../infrastructure/sync/syncRunner'
import { migrateAppState } from '../infrastructure/storage/migrations'
import { createStateRepository } from '../infrastructure/storage/stateRepository'
import { createPlatform } from '../platform'
import { mergeStates, normalizeAppState, sameData } from './state/mergeStates'
import { dueNow } from './state/reminders'
import { emptyState, rootReducer } from './state/rootReducer'
import type { AppAction, AppState } from './state/types'

const GITHUB_CONFIG_KEY = 'cheshmak:github'

const platform = createPlatform()
const initial = emptyState()
const store = createStore<AppState>(initial)

const repository = createStateRepository<AppState>(platform.storage, platform.config, {
  storageKey: 'state',
  backupKey: 'cheshmak:backup',
  parse: normalizeAppState,
  fallback: emptyState,
  logger: platform.logger,
})

const persistence = createStatePersistence<AppState>(store, repository, platform.logger)

let applyingSync = false

function dispatch(action: AppAction): void {
  const prev = store.getState()
  const next = rootReducer(prev, action)
  if (next === prev) return
  store.setState(next)
  if (!applyingSync) persistence.scheduleSave()
}

export function getGithubConfig(): GithubConfig | null {
  try {
    const raw = platform.config.get(GITHUB_CONFIG_KEY)
    if (!raw) return null
    const c = JSON.parse(raw) as Partial<GithubConfig>
    if (!c.owner || !c.repo || !c.token) return null
    return { owner: c.owner, repo: c.repo, token: c.token, path: c.path || 'state.json', branch: c.branch || 'main' }
  } catch {
    return null
  }
}

export function saveGithubConfig(c: GithubConfig | null): void {
  if (c) platform.config.set(GITHUB_CONFIG_KEY, JSON.stringify(c))
  else platform.config.remove(GITHUB_CONFIG_KEY)
}

export type GithubTestResult = 'ok' | 'empty' | 'auth' | 'rate' | 'error'

/** بررسی اتصال بدون نوشتن: اول وجود ریپو و دسترسی، سپس وجود فایل داده */
export async function testGithubConnection(c: GithubConfig): Promise<GithubTestResult> {
  try {
    await checkRepo(c)
    await pull(c)
    return 'ok'
  } catch (e) {
    if (e instanceof NotFoundError) return 'empty'
    if (e instanceof AuthError) return 'auth'
    if (e instanceof RateLimitError) return 'rate'
    return 'error'
  }
}

const syncService = createSyncService<AppState>({
  config: platform.config,
  lifecycle: platform.lifecycle,
  logger: platform.logger,
  configKey: GITHUB_CONFIG_KEY,
  getState: store.getState,
  subscribeState: store.subscribe,
  isApplyingSync: () => applyingSync,
  hasPendingSave: persistence.hasPendingSave,
  flushSave: persistence.flushSave,
  runSync: async () => {
    if (repository.isReadOnly) {
      return { kind: 'failed', message: 'نسخه‌ی داده‌ی محلی جدیدتر از این برنامه است؛ ابتدا برنامه را به‌روزرسانی کن' }
    }
    const cfg = getGithubConfig()
    if (!cfg) return { kind: 'failed', message: 'گیت‌هاب تنظیم نشده' }
    await persistence.flushSave()
    return runSync({
      codec: {
        migrate: migrateAppState,
        normalize: normalizeAppState,
        merge: mergeStates,
        sameData,
      },
      getLocal: store.getState,
      apply: (next) => {
        applyingSync = true
        try {
          store.setState(next)
          persistence.scheduleSave()
        } finally {
          applyingSync = false
        }
      },
      read: () => pull(cfg),
      write: (json, sha) => push(cfg, json, sha, `sync: ${new Date().toISOString()}`),
    })
  },
})

const reminderService = createReminderService<AppState>({
  getState: store.getState,
  subscribeState: store.subscribe,
  collectDue: dueNow,
  notifications: platform.notifications,
  config: platform.config,
  lifecycle: platform.lifecycle,
  logger: platform.logger,
})

const backupService = createBackupService<AppState>({
  backup: platform.backup,
  config: platform.config,
  getCurrentState: store.getState,
  parseBackup: (raw) => {
    const { data } = migrateAppState(raw)
    if (!Array.isArray(data.tasks)) throw new Error('bad file')
    return normalizeAppState(data)
  },
  applyState: (state) => store.setState(state),
  flushSave: persistence.flushSave,
  logger: platform.logger,
})

export const appRuntime = {
  platform,
  store,
  repository,
  persistence,
  syncService,
  reminderService,
  backupService,
  dispatch,
  describeSyncError: describeError,
}
