// Ce que la fenêtre « Groupes des valeurs » (js/annuaire/annuaire-value-groups-window.js) fait des groupes d'un champ, sans rien dessiner : un état { tree,
// assign } (l'arbre des groupes, et le groupe où chaque valeur est rangée), les gestes (ajouter, renommer, retirer, déplacer, ranger une valeur), et ce qui
// revient à la définition de l'annuaire (la même forme que `readGroups`). Des fonctions sans effet de bord, essayées sous Node
// (test/annuaire-value-groups.test.mjs).

import { GROUP_DEPTH, GROUP_NAME_MAX } from './annuaire-value-groups.js';

let counter = 0;
const newId = () => `g${++counter}`;

// L'état d'après les groupes de la définition : `tree` : [{ id, name, children }], `assign` : Map(valeur -> id du groupe qui la range).
export function stateFrom(groups) {
  const assign = new Map();
  const build = nodes => (nodes || []).map(node => {
    const id = newId();
    node.values.forEach(value => assign.set(value, id));
    return { id, name: node.name, children: build(node.groups) };
  });
  return { tree: build(groups), assign };
}

// Où est le groupe `id` : { node, list (la liste qui le porte), at, depth (1 pour un groupe de premier niveau) }, ou null.
export function locate(state, id, list = state.tree, depth = 1) {
  for (let at = 0; at < list.length; at++) {
    if (list[at].id === id) return { node: list[at], list, at, depth };
    const inside = locate(state, id, list[at].children, depth + 1);
    if (inside) return inside;
  }
  return null;
}

// Les groupes dans l'ordre où on les lit : [{ id, name, depth, label (« Actions › Achats ») }].
export function flatten(state, list = state.tree, depth = 1, prefix = []) {
  return list.flatMap(node => {
    const names = [...prefix, node.name.trim() || '…'];
    return [{ id: node.id, name: node.name, depth, label: names.join(' › ') }, ...flatten(state, node.children, depth + 1, names)];
  });
}

// Un groupe de plus, sous `parentId` (rien : au premier niveau). Rend son id, ou '' quand le niveau maximum est atteint.
export function addGroup(state, parentId, name = '') {
  const parent = parentId ? locate(state, parentId) : null;
  if (parent && parent.depth >= GROUP_DEPTH) return '';
  const node = { id: newId(), name, children: [] };
  (parent ? parent.node.children : state.tree).push(node);
  return node.id;
}

export const canNest = (state, id) => (locate(state, id) || { depth: GROUP_DEPTH }).depth < GROUP_DEPTH;

export function renameGroup(state, id, name) {
  const found = locate(state, id);
  if (found) found.node.name = name.slice(0, GROUP_NAME_MAX);
}

// Retire un groupe, ses sous-groupes, et le rangement des valeurs qu'ils portaient (elles restent à plat dans le filtre).
export function removeGroup(state, id) {
  const found = locate(state, id);
  if (!found) return;
  const gone = new Set(flatten({ tree: [found.node] }).map(each => each.id));
  found.list.splice(found.at, 1);
  for (const [value, at] of state.assign) if (gone.has(at)) state.assign.delete(value);
}

// Monte (-1) ou descend (1) un groupe parmi ses voisins ; rend vrai quand il a bougé.
export function moveGroup(state, id, by) {
  const found = locate(state, id);
  const to = found ? found.at + by : -1;
  if (!found || to < 0 || to >= found.list.length) return false;
  [found.list[found.at], found.list[to]] = [found.list[to], found.list[found.at]];
  return true;
}

// Range une valeur dans le groupe `id` (rien ou '' : elle n'est plus rangée).
export function assignValue(state, value, id) {
  if (id && locate(state, id)) state.assign.set(value, id); else state.assign.delete(value);
}

// Les valeurs que la fenêtre propose de ranger : celles de la colonne, puis celles que des groupes rangent déjà sans qu'elle les ait (une valeur retirée du
// choix).
export function valueList(values, state) {
  return [...new Set([...values, ...state.assign.keys()])];
}

// Ce qui empêche d'enregistrer : la clé de la phrase, ou ''. Un groupe a un nom ; deux groupes d'un même niveau n'ont pas le même.
export function problem(state) {
  const lower = name => name.trim().toLowerCase();
  const check = list => {
    if (list.some(node => !node.name.trim())) return 'an.vg.errName';
    const names = list.map(node => lower(node.name));
    if (new Set(names).size !== names.length) return 'an.vg.errTaken';
    for (const node of list) { const inside = check(node.children); if (inside) return inside; }
    return '';
  };
  return check(state.tree);
}

// Les groupes pour la définition : { name, values, groups }, les valeurs dans l'ordre de `order` (celui de la colonne), puis les autres par ordre alphabétique.
export function groupsFrom(state, order) {
  const rank = new Map(order.map((value, at) => [value, at]));
  const by = (a, b) => (rank.has(a) ? rank.get(a) : Infinity) - (rank.has(b) ? rank.get(b) : Infinity) || a.localeCompare(b, 'fr');
  const own = id => [...state.assign].filter(([, at]) => at === id).map(([value]) => value).sort(by);
  const build = list => list.map(node => ({ name: node.name.trim(), values: own(node.id), groups: build(node.children) }));
  return build(state.tree);
}
