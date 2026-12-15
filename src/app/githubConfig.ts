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
  async function save(c: GithubConfig | null): Promise<void> {
    if (c) {
      await Promise.all([
        config.set(
          GITHUB_META_KEY,
          JSON.stringify({ owner: c.owner, repo: c.repo, path: c.path, branch: c.branch }),
        ),
        secrets.set(GITHUB_TOKEN_KEY, c.token),
      ])
    } else {
      await Promise.all([
        config.remove(GITHUB_META_KEY),
        secrets.remove(GITHUB_TOKEN_KEY),
      ])
    }
    // پاک‌سازی کلید قدیمی best-effort است تا نبود یا خطای localStorage پس از موفقیت عملیات اصلی، آن را خراب نکند
    try {
      await config.remove(LEGACY_GITHUB_CONFIG_KEY)
    } catch {
      /* پیکربندی اصلی قبلاً با موفقیت ثبت/حذف شده است */
    }
  }

  async function get(): Promise<GithubConfig | null> {
    try {
      const [metaRaw, secretToken] = await Promise.all([
        config.get(GITHUB_META_KEY),
        secrets.get(GITHUB_TOKEN_KEY),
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
      const legacyRaw = await config.get(LEGACY_GITHUB_CONFIG_KEY)
      if (!legacyRaw) return null
      const legacy = JSON.parse(legacyRaw) as Partial<GithubConfig>
      if (!legacy.owner || !legacy.repo || !legacy.token) {
        try {
          await config.remove(LEGACY_GITHUB_CONFIG_KEY)
        } catch {
          /* پاک‌سازی رکورد ناقص قدیمی best-effort است */
        }
        return null
      }
      const migrated: GithubConfig = {
        owner: legacy.owner,
        repo: legacy.repo,
        token: legacy.token,
        path: legacy.path || 'state.json',
        branch: legacy.branch || 'main',
      }
      await save(migrated)
      return migrated
    } catch {
      return null
    }
  }

  return { get, save }
}
