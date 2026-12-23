// Qui peut modifier une fiche (module Annuaire, retour du porteur du 25/11 : « par défaut les administrateurs, mais aussi chacun sa propre fiche, les personnes
// de son niveau hiérarchique avec en option celles du niveau en dessous, ou un rôle désigné »). Des fonctions sans effet de bord, essayées sous Node
// (test/annuaire-edit-rights.test.mjs) : elles disent « oui » ou la phrase qui explique le « non » ; elles n'écrivent rien.
//
// C'est la règle de GFS : elle grise « Modifier » avec sa raison. Elle n'est pas un verrou : la table des personnes reste ce que ses règles d'accès disent, et
// Grist garde le dernier mot (un refus de sa part se dit dans la fenêtre « Modifier »). Le verrou réel dans Grist, que le propriétaire pose sur demande après
// l'aperçu (choix du porteur, 26/11), est à js/annuaire/annuaire-lock.js : mêmes droits, écrits en règles d'accès sur la table des personnes.

import { effectiveConfig } from './annuaire-config.js';
import { nodeId } from './annuaire-model.js';
import { mineOf } from './annuaire-presence.js';

// Les lignes de la table des personnes dont la case « peut modifier les fiches » est cochée (la colonne oui/non du rôle désigné).
export function editorRows(read) {
  const col = read.config && read.config.edit ? read.config.edit.role : '';
  const table = col && read.data && read.annuaire ? read.data[read.annuaire.table] : null;
  const cells = table && Array.isArray(table[col]) && Array.isArray(table.id) ? table[col] : null;
  return new Set(cells ? table.id.filter((row, i) => cells[i] === true) : []);
}

// Le groupe de l'organigramme qui modifie les fiches (le nom de sa ligne dans la table des groupes), ou '' : voir `readEditGroup`
// (js/annuaire/annuaire-config.js).
export const editGroup = config => ((config && config.edit && config.edit.group) || {}).name || '';

// La personne est-elle dans le niveau que désigne ce groupe (`group` : { node, scope }) ? « ce niveau et dessous » : son nœud est celui du groupe ou en dépend
// (au séparateur près : « Pôle A » n'est pas le début de « Pôle AB ») ; « ce niveau seulement » : son nœud est celui du groupe. Même sens que la formule des
// membres (js/sharing/sharing-model.js) et que `GFS_Node` (js/annuaire/annuaire-lock.js).
export function inGroup(person, group, levels) {
  const here = nodeId(person, levels);
  return Boolean(group && group.node) && (here === group.node || (group.scope !== 'only' && here.startsWith(`${group.node}\u001f`)));
}

// Les règles allumées en plus des administrateurs, dans l'ordre où le réglage les montre : ['self', 'own' | 'below', 'role', 'group'].
export function activeRules(config) {
  const edit = config && config.edit ? config.edit : {};
  return [edit.self ? 'self' : '', edit.level || '', edit.role ? 'role' : '', editGroup(config) ? 'group' : ''].filter(Boolean);
}

// Le droit de modifier la fiche de `person`, pour la personne qui lit : un administrateur, toujours ; sinon l'une des règles allumées.
// `ctx` : { admin (GFS a prouvé que la personne administre le document), identity (son adresse, ou ''), people (celles qu'elle voit), config, editors (Set :
//   les lignes du rôle désigné) }. Rend { can, rule } : `rule` dit laquelle des règles l'accorde ('admin', 'self', 'own', 'below', 'role', 'group'), ou ''
//   quand non.
export function editRight(person, { admin = false, identity = '', people = [], config, editors = new Set() }) {
  if (admin) return { can: true, rule: 'admin' };
  const edit = config && config.edit ? config.edit : {};
  const mine = mineOf(people, identity);
  if (!mine) return { can: false, rule: '' };
  const levels = effectiveConfig(config).levels;
  const rule = [[edit.self && mine.row === person.row, 'self'], [edit.role && editors.has(mine.row), 'role'],
    [editGroup(config) && inGroup(mine, edit.group, levels), 'group']]
    .find(([yes]) => yes);
  const found = rule ? rule[1] : structureRight(person, mine, edit.level, levels);
  return { can: Boolean(found), rule: found };
}

