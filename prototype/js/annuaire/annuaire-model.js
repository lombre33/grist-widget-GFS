// Le modèle de l'annuaire (module Annuaire, demande du porteur du 25/11) : les personnes d'une table, la hiérarchie qui s'en déduit, la recherche et les
// filtres. Du code sans effet de bord, essayé sous Node ; la lecture est à js/annuaire/annuaire-store.js et les écrans à js/annuaire/annuaire-window.js.
//
// L'arbre se CALCULE à chaque lecture d'après les données (décision du porteur, 25/11 : « un niveau = une colonne au choix ») : rien n'est rangé nœud par
// nœud. Ajouter, déplacer ou retirer un niveau change la liste des niveaux et rien d'autre ; une personne qui n'a pas de valeur à un niveau le saute, et reste
// rangée au niveau qu'elle a (« niveau sauté »).

import { columnOf, columnAt, structureSource } from './annuaire-schema.js';
import { fieldPath, fieldLabel, keyPath } from './annuaire-config.js';
import { logoOf } from './annuaire-logo-level.js';
import { initials, levelLabel } from './annuaire-items.js';
import { idsOf } from './annuaire-relations.js';
import { WINDOW_IDS, AVAILABLE_KEY } from './annuaire-occupation.js';
import { blankCapacity, isThreshold, placeGenre, isPlacesTable, thresholdCol, thresholdKey, thresholdsOf, sharedAt } from './annuaire-places.js';
import { normalize, words, matchesWords } from '../ui/search.js';
import { groupLayout } from './annuaire-value-groups.js';
import { longText } from './annuaire-shapes.js';
import { formatPhone, phoneFormatOf } from './annuaire-phone.js';
import { formatName } from './annuaire-name-format.js';
import { GROUP_COLUMN, chosenOf, groupChild, layersOf, settle } from './annuaire-group-layer.js';

const MAX_DEPTH = 4; // les références qu'on suit pour montrer une valeur (une colonne visible qui est elle-même une référence)

// L'accès aux lignes de chaque table lue : `at(tableId, rowId)` rend la ligne (son rang dans les tableaux de colonnes), ou -1.
export function lookup(data) {
  const maps = new Map();
  return {
    data,
    at(tableId, rowId) {
      if (!maps.has(tableId)) maps.set(tableId, new Map(((data[tableId] && data[tableId].id) || []).map((id, i) => [id, i])));
      const found = maps.get(tableId).get(rowId);
      return found === undefined ? -1 : found;
    },
  };
}

const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const isoDay = seconds => new Date(seconds * 1000).toISOString().slice(0, 10);

// Les valeurs d'une cellule, en textes : [] quand elle est vide. Un choix multiple en donne plusieurs, une référence la valeur de la colonne que Grist montre
// pour elle. Un oui/non donne « true » ou « false » (l'écran le dit dans la langue de la personne) ; une date « AAAA-MM-JJ ».
const listOf = cell => (Array.isArray(cell) ? cell.slice(cell[0] === 'L' ? 1 : 0) : []);
const single = cell => (Array.isArray(cell) || typeof cell === 'object' ? [] : [clean(cell)].filter(Boolean));
const READERS = {
  choicelist: cell => listOf(cell).map(clean).filter(Boolean),
  bool: cell => (cell === true ? ['true'] : (cell === false ? ['false'] : [])),
  date: cell => (typeof cell === 'number' && Number.isFinite(cell) ? [isoDay(cell)] : []),
  file: () => [],
  ref: (cell, col, ctx, depth) => refValues([cell], col, ctx, depth),
  reflist: (cell, col, ctx, depth) => refValues(listOf(cell), col, ctx, depth),
};

export function valuesOf(cell, col, ctx, depth = 0) {
  if (cell === null || cell === undefined || cell === '' || !col || blankCapacity(col, cell)) return [];
  return (READERS[col.genre] || single)(cell, col, ctx, depth);
}

function refValues(ids, col, ctx, depth) {
  if (depth >= MAX_DEPTH || !col.ref || !col.visible) return [];
  const shown = columnOf(ctx.schema, col.ref, col.visible);
  const table = ctx.data[col.ref];
  if (!shown || !table || !Array.isArray(table[col.visible])) return [];
  return ids.flatMap(id => {
    const at = ctx.at(col.ref, id);
    return at < 0 ? [] : valuesOf(table[col.visible][at], shown, ctx, depth + 1);
  });
}

