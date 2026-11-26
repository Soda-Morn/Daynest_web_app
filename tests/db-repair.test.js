import { afterEach, describe, expect, it } from 'vitest'
import { closeDb, getAll, LOCAL_DB_NAME, openDb, useDatabase } from '@/services/db'

/** Creates a database at `version` that has only the given stores (a half-finished upgrade). */
function makeBroken(name, version, stores, seed) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version)
    req.onupgradeneeded = () => {
      for (const s of stores) req.result.createObjectStore(s, s === 'settings' || s === 'meta' ? undefined : { keyPath: 'id' })
    }
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction('tasks', 'readwrite')
      tx.objectStore('tasks').put(seed)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => reject(tx.error)
    }
    req.onerror = () => reject(req.error)
  })
}

describe('local database repair', () => {
  afterEach(async () => {
    await useDatabase(LOCAL_DB_NAME)
  })

  it('adds missing stores and indexes to a half-upgraded database without losing data', async () => {
    const name = 'daynest-test-broken'
    // Version 4, but the habit/goal stores were never created (dev reload mid-upgrade).
    await makeBroken(name, 4, ['tasks', 'calendars', 'lists', 'settings', 'outbox', 'meta'], { id: 'keep-me', title: 'Still here' })
    await useDatabase(name)
    const db = await openDb()
    for (const s of ['habits', 'habitLogs', 'goals', 'milestones']) expect(db.objectStoreNames.contains(s)).toBe(true)
    const idx = db.transaction('tasks', 'readonly').objectStore('tasks').indexNames
    expect(idx.contains('goalId')).toBe(true)
    expect(db.transaction('outbox', 'readonly').objectStore('outbox').indexNames.contains('key')).toBe(true)
    expect((await getAll('tasks')).map((t) => t.id)).toEqual(['keep-me'])
    expect(await getAll('goals')).toEqual([])

    // Opening again (now past DB_VERSION) works and needs no further repair.
    await closeDb()
    const again = await openDb()
    expect(again.objectStoreNames.contains('goals')).toBe(true)
    await closeDb()
  })
})