// La règle « sa structure » : 'own' (la personne se range au même nœud), 'below' (au-dessous du sien, avec « Et en dessous »), ou ''.
function structureRight(person, mine, level, levels) {
  const own = level ? nodeId(mine, levels) : '';
  if (!own) return '';
  const there = nodeId(person, levels);
  if (there === own) return 'own';
  return level === 'below' && there.startsWith(`${own}\u001f`) ? 'below' : '';
}

// La phrase qui dit pourquoi « Modifier » est grisé : qui modifie cette fiche (les administrateurs seuls, ou avec les règles allumées), et, quand une règle
// reconnaît la personne à son adresse que GFS ne connaît pas, que c'est ce qui manque. `t` : la fonction des textes ; `locale` : la langue des listes (« a, b
// et c ») ;
// `identity` : l'adresse de la personne qui lit, '' quand GFS ne la connaît pas, null quand on ne le dit pas.
export function editWhy(config, t, locale, identity = null) {
  const rules = activeRules(config);
  if (!rules.length) return t('an.edit.whyAdmins');
  const said = t('an.edit.whyRules', { who: whoList(config, t, locale) });
  const unknown = identity !== null && !String(identity).trim();
  return unknown && rules.some(rule => rule !== 'role') ? `${said} ${t('an.edit.whyNoIdentity')}` : said;
}

// Les règles allumées en plus des administrateurs, dites en une liste (« la personne elle-même, les personnes désignées ») : la phrase de « Modifier » grisé et
// l'aperçu du verrou (js/annuaire/annuaire-lock-view.js) la partagent.
export function whoList(config, t, locale) {
  const who = activeRules(config).map(rule => t(`an.edit.who.${rule}`, { name: editGroup(config) }));
  try { return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(who); } catch (error) { return who.join(', '); }
}

// Ce qui empêche de modifier cette fiche : ce qui empêche d'écrire (`blocked`, le texte de la fenêtre), sinon la règle de l'annuaire ; le texte, ou rien.
export function editBlock(person, data, blocked, t, locale) {
  if (blocked || !data || editRight(person, data).can) return blocked;
  return editWhy(data.config, t, locale, data.identity || '');
}

// Les groupes d'une personne, pour sa fiche (03/12, suite des groupes de l'organigramme) : ceux dont l'adresse de la personne est l'un des membres, avec leur
// origine (`org` : l'organigramme, `poste` : un poste, `service` : des services suivis, `table` : lu d'une table, `typed` : saisi). `groups` : ce que
// `groupsOf` rend (js/sharing/sharing-model.js).
export function groupsOfPerson(person, groups) {
  const mail = String(person.email || '').trim().toLowerCase();
  return !mail ? [] : groups.filter(group => group.members.includes(mail)).map(group =>
    ({ name: group.name, kind: group.org ? 'org' : (group.poste ? (!group.poste.ids.length && (group.poste.follow || []).length ? 'service' : 'poste') :
      (group.source ? 'table' : 'typed')) }));
}

// Ce que la fiche dit des groupes de la personne : null quand l'annuaire n'a pas lu les groupes (une liste fusionnée, une copie), sinon { state, items } ;
// `data.groups` : false (la personne qui lit n'est pas propriétaire : seuls les propriétaires lisent les adresses d'un groupe), null (le partage n'est pas
//   activé, ou la table des groupes ne se lit pas) ou la liste des groupes.
export function ficheGroups(person, data) {
  if (!data || data.groups === undefined) return null;
  if (data.groups === false) return { state: 'locked', items: [] };
  return data.groups === null ? { state: 'off', items: [] } : { state: 'list', items: groupsOfPerson(person, data.groups) };
}
