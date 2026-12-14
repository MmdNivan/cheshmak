// ─── Composition Root: تنها محل ساخت و سیم‌کشی وابستگی‌های پلتفرم، Infra و App ─

import { TimeoutError } from '../core/errors'
import { createBackupService } from '../application/backupService'
import { createTodayStore } from '../application/clock/todayStore'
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
import { dueNow, upcoming } from './state/reminders'
import { emptyState, rootReducer } from './state/rootReducer'
import type { AppAction, AppState } from './state/types'

const GITHUB_META_KEY = 'cheshmak:github:meta'
const GITHUB_TOKEN_KEY = 'cheshmak:github:token'
const LEGACY_GITHUB_CONFIG_KEY = 'cheshmak:github'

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

/** خواندن تنظیمات GitHub با جداسازی متادیتا ( ConfigStore ) و توکن ( SecretStore ) + مهاجرت یک‌باره‌ی کلید قدیمی */
export async function getGithubConfig(): Promise<GithubConfig | null> {
  try {
    const [metaRaw, secretToken] = await Promise.all([
      platform.config.get(GITHUB_META_KEY),
      platform.secrets.get(GITHUB_TOKEN_KEY),
    ])
    if (metaRaw && secretToken) {
      const m = JSON.parse(metaRaw) as Partial<GithubConfig>
      if (!m.owner || !m.repo) return null
      return {
        owner: m.owner,
        repo: m.repo,
        token: secretToken,
        path: m.path || 'state.json',
        branch: m.branch || 'main',
      }
    }

    // مهاجرت یک‌باره از کلید قدیمی cheshmak:github بدون از دست دادن تنظیمات کاربر فعلی
    const legacyRaw = await platform.config.get(LEGACY_GITHUB_CONFIG_KEY)
    if (!legacyRaw) return null
    const legacy = JSON.parse(legacyRaw) as Partial<GithubConfig>
    if (!legacy.owner || !legacy.repo || !legacy.token) {
      await platform.config.remove(LEGACY_GITHUB_CONFIG_KEY)
      return null
    }
    const migrated: GithubConfig = {
      owner: legacy.owner,
      repo: legacy.repo,
      token: legacy.token,
      path: legacy.path || 'state.json',
      branch: legacy.branch || 'main',
    }
    await saveGithubConfig(migrated)
    await platform.config.remove(LEGACY_GITHUB_CONFIG_KEY)
    return migrated
  } catch {
    return null
  }
}

export async function saveGithubConfig(c: GithubConfig | null): Promise<void> {
  if (c) {
    await Promise.all([
      platform.config.set(
        GITHUB_META_KEY,
        JSON.stringify({ owner: c.owner, repo: c.repo, path: c.path, branch: c.branch }),
      ),
      platform.secrets.set(GITHUB_TOKEN_KEY, c.token),
    ])
  } else {
    await Promise.all([
      platform.config.remove(GITHUB_META_KEY),
      platform.secrets.remove(GITHUB_TOKEN_KEY),
    ])
  }
  await platform.config.remove(LEGACY_GITHUB_CONFIG_KEY)
}

/** برای سازگاری syncService: فقط وجود تنظیمات معتبر را بررسی می‌کند ( بدون افشای توکن ) */
async function hasGithubConfig(): Promise<boolean> {
  return (await getGithubConfig()) !== null
}

export type GithubTestResult = 'ok' | 'empty' | 'auth' | 'rate' | 'timeout' | 'error'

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
    if (e instanceof TimeoutError) return 'timeout'
    return 'error'
  }
}

const syncService = createSyncService<AppState>({
  config: platform.config,
  lifecycle: platform.lifecycle,
  logger: platform.logger,
  hasConfig: hasGithubConfig,
  getState: store.getState,
  subscribeState: store.subscribe,
  isApplyingSync: () => applyingSync,
  hasPendingSave: persistence.hasPendingSave,
  flushSave: persistence.flushSave,
  runSync: async ({ isStale }) => {
    if (repository.isReadOnly) {
      return { kind: 'failed', message: 'نسخه‌ی داده‌ی محلی جدیدتر از این برنامه است؛ ابتدا برنامه را به‌روزرسانی کن' }
    }
    const cfg = await getGithubConfig()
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
      isStale,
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

const todayStore = createTodayStore({ lifecycle: platform.lifecycle })

const reminderService = createReminderService<AppState>({
  getState: store.getState,
  subscribeState: store.subscribe,
  collectDue: dueNow,
  collectUpcoming: (state, now) => upcoming(state, now),
  notifications: platform.notifications,
  config: platform.config,
  lifecycle: platform.lifecycle,
  logger: platform.logger,
})

const backupService = createBackupService<AppState>({
  backup: platform.backup,
  storage: platform.storage,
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
  todayStore,
  repository,
  persistence,
  syncService,
  reminderService,
  backupService,
  dispatch,
  getGithubConfig,
  saveGithubConfig,
  describeSyncError: describeError,
}
