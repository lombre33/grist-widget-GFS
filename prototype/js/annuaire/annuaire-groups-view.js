// Ce que la fenêtre « Nouveau groupe depuis l'organigramme » montre (module Annuaire ; 03/12, « Groupes de l'organigramme », maquette du porteur) : le niveau
// choisi, le nom proposé, combien de personnes y entrent, ce qui est dessous, et ce que le nom empêche. Du code pur : il lit la hiérarchie que l'annuaire a
// déjà construite (js/annuaire/annuaire-model.js) et ne parle pas à Grist ; la fenêtre est à js/annuaire/annuaire-groups-window.js, l'écriture à
// js/annuaire/annuaire-groups-control.js.

import { findNode } from './annuaire-model.js';
import { groupName } from '../sharing/sharing-model.js';
import { matchesWords, normalize, words } from '../ui/search.js';

export const SEP = ' › ';
const US = '\u001f';

// `id` est dans le nœud `parent` (lui-même, ou dessous) : le chemin le dit au séparateur près (« Pôle A » n'est pas le début de « Pôle AB »).
const inside = (id, parent) => id === parent || id.startsWith(`${parent}${US}`);

// Les noms des nœuds du premier niveau jusqu'à `id` (la racine n'en fait pas partie), ou null quand `id` n'est pas dans la hiérarchie.
export function pathOf(tree, id) {
  const names = [];
  let node = tree;
  while (node.id !== id) {
    const next = node.ch.find(child => inside(id, child.id));
    if (!next) return null;
    names.push(next.name);
    node = next;
  }
  return names;
}

// Les nœuds à déplier pour qu'on voie `id` : la racine, ses ancêtres et lui-même (ses enfants se voient alors).
export function openAt(tree, id) {
  const open = new Set(['']);
  let node = tree;
  while (node && node.id !== id) {
    node = node.ch.find(child => inside(id, child.id));
    if (node) open.add(node.id);
  }
  return open;
}

// Le nom que le groupe propose : le chemin entier (« Ressources › Finances » n'est pas la « Finances » d'un autre pôle), et ce qui dit « sans le dessous ».
export const defaultName = (path, only, t) => `${path.join(SEP)}${only ? ` ${t('an.grp.onlyTag')}` : ''}`;

// Les autres nœuds de même nom (leur chemin) : ils ne sont pas dans le groupe, et la fenêtre le dit. Avec « et dessous », ce qui est sous le niveau choisi EST
// dans le groupe : un service de même nom que son pôle n'est pas un jumeau (23/12, « ADERA › ADERA »).
function twinsOf(tree, node, only) {
  const found = [];
  const walk = (each, trail) => each.ch.forEach(child => {
    const here = [...trail, child.name];
    if (child.name === node.name && child.id !== node.id && (only || !inside(child.id, node.id))) found.push(here.join(SEP));
    walk(child, here);
  });
  walk(tree, []);
  return found;
}

// Le nom écrit d'un groupe : { clean (le nom que le groupe portera, ou null), problem ('' | 'empty' | 'invalid' | 'taken') } ; `taken` : les noms déjà pris, en
// minuscules.
export function nameProblem(written, taken = new Set()) {
  const clean = groupName(written);
  return { clean, problem: !String(written).trim() ? 'empty' : (!clean ? 'invalid' : (taken.has(clean.toLowerCase()) ? 'taken' : '')) };
}

// Le brouillon d'un groupe : { node, path, scope ('below' | 'only'), people (combien y entrent), direct (rangées à ce niveau), kids ([{ name, n }] : ce qui est
// dessous, vide pour « ce niveau seulement »), twins, name (le nom écrit), clean (le nom que le groupe portera, ou null), problem ('' | 'empty' | 'invalid' |
// 'taken') }, ou null quand `id` n'est pas un niveau (la racine : tout l'annuaire). `edited` : la personne a tapé son nom, il ne suit plus le niveau ;
// `taken` : les noms de groupes déjà pris, en minuscules.
export function groupDraft({ tree, id, scope = 'below', name = '', edited = false, taken = new Set(), t }) {
  const node = id ? findNode(tree, id) : null;
  const path = node ? pathOf(tree, id) : null;
  if (!node || !path) return null;
  const only = scope === 'only';
  const written = edited ? name : defaultName(path, only, t);
  const { clean, problem } = nameProblem(written, taken);
  return { node, path, scope: only ? 'only' : 'below', people: only ? node.own.length : node.count, direct: node.own.length,
    kids: only ? [] : node.ch.map(child => ({ name: child.name, n: child.count })), twins: twinsOf(tree, node, only), name: written, clean, problem };
}

// La hiérarchie que la recherche garde : { root, open } ; `open` : les nœuds à déplier pour qu'on voie ce qui correspond (null sans recherche : la fenêtre
// garde ce que la personne a déplié). Un nœud reste quand son chemin entier ou l'un de ses descendants correspond (mots dans n'importe quel ordre).
export function filterTree(tree, query) {
  const needles = words(query);
  if (!needles.length) return { root: tree, open: null };
  const open = new Set(['']);
  const prune = (node, trail) => {
    const here = node.id ? [...trail, node.name] : trail;
    const kids = node.ch.map(child => prune(child, here)).filter(Boolean);
    if (node.id && !kids.length && !matchesWords(needles, normalize(here.join(' ')))) return null;
    if (kids.length) open.add(node.id);
    return { ...node, ch: kids };
  };
  return { root: prune(tree, []) || { ...tree, ch: [] }, open };
}

// Les noms de groupes déjà pris (en minuscules), d'après les lignes de la table des groupes.
export const takenNames = rows => new Set((rows || []).map(row => String(row.Name || '').trim().toLowerCase()).filter(Boolean));

// Ce qui empêche de créer un groupe depuis un niveau : le texte, ou ''. `data` : ce que la fenêtre de l'annuaire montre ; `blocked` : ce qui empêche d'écrire
// dans le document (son texte, ou rien) ; `levels` : faux pour un groupe de poste, qui n'a pas besoin d'organigramme. Une liste fusionnée et une copie
// (sous-annuaire) n'ont pas de table à elles : le groupe se crée dans l'annuaire d'origine. Seuls les propriétaires du document en créent (un groupe donne
// accès à des fichiers) ; sans niveau, il n'y a pas d'organigramme.
export function groupBlock(data, blocked, t, { levels = true } = {}) {
  if (!data) return '';
  if (data.merged) return t('an.grp.noMerged');
  if (data.sub) return t('an.grp.noSub');
  if (blocked) return blocked;
  if (!data.admin) return t('an.grp.whyAdmins');
  return !levels || data.config.levels.length ? '' : t('an.grp.noLevels');
}
