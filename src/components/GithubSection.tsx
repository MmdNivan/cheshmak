import { Check, Cloud, CloudOff, Loader2, RefreshCw, X } from 'lucide-react'
import { useState } from 'react'
import { getConfig, saveConfig, syncNow, testGithub, useSync } from '../lib/sync'
import type { TestResult } from '../lib/sync'

const TEST_LABEL: Record<TestResult, string> = {
  ok: 'اتصال برقرار است؛ فایل داده پیدا شد',
  empty: 'اتصال برقرار است؛ فایل داده هنوز نیست ( با اولین همگام‌سازی ساخته می‌شود )',
  auth: 'توکن یا دسترسی به ریپو درست نیست',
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
  const saved = getConfig()
  const [owner, setOwner] = useState(saved?.owner ?? '')
  const [repo, setRepo] = useState(saved?.repo ?? '')
  const [token, setToken] = useState(saved?.token ?? '')
  const [test, setTest] = useState<TestResult | null>(null)
  const [testing, setTesting] = useState(false)
  const configured = Boolean(saved)

  const current = () => ({ owner: owner.trim(), repo: repo.trim(), token: token.trim(), path: 'state.json', branch: 'main' })

  const runTest = async () => {
    setTesting(true)
    setTest(await testGithub(current()))
    setTesting(false)
  }

  const save = async () => {
    saveConfig(current())
    setTest(null)
  }

  const disconnect = () => {
    saveConfig(null)
    setOwner('')
    setRepo('')
    setToken('')
    setTest(null)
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
          </div>
        ) : (
          <>
            <div className="row-item">
              <span>
                <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{saved!.owner}/{saved!.repo}</span>
                <br />
                <small style={{ color: 'var(--text-2)' }}>{statusText(sync)}</small>
              </span>
              <button type="button" className="btn" disabled={sync.status === 'syncing'} onClick={() => void syncNow()}>
                <RefreshCw size={16} className={sync.status === 'syncing' ? 'spin' : undefined} />
                {sync.status === 'syncing' ? 'صبر کن' : 'همگام'}
              </button>
            </div>
            <div className="row-item">
              <span style={{ color: 'var(--text-2)', fontSize: 13 }}>
                {sync.status === 'ok' ? <><Cloud size={14} /> آخرین همگام‌سازی موفق</> : <><CloudOff size={14} /> داده‌ها فقط روی این دستگاه</>}
              </span>
              <button type="button" className="btn danger" onClick={disconnect}><X size={16} /> قطع اتصال</button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
