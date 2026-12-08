// Les listes de diffusion d'un annuaire (module Annuaire, demande du porteur du 08/12 : « gérer des listes de diffusion, sur mesure, en reprenant la hiérarchie
// ou les tags, reliées à un poste ou à une personne »). Ce module ne parle ni à Grist ni à la page : il dit comment une liste s'écrit dans la définition de
// l'annuaire (la clé `lists` de `Config`, js/annuaire/annuaire-config.js) et lit, sans jamais échouer, ce qu'une version plus ancienne ou une main y a écrit.
//
// Une liste : { id, name, include: [ligne], except: [ligne] }. Une ligne dit qui y entre (ou, dans `except`, qui en sort) :
//   - { kind: 'node', node, below, where } : une structure de la hiérarchie (`node` : son identifiant, js/annuaire/annuaire-model.js `nodeId` ; '' pour tout
//     l'annuaire) ; `below` : avec ce qui est dessous (oui par défaut) ; `where` (facultatif : absent quand il est vide) : des tags de plus qui RESTREIGNENT la
//     structure (« et »), comme ce que la fenêtre montre : la structure vue et ses filtres (`linesFromView`) ;
//   - { kind: 'tag', key, label, values } : les personnes qui ont l'une de ces valeurs pour ce champ (la clé d'un filtre : js/annuaire/annuaire-model.js
//     `valuesFor`) ; `label` est le nom du champ au moment du choix (la ligne se lit encore si le champ disparaît) ;
//   - { kind: 'post', title, node } : un POSTE, celui qui l'occupe aujourd'hui (la liste suit le poste quand quelqu'un d'autre l'occupe) ; `node` : la
//   structure
//     où il est ('' : partout) ;
//   - { kind: 'person', row, name } : une PERSONNE précise, qui reste dans la liste même si elle change de poste ; `name` : son nom au moment du choix.
// Les lignes d'une liste s'additionnent (« ou ») ; seul `where` d'une structure restreint (« et »). Les personnes ne sont jamais copiées dans la liste : elle
// se calcule à chaque lecture d'après l'annuaire (js/annuaire/annuaire-lists-resolve.js).

export const LINE_KINDS = Object.freeze(['node', 'tag', 'post', 'person']);
export const LISTS_MAX = 200;
export const LINES_MAX = 100;
export const NAME_MAX = 80;

const text = value => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');
const NODE_PREFIX = '\u001f';
const isNode = value => typeof value === 'string' && (value === '' || value.startsWith(NODE_PREFIX));

// Les genres de ligne, un lecteur chacun : null quand la ligne ne dit rien d'utilisable.
function readTag(line) {
  const values = Array.isArray(line.values) ? [...new Set(line.values.map(text).filter(Boolean))] : [];
  return text(line.key) && values.length ? { kind: 'tag', key: text(line.key), label: text(line.label), values } : null;
}
// Les tags qui restreignent une structure : un par champ, sans le genre (`where` est toujours des tags).
function readWhere(input) {
  const seen = new Set();
  const tags = (Array.isArray(input) ? input : []).map(each => readTag({ ...(each && typeof each === 'object' ? each : {}), kind: 'tag' })).filter(Boolean);
  return tags.filter(tag => !seen.has(tag.key) && seen.add(tag.key)).map(({ key, label, values }) => ({ key, label, values }));
}
function readNode(line) {
  const where = readWhere(line.where);
  return isNode(line.node) ? { kind: 'node', node: line.node, below: line.below !== false, ...(where.length ? { where } : {}) } : null;
}
const readPost = line => (text(line.title) && isNode(line.node ?? '') ? { kind: 'post', title: text(line.title), node: line.node ?? '' } : null);
const readPerson = line => (Number.isInteger(line.row) && line.row > 0 ? { kind: 'person', row: line.row, name: text(line.name) } : null);
const READERS = Object.freeze({ node: readNode, tag: readTag, post: readPost, person: readPerson });

// Une ligne lue : null quand elle ne dit rien d'utilisable.
function readLine(input) {
  const line = input && typeof input === 'object' ? input : {};
  return Object.hasOwn(READERS, line.kind) ? READERS[line.kind](line) : null;
}

// Ce qui distingue deux lignes : deux lignes de même clé n'en font qu'une (deux étiquettes de même champ se réunissent : `addLine`).
export function lineKey(line) {
  if (line.kind === 'node') return `node:${line.node}\u0000${(line.where || []).map(tag => `${tag.key}=${tag.values.join('\u0001')}`).join('\u0002')}`;
  if (line.kind === 'tag') return `tag:${line.key}`;
  if (line.kind === 'post') return `post:${line.title}\u0000${line.node}`;
  return `person:${line.row}`;
}

function readLines(input) {
  const seen = new Set();
  const lines = Array.isArray(input) ? input.map(readLine).filter(Boolean) : [];
  return lines.filter(line => !seen.has(lineKey(line)) && seen.add(lineKey(line))).slice(0, LINES_MAX);
}

