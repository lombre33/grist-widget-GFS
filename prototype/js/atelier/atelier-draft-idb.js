// Le fond du brouillon de l'atelier PDF (js/atelier/atelier-draft.js) : la base du navigateur de GFS (IndexedDB, `gfs-atelier`), avec deux casiers, `plan` (un
// enregistrement par document) et `blobs` (un PDF par source, gardé tel quel : un `Blob` passe dans IndexedDB sans copie en texte). Un navigateur sans
// IndexedDB, ou qui la refuse (cadre sans stockage, navigation privée), fait échouer l'appel : le brouillon le dit, rien d'autre ne s'arrête. Une écriture
// n'est rendue que quand la transaction est finie (le navigateur l'a gardée).

const NAME = 'gfs-atelier';
const STORES = Object.freeze(['plan', 'blobs']);

const done = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export function idbBackend(win = window) {
  let opening = null;

  const open = () => {
    opening ??= new Promise((resolve, reject) => {
      let request;
      try { request = win.indexedDB.open(NAME, 1); } catch (error) { reject(error); return; }
      request.onupgradeneeded = () => STORES.forEach(store => request.result.createObjectStore(store));
      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); opening = null; };
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('IndexedDB est bloquée par un autre onglet'));
    });
    opening.catch(() => { opening = null; });
    return opening;
  };

  const write = (store, job) => open().then(db => new Promise((resolve, reject) => {
    const transaction = db.transaction(store, 'readwrite');
    job(transaction.objectStore(store));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  }));

  return {
    get: (store, key) => open().then(db => done(db.transaction(store).objectStore(store).get(key))).then(value => (value === undefined ? null : value)),
    put: (store, key, value) => write(store, objects => objects.put(value, key)),
    delete: (store, key) => write(store, objects => objects.delete(key)),
    keys: (store, prefix) => open().then(db => done(db.transaction(store).objectStore(store).getAllKeys(win.IDBKeyRange.bound(prefix, `${prefix}\uffff`)))),
  };
}
