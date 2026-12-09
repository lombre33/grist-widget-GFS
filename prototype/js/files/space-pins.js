// Les espaces et leurs dossiers en favori (demande du porteur le 27/11 : « mettre des dossiers et des espaces en favori aussi » ; lot 2 de l'étude ; contrats
// 6.4, point 11). L'épingle est une ligne du rangement de la personne (`GFS_Filing`), lue et écrite par elle seule (les règles du partage, comme pour un
// raccourci, `js/files/shortcuts.js`) : **elle ne donne aucun droit** (la personne n'épingle que ce qu'elle voit, et Grist décide de ce qu'elle lit) et ne
// touche ni `GFS_Spaces` ni `GFS_Placement`. Aucune table ni colonne de plus : sous l'app `gfs-espaces`, `File` est la **clé** de l'espace (elle ne change pas
// quand l'espace est renommé) ou `<clé>//<dossier dans l'espace>`, `Value` le JSON { name } (le nom que l'espace avait le jour de l'épingle, pour la ligne
// grisée quand l'espace n'est plus lu), `Favorite` vrai. Une ligne dont l'espace n'est plus lu (supprimé, ou accès retiré : Grist cache l'espace dans les deux
// cas) est grisée dans « Favoris », jamais effacée toute seule : elle se rallume si l'accès revient. Ce module ne touche pas à Grist : il lit les lignes, dit
// le chemin que chacune désigne aujourd'hui et rend les actions à écrire.

import { normalizePath, SPACES_ROOT } from '../explorer/explorer-model.js';

export const SPACE_PIN_APP = 'gfs-espaces';
const SEPARATOR = '//';

export const text = value => (typeof value === 'string' ? value : '');
export const cell = (data, column, i) => (data && Array.isArray(data[column]) ? data[column][i] : undefined);

// La cellule `File` d'une épingle : la clé de l'espace, suivie du dossier quand c'est un dossier de l'espace qu'on épingle.
export const pinFile = (key, folder = '') => (folder ? `${key}${SEPARATOR}${folder}` : key);

// Le chemin que montre l'explorateur : « Espaces/<nom> » ou « Espaces/<nom>/<dossier> ».
const pathOf = (name, folder) => [SPACES_ROOT, name, ...(folder ? [folder] : [])].join('/');

export function nameOf(value) {
  try {
    const found = JSON.parse(value);
    return found && typeof found === 'object' && typeof found.name === 'string' ? found.name : '';
  } catch (error) {
    return '';
  }
}

// Les épingles d'espace de la personne `identity` d'après le rangement (la table telle que `fetchTable` la rend, ou null) : [{ row, key, folder, name }], le
// numéro de la ligne de Grist, la clé de l'espace, son dossier ('' pour l'espace lui-même) et le nom gardé. Une ligne sans clé, ou pour une autre personne,
// n'en est pas une.
export function readSpacePins(data, identity = '') {
  const rows = data && Array.isArray(data.id) ? data.id : [];
  const found = [];
  rows.forEach((row, i) => {
    if (text(cell(data, 'User', i)) !== identity || text(cell(data, 'App', i)) !== SPACE_PIN_APP || cell(data, 'Favorite', i) !== true) return;
    const file = text(cell(data, 'File', i));
    const at = file.indexOf(SEPARATOR);
    const key = (at < 0 ? file : file.slice(0, at)).trim();
    if (key) found.push({ row, key, folder: at < 0 ? '' : normalizePath(file.slice(at + SEPARATOR.length)), name: nameOf(text(cell(data, 'Value', i))) });
  });
  return found;
}

// Les chemins que ces épingles désignent aujourd'hui, d'après les espaces que la personne lit (`info`, js/sharing/spaces-filing.js, `readSpaces`, ou null) : le
// nom d'aujourd'hui quand l'espace est lu (il a pu être renommé), le dernier nom connu sinon (la ligne sera grisée : le chemin n'existe pas dans la liste).
export function spacePinPaths(pins, info) {
  const spaces = info && Array.isArray(info.spaces) ? info.spaces : [];
  return pins.map(pin => {
    const space = spaces.find(item => item.key === pin.key);
    return pathOf(space ? space.name : pin.name || pin.key, pin.folder);
  });
}

// Les chemins des épingles d'espace de la personne, d'un coup (la lecture du rangement).
export const readSpacePinPaths = (data, identity, info) => spacePinPaths(readSpacePins(data, identity), info);

// Les actions d'un lot d'épingles (`ctx` : { data, tableId, identity }). `pin` : [{ file, name }] ; la ligne qui existe déjà garde son numéro (son nom est mis
// à jour), sinon une ligne naît. `unpin` : [{ file, path }] : les lignes de `file` s'en vont, et celles dont le dernier nom connu désigne `path` (une épingle
// grisée : sa clé n'est plus lue, on n'a que son chemin). Une épingle se retire en effaçant sa ligne : elle n'a pas d'autre sens que celui-là.
export function spacePinActions({ data, tableId, identity }, { pin = [], unpin = [] }) {
  const rows = readSpacePins(data, identity);
  const rowsFor = (file, path) => rows.filter(row => (file && pinFile(row.key, row.folder) === file) ||
    (path && pathOf(row.name || row.key, row.folder) === path));
  const gone = new Set(unpin.flatMap(({ file, path }) => rowsFor(file, path).map(row => row.row)));
  const record = ({ name }) => ({ Favorite: true, Folder: '', Value: JSON.stringify({ name }) });
  return [...[...gone].map(row => ['RemoveRecord', tableId, row]),
    ...pin.map(item => {
      const [existing] = rowsFor(item.file, '');
      return existing ? ['UpdateRecord', tableId, existing.row, record(item)] :
        ['AddRecord', tableId, null, { User: identity, App: SPACE_PIN_APP, File: item.file, ...record(item) }];
    })];
}
