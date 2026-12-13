// ─── سرور شبیه‌ساز GitHub Contents API برای تست محلی همگام‌سازی ───────────────────
// رفتار واقعی را تقلید می‌کند: base64، sha، 404، 409 و 401.
// اجرا: node scripts/fake-github.mjs   ( پورت 8787 )

import { createServer } from 'node:http'
import { createHash } from 'node:crypto'

const PORT = 8787
const TOKEN = 'fake-token-123'
let file = null // { content, sha }
let failNext = 0

const shaOf = (s) => createHash('sha1').update(s).digest('hex')
const send = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*' })
  res.end(JSON.stringify(body))
}

createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  // مرورگر قبل از PUT یک preflight می‌فرستد
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,PUT,OPTIONS',
    })
    return res.end()
  }
  if (url.searchParams.get('control') === 'conflict') { failNext = 1; return send(res, 200, { ok: true }) }
  if (url.searchParams.get('control') === 'reset') { file = null; failNext = 0; return send(res, 200, { ok: true }) }
  if (url.searchParams.get('control') === 'peek') return send(res, 200, file ? { sha: file.sha, content: file.content } : null)

  if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(res, 401, { message: 'Bad credentials' })

  if (req.method === 'GET') {
    if (!file) return send(res, 404, { message: 'Not Found' })
    return send(res, 200, {
      type: 'file', encoding: 'base64', sha: file.sha,
      // مثل گیت‌هاب: محتوا base64 است و هر ۶۰ کاراکتر یک خط جدید دارد
      content: file.b64.match(/.{1,60}/g).join('\n'),
    })
  }

  if (req.method === 'PUT') {
    let body = ''
    req.on('data', (c) => { body += c })
    req.on('end', () => {
      const { content, sha, message } = JSON.parse(body)
      if (failNext > 0) { failNext--; return send(res, 409, { message: 'sha does not match' }) }
      // مثل گیت‌هاب: اگر فایل هست و sha داده نشده یا غلط است → 409
      if (file && sha !== file.sha) return send(res, 409, { message: 'sha does not match' })
      const decoded = Buffer.from(content, 'base64').toString('utf8')
      file = { content: decoded, b64: content, sha: shaOf(decoded + Date.now()) }
      console.log(`PUT "${message}" → ${decoded.length} chars, sha ${file.sha.slice(0, 7)}`)
      send(res, 200, { content: { sha: file.sha }, commit: { message } })
    })
  }
}).listen(PORT, '127.0.0.1', () => console.log(`fake github on http://127.0.0.1:${PORT}`))
