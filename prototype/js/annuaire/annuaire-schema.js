// Ce que l'annuaire sait des tables du document : leurs colonnes et leur type, lus dans les tables internes de Grist (`_grist_Tables`, `_grist_Tables_column`),
// donnés en tableaux de colonnes comme les rend `fetchTable`. Du code sans effet de bord : la lecture est à js/annuaire/annuaire-store.js.
//
// Un type de Grist devient un genre, celui dont l'annuaire a besoin : « text », « choice » et « choicelist » (un filtre par valeur), « bool » (un filtre
// oui/non), « date », « number », « ref » et « reflist » (une référence : sa valeur est celle de la colonne visible de la table visée), « file » (des pièces
// jointes : leur numéro se lit pour la photo et le logo, js/annuaire/annuaire-model.js ; leur contenu, js/annuaire/annuaire-images.js). Un type que l'annuaire
//   ne connaît pas est du texte. Une colonne dit aussi si Grist la calcule (`formula`) et, pour un choix, ses
//   valeurs
// (`choices`) : de quoi proposer de la modifier (js/annuaire/annuaire-edit.js) ; une colonne de texte dit aussi `long` et `link` quand c'est vrai (`textLook`).

import { keyPath } from './annuaire-config.js';

const GENRES = Object.freeze({ Choice: 'choice', ChoiceList: 'choicelist', Bool: 'bool', Int: 'number', Numeric: 'number', Date: 'date', Attachments: 'file' });

export function genreOf(type) {
  const text = String(type ?? '');
  if (text.startsWith('Ref:')) return 'ref';
  if (text.startsWith('RefList:')) return 'reflist';
  if (text.startsWith('DateTime')) return 'date';
  return GENRES[text] || 'text';
}

// La table que vise une colonne de référence (`Ref:Structures` : « Structures »), ou ''.
export const targetOf = type => (/^Ref(?:List)?:(.+)$/.exec(String(type ?? '')) || [])[1] || '';

// Les tables qu'un annuaire peut choisir : pas celles de Grist, pas celles de GFS, pas les tables de synthèse.
export const isPeopleTable = tableId => !/^(_grist_|GFS_)/i.test(tableId);

// Les options d'une colonne que Grist écrit en JSON (`widgetOptions`) ; {} quand elles manquent ou que le texte est illisible.
function optionsOf(options) {
  try {
    const object = typeof options === 'string' && options ? JSON.parse(options) : {};
    return object && typeof object === 'object' ? object : {};
  } catch (error) {
    return {};
  }
}

// Les choix qu'une colonne « Choix » ou « Choix multiple » propose, lus dans ses options (`{"choices": ["Titulaire", …]}`) ; [] quand elle n'en dit pas.
function choicesOf(options) {
  const list = optionsOf(options).choices;
  return Array.isArray(list) ? list.filter(each => typeof each === 'string' && each) : [];
}

// Ce que la personne a réglé dans Grist pour une colonne de texte (14/12, « la fiche se lit ») : `long` (« Retour à la ligne » : un texte long, qui se lit en
// paragraphes dans la fiche) et `link` (le widget « Lien hypertexte » : une adresse qui se clique). N'existent que quand ils sont vrais, pour qu'une colonne
// ordinaire se lise comme avant.
function textLook(type, options) {
  const set = type === 'Text' ? optionsOf(options) : {};
  return { ...(set.wrap === true ? { long: true } : {}), ...(set.widget === 'HyperLink' ? { link: true } : {}) };
}

const column = (data, name, i) => (data && Array.isArray(data[name]) ? data[name][i] : undefined);

