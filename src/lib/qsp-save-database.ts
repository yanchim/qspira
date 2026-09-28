/** IndexedDB connection and transaction lifetime for the local save library. */
async function openSaveDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let abandoned = false;
    const request = indexedDB.open("qspira-saves", 3);
    request.onupgradeneeded = (event) => {
      if (event.oldVersion < 1) {
        const store = request.result.createObjectStore("saves", { keyPath: ["game", "name"] });
        store.createIndex("game", "game");
      }
      if (event.oldVersion < 2) request.result.createObjectStore("builds");
      if (event.oldVersion < 3) {
        const store = request.transaction!.objectStore("saves");
        store.createIndex("gameUpdatedAt", ["game", "updatedAt"]);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (abandoned) {
        db.close();
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      abandoned = true;
      reject(new Error("Close other Qspira windows and try again."));
    };
  });
}

export async function saveTransaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
  includeBuilds = false,
): Promise<T> {
  const db = await openSaveDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(includeBuilds ? ["saves", "builds"] : "saves", mode);
      let request: IDBRequest<T> | undefined;
      tx.oncomplete = () => resolve(request!.result);
      tx.onabort = () =>
        reject(
          tx.error ??
            (request?.readyState === "done" ? request.error : null) ??
            new Error("Save operation failed."),
        );
      try {
        request = run(tx.objectStore("saves"));
      } catch (error) {
        reject(error);
        tx.abort();
      }
    });
  } finally {
    // Includes synchronous failures creating a transaction or issuing a request.
    db.close();
  }
}
