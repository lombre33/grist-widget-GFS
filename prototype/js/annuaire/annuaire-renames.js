// Le suivi des colonnes renommées (module Annuaire, demande du porteur du 22/12 : « des colonnes ont changé de nom et l'annuaire qui utilisait ces colonnes ne
// fonctionne plus » ; « coder le suivi automatique des renommages pour la suite »). Du code sans effet de bord, essayé sous Node : ce qui se lit et s'écrit
// dans Grist est à js/annuaire/annuaire-store.js.
//
// L'annuaire retient ses colonnes par leur NOM (`Structure › Pole`), et Grist change le nom d'une colonne qu'on renomme, pas son numéro
// (`_grist_Tables_column.id`,
// mesuré : faits vérifiés 340). `refs` garde donc, à côté de chaque chemin de colonnes de la définition, le numéro de chaque colonne du chemin, écrit quand la
//   définition s'enregistre (`stampRefs`) ; à la lecture, un nom qui n'existe plus est remplacé EN MÉMOIRE par le nom que porte aujourd'hui la colonne de ce
//   numéro
// (`followRenames`) : l'annuaire continue de marcher sans rien écrire, et la définition reprend les noms d'aujourd'hui au prochain « Enregistrer ». Un nom qui
//   existe toujours gagne (une colonne supprimée puis recréée sous le même nom est celle qu'on lit) ; un chemin dont le numéro ne retrouve rien reste tel quel
//   (rien n'est inventé). Un annuaire écrit avant ce suivi n'a pas de `refs` : il se lit comme avant, jusqu'à son prochain « Enregistrer ».

import { FIELD_SEPARATOR, PERSON_KEYS, keyPath, fieldPath, readConfig } from './annuaire-config.js';
import { targetOf } from './annuaire-schema.js';
import { thresholdCol, thresholdKey } from './annuaire-places.js';

const joined = path => path.join(FIELD_SEPARATOR);
const slot = (table, col) => `${table}\u0000${col}`;

// Les colonnes du document avec leur numéro, lues dans les deux tables internes de Grist (`fetchTable`) : { cols: « table\0colonne » → { ref, table, colId,
// target (la table qu'une référence vise, '' sinon) }, byRef: numéro → la même entrée }. Les tables de synthèse, `manualSort` et les colonnes d'aide de Grist
// n'y sont pas (comme js/annuaire/annuaire-schema.js `schemaOf`).
export function columnIndex(tablesData, columnsData) {
  const tables = new Map();
  ((tablesData && tablesData.id) || []).forEach((id, i) => {
    if (!(tablesData.summarySourceTable || [])[i]) tables.set(id, String(tablesData.tableId[i] ?? ''));
  });
  const cols = new Map();
  const byRef = new Map();
  ((columnsData && columnsData.id) || []).forEach((ref, i) => {
    const table = tables.get(columnsData.parentId[i]);
    const colId = String(columnsData.colId[i] ?? '');
    if (!table || !colId || colId === 'manualSort' || colId.startsWith('gristHelper_')) return;
    const entry = { ref, table, colId, target: targetOf(columnsData.type[i]) };
    cols.set(slot(table, colId), entry);
    byRef.set(ref, entry);
  });
  return { cols, byRef };
}

// Les numéros que le chemin a aujourd'hui, un par colonne, ou null quand un maillon n'existe pas (ou n'est pas une référence avant le dernier).
export function refsOfPath(path, index, table) {
  const found = [];
  let at = table;
  for (const name of path) {
    const col = at ? index.cols.get(slot(at, name)) : null;
    if (!col) return null;
    found.push(col.ref);
    at = col.target;
  }
  return found;
}

// Le chemin d'aujourd'hui : chaque nom absent de la table attendue est remplacé par le nom de la colonne qui porte le numéro retenu (`refs[i]`), si elle est
// dans cette même table ; le premier maillon qu'on ne retrouve pas arrête le suivi (le reste du chemin reste tel qu'il est écrit).
export function currentPath(path, refs, index, table) {
  const out = [];
  let at = table;
  for (let i = 0; i < path.length; i++) {
    const here = at ? index.cols.get(slot(at, path[i])) : null;
    const moved = !here && at && refs ? index.byRef.get(refs[i]) : null;
    const col = here || (moved && moved.table === at ? moved : null);
    if (!col) return [...out, ...path.slice(i)];
    out.push(col.colId);
    at = col.target;
  }
  return out;
}

