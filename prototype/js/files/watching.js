// Suivre un fichier (contrats 11.18 ; demande du porteur le 01/12 : « une case « suivre » sur un fichier pour recevoir ses commentaires et ses propositions de
// modification »). Suivre est un pointeur à la personne seule : une ligne de son rangement (`GFS_Filing`, contrats 6.4), lue et écrite par elle seule (les
// règles du partage, comme pour un raccourci, `js/files/shortcuts.js`). Aucune table ni colonne de plus : sous l'app `gfs-watch`, `File` est la clé du fichier
// suivi (`app:identifiant`), `Value` le JSON de ce que la personne sait déjà de lui : { at, by, c, p } (la date et l'auteur de la dernière modification, le
// dernier commentaire, le nombre de propositions de modification). Ce module ne touche pas à Grist : il lit les lignes et rend les actions à écrire ; ce que
// GFS annonce d'un fichier suivi se calcule dans js/sharing/watch-model.js.

export const WATCH_APP = 'gfs-watch';

const text = value => (typeof value === 'string' ? value : '');
const cell = (data, column, i) => (data && Array.isArray(data[column]) ? data[column][i] : undefined);
const mine = (data, identity, i) => text(cell(data, 'User', i)) === identity && text(cell(data, 'App', i)) === WATCH_APP;

function parse(value) {
  try {
    const found = JSON.parse(value);
    return found && typeof found === 'object' && !Array.isArray(found) ? found : null;
  } catch (error) {
    return null;
  }
}

// Ce que la personne sait d'un fichier : { at (secondes ou null), by (texte), c (le numéro du dernier commentaire, 0 sans), p (le nombre de propositions) }.
// Une valeur illisible, ou qui manque, ne sait rien : le premier passage la pose sans rien annoncer.
export function readState(value) {
  const found = typeof value === 'string' ? parse(value) : null;
  if (!found) return null;
  const number = field => (typeof field === 'number' && Number.isFinite(field) ? field : null);
  return { at: number(found.at), by: text(found.by), c: number(found.c) ?? 0, p: number(found.p) ?? 0 };
}

export const stateValue = state => JSON.stringify({ at: state.at, by: state.by, c: state.c, p: state.p });

// Les fichiers que la personne `identity` suit d'après le rangement (la table telle que `fetchTable` la rend, ou null) : Map (clé du fichier -> { row, state
// }). Un fichier suivi deux fois (deux onglets) : la première ligne fait foi.
export function readWatched(data, identity = '') {
  const found = new Map();
  const rows = data && Array.isArray(data.id) ? data.id : [];
  rows.forEach((row, i) => {
    if (!identity || !mine(data, identity, i)) return;
    const key = text(cell(data, 'File', i));
    if (key && !found.has(key)) found.set(key, { row, state: readState(text(cell(data, 'Value', i))) });
  });
  return found;
}

// Les lignes d'une personne pour un fichier (il peut y en avoir deux : deux onglets ont suivi en même temps).
const rowsOf = (data, identity, key) => (data && Array.isArray(data.id) ? data.id : []).filter((row, i) => mine(data, identity, i) &&
  text(cell(data, 'File', i)) === key);

// Les actions qui font suivre `file` ({ key }) avec l'état `state` : une ligne neuve, ou la ligne qui existe déjà mise à jour (jamais doublée). Pour `ctx` :
// { data, tableId, identity }.
export function watchActions({ data, tableId, identity }, file, state) {
  const [row] = rowsOf(data, identity, file.key);
  const record = { Favorite: false, Folder: '', Value: stateValue(state) };
  return [row === undefined ? ['AddRecord', tableId, null, { User: identity, App: WATCH_APP, File: file.key, ...record }] :
    ['UpdateRecord', tableId, row, record]];
}

// Les actions qui font cesser de suivre le fichier `key`.
export const unwatchActions = ({ data, tableId, identity }, key) => rowsOf(data, identity, key).map(row => ['RemoveRecord', tableId, row]);

// Les actions qui posent ce que la personne sait désormais : `marks` [{ row, state }] (le numéro de la ligne de `GFS_Filing`).
export const markActions = ({ tableId }, marks) => marks.map(({ row, state }) => ['UpdateRecord', tableId, row, { Value: stateValue(state) }]);
