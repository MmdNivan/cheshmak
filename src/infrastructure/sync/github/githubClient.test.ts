import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthError, ConflictError, NotFoundError, RateLimitError, ServerError, TimeoutError, UnprocessableError } from '../../../core/errors'
import { checkRepo, fromBase64Utf8, pull, push, toBase64Utf8, type GithubConfig } from './githubClient'

const cfg: GithubConfig = {
  owner: 'user',
  repo: 'cheshmak-data',
  path: 'state.json',
  branch: 'main',
  token: 'ghp_test_token',
}

function mockResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return new Response(text, { status, headers: { 'Content-Type': 'application/json', ...headers } })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('base64 utf8 helpers', () => {
  it('round-trips Persian UTF-8 text', () => {
    const text = 'سلام چشمک! 🎉'
    expect(fromBase64Utf8(toBase64Utf8(text))).toBe(text)
  })
})

describe('githubClient error classification', () => {
  it('checkRepo distinguishes valid repo, 401 expired token, 403 forbidden, 404 missing repo, and 403 rate limit', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => mockResponse(200, { full_name: 'user/cheshmak-data' })))
    await expect(checkRepo(cfg)).resolves.toBeUndefined()

    vi.stubGlobal('fetch', vi.fn(async () => mockResponse(401, { message: 'Bad credentials' })))
    await expect(checkRepo(cfg)).rejects.toThrow(AuthError)
    await expect(checkRepo(cfg)).rejects.toThrow(/منقضی/)

    vi.stubGlobal('fetch', vi.fn(async () => mockResponse(403, { message: 'Resource not accessible' })))
    await expect(checkRepo(cfg)).rejects.toThrow(AuthError)

    vi.stubGlobal('fetch', vi.fn(async () => mockResponse(404, { message: 'Not Found' })))
    await expect(checkRepo(cfg)).rejects.toThrow(NotFoundError)

    vi.stubGlobal('fetch', vi.fn(async () => mockResponse(403, { message: 'API rate limit exceeded' }, { 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': '1800000000' })))
    try {
      await checkRepo(cfg)
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(RateLimitError)
      expect((e as RateLimitError).resetAt).toBe(1800000000 * 1000)
    }
  })

  it('pull decodes content and surfaces 422 message from GitHub JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => mockResponse(200, { content: toBase64Utf8('{"ok":true}'), sha: 'abc', encoding: 'base64' })))
    await expect(pull(cfg)).resolves.toEqual({ content: '{"ok":true}', sha: 'abc' })

    vi.stubGlobal('fetch', vi.fn(async () => mockResponse(422, { message: 'Invalid ref' })))
    await expect(pull(cfg)).rejects.toThrow(UnprocessableError)
    await expect(pull(cfg)).rejects.toThrow('GitHub: Invalid ref')
  })

  it('push maps 409 to ConflictError, 429 to RateLimitError, and 422 to UnprocessableError with message', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => mockResponse(409, { message: 'Conflict' })))
    await expect(push(cfg, '{}', 'sha1')).rejects.toThrow(ConflictError)

    vi.stubGlobal('fetch', vi.fn(async () => mockResponse(429, { message: 'You have exceeded a secondary rate limit' })))
    await expect(push(cfg, '{}', 'sha1')).rejects.toThrow(RateLimitError)

    vi.stubGlobal('fetch', vi.fn(async () => mockResponse(422, { message: 'File too large' })))
    await expect(push(cfg, '{}', 'sha1')).rejects.toThrow('GitHub: File too large')

    vi.stubGlobal('fetch', vi.fn(async () => mockResponse(502, { message: 'Bad Gateway' })))
    await expect(push(cfg, '{}', 'sha1')).rejects.toThrow(ServerError)
  })

  it('aborts stalled requests with TimeoutError using distinct read/write timeouts', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('Aborted')
            err.name = 'AbortError'
            reject(err)
          })
        }),
      ),
    )

    await expect(pull(cfg, { readMs: 20 })).rejects.toThrow(TimeoutError)
    await expect(push(cfg, '{}', undefined, 'msg', { writeMs: 25 })).rejects.toThrow(TimeoutError)
  })
})
