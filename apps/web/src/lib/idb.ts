/** Liten IndexedDB-hjälp: ett objektlager per namn. Rymmer mycket större data än localStorage (stora låtfiler). */
const DB = 'guitar-master'; const VERSION = 1; const STORES = ['songs'];
let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, VERSION);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }) };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
const req = <T,>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) });
export async function idbAll<T>(store: string): Promise<T[]> { const db = await open(); return req(db.transaction(store).objectStore(store).getAll()) as Promise<T[]> }
export async function idbPut<T>(store: string, v: T) { const db = await open(); await req(db.transaction(store, 'readwrite').objectStore(store).put(v)) }
export async function idbDelete(store: string, id: string) { const db = await open(); await req(db.transaction(store, 'readwrite').objectStore(store).delete(id)) }
