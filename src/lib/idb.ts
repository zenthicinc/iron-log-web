// Tiny IndexedDB key-value store. Everything lives on the phone.
const DB_NAME = 'ironlog', STORE = 'kv'
let dbp: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
  return dbp
}
export async function idbGetAll(): Promise<Record<string, unknown>> {
  const db = await open()
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, 'readonly'), st = tx.objectStore(STORE)
    const out: Record<string, unknown> = {}
    const c = st.openCursor()
    c.onsuccess = () => { const cur = c.result; if (cur) { out[String(cur.key)] = cur.value; cur.continue() } else res(out) }
    c.onerror = () => rej(c.error)
  })
}
export async function idbPut(entries: [string, unknown][]) {
  const db = await open()
  return new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE)
    for (const [k, v] of entries) st.put(v, k)
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error)
  })
}
