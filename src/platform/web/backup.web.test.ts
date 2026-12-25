import { describe, expect, it } from 'vitest'
import { createWebBackup } from './backup.web'

describe('createWebBackup', () => {
  it('reports the export as a download, which is what the browser actually does', () => {
    expect(createWebBackup().exportMode).toBe('download')
  })
})