// Suit un chemin de colonnes depuis une ligne de `tableId` : toutes les colonnes sauf la dernière doivent être des références à une seule ligne. Rend la
// dernière cellule avec sa colonne et la ligne qui la porte, { col, cell, table, row }, ou null quand un maillon est vide ou n'est pas une référence.
function walkPath(ctx, tableId, rowAt, columns) {
  let table = tableId;
  let at = rowAt;
  for (let i = 0; i < columns.length; i++) {
    const col = columnOf(ctx.schema, table, columns[i]);
    const cell = ctx.data[table] && Array.isArray(ctx.data[table][columns[i]]) ? ctx.data[table][columns[i]][at] : undefined;
    if (!col) return null;
    if (i === columns.length - 1) return { col, cell, table, row: ctx.data[table].id[at] };
    if (col.genre !== 'ref' || typeof cell !== 'number') return null;
    at = ctx.at(col.ref, cell);
    table = col.ref;
    if (at < 0) return null;
  }
  return null;
}

// Les valeurs de la dernière colonne du chemin, en textes : [] quand un maillon est vide ou n'est pas une référence.
export function followPath(ctx, tableId, rowAt, columns) {
  const end = walkPath(ctx, tableId, rowAt, columns);
  return end ? valuesOf(end.cell, end.col, ctx) : [];
}

// L'image que le chemin désigne (la photo, le logo) : { id (le numéro de la première pièce jointe), table, col, row (la cellule qui la porte) }, ou null quand
// la dernière colonne n'est pas une colonne de pièces jointes ou que la cellule est vide. Le numéro est celui de `_grist_Attachments` : le contenu se
// télécharge à la demande (js/annuaire/annuaire-images.js).
export function attachmentOf(ctx, tableId, rowAt, columns) {
  const end = columns.length ? walkPath(ctx, tableId, rowAt, columns) : null;
  if (!end || end.col.genre !== 'file') return null;
  const id = Array.isArray(end.cell) ? end.cell.slice(end.cell[0] === 'L' ? 1 : 0).find(each => Number.isInteger(each) && each > 0) : undefined;
  return id ? { id, table: end.table, col: end.col.id, row: end.row } : null;
}

// Le texte long d'un champ (« la fiche se lit », js/annuaire/annuaire-shapes.js) : [le texte, sauts de ligne gardés] quand la dernière colonne du chemin est un
// texte qui se lit en paragraphes, [] sinon. `fields` aplatit ce même texte pour la recherche, la liste et les filtres ; la fiche lit celui-ci.
function longTexts(ctx, tableId, rowAt, columns) {
  const end = walkPath(ctx, tableId, rowAt, columns);
  const text = end ? longText(end.col, end.cell) : '';
  return text ? [text] : [];
}

// Le nom qu'une personne porte : `last` seul (la colonne du nom complet), ou le prénom et le nom de famille dans l'ordre que l'annuaire dit quand le prénom est
// une colonne à part (`order` : voir `NAME_ORDERS`), le nom de famille en capitales quand `upper`. { name (ce qui s'écrit), sort (ce qui trie : le nom de
// famille d'abord, tel qu'il est écrit dans la table), initials }. `order` vaut « custom » quand la personne a tapé son format (`format`,
// js/annuaire/annuaire-name-format.js) ; un format qui ne se lit pas rend l'ordre de départ.
export function nameOf(first, last, order, upper = false, format = '') {
  if (!first) return { name: last, sort: last, initials: initials(last) };
  const family = upper ? last.toLocaleUpperCase('fr') : last;
  const joined = { 'last-first': `${family} ${first}`, 'last-comma': `${family}, ${first}` }[order] || `${first} ${family}`;
  const name = ((order === 'custom' ? formatName(first, last, format) : null) ?? joined).trim();
  return { name, sort: `${last} ${first}`.trim(), initials: (initials(first)[0] || '') + (initials(last)[0] || '') || initials(name) };
}

const bySort = (a, b) => (a.sort ?? a.name).localeCompare(b.sort ?? b.name, 'fr');

