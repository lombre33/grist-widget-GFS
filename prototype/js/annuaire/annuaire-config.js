// La définition d'un annuaire (module Annuaire, demande du porteur du 25/11) : une ligne de la table `GFS_Directories` que GFS crée avec l'accord de la
// personne (js/files/own-table.js). Ce module ne parle ni à Grist ni à la page : il dit ce que la table contient et lit, sans jamais échouer, ce qu'une
// personne ou une version plus ancienne y a écrit.
//
// Une ligne : `Name` (le nom de l'annuaire), `Table` (la table des personnes, celle du document), `Config` (le reste, en JSON : voir `readConfig`) et `Parent`
// (le numéro de ligne de l'annuaire d'origine pour un sous-annuaire, vide pour un annuaire principal) et `Copy` (la copie des personnes d'un sous-annuaire,
// vide pour un annuaire principal : js/annuaire/annuaire-sub.js). Les personnes d'un annuaire principal restent dans leur table : GFS n'y écrit rien et ne la
// copie pas (cahier 2, « deux zones ») ; seule la copie d'un sous-annuaire, que Grist verrouille (js/sharing/sharing-model.js), en garde une. Un niveau de la
// hiérarchie est une colonne au choix (décision du porteur, 25/11), éventuellement après des références : son `path` liste les colonnes à suivre depuis la
// personne.

import { ANNUAIRES_TABLE } from '../files/annuaire-files.js';
import { readGroups } from './annuaire-value-groups.js';
import { listOf } from '../sharing/direct-shares.js';
import { TINTS } from './annuaire-look.js';
import { readLookWithOrg } from './annuaire-org-look.js';
import { lineOf, readLinks } from './annuaire-links-config.js';
import { readLists } from './annuaire-lists.js';
import { phoneFormatPart } from './annuaire-phone.js';
import { NAME_FORMAT_MAX } from './annuaire-name-format.js';
import { readGroupBy } from './annuaire-group-layer.js';

export { ANNUAIRES_TABLE };
export const ANNUAIRES_COLUMNS = Object.freeze([
  { id: 'Name', type: 'Text' }, { id: 'Table', type: 'Text' }, { id: 'Config', type: 'Text' }, { id: 'Parent', type: 'Text' }, { id: 'Copy', type: 'Text' },
]);
export const CONFIG_VERSION = 1;

// Les contrôles de « À vérifier » (js/annuaire/annuaire-check.js), dans l'ordre où la fenêtre les montre ; allumés par défaut : tous sauf « départ dépassé »,
// qui demande une colonne de date de départ.
export const CHECK_KINDS = Object.freeze(['dup', 'mail', 'att', 'resp', 'dep']);
export const DEFAULT_CHECKS = Object.freeze(['dup', 'mail', 'att', 'resp']);
// « Écrire au groupe » : combien d'adresses par message au plus, et où elles vont (Cci par défaut : les personnes ne se voient pas entre elles).
export const MAIL_DEFAULT = Object.freeze({ per: 40, to: 'bcc' });
export const MAIL_PER = Object.freeze({ min: 5, max: 200 });

// Un champ est une colonne de la table des personnes (`col`), ou, depuis le retour du porteur du 25/11 (« je n'ai pas de colonne pour le pôle, c'est dans la
// table des postes, mais j'ai une référence de poste »), un chemin de colonnes à suivre (`path`, au moins deux : « Poste › Pôle ») ; `col` en est alors le nom,
// les colonnes jointes par ce séparateur : c'est la clé du champ partout (la liste, les filtres).
export const FIELD_SEPARATOR = ' › ';

const text = value => (typeof value === 'string' ? value.trim() : '');
const path = value => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);

