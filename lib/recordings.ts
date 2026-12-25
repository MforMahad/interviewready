/**
 * Keeps recordings on the phone (IndexedDB) until their upload succeeds, so a
 * refresh or a closed tab doesn't lose them. Every call is best-effort: in
 * private mode the recording still lives in memory.
 */
const STORE = "recordings";
type Saved = { bytes: ArrayBuffer; type: string; level: number | null };

const keyFor = (interviewId: string, question: number) => `${interviewId}:${question}`;

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | undefined> {
  try {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("interview-ready", 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(STORE, mode);
        const request = action(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onerror = transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      database.close();
    }
  } catch {
    return undefined;
  }
}

export const recordings = {
  // Stored as bytes: older iPhones lose Blobs kept in IndexedDB.
  async save(interviewId: string, question: number, audio: Blob, level: number | null) {
    const saved: Saved = { bytes: await audio.arrayBuffer(), type: audio.type, level };
    await run("readwrite", (store) => store.put(saved, keyFor(interviewId, question)));
  },
  async load(interviewId: string, question: number) {
    const saved = await run<Saved | undefined>("readonly", (store) =>
      store.get(keyFor(interviewId, question)),
    );
    return saved
      ? { audio: new Blob([saved.bytes], { type: saved.type }), level: saved.level ?? null }
      : null;
  },
  remove: (interviewId: string, question: number) =>
    run("readwrite", (store) => store.delete(keyFor(interviewId, question))),
  clear: () => run("readwrite", (store) => store.clear()),
};