// Les personnes de la table : [{ row, name, sort, initials, title, email, phone, levels: [texte ou ''], fields: { colonne: [textes] }, long: { colonne: [texte
// long] }, lead, manager }], triées par nom (de famille d'abord quand le prénom est une colonne à part).
// `lead` : la personne est responsable de sa structure (la colonne `lead` de la configuration est un oui/non, ou n'est pas vide) ; `manager` : le numéro de la
//   ligne de son responsable (la colonne `manager` est une référence à la même table), ou null ; `rel` : { colonne: [numéros de ligne] } pour chaque relation
//   de la configuration (js/annuaire/annuaire-relations.js) ; `links` : { colonne: [textes] } pour chaque lien à une structure (`structLinks`,
//   js/annuaire/annuaire-links-config.js) ; `avatar` : le numéro de la pièce jointe de la photo (0 sans) ; `logo` : celui du logo, `logoAt` :
//   { table, col, row } la cellule qui le porte (pour en poser un autre), `logoLevel` : le niveau qui le porte (-1 : la personne ou aucun niveau).
export function buildPeople(config, tableId, data, schema) {
  const ctx = { ...lookup(data), schema };
  const table = data[tableId];
  if (!table || !Array.isArray(table.id)) return [];
  const one = (key, i) => (config[key] ? followPath(ctx, tableId, i, keyPath(config[key]))[0] || '' : '');
  // `groups` : les groupes choisis pour le regroupement dont la personne est membre (la colonne d'aide, js/annuaire/annuaire-group-layer.js) ; rien sans
  //   regroupement
  const grouped = config.levels.some(level => level.groupBy && level.groupBy.length) && Boolean(columnOf(schema, tableId, GROUP_COLUMN));
  const people = table.id.map((row, i) => {
    const managerCell = config.manager && Array.isArray(table[config.manager]) ? table[config.manager][i] : null;
    const lead = config.lead ? followPath(ctx, tableId, i, [config.lead]) : [];
    const photo = attachmentOf(ctx, tableId, i, keyPath(config.avatar));
    const found = logoOf(config, route => attachmentOf(ctx, tableId, i, route));
    const logo = found && found.att;
    return { row, ...nameOf(one('first', i), one('name', i), config.order, config.upper, config.nameFormat), title: one('title', i), email: one('email', i),
      phone: formatPhone(one('phone', i), phoneFormatOf(config)),
      levels: config.levels.map(level => followPath(ctx, tableId, i, level.path)[0] || ''),
      fields: Object.fromEntries(config.fields.map(field => [field.col, followPath(ctx, tableId, i, fieldPath(field))])),
      long: Object.fromEntries(config.fields.map(field => [field.col, longTexts(ctx, tableId, i, fieldPath(field))]).filter(([, texts]) => texts.length)),
      rel: Object.fromEntries((config.relations || []).map(rel => [rel.col, idsOf(Array.isArray(table[rel.col]) ? table[rel.col][i] : null)])),
      links: Object.fromEntries((config.structLinks || []).map(link => [link.col, followPath(ctx, tableId, i, [link.col])])),
      lead: lead.length > 0 && lead[0] !== 'false', manager: typeof managerCell === 'number' && managerCell > 0 ? managerCell : null,
      avatar: photo ? photo.id : 0, logo: logo ? logo.id : 0, logoAt: logo ? { table: logo.table, col: logo.col, row: logo.row } : null,
      logoLevel: found ? found.level : -1,
      ...(grouped ? { groups: followPath(ctx, tableId, i, [GROUP_COLUMN]) } : {}) };
  });
  return people.filter(person => person.name).sort(bySort);
}

// L'identifiant du nœud où la personne se range (celui que `buildTree` lui donne : son chemin dans la hiérarchie, les niveaux sautés ne comptent pas) ; '' pour
// une personne sans niveau, qui reste à la racine.
export const nodeId = (person, levels) => levels.reduce((id, _level, i) => (person.levels[i] ? `${id}\u001f${i}:${person.levels[i]}` : id), '');

// Descend de la racine jusqu'au nœud que ces valeurs de niveau désignent (un niveau sans valeur est sauté), en créant ceux qui manquent. `each(nœud, niveau)`
// est appelé pour chaque nœud traversé. `groups[i]` : le groupe qui forme l'étage juste au-dessus du niveau `i` (le regroupement,
// js/annuaire/annuaire-group-layer.js). Rend le dernier nœud.
function descend(root, levels, values, each = () => {}, groups = []) {
  let node = root;
  levels.forEach((_level, i) => {
    const value = values[i];
    if (!value) return; // niveau sauté
    if (groups[i]) node = groupChild(node, i, groups[i]);
    const id = `${node.id}\u001f${i}:${value}`;
    let child = node.ch.find(kid => kid.id === id);
    if (!child) { child = { id, name: value, level: i, own: [], count: 0, ch: [], logo: 0, logoAt: null }; node.ch.push(child); }
    each(child, i);
    node = child;
  });
  return node;
}

