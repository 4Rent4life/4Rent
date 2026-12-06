// Handover photos and videos are saved in the phone's browser (IndexedDB) the moment they are
// taken, and uploaded from there. With no signal (a car park, a basement) they wait on the
// phone and go up by themselves when the connection is back, also after the page was closed
// and opened again. A file leaves the phone's storage only once the upload succeeded.
import { addHandoverMedia, type Stamp, type UploadError } from './handover-media';
import type { Stage } from './handover';

export type LocalShot = {
  id: number; bookingId: number; stage: Stage; uid: string; kind: 'image' | 'video'; ext: string;
  blob: Blob; stamp: Stamp; created: number; error?: string;   // error: the upload was refused (not a lost signal)
};

const DB = '4rent-handover', STORE = 'shots';

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((res, rej) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  } finally { db.close(); }
}

/** Ask the browser not to clear our storage when the phone runs low (best effort). */
export const keepStorage = () => { navigator.storage?.persist?.().catch(() => {}); };

export async function saveShot(s: Omit<LocalShot, 'id' | 'created'>): Promise<void> {
  await tx('readwrite', st => st.add({ ...s, created: Date.now() }));
}

export async function listShots(bookingId: number, stage: Stage, uid: string): Promise<LocalShot[]> {
  const all = await tx<LocalShot[]>('readonly', st => st.getAll());
  return all.filter(s => s.bookingId === bookingId && s.stage === stage && s.uid === uid).sort((a, b) => a.created - b.created);
}

export const dropShot = (id: number) => tx('readwrite', st => st.delete(id)).then(() => {});

const markError = async (s: LocalShot, error: string | undefined) => { await tx('readwrite', st => st.put({ ...s, error })); };

let running: Promise<number> | null = null;

/** Uploads every waiting file of this user, one by one. Returns how many went up. */
export function uploadShots(uid: string, retryRefused = false): Promise<number> {
  if (running) return running;
  running = (async () => {
    let done = 0;
    const all = (await tx<LocalShot[]>('readonly', st => st.getAll())).filter(s => s.uid === uid && (retryRefused || !s.error));
    for (const s of all.sort((a, b) => a.created - b.created)) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) break;
      try {
        await addHandoverMedia(s.bookingId, s.uid, s.stage, s.blob, s.kind, s.ext, s.stamp);
        await dropShot(s.id);
        done++;
      } catch (e) {
        // refused by the site (e.g. the limit): keep it with the reason; anything else is the
        // connection: stop and try again later
        if (!(e as UploadError).refused) break;
        await markError(s, (e as Error).message);
      }
    }
    return done;
  })().finally(() => { running = null; });
  return running;
}
