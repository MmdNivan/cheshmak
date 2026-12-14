// ─── کلاینت همگام‌سازی با GitHub Contents API ─────────────────────────────────
// همه‌ی داده یک فایل JSON در یک ریپوی خصوصی است. نوشتن با sha انجام می‌شود تا
// تغییر دستگاه دیگر بی‌صدا بازنویسی نشود.

import {
  AuthError,
  ConflictError,
  NotFoundError,
  RateLimitError,
  ServerError,
  TimeoutError,
  UnprocessableError,
} from '../../../core/errors'

export interface GithubConfig {
  owner: string
  repo: string
  /** مسیر فایل داده در ریپو */
  path: string
  branch: string
  /** توکن fine-grained با دسترسی Contents به همین ریپو */
  token: string
}

export interface GithubTimeouts {
  /** مهلت درخواست‌های خواندن ( checkRepo / pull ) به میلی‌ثانیه */
  readMs?: number
  /** مهلت درخواست نوشتن ( push ) به میلی‌ثانیه */
  writeMs?: number
}

export interface RemoteFile {
  /** محتوای فایل ( متن UTF-8 ) */
  content: string
  /** sha همین نسخه؛ برای نوشتن بعدی لازم است */
  sha: string
}

const API = 'https://api.github.com'
const DEFAULT_READ_TIMEOUT_MS = 15_000
const DEFAULT_WRITE_TIMEOUT_MS = 30_000

function apiUrl(c: GithubConfig, endpoint: string): string {
  return `${API}/repos/${c.owner}/${c.repo}/${endpoint}`
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  const externalSignal = init.signal
  const onExternalAbort = () => controller.abort()
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort()
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true })
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (e) {
    if (timedOut) throw new TimeoutError()
    throw e
  } finally {
    clearTimeout(timer)
    externalSignal?.removeEventListener('abort', onExternalAbort)
  }
}

async function request(
  c: GithubConfig,
  endpoint: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_READ_TIMEOUT_MS,
): Promise<Response> {
  return fetchWithTimeout(
    apiUrl(c, endpoint),
    {
      ...init,
      headers: {
        Authorization: `Bearer ${c.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
        ...init.headers,
      },
    },
    timeoutMs,
  )
}

async function readErrorBody(res: Response): Promise<{ message?: string }> {
  try {
    const data = (await res.json()) as { message?: unknown }
    return typeof data.message === 'string' ? { message: data.message } : {}
  } catch {
    return {}
  }
}

function parseRateLimitReset(res: Response): number | undefined {
  const raw = res.headers.get('X-RateLimit-Reset')
  if (!raw) return undefined
  const sec = Number(raw)
  return Number.isFinite(sec) && sec > 0 ? sec * 1000 : undefined
}

/** نگاشت خطاهای مشترک GitHub با تفکیک 401، 403 دسترسی، 403/429 محدودیت، 409، 422 و 5xx */
async function throwForStatus(res: Response, context: 'repo' | 'pull' | 'push'): Promise<never> {
  const body = await readErrorBody(res)
  const msg = body.message

  if (res.status === 401) {
    throw new AuthError('توکن گیت‌هاب نامعتبر یا منقضی است')
  }
  if (res.status === 429 || (res.status === 403 && (res.headers.get('X-RateLimit-Remaining') === '0' || (msg && /rate limit/i.test(msg))))) {
    throw new RateLimitError(undefined, parseRateLimitReset(res))
  }
  if (res.status === 403) {
    throw new AuthError('دسترسی توکن به این ریپو یا فایل کافی نیست')
  }
  if (res.status === 404) {
    throw new NotFoundError(context === 'repo' ? 'ریپو پیدا نشد یا توکن به آن دسترسی ندارد' : undefined)
  }
  if (res.status === 409) {
    throw new ConflictError()
  }
  if (res.status === 422) {
    throw new UnprocessableError(msg ? `GitHub: ${msg}` : undefined)
  }
  if (res.status >= 500) {
    throw new ServerError(res.status, msg ? `GitHub (${res.status}): ${msg}` : undefined)
  }
  throw new Error(msg ? `GitHub: ${msg}` : `GitHub: HTTP ${res.status}`)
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

/** بررسی وجود ریپو و معتبر بودن دسترسی ( برای رفع ابهام 404 در تست اتصال ) */
export async function checkRepo(c: GithubConfig, timeouts: GithubTimeouts = {}): Promise<void> {
  const res = await request(c, '', {}, timeouts.readMs ?? DEFAULT_READ_TIMEOUT_MS)
  if (!res.ok) await throwForStatus(res, 'repo')
}

/** خواندن فایل داده؛ اگر نباشد NotFoundError */
export async function pull(c: GithubConfig, timeouts: GithubTimeouts = {}): Promise<RemoteFile> {
  const res = await request(
    c,
    `contents/${c.path}?ref=${encodeURIComponent(c.branch)}`,
    {},
    timeouts.readMs ?? DEFAULT_READ_TIMEOUT_MS,
  )
  if (!res.ok) await throwForStatus(res, 'pull')
  const data = (await res.json()) as { content?: string; sha: string; encoding?: string }
  if (data.encoding === 'none' || !data.content) {
    throw new UnprocessableError('حجم فایل داده روی گیت‌هاب از حد مجاز API گذشته است')
  }
  return { content: fromBase64Utf8(data.content), sha: data.sha }
}

/** نوشتن فایل داده؛ sha نسخه‌ای که خوانده‌ایم را بدهید تا تغییر دیگری بازنویسی نشود */
export async function push(
  c: GithubConfig,
  content: string,
  sha: string | undefined,
  message = 'sync: update state',
  timeouts: GithubTimeouts = {},
): Promise<RemoteFile> {
  const res = await request(
    c,
    `contents/${c.path}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        message,
        content: toBase64Utf8(content),
        branch: c.branch,
        ...(sha ? { sha } : {}),
      }),
    },
    timeouts.writeMs ?? DEFAULT_WRITE_TIMEOUT_MS,
  )
  if (!res.ok) await throwForStatus(res, 'push')
  const data = (await res.json()) as { content: { sha: string } }
  return { content, sha: data.content.sha }
}
