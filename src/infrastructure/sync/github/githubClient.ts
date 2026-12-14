// ─── کلاینت همگام‌سازی با GitHub Contents API ─────────────────────────────────
// همه‌ی داده یک فایل JSON در یک ریپوی خصوصی است. نوشتن با sha انجام می‌شود تا
// تغییر دستگاه دیگر بی‌صدا بازنویسی نشود.

import { AuthError, ConflictError, NotFoundError, UnprocessableError } from '../../../core/errors'

export interface GithubConfig {
  owner: string
  repo: string
  /** مسیر فایل داده در ریپو */
  path: string
  branch: string
  /** توکن fine-grained با دسترسی Contents به همین ریپو */
  token: string
}

export interface RemoteFile {
  /** محتوای فایل ( متن UTF-8 ) */
  content: string
  /** sha همین نسخه؛ برای نوشتن بعدی لازم است */
  sha: string
}

const API = 'https://api.github.com'

function apiUrl(c: GithubConfig, endpoint: string): string {
  return `${API}/repos/${c.owner}/${c.repo}/${endpoint}`
}

async function request(c: GithubConfig, endpoint: string, init: RequestInit = {}): Promise<Response> {
  return fetch(apiUrl(c, endpoint), {
    ...init,
    headers: {
      Authorization: `Bearer ${c.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...init.headers,
    },
  })
}

/** base64 ( با یا بدون خط جدید ) → متن UTF-8 */
export function fromBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s/g, '')
  const bytes = Uint8Array.from(atob(clean), (ch) => ch.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

/** متن UTF-8 → base64 ( تکه‌تکه، تا فایل بزرگ stack را پر نکند ) */
export function toBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  return btoa(bin)
}

/** خواندن فایل داده؛ اگر نباشد NotFoundError */
export async function pull(c: GithubConfig): Promise<RemoteFile> {
  const res = await request(c, `contents/${c.path}?ref=${encodeURIComponent(c.branch)}`)
  if (res.status === 404) throw new NotFoundError()
  if (res.status === 401 || res.status === 403) throw new AuthError()
  if (res.status === 409) throw new ConflictError()
  if (res.status === 422) throw new UnprocessableError()
  if (!res.ok) throw new Error(`GitHub: HTTP ${res.status}`)
  const data = (await res.json()) as { content?: string; sha: string; encoding?: string }
  if (data.encoding === 'none' || !data.content) {
    throw new UnprocessableError('حجم فایل داده روی گیت‌هاب از حد مجاز API گذشته است')
  }
  return { content: fromBase64Utf8(data.content), sha: data.sha }
}

/** نوشتن فایل داده؛ sha نسخه‌ای که خوانده‌ایم را بدهید تا تغییر دیگری بازنویسی نشود */
export async function push(c: GithubConfig, content: string, sha: string | undefined, message = 'sync: update state'): Promise<RemoteFile> {
  const res = await request(c, `contents/${c.path}`, {
    method: 'PUT',
    body: JSON.stringify({
      message,
      content: toBase64Utf8(content),
      branch: c.branch,
      ...(sha ? { sha } : {}),
    }),
  })
  if (res.status === 409) throw new ConflictError()
  if (res.status === 401 || res.status === 403) throw new AuthError()
  if (res.status === 422) {
    const body = (await res.json().catch(() => ({}))) as { message?: string }
    throw new UnprocessableError(body.message ? `GitHub: ${body.message}` : undefined)
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string }
    throw new Error(body.message ? `GitHub: ${body.message}` : `GitHub: HTTP ${res.status}`)
  }
  const data = (await res.json()) as { content: { sha: string } }
  return { content, sha: data.content.sha }
}
