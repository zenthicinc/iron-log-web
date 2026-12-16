// Tiny IndexedDB key-value store. Everything lives on the phone.
const DB_NAME = 'ironlog', STORE = 'kv'
let dbp: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => {
      const d = r.result
      // iPhone can drop the connection while the app sits in the background. Open a new one next time.
      d.onclose = () => { dbp = null }
      d.onversionchange = () => { d.close(); dbp = null }
      res(d)
    }
    r.onerror = () => { dbp = null; rej(r.error) }
  })
  return dbp
}
/** Runs a request, and once more on a fresh connection if the old one was lost. */
async function withRetry<T>(run: (d: IDBDatabase) => Promise<T>): Promise<T> {
  try { return await run(await open()) } catch {
    dbp = null
    return run(await open())
  }
}
export function idbGetAll(): Promise<Record<string, unknown>> {
  return withRetry((db) => new Promise((res, rej) => {
    const tx = db.transaction(STORE, 'readonly'), st = tx.objectStore(STORE)
    const out: Record<string, unknown> = {}
    const c = st.openCursor()
    c.onsuccess = () => { const cur = c.result; if (cur) { out[String(cur.key)] = cur.value; cur.continue() } else res(out) }
    c.onerror = () => rej(c.error)
  }))
}
export function idbPut(entries: [string, unknown][]) {
  return withRetry((db) => new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE)
    for (const [k, v] of entries) st.put(v, k)
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error)
  }))
}
