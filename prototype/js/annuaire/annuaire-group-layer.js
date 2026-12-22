// Regrouper les établissements (module Annuaire, demande du porteur du 22/12 : « les membres du PUI, les CR… à gauche dans le volet et sur l'organigramme, en
// plus de la hiérarchie classique »). Un niveau de la hiérarchie peut choisir des GROUPES de GFS (ceux des partages : `GFS_Groups`) : ils forment l'étage juste
// AU-DESSUS de ce niveau, dans le volet et dans l'organigramme. Une couche d'AFFICHAGE : l'arbre de la hiérarchie (`tree`) ne change pas, ses identifiants non
// plus (`GFS_Node`, les groupes de partage, les listes de diffusion lisent ces identifiants) ; l'arbre regroupé (`view`) est un autre arbre, qui garde les
// mêmes nœuds de niveau sous des nœuds de groupe.
//
// Le sens (décidé avec le porteur) est PAR PERSONNE : sous un groupe, ses membres rangés par la hiérarchie habituelle. Un établissement figure sous un groupe
// quand il a au moins un membre, avec ses seuls membres ; une personne de deux groupes figure sous chacun et se compte une fois ; ceux qui ne sont d'aucun
// groupe choisi sont sous « Sans groupe », à la fin, jamais cachés ; une structure sans personne (l'option « afficher aussi les structures sans personne ») n'a
// aucun membre : elle est sous « Sans groupe ».
//
// Les adresses d'un groupe ne se lisent que des propriétaires (`GROUP_PUBLIC`, js/sharing/sharing-model.js) : chaque personne porte donc, dans une colonne
// d'aide de la table des personnes (`GFS_GroupBy`, js/annuaire/annuaire-groupby-plan.js), la liste de ses groupes parmi ceux qui sont choisis, et tout le monde
// lit cette colonne. Du code sans effet de bord, essayé sous Node ; l'arbre se calcule dans js/annuaire/annuaire-model.js (`buildTree`, `buildView`).

// La colonne d'aide de la table des personnes : les groupes choisis dont la personne est membre.
export const GROUP_COLUMN = 'GFS_GroupBy';
const MAX_GROUPS = 12; // combien de groupes un niveau peut ranger (au-delà, le volet ne se lit plus)

// Le groupe « Sans groupe » : à la fin, sans nom (l'écran le dit dans la langue de la personne : `nodeName`).
export const NONE = Object.freeze({ name: '', rank: Infinity, none: true });

// Les noms de groupe d'un niveau, tels que le réglage les écrit (`level.groupBy`) : des textes, sans doublon, sans vide.
export function readGroupBy(value) {
  const list = Array.isArray(value) ? value : [];
  return [...new Set(list.map(each => String(each ?? '').trim()).filter(Boolean))].slice(0, MAX_GROUPS);
}

// Les groupes que les niveaux choisissent, sans doublon, dans l'ordre des niveaux (de quoi bâtir la colonne d'aide).
export const chosenOf = levels => [...new Set((levels || []).flatMap(level => level.groupBy || []))];

// La couche d'un arbre : null quand aucun niveau ne choisit de groupe. `branches(valeurs, personne)` : les rangements d'une personne (ou d'une structure sans
// personne : `person` est null), chacun [groupe du niveau 0 ou rien, groupe du niveau 1…] ; un groupe ne s'applique qu'aux niveaux où la personne a une valeur,
// et un niveau qui choisit plusieurs groupes range la personne sous chacun de ceux dont elle est membre (sinon sous « Sans groupe »).
export function layersOf(levels) {
  const plan = (levels || []).map(level => (Array.isArray(level.groupBy) ? level.groupBy : []));
  if (!plan.some(names => names.length)) return null;
  return {
    plan,
    branches(values, person) {
      const mine = new Set((person && person.groups) || []);
      let out = [[]];
      plan.forEach((names, i) => {
        if (!names.length || !values[i]) return;
        const hit = names.map((name, rank) => ({ name, rank, none: false })).filter(each => mine.has(each.name));
        const options = hit.length ? hit : [NONE];
        out = out.flatMap(groups => options.map(option => Object.assign(groups.slice(), { [i]: option })));
      });
      return out;
    },
  };
}

// Le nœud de groupe sous `parent` pour le niveau `at` (créé s'il manque) : son identifiant est celui du parent plus « \x1fg<niveau>:<groupe> » (`realId` le
// retire pour retrouver celui de la hiérarchie) ; deux nœuds de niveau identiques sous deux groupes ont ainsi deux identifiants.
export function groupChild(parent, at, group) {
  const id = `${parent.id}\u001fg${at}:${group.name}`;
  let child = parent.ch.find(kid => kid.id === id);
  if (!child) { child = { id, name: group.name, level: -2, own: [], count: 0, ch: [], logo: 0, logoAt: null, group }; parent.ch.push(child); }
  return child;
}

// Le nœud est un groupe (et non un niveau de la hiérarchie) ; « Sans groupe » en est un.
export const isGroup = node => Boolean(node && node.group);

// Ce que l'écran écrit d'un nœud : son nom, ou « Sans groupe » (`t`) pour le groupe sans nom.
export const nodeName = (node, t) => (node.group && node.group.none ? t('an.gb.none') : node.name);

// L'identifiant d'un nœud dans la hiérarchie : celui de l'arbre regroupé sans les étages de groupe (un nœud de groupe est le niveau d'au-dessus : celui de son
// parent).
export const realId = id => String(id ?? '').replace(/\u001fg\d+:[^\u001f]*/g, '');

// L'ordre des enfants : les groupes d'abord, dans l'ordre que le réglage a choisi (« Sans groupe » à la fin), puis les niveaux par nom.
const order = (a, b) => (a.group && b.group ? (a.group.rank === b.group.rank ? 0 : (a.group.rank < b.group.rank ? -1 : 1)) :
  (a.group ? -1 : (b.group ? 1 : a.name.localeCompare(b.name, 'fr'))));

// Trie les enfants de chaque nœud et compte les personnes d'un nœud SANS DOUBLE : une personne de deux groupes est sous chacun mais ne compte qu'une fois
// au-dessus. Rend l'ensemble des numéros de ligne du nœud.
export function settle(node) {
  node.ch.sort(order);
  const rows = new Set(node.own.map(person => person.row));
  for (const child of node.ch) for (const row of settle(child)) rows.add(row);
  node.count = rows.size;
  return rows;
}

// L'arbre que le volet et l'organigramme montrent : le regroupé quand il y en a un, sinon celui de la hiérarchie.
export const shownTree = data => (data && data.view) || (data && data.tree);
