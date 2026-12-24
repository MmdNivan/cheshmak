import { Check, Cloud, CloudOff, Loader2, RefreshCw, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { appRuntime, getGithubConfig, saveGithubConfig, testGithubConnection, type GithubTestResult } from '../../../app/bootstrap'
import { useSync } from '../../../app/state/hooks'
import type { GithubConfig } from '../../../infrastructure/sync/github/githubClient'

const TEST_LABEL: Record<GithubTestResult, string> = {
  ok: 'اتصال برقرار است؛ فایل داده پیدا شد',
  empty: 'اتصال برقرار است؛ فایل داده هنوز نیست ( با اولین همگام‌سازی ساخته می‌شود )',
  auth: 'ریپو پیدا نشد یا توکن منقضی/بی‌دسترسی است',
  rate: 'محدودیت تعداد درخواست گیت‌هاب اعمال شده؛ کمی بعد دوباره تلاش کن',
  timeout: 'پاسخ گیت‌هاب بیش از حد طول کشید؛ اتصال اینترنت را بررسی کن و دوباره تلاش کن',
  error: 'اتصال برقرار نشد ( اینترنت یا نام ریپو را بررسی کن )',
}

/** متن فارسی وضعیت همگام‌سازی */
function statusText(s: ReturnType<typeof useSync>): string {
  if (s.status === 'syncing') return 'در حال همگام‌سازی…'
  if (s.status === 'error') return s.message
  if (s.status === 'ok') {
    const time = new Date(s.lastSyncAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
    return `${s.message} · ${time}`
  }
  return 'هنوز همگام‌سازی نشده'
}

export function GithubSection() {
  const sync = useSync()
  const [saved, setSaved] = useState<GithubConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [owner, setOwner] = useState('')
  const [repo, setRepo] = useState('')
  const [token, setToken] = useState('')
  const [test, setTest] = useState<GithubTestResult | null>(null)
  const [testing, setTesting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const configured = Boolean(saved)

  // خواندن تنظیمات ممکن است به خطای ذخیره‌سازی بخورد؛ «نمی‌توانم بخوانم» با «تنظیم نشده» یکی نیست
  const loadConfig = () => {
    let active = true
    setLoading(true)
    setLoadFailed(false)
    void getGithubConfig().then(
      (cfg) => {
        if (!active) return
        setSaved(cfg)
        setOwner(cfg?.owner ?? '')
        setRepo(cfg?.repo ?? '')
        setToken(cfg?.token ?? '')
        setLoading(false)
      },
      () => {
        if (!active) return
        setLoadFailed(true)
        setLoading(false)
      },
    )
    return () => {
      active = false
    }
  }

  useEffect(() => loadConfig(), [])

  const current = (): GithubConfig => ({ owner: owner.trim(), repo: repo.trim(), token: token.trim(), path: 'state.json', branch: 'main' })

  const runTest = async () => {
    setTesting(true)
    setNotice(null)
    setTest(await testGithubConnection(current()))
    setTesting(false)
  }

  const save = async () => {
    const cfg = current()
    setNotice(null)
    try {
      await saveGithubConfig(cfg)
    } catch {
      setNotice('ذخیره‌ی تنظیمات گیت‌هاب روی دستگاه ناموفق بود؛ دوباره تلاش کن')
      return
    }
    setSaved(cfg)
    setTest(null)
    const res = await appRuntime.syncService.notifyConfigChanged()
    if (!res.ok && res.message) setNotice(res.message)
  }

  const disconnect = async () => {
    setNotice(null)
    try {
      await saveGithubConfig(null)
    } catch {
      setNotice('قطع اتصال روی دستگاه ناموفق بود؛ دوباره تلاش کن')
      return
    }
    await appRuntime.syncService.notifyConfigChanged()
    setSaved(null)
    setOwner('')
    setRepo('')
    setToken('')
    setTest(null)
    setNotice(null)
  }

  if (loadFailed) {
    return (
      <>
        <div className="section-title">همگام‌سازی با GitHub</div>
        <div className="card">
          <div className="row-item">
            <span style={{ color: 'var(--danger)', fontSize: 13 }}>
              تنظیمات گیت‌هاب از حافظه‌ی دستگاه خوانده نشد. اگر تنظیماتی داشتی هنوز پاک نشده است.
            </span>
          </div>
          <div className="row">
            <button type="button" className="btn" onClick={loadConfig}>
              <RefreshCw size={16} /> تلاش مجدد
            </button>
          </div>
        </div>
      </>
    )
  }

  if (loading) {
    return (
      <>
        <div className="section-title">همگام‌سازی با GitHub</div>
        <div className="card">
          <div className="row-item">
            <span style={{ color: 'var(--text-2)', fontSize: 13 }}>در حال خواندن تنظیمات…</span>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <div className="section-title">همگام‌سازی با GitHub</div>
      <div className="card">
        {!configured ? (
          <div className="quick form" style={{ marginBottom: 0 }}>
            <input className="field" aria-label="نام کاربری" placeholder="نام کاربری GitHub" value={owner} autoCapitalize="off" autoCorrect="off" onChange={(e) => setOwner(e.target.value)} />
            <input className="field" aria-label="نام ریپو" placeholder="نام ریپو ( خصوصی )" value={repo} autoCapitalize="off" autoCorrect="off" onChange={(e) => setRepo(e.target.value)} />
            <input className="field" aria-label="توکن" type="password" placeholder="توکن دسترسی ( fine-grained )" value={token} onChange={(e) => setToken(e.target.value)} />
            <p className="hint">
              ساخت توکن: وارد اکانت <bdi>GitHub</bdi> شو، به بخش <bdi>Settings</bdi> و از آنجا به <bdi>Developer settings</bdi> و بعد <bdi>Personal access tokens</bdi> برو، توکنی از نوع <bdi>fine-grained</bdi> بساز و فقط دسترسی <bdi>Contents: Read and write</bdi> را روی همان ریپو بده.
            </p>
            <p className="hint">
              شاخه <bdi>main</bdi> و فایل <bdi>state.json</bdi> به‌صورت پیش‌فرض استفاده می‌شوند؛ فایل در اولین همگام‌سازی ساخته می‌شود.
            </p>
            <div className="row">
              <button type="button" className="btn" disabled={testing || !owner || !repo || !token} onClick={() => void runTest()}>
                {testing ? <Loader2 size={16} className="spin" /> : <Check size={16} />} تست اتصال
              </button>
              <button type="button" className="btn primary" disabled={!owner || !repo || !token} onClick={() => void save()}>
                ذخیره
              </button>
            </div>
            {test && <p style={{ fontSize: 13, color: test === 'ok' || test === 'empty' ? 'var(--accent)' : 'var(--danger)', margin: 0 }}>{TEST_LABEL[test]}</p>}
            {notice && <p style={{ fontSize: 13, color: 'var(--danger)', margin: 0 }}>{notice}</p>}
          </div>
        ) : (
          <>
            <div className="row-item">
              <span>
                <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{saved!.owner}/{saved!.repo}</span>
                <br />
                <small style={{ color: 'var(--text-2)' }}>{statusText(sync)}</small>
              </span>
              <button type="button" className="btn" disabled={sync.status === 'syncing'} onClick={() => void appRuntime.syncService.syncNow()}>
                <RefreshCw size={16} className={sync.status === 'syncing' ? 'spin' : undefined} />
                {sync.status === 'syncing' ? 'صبر کن' : 'همگام'}
              </button>
            </div>
            <div className="row-item">
              <span style={{ color: 'var(--text-2)', fontSize: 13 }}>
                {sync.status === 'ok' ? <><Cloud size={14} /> آخرین همگام‌سازی موفق</> : <><CloudOff size={14} /> داده‌ها فقط روی این دستگاه</>}
              </span>
              <button type="button" className="btn danger" onClick={() => void disconnect()}><X size={16} /> قطع اتصال</button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
