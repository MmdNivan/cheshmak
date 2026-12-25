// ─── پشتیبان‌گیری وب ( دانلود Blob و انتخاب فایل JSON ) ───────────────────────

import type { BackupPort } from '../../core/ports/backup'

export function createWebBackup(): BackupPort {
  return {
    exportMode: 'download',

    async exportText(filename, content) {
      const blob = new Blob([content], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
    },

    importText() {
      return new Promise<string | null>((resolve) => {
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = 'application/json'
        input.onchange = () => {
          const file = input.files?.[0]
          if (!file) {
            resolve(null)
            return
          }
          void file.text().then(resolve, () => resolve(null))
        }
        input.oncancel = () => resolve(null)
        input.click()
      })
    },
  }
}
