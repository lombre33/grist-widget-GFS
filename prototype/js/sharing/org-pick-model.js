// Le choix dans l'organigramme (23/12, « Choisir dans l'organigramme ») : ce que la fenêtre de js/sharing/org-pick-window.js décide sans toucher au DOM. Des
// cases sur des lignes (un poste, ou une personne), un arbre dont chaque nœud porte la case de tout ce qui est dessous (pleine : tout ; un trait : une partie),
// Maj + clic pour une plage, Ctrl + clic pour une ligne de plus, « tout cocher » sur ce que la liste montre. Du code pur : les données viennent de
// js/annuaire/annuaire-poste-tree.js (`posteTree`).

import { matchesWords, normalize, words } from '../ui/search.js';
import { holdersTip } from './holders-tip.js';

export const MODES = Object.freeze(['postes', 'people']);

// Ce que la liste montre : les lignes du nœud vu (et de tout ce qui est dessous), celles qui répondent à la recherche. Une ligne : { id, label, who (le
// titulaire, « vacant » : `vacant`, ou le poste d'une personne), tip (les noms des titulaires, pour l'info-bulle), where (la structure), vacant, followed (un
// service suivi la couvre : elle se voit cochée), locked (la raison d'une case grisée, ou '') }. `only` : ne garder que les lignes cochées (`ticked` : les
// numéros cochés dans ce mode ; une ligne qu'un service suivi couvre compte comme cochée) ; les personnes sont rangées par nom.
export function rowsFor(tree, opts, env) {
  const rows = allRows(tree, opts, env);
  const kept = opts.only ? rows.filter(row => row.followed || (opts.ticked || new Set()).has(row.id)) : rows;
  return opts.mode === 'people' ? [...kept].sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' })) : kept;
}