// Les listes d'une définition (la clé `lists`) : toujours complètes, jamais d'exception ; une liste sans nom ou sans identifiant, ou dont l'identifiant est
// déjà pris, est ignorée.
export function readLists(input) {
  const seen = new Set();
  const lists = Array.isArray(input) ? input : [];
  return lists.map(list => {
    const object = list && typeof list === 'object' ? list : {};
    const id = typeof object.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(object.id) ? object.id : '';
    return { id, name: text(object.name).slice(0, NAME_MAX), include: readLines(object.include), except: readLines(object.except) };
  }).filter(list => list.id && list.name && !seen.has(list.id) && seen.add(list.id)).slice(0, LISTS_MAX);
}

// Un identifiant neuf (« l » et des caractères que Grist et une adresse acceptent) ; `random` se donne aux essais.
export function newListId(lists, random = Math.random) {
  const taken = new Set(lists.map(list => list.id));
  for (;;) {
    const id = `l${Math.floor(random() * 36 ** 6).toString(36).padStart(6, '0')}`;
    if (!taken.has(id)) return id;
  }
}

const same = (a, b) => text(a).toLocaleLowerCase('fr') === text(b).toLocaleLowerCase('fr');

// Ce qui empêche ce nom : 'blank' (rien d'écrit), 'long', 'taken' (une autre liste a ce nom : deux listes de même nom ne se distingueraient pas), ou '' ;
// `own` : l'identifiant de la liste qu'on renomme (son propre nom n'est pas « pris »).
export function nameProblem(name, lists, own = '') {
  const clean = text(name);
  if (!clean) return 'blank';
  if (clean.length > NAME_MAX) return 'long';
  return lists.some(list => list.id !== own && same(list.name, clean)) ? 'taken' : '';
}

// Ajoute une ligne à un tableau de lignes : une ligne qui y est déjà ne change rien, deux lignes de tags du même champ se réunissent (les valeurs
// s'additionnent : « ou »). Rend un tableau neuf.
export function addLine(lines, input) {
  const line = readLine(input);
  if (!line) return lines;
  const at = lines.findIndex(each => lineKey(each) === lineKey(line));
  if (at < 0) return [...lines, line].slice(0, LINES_MAX);
  if (line.kind !== 'tag') return lines;
  const values = [...new Set([...lines[at].values, ...line.values])];
  return lines.map((each, i) => (i === at ? { ...each, values } : each));
}

// Retire la ligne de rang `at` (ou, pour un tag, une seule de ses valeurs : `value` ; la ligne s'en va quand elle n'en garde aucune). Rend un tableau neuf.
export function dropLine(lines, at, value = null) {
  const line = lines[at];
  if (!line) return lines;
  if (line.kind === 'tag' && value !== null && line.values.length > 1) {
    return lines.map((each, i) => (i === at ? { ...each, values: each.values.filter(one => one !== value) } : each));
  }
  return lines.filter((unused, i) => i !== at);
}

// Retire une valeur de ce qui restreint une structure (`where`) ; le champ s'en va avec sa dernière valeur, et la structure reste. Rend un tableau neuf.
export function dropWhere(lines, at, key, value) {
  return lines.map((line, i) => {
    if (i !== at || line.kind !== 'node' || !line.where) return line;
    const where = line.where.map(tag => (tag.key === key ? { ...tag, values: tag.values.filter(one => one !== value) } : tag)).filter(tag => tag.values.length);
    const { where: unused, ...rest } = line;
    return where.length ? { ...rest, where } : rest;
  });
}

// Bascule « avec ce qui est dessous » d'une ligne de structure.
export const toggleBelow = (lines, at) => lines.map((line, i) => (i === at && line.kind === 'node' ? { ...line, below: !line.below } : line));

// Les changements d'une liste, rendus comme des fonctions des listes courantes : le magasin les applique aux listes qu'il relit juste avant d'écrire (deux
// administrateurs qui changent chacun une liste ne s'écrasent pas).
export const upsertList = list => lists => (lists.some(each => each.id === list.id) ? lists.map(each => (each.id === list.id ? list : each)) :
  [...lists, list]);
export const removeList = id => lists => lists.filter(list => list.id !== id);

// Une liste neuve, prête à être complétée.
export const blankList = (lists, name = '') => ({ id: newListId(lists), name: text(name), include: [], except: [] });

// Le début d'une liste d'après ce que la fenêtre montre (le bouton « Enregistrer comme liste… ») : UNE ligne, la structure vue (la racine : tout l'annuaire)
// restreinte par chaque filtre actif (`where`, « et »), comme la fenêtre les montre. `filters` : { clé: Set(valeurs) } ; `labelOf(clé)` : le nom du champ ; une
// clé de niveau de la hiérarchie (« @L0 ») en est une aussi. La recherche tapée n'est pas gardée.
export function linesFromView({ node, filters, labelOf }) {
  const where = Object.entries(filters || {}).map(([key, set]) => ({ key, label: labelOf(key), values: set ? [...set] : [] })).filter(tag => tag.values.length);
  return [readNode({ node, below: true, where })];
}