// Les colonnes de la personne que GFS lit par un nom : toutes facultatives, sauf le nom. `name` est le nom complet (« Camille Martin ») ou, quand `first` est
// dit, le nom de famille seul ; `first` est le prénom (la bonne pratique : deux colonnes, pour trier par nom, saluer par le prénom et éviter les doublons).
export const PERSON_KEYS = Object.freeze(['name', 'first', 'title', 'email', 'phone', 'lead', 'manager', 'avatar', 'logo']);
// `avatar` et `logo` (demande du porteur, 27/11 : « un avatar » et « un logo en haut à droite de la carte ») sont des colonnes « Pièces jointes » : `avatar`,
// la photo, est une colonne de la personne ; `logo` est un chemin (« Structure › Direction › Logo », écrit comme `title`) : la colonne peut être celle de la
// personne ou celle d'une table qu'une de ses références vise. Le niveau de la hiérarchie qui porte le logo se déduit du chemin (`logoLevelOf`), ou se choisit
// (`logoLevel`, 14/12 : le chemin du niveau, voir js/annuaire/annuaire-logo-level.js).
// L'ordre dans lequel le nom s'écrit quand le prénom est une colonne à part : « Camille Durand », « Durand Camille », « Durand, Camille » ; `upper` (un oui/non
// à côté) met le nom de famille en capitales (« Camille DURAND », retour du porteur, 25/11).
export const NAME_ORDERS = Object.freeze(['first-last', 'last-first', 'last-comma', 'custom']); // « custom » : le format que la personne tape (`nameFormat`)
// Les colonnes fixes qui peuvent devenir une colonne de la liste, dans l'ordre où la liste les montre.
export const FIXED_COLUMNS = Object.freeze(['email', 'phone']);
// Comment l'annuaire montre ses filtres (retour du porteur, 25/11 : « une option pour choisir par annuaire ») : « panel », un bouton qui ouvre un panneau avec
// un titre par filtre (le premier), ou « bar », une barre de menus, un par filtre, sous le nom de chaque champ (comme l'annuaire PUI).
export const FILTER_MODES = Object.freeze(['panel', 'bar']);
// Le sens de la case de « Ma présence » : `hide`, cochée = fiche masquée (au départ, voir js/annuaire/annuaire-presence.js) ; `show`, cochée = la fiche
// apparaît.
export const PRESENCE_MODES = Object.freeze(['hide', 'show']);
// Qui modifie les fiches, en plus des administrateurs (retour du porteur, 25/11 : « par défaut les admins, mais aussi chacun sa propre fiche, son niveau
// hiérarchique avec en option le niveau en dessous, ou un rôle désigné ») : `level` vaut '' (aucun), 'own' (les personnes de sa structure) ou 'below' (sa
// structure et celles qui sont dessous). Voir js/annuaire/annuaire-edit-rights.js.
export const EDIT_LEVELS = Object.freeze(['', 'own', 'below']);

// Le groupe de l'organigramme qui modifie les fiches (03/12, « Les personnes d'un groupe », suite des groupes de l'organigramme) : { name, node, scope } ;
// `name` est celui de la ligne de la table des groupes (le verrou le relit à chaque calcul : le groupe supprimé n'ouvre plus rien), `node` et `scope` ('below'
// | 'only') en sont une copie, prise quand le propriétaire choisit le groupe : un éditeur ne lit ni l'un ni l'autre dans la table des groupes, et « Modifier »
// doit pourtant se griser pour lui. Sans nom ou sans nœud, aucun groupe.
function readEditGroup(input) {
  const object = input && typeof input === 'object' ? input : {};
  const name = text(object.name);
  const node = typeof object.node === 'string' && object.node.startsWith('\u001f') ? object.node : '';
  return name && node ? { name, node, scope: object.scope === 'only' ? 'only' : 'below' } : { name: '', node: '', scope: 'below' };
}

