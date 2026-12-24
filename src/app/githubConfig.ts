// ─── خواندن/نوشتن ایمن تنظیمات GitHub با جداسازی ConfigStore و SecretStore ─────
// مهاجرت یک‌باره از کلید قدیمی فقط پس از تأیید ذخیره‌ی موفق متادیتا و توکن، کلید قدیمی را پاک می‌کند.

import type { GithubConfig } from '../infrastructure/sync/github/githubClient'
import type { ConfigStore, SecretStore } from '../core/ports/storage'

export const GITHUB_META_KEY = 'cheshmak:github:meta'
export const GITHUB_TOKEN_KEY = 'cheshmak:github:token'
export const LEGACY_GITHUB_CONFIG_KEY = 'cheshmak:github'

export interface GithubConfigStore {
  get(): Promise<GithubConfig | null>
  save(c: GithubConfig | null): Promise<void>
}

export function createGithubConfigStore(
  config: ConfigStore,
  secrets: SecretStore,
): GithubConfigStore {
  /**
   * ذخیره‌ی مقاوم به شکست: اول توکن ( SecretStore ) و بعد متادیتا ( ConfigStore ).
   * get() فقط وقتی config را معتبر می‌داند که هر دو کلید موجود باشند، پس اگر نوشتن دوم شکست بخورد
   * ترکیب «متادیتای جدید + توکن قدیمی» شکل نمی‌گیرد: متادیتای قبلی به توکن تازه اشاره نمی‌کند.
   * در شکست، کلیدهای قبلی دست‌نخورده می‌مانند و خطا به فراخواننده می‌رسد.
   */
  async function save(c: GithubConfig | null): Promise<void> {
    if (c) {
      await secrets.set(GITHUB_TOKEN_KEY, c.token)
      await config.set(
        GITHUB_META_KEY,
        JSON.stringify({ owner: c.owner, repo: c.repo, path: c.path, branch: c.branch }),
      )
    } else {
      await config.remove(GITHUB_META_KEY)
      await secrets.remove(GITHUB_TOKEN_KEY)
    }
    // پاک‌سازی کلید قدیمی best-effort است تا نبود یا خطای localStorage پس از موفقیت عملیات اصلی، آن را خراب نکند
    try {
      await config.remove(LEGACY_GITHUB_CONFIG_KEY)
    } catch {
      /* پیکربندی اصلی قبلاً با موفقیت ثبت/حذف شده است */
    }
  }

  /** فقط خطای «JSON نامعتبر» را به «تنظیم نشده» تبدیل می‌کند؛ خطای ذخیره‌سازی عبور می‌کند */
  function parseMeta(raw: string): GithubConfig | null {
    try {
      const m = JSON.parse(raw) as Partial<GithubConfig>
      if (!m.owner || !m.repo) return null
      return {
        owner: m.owner,
        repo: m.repo,
        token: '',
        path: m.path || 'state.json',
        branch: m.branch || 'main',
      }
    } catch {
      return null
    }
  }

  async function get(): Promise<GithubConfig | null> {
    // خطای Storage عمداً بلعیده نمی‌شود: «تنظیم نشده» با «نتوانستم بخوانم» یکی نیست
    const [metaRaw, secretToken] = await Promise.all([
      config.get(GITHUB_META_KEY),
      secrets.get(GITHUB_TOKEN_KEY),
    ])
    if (metaRaw && secretToken) {
      const meta = parseMeta(metaRaw)
      return meta ? { ...meta, token: secretToken } : null
    }

    // مهاجرت یک‌باره از کلید قدیمی cheshmak:github بدون از دست دادن تنظیمات کاربر فعلی
    const legacyRaw = await config.get(LEGACY_GITHUB_CONFIG_KEY)
    if (!legacyRaw) return null
    const legacy = parseMeta(legacyRaw) as (GithubConfig & { token: string }) | null
    const legacyToken = (() => {
      try {
        return (JSON.parse(legacyRaw) as Partial<GithubConfig>).token
      } catch {
        return undefined
      }
    })()
    if (!legacy || !legacyToken) {
      try {
        await config.remove(LEGACY_GITHUB_CONFIG_KEY)
      } catch {
        /* پاک‌سازی رکورد ناقص قدیمی best-effort است */
      }
      return null
    }
    const migrated: GithubConfig = { ...legacy, token: legacyToken }
    await save(migrated)
    return migrated
  }

  return { get, save }
}