// La hiérarchie : { id, name, level (-1 pour la racine), own: [personnes rangées ici], count (ici et dessous), ch: [nœuds] }. Le nœud d'un niveau s'identifie
// par son chemin (« Pôle Ressources › Direction des finances » n'est pas « Direction des finances » d'un autre pôle). Les enfants sont triés par nom. `empties`
// (22/12, « afficher aussi les structures sans personne ») : les valeurs de niveau des lignes de la table des structures (`structureRows`) ; leurs nœuds
// existent même quand personne n'y est rangé (un compte de 0), avec les mêmes identifiants que ceux des personnes. `layers` (22/12,
// js/annuaire/annuaire-group-layer.js `layersOf`) : le regroupement ; chaque personne est alors rangée sous chacun de ses groupes (et comptée une seule fois
// au-dessus), les structures sans personne sous « Sans groupe ».
export function buildTree(people, levels, rootName, empties = [], layers = null) {
  const root = { id: '', name: rootName, level: -1, own: [], count: 0, ch: [], logo: 0, logoAt: null };
  for (const person of people) {
    for (const groups of layers ? layers.branches(person.levels, person) : [[]]) {
      // Le nœud d'un niveau qui porte un logo prend celui de ses personnes (elles le partagent : c'est la même ligne de la table du niveau).
      const node = descend(root, levels, person.levels, (child, i) => {
        if (person.logo && person.logoLevel === i && !child.logo) { child.logo = person.logo; child.logoAt = person.logoAt; }
      }, groups);
      node.own.push(person);
    }
  }
  for (const values of empties) for (const groups of layers ? layers.branches(values, null) : [[]]) descend(root, levels, values, undefined, groups);
  if (layers) { settle(root); return root; }
  const total = node => {
    node.ch.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    node.count = node.own.length + node.ch.reduce((sum, child) => sum + total(child), 0);
    return node.count;
  };
  total(root);
  return root;
}

// L'état du regroupement d'un annuaire : null quand aucun niveau ne choisit de groupe, sinon { names, ok, why }. `ok` : la colonne d'aide est dans la table des
// personnes, le regroupement se dessine ; sinon `why` dit pourquoi (« column » : la colonne manque, un propriétaire l'ajoute en enregistrant le réglage).
export function regroupState(config, table, schema) {
  const names = chosenOf(config.levels);
  if (!names.length) return null;
  const found = Boolean(columnOf(schema, table, GROUP_COLUMN));
  return { names, ok: found, why: found ? '' : 'column' };
}

// L'arbre regroupé (22/12, js/annuaire/annuaire-group-layer.js) que le volet et l'organigramme montrent : null quand aucun niveau ne choisit de groupe ou que
// la colonne d'aide manque (`regroup` : voir `regroupState`).
export const buildView = (people, levels, rootName, empties, regroup) => (regroup && regroup.ok && layersOf(levels) ?
  buildTree(people, levels, rootName, empties, layersOf(levels)) : null);

// Les structures de la table que lisent les niveaux, une par ligne : [valeur de chaque niveau, ou ''] ; les lignes sans aucune valeur sont écartées. [] quand
// les niveaux ne lisent pas une même table (`structureSource`) ou que la table n'a pas été lue.
export function structureRows(config, tableId, data, schema) {
  const source = structureSource(config, tableId, schema);
  const table = source.table && data[source.table];
  if (!table || !Array.isArray(table.id)) return [];
  const ctx = { ...lookup(data), schema };
  return table.id.map((_row, i) => config.levels.map(level => followPath(ctx, source.table, i, [level.path.at(-1)])[0] || '')).filter(values =>
    values.some(Boolean));
}

// Le nœud d'identifiant `id` (la racine pour ''), ou null.
export function findNode(root, id) {
  if (!id || root.id === id) return root;
  for (const child of root.ch) {
    const found = id.startsWith(child.id) ? findNode(child, id) : null;
    if (found) return found;
  }
  return null;
}