// Les options de l'annuaire (« À vérifier », « Ma présence », « Écrire au groupe ») : toujours complètes, jamais d'exception.
function readOptions(input) {
  const object = value => (value && typeof value === 'object' ? value : {});
  const presence = object(input.presence);
  const mail = object(input.mail);
  const edit = object(input.edit);
  const per = Math.round(Number(mail.per));
  return { edit: { self: edit.self === true, level: EDIT_LEVELS.includes(edit.level) ? edit.level : '', role: text(edit.role),
    group: readEditGroup(edit.group) },
    filterMode: FILTER_MODES.includes(input.filterMode) ? input.filterMode : FILTER_MODES[0], leave: text(input.leave),
    checks: Array.isArray(input.checks) ? CHECK_KINDS.filter(kind => input.checks.includes(kind)) : [...DEFAULT_CHECKS],
    presence: { on: presence.on === true && Boolean(text(presence.col)), col: text(presence.col),
      mode: PRESENCE_MODES.includes(presence.mode) ? presence.mode : 'hide' },
    mail: { per: Number.isFinite(per) ? Math.min(MAIL_PER.max, Math.max(MAIL_PER.min, per)) : MAIL_DEFAULT.per, to: mail.to === 'to' ? 'to' : 'bcc' },
    plan: { table: text(object(input.plan).table), office: text(object(input.plan).office), map: object(input.plan).map === true } };
}

// Le critère d'un sous-annuaire (js/annuaire/annuaire-sub.js) : { key (la clé du filtre : celle d'un niveau de la hiérarchie, ou la colonne d'un champ), label
// (son nom à l'écran), values (les valeurs retenues : « ou » entre elles), at (le moment de la copie, un texte ISO) } ; null pour un annuaire principal.
function readSub(input) {
  const object = input && typeof input === 'object' ? input : {};
  const values = Array.isArray(object.values) ? [...new Set(object.values.map(text).filter(Boolean))] : [];
  return text(object.key) && values.length ? { key: text(object.key), label: text(object.label), values, at: text(object.at) } : null;
}