// Un champ dont le chemin est remplacé : sa clé (`col`, le chemin écrit d'un bout à l'autre) suit.
const remapField = (field, fn) => {
  const path = fn(fieldPath(field));
  return { ...field, col: joined(path), path: field.path && field.path.length ? path : [] };
};

// La définition où chaque chemin de colonnes que l'annuaire suit depuis sa table (les colonnes de la personne, les niveaux, les champs, les relations, les
// liens, la date de départ, « Ma présence », le rôle qui modifie, la colonne du bureau) est remplacé par `fn(chemin)` (un tableau de noms, vide pour rien).
// Tous les endroits où la définition nomme une colonne sont ici, et nulle part ailleurs : un endroit de plus s'ajoute à cette liste.
export function mapPaths(config, fn) {
  const one = value => joined(fn(keyPath(value)));
  const next = { ...config };
  for (const key of PERSON_KEYS) if (config[key]) next[key] = one(config[key]);
  next.levels = (config.levels || []).map(level => ({ ...level, path: fn(level.path) }));
  next.fields = (config.fields || []).map(field => remapField(field, fn));
  next.relations = (config.relations || []).map(rel => ({ ...rel, col: one(rel.col) }));
  if (config.structLinks) next.structLinks = config.structLinks.map(link => ({ ...link, col: one(link.col) }));
  if (config.leave) next.leave = one(config.leave);
  if (config.presence && config.presence.col) next.presence = { ...config.presence, col: one(config.presence.col) };
  if (config.edit && config.edit.role) next.edit = { ...config.edit, role: one(config.edit.role) };
  if (config.plan && config.plan.office) next.plan = { ...config.plan, office: one(config.plan.office) };
  return next;
}

// Les numéros à écrire avec la définition : un par chemin de colonnes qui existe aujourd'hui ; un chemin qu'on ne retrouve pas garde ceux qu'il avait.
export function stampRefs(config, table, index) {
  const before = config.refs || {};
  const refs = {};
  mapPaths(config, path => {
    const key = joined(path);
    const now = key ? refsOfPath(path, index, table) : null;
    if (now) refs[key] = now;
    else if (key && before[key]) refs[key] = before[key];
    return path;
  });
  return { ...config, refs };
}

// Les clés qu'une définition garde d'un chemin (le filtre d'une liste de diffusion, le niveau du logo) suivent le même renommage : « avant » → « après », pour
// le chemin entier et chacun de ses débuts (« Structure » comme « Structure › Pole »), toutes depuis la table de l'annuaire.
function followedKeys(config, dictionary) {
  const key = value => {
    const col = thresholdCol(value);
    return col ? thresholdKey(dictionary.get(col) ?? col) : (dictionary.get(value) ?? value);
  };
  const lines = list => list.map(line => {
    if (line.kind === 'tag') return { ...line, key: key(line.key) };
    return line.kind === 'node' && line.where ? { ...line, where: line.where.map(tag => ({ ...tag, key: key(tag.key) })) } : line;
  });
  const next = { ...config };
  if (config.logoLevel) next.logoLevel = key(config.logoLevel);
  if (config.lists) next.lists = config.lists.map(list => ({ ...list, include: lines(list.include || []), except: lines(list.except || []) }));
  if (config.refs) next.refs = Object.fromEntries(Object.entries(config.refs).map(([path, list]) => [key(path), list]));
  return next;
}

// La définition d'un annuaire dont les colonnes renommées depuis son dernier « Enregistrer » ont retrouvé leur nom d'aujourd'hui ; la même définition (le même
// objet) quand rien n'a changé de nom, ou qu'elle n'a pas de `refs`. Rien ne s'écrit dans Grist.
export function followRenames(config, table, index) {
  if (!config.refs) return config;
  const dictionary = new Map();
  const mapped = mapPaths(config, path => {
    const now = currentPath(path, config.refs[joined(path)], index, table);
    path.forEach((_, i) => {
      const before = joined(path.slice(0, i + 1));
      const after = joined(now.slice(0, i + 1));
      if (before !== after) dictionary.set(before, after);
    });
    return now;
  });
  return dictionary.size ? readConfig(followedKeys(mapped, dictionary)) : config;
}