function allRows(tree, { mode, node, query, follow = new Set() }, { t }) {
  const byNode = new Map(tree.nodes.map(each => [each.id, each]));
  const by = id => followerOf(tree, id, follow);
  const name = id => (byNode.get(id) || { name: '' }).name;
  const at = byNode.get(node) || tree.nodes[0];
  const needles = words(query);
  if (mode === 'postes') {
    const under = new Set(at.postes);
    return tree.postes.filter(poste => under.has(poste.id)).map(poste => {
      const who = !poste.holders.length ? '' : poste.holders.length === 1 ? poste.holders[0].name : t('orgpick.holders', { n: poste.holders.length });
      const via = by(poste.node);
      return { id: poste.id, label: poste.label, who, tip: holdersTip(poste.holders.map(holder => holder.name || holder.email), t), where: name(poste.node),
        vacant: !poste.holders.length, followed: Boolean(via),
        locked: via ? t('orgpick.followed', { name: via.name }) : '' };
    }).filter(row => matchesWords(needles, normalize(`${row.label} ${row.who} ${row.where}`)));
  }
  const under = new Set(at.people);
  return tree.people.filter(person => under.has(person.row)).map(person => {
    const via = by(person.node);
    return { id: person.row, label: person.name, who: person.poste, where: name(person.node), vacant: false, followed: Boolean(via),
      locked: via ? t('orgpick.followed', { name: via.name }) : (person.email ? '' : t('orgpick.noMail')) };
  }).filter(row => matchesWords(needles, normalize(`${row.label} ${row.who} ${row.where}`)));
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

// Les nœuds à ouvrir d'avance : la racine, et le chemin de chaque ligne déjà cochée ou de chaque service suivi (la personne retrouve ce qu'elle a coché).
export function openFor(tree, picked) {
  const byNode = new Map(tree.nodes.map(each => [each.id, each]));
  const open = new Set(tree.nodes.length ? [tree.nodes[0].id] : []);
  const nodeOf = new Map([...tree.postes.map(poste => [`postes${poste.id}`, poste.node]), ...tree.people.map(person => [`people${person.row}`, person.node])]);
  for (const mode of MODES) {
    for (const id of picked[mode]) {
      for (let at = byNode.get(nodeOf.get(`${mode}${id}`)); at && at.parent !== null; at = byNode.get(at.parent)) open.add(at.parent);
    }
  }
  for (const id of picked.follow || []) {
    const at = byNode.get(id);
    for (let up = at && byNode.get(at.parent); up; up = byNode.get(up.parent)) open.add(up.id);
  }
  return open;
}

// Les services suivis (23/12, « Service entier » : le groupe suit le service, un poste créé ou supprimé plus tard entre ou sort tout seul). `follow` : un
// ensemble de nœuds de l'arbre ; suivre un service, c'est suivre ce nœud et tout ce qui est dessous. La racine ne se suit pas (tout l'annuaire : les services
// un à un).
// Le service suivi qui couvre un nœud (lui-même ou un nœud au-dessus), ou null.
export function followerOf(tree, node, follow) {
  if (!follow.size) return null;
  const byNode = new Map(tree.nodes.map(each => [each.id, each]));
  for (let at = byNode.get(node); at && at.parent !== null; at = byNode.get(at.parent)) if (follow.has(at.id)) return at;
  return null;
}

// Les lignes (`mode`) que les services suivis couvrent.
export function coveredBy(tree, follow, mode) {
  const out = new Set();
  for (const id of follow) for (const row of underOf(tree, id, mode)) out.add(row);
  return out;
}

// L'état de la case d'un nœud : 'on' quand un service suivi le couvre (lui-même ou au-dessus), sinon d'après les lignes cochées ou couvertes.
export function nodeStateOf(tree, node, { mode, picked, follow, covered }) {
  if (followerOf(tree, node, follow)) return 'on';
  const set = covered.size ? new Set([...picked[mode], ...covered]) : picked[mode];
  return stateOf(underOf(tree, node, mode), set);
}

// Suivre ou ne plus suivre le service `node` : suivre un nœud qui couvre des services déjà suivis les remplace ; un nœud sous un service suivi ne se suit pas
// une seconde fois ; la racine ne se suit pas. L'ensemble d'avant n'est pas modifié.
export function followToggled(tree, follow, node) {
  const root = tree.nodes[0];
  if (!root || node === root.id) return follow;
  const next = new Set(follow);
  if (next.has(node)) { next.delete(node); return next; }
  if (followerOf(tree, node, follow)) return follow;
  for (const id of follow) if (followerOf(tree, id, new Set([node]))) next.delete(id);
  next.add(node);
  return next;
}

// « Tout décocher » sur un nœud : les services suivis qu'il couvre (lui-même ou dessous) ne sont plus suivis. L'ensemble d'avant n'est pas modifié.
export function followCleared(tree, follow, node) {
  const next = new Set(follow);
  for (const id of follow) if (id === node || followerOf(tree, id, new Set([node]))) next.delete(id);
  return next;
}

// Ce que la fenêtre rend : les postes sans ceux qu'un service suivi couvre déjà (la même chose deux fois dans le champ n'apporte rien), les personnes telles
// que cochées (une adresse tapée ne se perd jamais), les services suivis.
export function resultOf(tree, picked) {
  const covered = coveredBy(tree, picked.follow, 'postes');
  return { postes: [...picked.postes].filter(id => !covered.has(id)), people: [...picked.people], follow: [...picked.follow] };
}

// La phrase du pied : « 2 services suivis · 5 postes · 2 personnes », ou « Rien de coché ». Ce qu'un service suivi couvre déjà ne se compte pas deux fois.
export function summaryOf(picked, t, tree = null) {
  const follow = picked.follow || new Set();
  const covered = mode => (tree && follow.size ? coveredBy(tree, follow, mode) : new Set());
  const count = mode => [...picked[mode]].filter(id => !covered(mode).has(id)).length;
  const [postes, people] = [count('postes'), count('people')];
  const parts = [follow.size ? t('orgpick.sum.follow', { n: follow.size }) : '', postes ? t('orgpick.sum.postes', { n: postes }) : '',
    people ? t('orgpick.sum.people', { n: people }) : ''];
  return parts.filter(Boolean).join(' · ') || t('orgpick.sum.none');
}