// La configuration lue d'un texte JSON (ou d'un objet) : toujours complète, jamais d'exception. Ce que GFS ne connaît pas (une clé d'une version plus récente)
// est ignoré à la lecture et perdu à la réécriture : `writeConfig` ne garde que ce qu'elle connaît ; une version plus récente écrit donc sa propre ligne. { v,
// name, first, order, upper, hierarchy, title, email, phone, lead, manager, avatar, logo, levels: [{ label, path: [colonnes] }], relations: [{ col, label,
// inverse, card, link }], structLinks: [{ col, label, line }],
//   columns: ['email', 'phone'], fields: [{ col, path, label, filter, list, column }] }
// `columns` : les colonnes fixes que la personne met en colonne de la liste (retour du porteur, 25/11 : « des colonnes pour les attributs, réglables comme les
// filtres ») ; les champs ont leur propre `column`. `label` d'un champ (choix du porteur, 27/11 : « le nom du champ et la colonne, ce n'est pas forcément les
// mêmes ») : le nom que l'annuaire écrit (liste, filtres, fiche, export) ; vide, c'est le nom de la colonne. Il n'est écrit nulle part dans Grist.
// `name`, `first`, `title`, `email` et `phone` sont une colonne de la personne ou, quand la personne en a dit une dans une table liée (retour du porteur,
// 25/11 :
// « le poste est une référence, je veux choisir une autre colonne de la table des postes »), un chemin écrit « Poste › Intitulé » (`keyPath`).
// `relations` (demande du porteur, 25/11 : assistant·e, référent·e, suppléant·e) : voir js/annuaire/annuaire-relations.js ; une colonne ne sert qu'une fois (au
// responsable direct, à une relation ou à un champ). `link` d'une relation et `structLinks` (demande du porteur du 08/12, organigramme DIESE : lien fonctionnel
// en
// pointillés, appui en trait plein) : voir js/annuaire/annuaire-links-config.js, absents quand la personne n'en a pas voulu.
// `checks` (demande du porteur du 25/11 : « À vérifier ») : les contrôles allumés ; `leave` : la colonne de la date de départ (pour « départ dépassé ») ;
// `presence` (« Ma présence », une option de l'administrateur) : { on, col, mode } : `col` est une colonne oui/non de la personne, « apparaître dans
// l'annuaire » ;
//   `mode` : le sens de la case (voir PRESENCE_MODES, `hide` au départ) ;
// `mail` : { per, to } (« Écrire au groupe ») ; `filterMode` : « panel » ou « bar » (voir FILTER_MODES) ; `edit` : { self, level, role, group } (qui modifie
//   les
//   fiches, voir EDIT_LEVELS ; `role` est une colonne oui/non de la personne : les personnes dont la case est cochée modifient toutes les fiches ; `group` : un
//   groupe
//   de l'organigramme, voir `readEditGroup`).
// `look` (demande du porteur du 04/12 : l'apparence des cartes, comme Grist-BI) : { style, colors, ribbon, pills, org } (voir js/annuaire/annuaire-look.js ;
// `org` : l'apparence
//   de l'organigramme, demande du 08/12, voir js/annuaire/annuaire-org-look.js) ; `card`
// et `tint`
//   d'un champ : sa place sur la carte « Vitrine » et sa teinte ; `groups` d'un champ (14/12) : ses valeurs rangées en groupes à plusieurs niveaux pour son
//   filtre
//   (js/annuaire/annuaire-value-groups.js). Sans rien choisir, rien ne change.
// `lists` (demande du porteur du 08/12 : les listes de diffusion, gérées par les administrateurs, lues par tous) : [{ id, name, include, except }], voir
// js/annuaire/annuaire-lists.js ; `[]` quand il n'y en a pas.
// `plan` (le plan des bâtiments, décision du porteur du 27/11 : « le plan comme base ») : { table, office, map } : `table` est la table des lieux
// (`PLAN_TABLE`, plus bas : celle que GFS crée avec l'accord de la personne), `office` la colonne « référence » de la table des personnes qui désigne le bureau
// de chacun ; vides, il n'y a pas de plan (la vue « Plan » reste grisée, avec sa raison). `map` (choix du porteur, 01/12 : « une case dans le réglage de
// l'annuaire ») : la case « Fond de carte OpenStreetMap » est cochée, le bouton « Carte » du plan est alors ouvert (js/annuaire/annuaire-geo.js) ; elle se
// coche à la main, jamais d'elle-même.
// `hierarchy` : l'option « postes et hiérarchie » (décision du porteur, 25/11 : par défaut seulement le nom et l'adresse). Une ligne écrite avant elle, qui a
// déjà un poste ou des niveaux, la garde allumée : rien ne change pour elle. Éteinte, elle garde ses niveaux écrits (on les retrouve en la rallumant) mais
// la lecture ne s'en sert pas : voir `effectiveConfig`.
// `emptyStructures` (22/12, « afficher aussi les structures sans personne ») : l'arbre montre aussi les lignes de la table que lisent les niveaux, même quand
// personne n'y est rangé ; absent quand il est éteint.
export function readConfig(source) {
  let raw = source;
  if (typeof source === 'string') {
    try { raw = JSON.parse(source); } catch (error) { raw = null; }
  }
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const config = { v: CONFIG_VERSION };
  for (const key of PERSON_KEYS) config[key] = text(input[key]);
  const levels = Array.isArray(input.levels) ? input.levels : [];
  config.order = NAME_ORDERS.includes(input.order) ? input.order : NAME_ORDERS[0];
  config.upper = input.upper === true;
  Object.assign(config, nameFormatPart(input, config.order));
  config.levels = levels.map(level => ({ label: text(level && level.label), path: path(level && level.path), ...groupByPart(level) }))
    .filter(level => level.path.length > 0);
  config.hierarchy = typeof input.hierarchy === 'boolean' ? input.hierarchy : Boolean(config.levels.length || config.title || config.lead);
  config.columns = FIXED_COLUMNS.filter(key => Array.isArray(input.columns) && input.columns.includes(key));
  const relations = Array.isArray(input.relations) ? input.relations : [];
  const used = new Set([config.manager]);
  config.relations = relations.map(rel => ({ col: text(rel && rel.col), label: text(rel && rel.label), inverse: text(rel && rel.inverse),
    card: !(rel && rel.card === false), ...(lineOf(rel && rel.link) ? { link: rel.link } : {}) }))
    .filter(rel => rel.col && !used.has(rel.col) && used.add(rel.col));
  Object.assign(config, readOptions(input), readLinks(input), logoLevelPart(input), kindPart(input), emptyStructuresPart(input), refsPart(input));
  Object.assign(config, phoneFormatPart(input)); // le format du numéro (js/annuaire/annuaire-phone.js)
  const sub = readSub(input.sub);
  if (sub) config.sub = sub;
  config.look = readLookWithOrg(input.look);
  config.lists = readLists(input.lists);
  const fields = Array.isArray(input.fields) ? input.fields : [];
  const seen = new Set();
  config.fields = fields.map(readField).filter(field => field.col && !seen.has(field.col) && seen.add(field.col));
  return config;
}

