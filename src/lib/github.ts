// ─── کلاینت همگام‌سازی با GitHub ──────────────────────────────────────────────
// همه‌ی داده یک فایل JSON در یک ریپوی خصوصی است. از API استاندارد Contents استفاده
// می‌شود؛ نوشتن با sha انجام می‌شود تا تغییر دیگری بی‌صدا بازنویسی نشود.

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
  /** محتوای فایل ( متن ) */
  content: string
  /** sha همین نسخه؛ برای نوشتن بعدی لازم است */
  sha: string
}

/** فایل وجود ندارد ( 404 ) */
export class NotFoundError extends Error {
  constructor() {
    super('فایل داده در ریپو نیست')
  }
}

/** نسخه‌ی روی گیت‌هاب از وقتی خوانده شده عوض شده ( 409 ) */
export class ConflictError extends Error {
  constructor() {
    super('نسخه‌ی روی گیت‌هاب تغییر کرده است')
  }
}

export class AuthError extends Error {
  constructor(message = 'توکن یا نام ریپو درست نیست') {
    super(message)
  }
}

const API = 'https://api.github.com'

function apiUrl(c: GithubConfig, endpoint: string): string {
  return `${API}/repos/${c.owner}/${c.repo}/${endpoint}`
}

async function request(c: GithubConfig, endpoint: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(apiUrl(c, endpoint), {
    ...init,
    headers: {
      Authorization: `Bearer ${c.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...init.headers,
    },
  })
  return res
}

/** خواندن فایل داده؛ اگر نباشد NotFoundError */
export async function pull(c: GithubConfig): Promise<RemoteFile> {
  const res = await request(c, `contents/${c.path}?ref=${encodeURIComponent(c.branch)}`)
  if (res.status === 404) throw new NotFoundError()
  if (res.status === 401 || res.status === 403) throw new AuthError()
  if (res.status === 409) throw new ConflictError()
  if (!res.ok) throw new Error(`GitHub: HTTP ${res.status}`)
  const data = (await res.json()) as { content?: string; sha: string; encoding?: string }
  // API محتوا را base64 با خط جدید می‌دهد
  const b64 = (data.content ?? '').replace(/\s/g, '')
  const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
  return { content: new TextDecoder().decode(bytes), sha: data.sha }
}

/** متن UTF-8 → base64 ( تکه‌تکه، تا فایل بزرگ stack را پر نکند ) */
export function toBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  return btoa(bin)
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
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string }
    throw new Error(body.message ? `GitHub: ${body.message}` : `GitHub: HTTP ${res.status}`)
  }
  const data = (await res.json()) as { content: { sha: string } }
  return { content, sha: data.content.sha }
}

/** بررسی سریع اینکه تنظیمات درست است ( بدون نوشتن ) */
export async function testConnection(c: GithubConfig): Promise<'ok' | 'empty' | 'auth' | 'error'> {
  try {
    await pull(c)
    return 'ok'
  } catch (e) {
    if (e instanceof NotFoundError) return 'empty'
    if (e instanceof AuthError) return 'auth'
    return 'error'
  }
}
