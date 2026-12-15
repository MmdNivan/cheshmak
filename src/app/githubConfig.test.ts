import { describe, expect, it } from 'vitest'
import { StorageError } from '../core/errors'
import type { ConfigStore, SecretStore } from '../core/ports/storage'
import {
  createGithubConfigStore,
  GITHUB_META_KEY,
  GITHUB_TOKEN_KEY,
  LEGACY_GITHUB_CONFIG_KEY,
} from './githubConfig'

function memoryStores() {
  const cfg = new Map<string, string>()
  const sec = new Map<string, string>()
  let failCfgSet = false
  let failSecSet = false
  let failRemove = false

  const config: ConfigStore = {
    get: async (k) => cfg.get(k) ?? null,
    set: async (k, v) => {
      if (failCfgSet) throw new StorageError('cfg write failed')
      cfg.set(k, v)
    },
    remove: async (k) => {
      if (failRemove) throw new StorageError('remove failed')
      cfg.delete(k)
    },
  }
  const secrets: SecretStore = {
    get: async (k) => sec.get(k) ?? null,
    set: async (k, v) => {
      if (failSecSet) throw new StorageError('secret write failed')
      sec.set(k, v)
    },
    remove: async (k) => {
      if (failRemove) throw new StorageError('remove failed')
      sec.delete(k)
    },
  }

  return {
    cfg,
    sec,
    config,
    secrets,
    setFailCfgSet: (v: boolean) => { failCfgSet = v },
    setFailSecSet: (v: boolean) => { failSecSet = v },
    setFailRemove: (v: boolean) => { failRemove = v },
  }
}

describe('createGithubConfigStore', () => {
  it('migrates legacy config and removes legacy key only after both new keys are written', async () => {
    const { cfg, sec, config, secrets, setFailSecSet } = memoryStores()
    const legacyPayload = JSON.stringify({ owner: 'ali', repo: 'notes', token: 'ghp_secret', path: 'data.json', branch: 'dev' })
    cfg.set(LEGACY_GITHUB_CONFIG_KEY, legacyPayload)

    const store = createGithubConfigStore(config, secrets)

    // شکست در نوشتن SecretStore: کلید قدیمی هرگز نباید پاک شود
    setFailSecSet(true)
    expect(await store.get()).toBeNull()
    expect(cfg.get(LEGACY_GITHUB_CONFIG_KEY)).toBe(legacyPayload)

    // با رفع خطا، مهاجرت کامل می‌شود، توکن در SecretStore می‌نشیند و کلید قدیمی پاک می‌شود
    setFailSecSet(false)
    const migrated = await store.get()
    expect(migrated).toEqual({ owner: 'ali', repo: 'notes', token: 'ghp_secret', path: 'data.json', branch: 'dev' })
    expect(sec.get(GITHUB_TOKEN_KEY)).toBe('ghp_secret')
    expect(cfg.has(GITHUB_META_KEY)).toBe(true)
    expect(cfg.has(LEGACY_GITHUB_CONFIG_KEY)).toBe(false)
  })

  it('propagates storage errors on save and disconnect so UI can surface them', async () => {
    const { config, secrets, setFailSecSet, setFailRemove } = memoryStores()
    const store = createGithubConfigStore(config, secrets)
    const sample = { owner: 'u', repo: 'r', token: 't', path: 'state.json', branch: 'main' }

    setFailSecSet(true)
    await expect(store.save(sample)).rejects.toThrow(StorageError)

    setFailSecSet(false)
    await store.save(sample)
    expect(await store.get()).toEqual(sample)

    setFailRemove(true)
    await expect(store.save(null)).rejects.toThrow(StorageError)
  })
})