// Ce que le répertoire répertorie (14/12, js/annuaire/annuaire-kind.js) : `kind` vaut « items » quand il n'est pas fait de personnes (la fenêtre parle alors de
// fiches) ; écrit seulement dans ce cas, pour qu'une ligne écrite avant se relise à l'identique.
// Le format du nom tapé à la main (22/12, js/annuaire/annuaire-name-format.js) : écrit seulement avec l'ordre « Sur mesure », pour qu'une ligne écrite avant se
// relise
// à l'identique.
const nameFormatPart = (input, order) => (order === 'custom' && text(input.nameFormat) ? { nameFormat: text(input.nameFormat).slice(0, NAME_FORMAT_MAX) } : {});

const kindPart = input => (input.kind === 'items' ? { kind: 'items' } : {});

// « Afficher aussi les structures sans personne » (22/12, js/annuaire/annuaire-model.js `structureRows`) : écrit seulement quand il est allumé, pour qu'une
// ligne écrite avant se relise à l'identique.
const emptyStructuresPart = input => (input.emptyStructures === true ? { emptyStructures: true } : {});

// Les numéros de colonne de Grist (22/12, js/annuaire/annuaire-renames.js) : { « Structure › Pole »: [17, 10] }, un numéro par colonne du chemin ; écrits
// seulement quand il y en a, pour qu'une ligne écrite avant le suivi des colonnes renommées se relise et se réécrive à l'identique.
const REFS_MAX = 400;
function refsPart(input) {
  const object = input.refs && typeof input.refs === 'object' && !Array.isArray(input.refs) ? input.refs : {};
  const kept = Object.entries(object).filter(([key, list]) => key && Array.isArray(list) && list.length > 0 && list.length <= 8 &&
    list.every(each => Number.isInteger(each) && each > 0)).slice(0, REFS_MAX);
  return kept.length ? { refs: Object.fromEntries(kept) } : {};
}

// `groupBy` d'un niveau (22/12, « regrouper les établissements », js/annuaire/annuaire-group-layer.js) : les groupes de GFS qui forment l'étage au-dessus de ce
// niveau ; écrit seulement quand il y en a, pour qu'une ligne écrite avant se relise à l'identique.
function groupByPart(level) {
  const names = readGroupBy(level && level.groupBy);
  return names.length ? { groupBy: names } : {};
}

// Le niveau du logo (14/12, js/annuaire/annuaire-logo-level.js) : écrit seulement quand il est choisi, pour qu'une ligne écrite avant se relise à l'identique.
const logoLevelPart = input => (text(input.logoLevel) ? { logoLevel: text(input.logoLevel) } : {});

// Un champ lu : `card` (le champ s'écrit sur la carte du style « Vitrine ») et `tint` (sa teinte, une de `TINTS` ; vide : « Auto ») ne s'écrivent que s'ils ont
// été choisis, pour qu'une ligne écrite avant eux se relise et se réécrive à l'identique.
function readField(field) {
  const route = path(field && field.path);
  const steps = route.length ? route : [text(field && field.col)].filter(Boolean);
  return { col: steps.join(FIELD_SEPARATOR), path: steps.length > 1 ? steps : [], label: text(field && field.label), filter: Boolean(field && field.filter),
    list: Boolean(field && field.list), column: Boolean(field && field.column), ...(field && field.card === true ? { card: true } : {}),
    ...(field && TINTS.includes(field.tint) ? { tint: field.tint } : {}), ...groupsPart(field) };
}