// Les personnes d'un nœud et de tout ce qui est dessous, triées par nom. Une personne de deux groupes (l'arbre regroupé) n'y est qu'une fois.
export function peopleIn(node) {
  const all = [...node.own];
  const walk = each => { for (const child of each.ch) { all.push(...child.own); walk(child); } };
  walk(node);
  return [...new Map(all.map(person => [person.row, person])).values()].sort(bySort);
}

// Le texte de recherche d'une personne : tout ce que l'annuaire en sait (retour du porteur, 25/11 : « chercher tout : nom, prénom, étiquette, établissement…
// »), son nom (le prénom y est), son poste, son adresse, son téléphone, ses niveaux et tous ses champs (qu'ils soient en liste, en colonne ou en filtre),
// comparables
// (js/ui/search.js : accents, casse et ponctuation ignorés). Une colonne que l'annuaire ne montre pas n'est pas cherchée : la recherche ne dit rien de plus que
// la fiche.
const keys = new WeakMap(); // le texte comparable de chaque personne, calculé une fois (une frappe ne le recalcule pas pour des milliers de personnes)
export function searchKey(person) {
  if (!keys.has(person)) keys.set(person, normalize([person.name, person.title, person.email, person.phone, String(person.phone || '').replace(/\D/g, ''),
    ...person.levels,
    ...Object.values(person.fields).flat()].filter(Boolean).join(' ')));
  return keys.get(person);
}

// La clé du filtre d'un niveau de la hiérarchie (« @L0 » : le premier niveau) : elle ne peut pas être celle d'une colonne (Grist n'en écrit aucune qui commence
// par « @ »).
export const levelKey = at => `@L${at}`;
const levelAt = key => (String(key).startsWith('@L') ? Number(String(key).slice(2)) : -1);

// Les valeurs qu'une personne a pour un filtre : celle de son niveau, ou celles de son champ.
export function valuesFor(person, key) {
  const at = levelAt(key);
  if (thresholdCol(key)) return thresholdsOf(person.fields[thresholdCol(key)]); // « au moins N places » (js/annuaire/annuaire-places.js)
  return at >= 0 ? [person.levels[at]].filter(Boolean) : (person.fields[key] || []);
}

// Les personnes qui passent la recherche (des mots dans n'importe quel ordre) et les filtres : { clé: Set(valeurs) } (la clé d'un champ, ou celle d'un niveau :
// `levelKey`) ; plusieurs valeurs d'une même clé s'additionnent (« ou »), les clés se cumulent (« et »).
export function filterPeople(people, { query = '', filters = {} } = {}) {
  const needles = words(query);
  const active = Object.entries(filters).filter(([, set]) => set && set.size > 0);
  return people.filter(person => (!needles.length || matchesWords(needles, searchKey(person))) &&
    active.every(([key, set]) => valuesFor(person, key).some(value => set.has(value))));
}

// Le genre de chaque champ, par sa clé (`field.col`) : celui de la dernière colonne de son chemin.
export function fieldGenres(config, tableId, schema) {
  const places = isPlacesTable(schema, tableId); // un annuaire des lieux dit le genre, l'usage et les équipements dans la langue de la personne
  return Object.fromEntries(config.fields.map(field => [field.col, placeGenre(places, field.col, (columnAt(schema, tableId, fieldPath(field)) || {}).genre)]));
}

// Les filtres de l'annuaire (retour du porteur, 25/11 : les mêmes partout, la hiérarchie et les champs de la fiche réglés en filtre) : [{ col, label, genre,
// values: [{ value, count }] }]. D'abord un filtre par niveau de la hiérarchie (`levelKey`), puis un par champ marqué « filtre » dont le genre s'y prête (un
// choix, un choix multiple, un oui/non, une référence), avec le nombre de personnes de `people` par valeur (les plus nombreuses d'abord). Le filtre d'une clé :
// ses valeurs avec le nombre de personnes de `people` pour chacune (les plus nombreuses d'abord ; « au moins N places » et « libre pendant… » dans leur ordre :
// js/annuaire/annuaire-places.js).
export function countOption(people, key, label, genre) {
  const counts = new Map();
  for (const person of people) for (const value of new Set(valuesFor(person, key))) counts.set(value, (counts.get(value) || 0) + 1);
  const values = [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => (genre === 'min' ? Number(a.value) - Number(b.value) :
    (genre === 'avail' ? WINDOW_IDS.indexOf(a.value) - WINDOW_IDS.indexOf(b.value) : b.count - a.count || a.value.localeCompare(b.value, 'fr'))));
  return { col: key, label, genre, values };
}

