// Les choix de chaque personne dans une app (contrats 5.3 et 6.4 ; décision du porteur du 03/12, carte « Où GFS garde-t-il, dans Grist, les choix de chaque
// personne dans une app ? », option « Table de GFS » : « pas de choix gardés dans le navigateur, on les range dans Grist »). Aucune table de plus : une ligne
// du rangement de la personne (`GFS_Filing`), sous l'app `gfs-choix` : `User` est l'adresse de la personne, `File` l'identifiant de l'app, `Value` le JSON `{
// clé: valeur }` de son espace (des chaînes, comme `localStorage`). Une ligne par personne et par app ; les règles de « Partagé » (11.4, point 2) ne laissent
// chacun lire et écrire que les siennes. Ce module ne touche pas à Grist : il lit les lignes et rend les actions à écrire.

export const CHOICES_APP = 'gfs-choix';
// Les colonnes sans lesquelles une ligne de choix ne s'écrit pas.
export const CHOICE_COLUMNS = Object.freeze(['User', 'App', 'File', 'Value']);

const text = value => (typeof value === 'string' ? value : '');
const cell = (data, column, i) => (data && Array.isArray(data[column]) ? data[column][i] : undefined);

// Le JSON d'une cellule `Value` : les clés dont la valeur est une chaîne ; tout le reste (un texte illisible, un tableau, une valeur d'un autre type) est
// ignoré.
function parse(value) {
  try {
    const found = JSON.parse(value);
    if (!found || typeof found !== 'object' || Array.isArray(found)) return {};
    return Object.fromEntries(Object.entries(found).filter(([, each]) => typeof each === 'string'));
  } catch (error) {
    return {};
  }
}

// Les choix de la personne `identity` d'après le rangement (la table telle que `fetchTable` la rend, ou null) : Map « app » -> { row, values }. Sans adresse,
// rien : les choix sont à la personne seule. Deux lignes pour une même app : la première fait foi.
export function readChoices(data, identity = '') {
  const found = new Map();
  if (!identity) return found;
  const rows = data && Array.isArray(data.id) ? data.id : [];
  rows.forEach((row, i) => {
    const app = text(cell(data, 'File', i));
    if (text(cell(data, 'User', i)) !== identity || text(cell(data, 'App', i)) !== CHOICES_APP || !app || found.has(app)) return;
    found.set(app, { row, values: parse(text(cell(data, 'Value', i))) });
  });
  return found;
}

// Les actions qui mettent à jour l'espace de l'app `app` pour la personne : `changes` est `{ clé: valeur | null }` (`null` retire la clé), appliqué sur ce que
// la table dit à l'instant (`data`, relue juste avant) : une clé que `changes` ne nomme pas n'est pas touchée (un autre onglet a pu l'écrire). Rien quand rien
// ne change ; la ligne qui n'a plus aucune clé s'en va.
export function choiceActions({ data, tableId, identity }, app, changes) {
  const current = readChoices(data, identity).get(app);
  const values = { ...(current ? current.values : {}) };
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete values[key];
    else values[key] = value;
  }
  const empty = Object.keys(values).length === 0;
  if (!current) return empty ? [] : [['AddRecord', tableId, null, { User: identity, App: CHOICES_APP, File: app, Value: JSON.stringify(values) }]];
  if (empty) return [['RemoveRecord', tableId, current.row]];
  const same = JSON.stringify(values) === JSON.stringify(current.values);
  return same ? [] : [['UpdateRecord', tableId, current.row, { Value: JSON.stringify(values) }]];
}