// `groups` d'un champ (14/12 : des menus à niveaux) : les groupes de ses valeurs, seulement quand il y en a (js/annuaire/annuaire-value-groups.js).
function groupsPart(field) {
  const groups = readGroups(field && field.groups);
  return groups.length ? { groups } : {};
}

// Les colonnes que suit une clé de la personne (`name`, `title`…) : « Poste › Intitulé » donne ['Poste', 'Intitulé'], une colonne seule [colonne], rien [].
export const keyPath = key => (key ? String(key).split(FIELD_SEPARATOR).map(step => step.trim()).filter(Boolean) : []);
// Les colonnes qu'un champ suit depuis la personne, et le nom qu'on lui donne à l'écran (celui que la personne lui a donné, sinon la dernière colonne du
// chemin).
export const fieldPath = field => (field.path && field.path.length ? field.path : [field.col]);
export const fieldLabel = field => (field.label && field.label.trim()) || fieldPath(field).at(-1);

export const writeConfig = config => JSON.stringify(readConfig(config));

// Le niveau de la hiérarchie qui porte le logo : celui dont le chemin est le chemin du logo moins sa dernière colonne (le logo de la direction : « Structure ›
// Direction › Logo » pour le niveau « Structure › Direction »), ou -1 quand le logo vient de la personne ou d'une table qu'aucun niveau ne suit.
export function logoLevelOf(config) {
  const route = keyPath(config.logo);
  if (route.length < 2) return -1;
  const head = route.slice(0, -1).join(FIELD_SEPARATOR);
  return (config.levels || []).findIndex(level => level.path.join(FIELD_SEPARATOR) === head);
}

// Ce que la lecture et les écrans utilisent : la configuration sans ce que l'option « postes et hiérarchie » éteinte met de côté (le poste, « responsable de sa
// structure » et les niveaux). Les autres colonnes, dont le responsable direct, ne dépendent pas d'elle. Une configuration qui n'a pas passé par `readConfig`
// (sans `hierarchy`) est lue comme allumée : seul « faux » l'éteint.
export const effectiveConfig = config => (config.hierarchy === false ? { ...config, title: '', lead: '', levels: [] } : config);

// Les adresses d'une colonne d'aide du partage (`GFS_Writers`, `GFS_Admins` : js/sharing/sharing-model.js), en minuscules ; rien quand le partage n'a pas
// étendu la table.
const addressesIn = cell => listOf(cell).map(each => String(each).trim().toLowerCase()).filter(Boolean);

// Les annuaires d'une table lue : [{ row, name, table, config, parent, fiches, access }] (`fiches` : le texte de la copie d'un sous-annuaire, vide sinon ;
// `access` : { writers, admins }, les adresses que Grist dit écrivains et administrateurs de la ligne, quand le partage est étendu à la table). Une ligne sans
// nom ou sans table est ignorée (GFS ne saurait pas l'ouvrir).
export function annuairesOf(data) {
  const rows = data && Array.isArray(data.id) ? data.id : [];
  const cell = (column, i) => (Array.isArray(data[column]) ? data[column][i] : undefined);
  const found = [];
  rows.forEach((row, i) => {
    const name = text(cell('Name', i));
    const table = text(cell('Table', i));
    if (name && table) found.push({ row, name, table, config: readConfig(cell('Config', i)), parent: text(cell('Parent', i)),
      fiches: String(cell('Copy', i) ?? ''), access: { writers: addressesIn(cell('GFS_Writers', i)), admins: addressesIn(cell('GFS_Admins', i)) } });
  });
  return found;
}

// Le dossier d'un nouvel annuaire, tel que `AddRecord` le reçoit.
export const newRecord = (name, table, config) => ({ Name: text(name), Table: text(table), Config: writeConfig(config), Parent: '' });

