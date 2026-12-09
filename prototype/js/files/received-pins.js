// Les dossiers reçus d'un autre document en favori (lot 3 de l'étude des favoris, décidé par le porteur le 09/12 : « dossier et volet de gauche » ; contrats
// 6.4, point 11). Comme l'épingle d'un espace (js/files/space-pins.js), c'est une ligne du rangement de la personne (`GFS_Filing`), lue et écrite par elle
// seule, qui ne donne aucun droit : sous l'app `gfs-dossiers-recus` (pas `gfs-recus`, qui est celle des fichiers reçus : js/sharing/received-files.js), `File`
// est l'identifiant du dossier reçu (`<table d'arrivée>:<nom>`, js/sharing/received-folders.js), `Value` le JSON { name }, `Favorite` vrai. **L'identité d'un
// dossier reçu est son nom** : l'envoyeur ne donne à ses fichiers que le nom du dossier. S'il le renomme, ou si la personne refuse tous les fichiers, l'épingle
// ne désigne plus rien : elle est grisée dans « Favoris », jamais effacée toute seule, et se rallume si un dossier de même nom arrive de nouveau. Ce module ne
// touche pas à
// Grist : il lit les lignes et rend les actions à écrire.

import { text, cell, nameOf } from './space-pins.js';
import { receivedPinPath } from '../sharing/received-folders.js';

export const RECEIVED_PIN_APP = 'gfs-dossiers-recus';

// Les épingles de dossiers reçus de la personne `identity` (la table du rangement telle que `fetchTable` la rend, ou null) : [{ row, id, name }].
export function readReceivedPins(data, identity = '') {
  const rows = data && Array.isArray(data.id) ? data.id : [];
  const found = [];
  rows.forEach((row, i) => {
    if (text(cell(data, 'User', i)) !== identity || text(cell(data, 'App', i)) !== RECEIVED_PIN_APP || cell(data, 'Favorite', i) !== true) return;
    const id = text(cell(data, 'File', i)).trim();
    if (id) found.push({ row, id, name: nameOf(text(cell(data, 'Value', i))) });
  });
  return found;
}

// Les chemins que ces épingles prennent dans la liste des dossiers en favori (« grp:<id> »).
export const readReceivedPinPaths = (data, identity) => readReceivedPins(data, identity).map(pin => receivedPinPath(pin.id));

// Les actions d'un lot (`ctx` : { data, tableId, identity }). `pin` : [{ id, name }] (une ligne qui existe déjà garde son numéro), `unpin` : [id] (les lignes
// de `id` s'en vont : une épingle de dossier reçu n'a pas d'autre sens que sa ligne).
export function receivedPinActions({ data, tableId, identity }, { pin = [], unpin = [] }) {
  const rows = readReceivedPins(data, identity);
  const gone = new Set(unpin.flatMap(id => rows.filter(row => row.id === id).map(row => row.row)));
  const record = ({ name }) => ({ Favorite: true, Folder: '', Value: JSON.stringify({ name }) });
  return [...[...gone].map(row => ['RemoveRecord', tableId, row]),
    ...pin.map(item => {
      const existing = rows.find(row => row.id === item.id);
      return existing ? ['UpdateRecord', tableId, existing.row, record(item)] :
        ['AddRecord', tableId, null, { User: identity, App: RECEIVED_PIN_APP, File: item.id, ...record(item) }];
    })];
}
