// Le choix dans l'organigramme (23/12, « Choisir dans l'organigramme ») : ce que la fenêtre de js/sharing/org-pick-window.js décide sans toucher au DOM. Des
// cases sur des lignes (un poste, ou une personne), un arbre dont chaque nœud porte la case de tout ce qui est dessous (pleine : tout ; un trait : une partie),
// Maj + clic pour une plage, Ctrl + clic pour une ligne de plus, « tout cocher » sur ce que la liste montre. Du code pur : les données viennent de
// js/annuaire/annuaire-poste-tree.js (`posteTree`).

import { matchesWords, normalize, words } from '../ui/search.js';

export const MODES = Object.freeze(['postes', 'people']);

// Ce que la liste montre : les lignes du nœud vu (et de tout ce qui est dessous), celles qui répondent à la recherche. Une ligne : { id, label, who (le
// titulaire, « vacant » : `vacant`, ou le poste d'une personne), where (la structure), vacant, locked (la raison d'une case grisée, ou '') }.
export function rowsFor(tree, { mode, node, query }, { t }) {
  const byNode = new Map(tree.nodes.map(each => [each.id, each]));
  const name = id => (byNode.get(id) || { name: '' }).name;
  const at = byNode.get(node) || tree.nodes[0];
  const needles = words(query);
  if (mode === 'postes') {
    const under = new Set(at.postes);
    return tree.postes.filter(poste => under.has(poste.id)).map(poste => {
      const who = !poste.holders.length ? '' : poste.holders.length === 1 ? poste.holders[0].name : t('orgpick.holders', { n: poste.holders.length });
      return { id: poste.id, label: poste.label, who, where: name(poste.node), vacant: !poste.holders.length, locked: '' };
    }).filter(row => matchesWords(needles, normalize(`${row.label} ${row.who} ${row.where}`)));
  }
  const under = new Set(at.people);
  return tree.people.filter(person => under.has(person.row)).map(person => ({ id: person.row, label: person.name, who: person.poste, where: name(person.node),
    vacant: false, locked: person.email ? '' : t('orgpick.noMail') })).filter(row => matchesWords(needles, normalize(`${row.label} ${row.who} ${row.where}`)));
}

// Les lignes qu'un nœud couvre et qu'on peut cocher : tous ses postes (un poste vacant se coche) ; ses personnes qui ont une adresse (sans adresse, rien à
// ajouter au groupe : la ligne est grisée).
const mailed = new WeakMap();
export function underOf(tree, node, mode) {
  const at = tree.nodes.find(each => each.id === node) || tree.nodes[0];
  if (mode === 'postes') return at.postes;
  if (!mailed.has(tree)) mailed.set(tree, new Set(tree.people.filter(person => person.email).map(person => person.row)));
  return at.people.filter(row => mailed.get(tree).has(row));
}

// L'état d'une case qui couvre `ids` (les lignes qu'on peut cocher) : 'on' (toutes cochées), 'mixed' (une partie), 'off' (aucune ou rien à cocher).
export function stateOf(ids, picked) {
  const n = ids.filter(id => picked.has(id)).length;
  return !ids.length || !n ? 'off' : n === ids.length ? 'on' : 'mixed';
}

// L'ensemble après avoir coché (`on`) ou décoché les lignes `ids` ; l'ensemble d'avant n'est pas modifié.
export function toggled(picked, ids, on) {
  const next = new Set(picked);
  for (const id of ids) { if (on) next.add(id); else next.delete(id); }
  return next;
}

// Les lignes d'une plage : de l'ancre au clic, dans l'ordre de la liste (l'ancre ou le clic hors liste : le clic seul).
export function rangeOf(ids, anchor, id) {
  const from = ids.indexOf(anchor);
  const to = ids.indexOf(id);
  if (from < 0 || to < 0) return to < 0 ? [] : [id];
  return ids.slice(Math.min(from, to), Math.max(from, to) + 1);
}

// Le chemin du nœud vu, de la racine à lui : « Université › Pôle Ressources ».
export function pathOf(tree, node) {
  const byNode = new Map(tree.nodes.map(each => [each.id, each]));
  const names = [];
  for (let at = byNode.get(node); at; at = byNode.get(at.parent)) names.unshift(at.name);
  return names;
}

// Les nœuds qui se voient : la racine, et chaque nœud dont tous les ancêtres sont ouverts.
export function visibleNodes(tree, open) {
  const byNode = new Map(tree.nodes.map(each => [each.id, each]));
  const seen = [];
  const walk = id => {
    const node = byNode.get(id);
    seen.push(node);
    if (open.has(id)) node.kids.forEach(walk);
  };
  if (tree.nodes.length) walk(tree.nodes[0].id);
  return seen;
}

// Les nœuds à ouvrir d'avance : la racine, et le chemin de chaque ligne déjà cochée (la personne retrouve ce qu'elle a coché).
export function openFor(tree, picked) {
  const byNode = new Map(tree.nodes.map(each => [each.id, each]));
  const open = new Set(tree.nodes.length ? [tree.nodes[0].id] : []);
  const nodeOf = new Map([...tree.postes.map(poste => [`postes${poste.id}`, poste.node]), ...tree.people.map(person => [`people${person.row}`, person.node])]);
  for (const mode of MODES) {
    for (const id of picked[mode]) {
      for (let at = byNode.get(nodeOf.get(`${mode}${id}`)); at && at.parent !== null; at = byNode.get(at.parent)) open.add(at.parent);
    }
  }
  return open;
}

// La phrase du pied : « 5 postes · 2 personnes », ou « Rien de coché ».
export function summaryOf(picked, t) {
  const parts = [picked.postes.size ? t('orgpick.sum.postes', { n: picked.postes.size }) : '',
    picked.people.size ? t('orgpick.sum.people', { n: picked.people.size }) : ''];
  return parts.filter(Boolean).join(' · ') || t('orgpick.sum.none');
}