// Les actions de Grist qui créent ou réécrivent une ligne : `AddRecord` (la table, un identifiant nul, les valeurs) et `UpdateRecord`.
export const addAction = (tableId, record) => ['AddRecord', tableId, null, record];
export const updateAction = (tableId, row, record) => ['UpdateRecord', tableId, row, record];
// L'action qui ajoute une colonne vide (retour du porteur, 25/11 : « le widget propose de la créer ») ; `type` : un type de Grist (« Text », « Ref:Personnes
// »…). `shown` : le numéro de la colonne que montre une référence (Grist écrit le nom de la personne plutôt que son numéro), 0 sans.
export const addColumnAction = (tableId, name, type, shown = 0, choices = []) => ['AddColumn', tableId, text(name),
  { type, isFormula: false, label: text(name), ...(shown ? { visibleCol: shown } : {}),
    ...(choices.length ? { widgetOptions: JSON.stringify({ choices }) } : {}) }];
// La table que GFS crée quand l'annuaire n'a pas encore sa table de personnes (retour du porteur, 25/11 : « laisser l'option d'en créer une ») : une ligne par
// personne, le nom et l'adresse e-mail ; les autres colonnes se créent ensuite depuis le réglage, une à une. Des noms anglais dès le départ (décision du
// 25/11 : les tables et les colonnes de la suite sont en anglais). Le préfixe `GFS_` est celui de la mécanique de GFS : la table des personnes est celle de la
// personne.
export const PEOPLE_TABLE = Object.freeze({ id: 'Directory_People', name: 'Name', email: 'Email' });
export const PEOPLE_COLUMNS = Object.freeze([{ id: PEOPLE_TABLE.name, type: 'Text' }, { id: PEOPLE_TABLE.email, type: 'Text' }]);
// L'action qui crée une table avec ses colonnes (Grist rend l'identifiant réel : on le relit).
export const addTableAction = (name, columns) => ['AddTable', text(name), columns.map(column => ({ ...column }))];
// L'action qui range dans une référence la formule de la colonne qu'elle montre (`$Assistant.Nom`) : la colonne d'aide que Grist lit pour l'écran.
export const displayAction = (tableId, colRef, colId, shown) => ['SetDisplayFormula', tableId, null, colRef, `$${colId}.${shown}`];
// La table des lieux du plan des bâtiments (décision du porteur, 27/11 : « une seule table ») : un lieu est un site, un bâtiment, un étage ou un local, rangé
// dans son parent (`Parent`, une référence à la même table, ajoutée juste après la création : Grist ne connaît pas encore la table quand elle naît). Des noms
// anglais dès le départ (décision du 25/11) ; les valeurs de `Kind` et de `Use` sont stables d'une langue à l'autre (l'écran les traduit :
// js/annuaire/annuaire-plan.js).
// `Plan` : le plan du lieu (une image, en pièce jointe) ; `Shape` : le tracé du lieu sur le plan de son parent (un texte JSON) ; `Lat`, `Lng`, `Address` :
// facultatifs (le lien « Voir sur une carte en ligne », jamais un géocodage).
export const PLAN_TABLE = Object.freeze({ id: 'Directory_Places', name: 'Name', parent: 'Parent', image: 'Plan', shape: 'Shape' });
const choices = list => JSON.stringify({ choices: list });
export const PLAN_COLUMNS = Object.freeze([{ id: 'Name', type: 'Text' }, { id: 'Kind', type: 'Choice',
  widgetOptions: choices(['Site', 'Building', 'Floor', 'Room']) },
  { id: 'Use', type: 'Choice', widgetOptions: choices(['Office', 'Meeting', 'Circulation', 'Service']) }, { id: 'Address', type: 'Text' },
  { id: 'Lat', type: 'Numeric' }, { id: 'Lng', type: 'Numeric' }, { id: 'Plan', type: 'Attachments' }, { id: 'Shape', type: 'Text' },
    { id: 'Capacity', type: 'Int' }, { id: 'Equipment', type: 'ChoiceList', widgetOptions: choices(['Screen', 'Video', 'Whiteboard', 'Phone', 'Projector']) }]);
// Le plan est réglé : la table des lieux et la colonne du bureau sont dites.
export const planReady = config => Boolean(config && config.plan && config.plan.table && config.plan.office);
// La case « Fond de carte OpenStreetMap » du réglage est cochée.
export const mapOn = config => Boolean(config && config.plan && config.plan.map);