// Le filtre « Libre … » d'une salle (maintenant, 1 h, 2 h, puis le créneau précis choisi) : seulement quand un agenda désigne les lieux et que la liste a une
// salle de réunion. Les trois fenêtres y sont toujours, même sans salle libre (« 0 » dit qu'aucune ne l'est) ; un créneau choisi y reste même si aucune salle
// n'y est libre, pour pouvoir le décocher.
const availableOptions = (people, data, t, chosen) => {
  if (!data.places || !data.places.occupation || !people.some(sharedAt(data.places))) return [];
  const option = countOption(people, AVAILABLE_KEY, t('an.pl.f.avail'), 'avail');
  const ids = [...WINDOW_IDS, ...[...chosen].filter(value => !WINDOW_IDS.includes(value))];
  return [{ ...option, values: ids.map(value => option.values.find(entry => entry.value === value) || { value, count: 0 }) }];
};

// Un filtre dont le champ range ses valeurs en groupes (14/12) : le même filtre, plus `groups` et `loose` (js/annuaire/annuaire-value-groups.js
// `groupLayout`) ; sans groupe qui ait une valeur présente, le filtre reste tel quel.
function withGroups(people, option, groups) {
  if (!groups || !groups.length) return option;
  const countOf = set => people.filter(person => valuesFor(person, option.col).some(value => set.has(value))).length;
  return { ...option, ...groupLayout(option.values, groups, countOf) };
}

// Les genres de colonne qui donnent un filtre (une pastille de la carte « Vitrine » ne filtre que sur eux : js/annuaire/annuaire-vitrine.js).
export const FILTER_GENRES = Object.freeze(['choice', 'choicelist', 'bool', 'ref', 'reflist']);

export function filterOptions(people, config, schema, tableId) {
  const counted = (key, label, genre, groups = []) => withGroups(people, countOption(people, key, label, genre), groups);
  const places = isPlacesTable(schema, tableId);
  const options = config.levels.map((level, at) => counted(levelKey(at), levelLabel(level), 'text'));
  for (const field of config.fields.filter(each => each.filter)) {
    const col = columnAt(schema, tableId, fieldPath(field));
    if (col && FILTER_GENRES.includes(col.genre)) options.push(
      counted(field.col, fieldLabel(field), placeGenre(places, field.col, col.genre), field.groups));
    else if (isThreshold(schema, tableId, field.col)) options.push(counted(thresholdKey(field.col), fieldLabel(field), 'min'));
  }
  return options;
}

// Tous les filtres d'une liste (ceux des champs, puis « Libre … » pour des salles) qui ont au moins une valeur.
export const optionsOf = (people, data, tableId, t, chosen = new Set()) => [...filterOptions(people, data.config, data.schema, tableId),
  ...availableOptions(people, data, t, chosen)].filter(option => option.values.length);

// Les personnes de `found` et tous leurs responsables jusqu'au sommet (dans l'ordre de `people`) : de quoi dessiner l'organigramme des responsables d'une
// recherche sans perdre le fil qui relie ; les responsables ajoutés n'y sont que pour relier.
export function withManagers(people, found) {
  const byRow = new Map(people.map(person => [person.row, person]));
  const keep = new Set();
  for (const person of found) {
    for (let at = person; at && !keep.has(at.row); at = at.manager !== null ? byRow.get(at.manager) : null) keep.add(at.row);
  }
  return people.filter(person => keep.has(person.row));
}

// L'arbre des responsables : chaque personne est rangée sous celle que sa colonne `manager` désigne ; sans responsable (ou un responsable qui n'est pas dans
// la liste, ou un cycle), elle est à la racine. [{ person, ch: [...] }], les racines d'abord par nom.
export function managerTree(people) {
  const byRow = new Map(people.map(person => [person.row, { person, ch: [] }]));
  const roots = [];
  const reaches = (start, target) => {
    for (let at = start, steps = 0; at !== null && steps <= people.length; steps++) {
      if (at === target) return true;
      at = byRow.has(at) ? byRow.get(at).person.manager : null;
    }
    return false;
  };
  for (const node of byRow.values()) {
    const parent = node.person.manager !== null && node.person.manager !== node.person.row ? byRow.get(node.person.manager) : null;
    if (parent && !reaches(parent.person.manager, node.person.row)) parent.ch.push(node);
    else roots.push(node);
  }
  return roots;
}