// { [tableId]: { columns: [{ id, type, genre, ref, visible, formula, choices }] } } d'après les deux tables internes de Grist. Une colonne « manualSort », une
// colonne d'aide de Grist (`gristHelper_…`) et une colonne sans nom sont ignorées. `visible` : le nom de la colonne que Grist montre pour une référence (celle
// de la table visée, sinon vide : la valeur est alors le numéro de la ligne, que l'annuaire n'affiche jamais).
export function schemaOf(tablesData, columnsData) {
  const names = new Map();
  (tablesData && tablesData.id || []).forEach((id, i) => {
    const summary = column(tablesData, 'summarySourceTable', i);
    if (!summary) names.set(id, String(column(tablesData, 'tableId', i) ?? ''));
  });
  const colNames = new Map();
  (columnsData && columnsData.id || []).forEach((id, i) => colNames.set(id, String(column(columnsData, 'colId', i) ?? '')));
  const schema = {};
  for (const name of names.values()) if (name) schema[name] = { columns: [] };
  (columnsData && columnsData.id || []).forEach((id, i) => {
    const table = names.get(column(columnsData, 'parentId', i));
    const colId = colNames.get(id);
    if (!table || !colId || colId === 'manualSort' || colId.startsWith('gristHelper_')) return;
    const type = String(column(columnsData, 'type', i) ?? 'Any');
    const options = column(columnsData, 'widgetOptions', i);
    schema[table].columns.push({ id: colId, type, genre: genreOf(type), ref: targetOf(type), visible: colNames.get(column(columnsData, 'visibleCol', i)) ||
      '', formula: column(columnsData, 'isFormula', i) === true, choices: choicesOf(options), ...textLook(type, options) });
  });
  return schema;
}

// La colonne `colId` d'une table du schéma, ou null.
export const columnOf = (schema, tableId, colId) => ((schema[tableId] && schema[tableId].columns) || []).find(each => each.id === colId) || null;

// La colonne qu'un chemin désigne depuis `tableId` (les colonnes suivies sont des références simples), ou null.
export function columnAt(schema, tableId, columns) {
  let table = tableId;
  let col = null;
  for (const id of columns) {
    col = table ? columnOf(schema, table, id) : null;
    table = col && col.genre === 'ref' ? col.ref : '';
  }
  return col;
}

// La table des structures que tous les niveaux lisent (22/12, « afficher aussi les structures sans personne ») : les niveaux « Poste › Structure › Pôle » et
// « Poste › Structure › Direction » lisent chacun une colonne de la même table (« Structure »), celle qu'on atteint par les colonnes qui précèdent la dernière
// de chaque chemin. { table (la table des structures), prefix (les références à suivre depuis la personne) } ; ou { why } quand il n'y en a pas : « none »
// (aucun niveau), « person » (les niveaux sont des colonnes de la personne : toutes ses lignes sont déjà là), « mixed » (les niveaux ne lisent pas la même
// table), « broken » (un maillon n'est pas une référence qu'on suit, ou sa table n'est plus dans le document).
export function structureSource(config, table, schema) {
  const levels = (config.levels || []).filter(level => level.path.length);
  if (!levels.length) return { why: 'none' };
  const heads = levels.map(level => level.path.slice(0, -1).join('\u001f'));
  if (heads.some(head => head !== heads[0])) return { why: 'mixed' };
  const prefix = levels[0].path.slice(0, -1);
  if (!prefix.length) return { why: 'person' };
  const last = columnAt(schema, table, prefix);
  return last && last.genre === 'ref' && schema[last.ref] ? { table: last.ref, prefix } : { why: 'broken' };
}

// Les tables que la lecture d'un annuaire demande : celle des personnes et, pour chaque colonne d'un niveau ou d'un champ qui est une référence, la table visée
// (de proche en proche : un chemin `Structure › Pôle` lit la table des structures). `config` : voir js/annuaire/annuaire-config.js.
export function tablesNeeded(config, tableId, schema) {
  const needed = new Set([tableId]);
  const follow = (from, colId) => {
    const col = columnOf(schema, from, colId);
    if (!col || !col.ref || !schema[col.ref]) return null;
    needed.add(col.ref);
    return col.ref;
  };
  const walk = columns => { let at = tableId; for (const colId of columns) { if (!at) break; at = follow(at, colId); } };
  for (const level of config.levels) walk(level.path);
  for (const field of config.fields) walk(field.path && field.path.length ? field.path : [field.col]);
  for (const key of ['name', 'first', 'title', 'email', 'phone', 'avatar', 'logo']) if (config[key]) walk(keyPath(config[key]));
  if (config.lead) walk([config.lead]);
  // les lieux du plan (js/annuaire/annuaire-plan.js)
  if (config.plan && config.plan.table && config.plan.office && schema[config.plan.table]) needed.add(config.plan.table);
  return needed;
}
