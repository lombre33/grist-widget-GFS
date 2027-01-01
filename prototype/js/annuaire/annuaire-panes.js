// Les trois volets de l'annuaire (module Annuaire, demande du porteur du 25/11 ; style des maquettes du projet de l'Université Paris Cité, retenu par le
// porteur) : à gauche la hiérarchie, au milieu les personnes, à droite la fiche. Des fonctions qui construisent des nœuds à partir de l'état, sans jamais lire
// un nom comme du HTML ; les clics se lisent par délégation, d'après les attributs `data-*` posés ici (js/annuaire/annuaire-window.js).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { initials, levelLabel, headsOf, telHref, nodeLevelLabel } from './annuaire-items.js';
import { mailHref } from './annuaire-mail.js';
import { avatarNode, logoNode } from './annuaire-images.js';
import { fieldLabel } from './annuaire-config.js';
import { maskedPill, presenceRow } from './annuaire-tools.js';
import { insertButton } from './annuaire-insert-menu.js';
import { reserveButton } from './annuaire-reserve.js';
import { placeContent } from './annuaire-plan-fiche.js';
import { guideContent } from './annuaire-guide-link.js';
import { groupsSections } from './annuaire-fiche-groups.js';
import { isPlaceGenre, placeWord } from './annuaire-places.js';
import { shapedNode } from './annuaire-shapes-view.js';
import { nodeName } from './annuaire-group-layer.js';

// Combien de personnes une relation montre avant « +n » (une ligne de la fiche).
export const CHIPS_SHOWN = 6;

// Une valeur lue d'une colonne, dite à la personne : un oui/non en toutes lettres, une date dans sa langue.
export function shown(value, genre, { t, locale }) {
  if (isPlaceGenre(genre)) return placeWord(genre, value, t, locale); // un annuaire des lieux (js/annuaire/annuaire-places.js)
  if (genre === 'bool') return t(value === 'true' ? 'an.yes' : 'an.no');
  if (genre === 'date') {
    const date = new Date(`${value}T12:00:00Z`);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  }
  return value;
}

// Les champs que le réglage met en liste (« Liste » de la fenêtre « Champs de la fiche »), de la personne aux textes de ses pastilles : `genres` : voir
// `fieldGenres` ;
// `columns` : les colonnes de la liste (js/annuaire/annuaire-items.js, `listColumns`) : un champ qui est aussi une colonne n'est pas écrit deux fois (les
//   cartes n'ont pas de colonnes : elles gardent la pastille).
export function listedTexts(config, genres, ctx, columns) {
  const listed = config.fields.filter(field => field.list && !columns.some(col => col.key === field.col));
  return person => listed.flatMap(field => (person.fields[field.col] || []).map(value => shown(value, genres[field.col], ctx)));
}

// Les textes des colonnes de la liste (« Colonne » de la fenêtre « Champs de la fiche »), de la personne à [libellé, texte, la valeur se dit d'elle-même] par
// colonne : l'adresse, le numéro, puis les champs ; les valeurs d'un champ à plusieurs s'écrivent à la suite, séparées par une virgule.
export function columnTexts(columns, genres, ctx) {
  const text = (person, col) => (col.fixed ? person[col.key] || '' : (person.fields[col.key] ||
    []).map(value => shown(value, genres[col.key], ctx)).join(', '));
  return person => columns.map(col => [col.label, text(person, col), Boolean(col.fixed)]);
}

// L'info-bulle d'un nœud du volet : son nom et son niveau (« Groupe » pour un nœud du regroupement, js/annuaire/annuaire-group-layer.js).
const nodeTitle = (node, ctx) => [nodeName(node, ctx.t), nodeLevelLabel(node, ctx.levels, ctx.t)].filter(Boolean).join(' · ');

// La hiérarchie : une ligne par nœud visible, un bouton pour le déplier et un pour le choisir. `ctx` : { t, selected (l'identifiant du nœud), open (Set),
// levels, skipRoot (la racine ne se choisit pas : seuls ses niveaux se montrent, comme dans le choix d'un niveau pour un groupe) }.
export function treeList(root, ctx) {
  const items = [];
  const walk = (node, depth) => {
    const opened = ctx.open.has(node.id);
    const fold = node.ch.length > 0;
    const label = ctx.t(opened ? 'an.tree.fold' : 'an.tree.unfold', { name: nodeName(node, ctx.t) });
    items.push(h('li', { role: 'none', vars: { '--d': depth } },
      h('div', { class: 'an-tn', role: 'treeitem', 'aria-level': String(depth + 1), 'aria-expanded': fold ? String(opened) : null,
        'aria-selected': String(node.id === ctx.selected) },
        fold ? h('button', { type: 'button', class: 'an-tt', tabindex: '-1', title: label, 'aria-label': label, dataset: { act: 'tree-toggle', id: node.id } },
          icon(opened ? 'chev-down' : 'chev-right')) : h('span', { class: 'an-tt' }),
        h('button', { type: 'button', class: 'an-tb', title: nodeTitle(node, ctx),
          dataset: { act: 'tree-pick', id: node.id, fk: `tn:${node.id}` } }, h('span', { class: 'an-tn-name' }, nodeName(node, ctx.t)),
            h('span', { class: 'an-pill' }, String(node.count))))));
    if (opened) node.ch.forEach(child => walk(child, depth + 1));
  };
  if (ctx.skipRoot) root.ch.forEach(child => walk(child, 0)); else walk(root, 0);
  return h('ul', { class: 'an-tree-list', role: 'tree', 'aria-label': ctx.t('an.tree.label') }, ...items);
}

// Les niveaux d'une personne, du plus haut au plus bas, sans ceux qu'elle saute.
export const pathOf = person => person.levels.filter(Boolean);

export const who = person => person.initials ?? initials(person.name);

// Une ligne de la liste : l'avatar à initiales, le nom, le poste, les colonnes que le réglage met en colonne (`cells`, des [libellé, texte] : « Colonne » de la
// fenêtre « Champs de la fiche » ; le libellé ne s'écrit que dans une liste étroite, où les colonnes passent sous le nom), et le niveau le plus bas en pastille
// (le chemin entier est dans l'info-bulle) puis les champs que le réglage met en liste (`extra`, des textes : « Liste »). Un seul bouton : toute la ligne se
// choisit. `masked` (« Ma présence ») : la fiche est masquée, la ligne est grisée et le dit (`t` écrit la pastille).
export function personRow(person, { selected, tabStop, extra = [], cells = null, masked = false, t = null }) {
  return h('button', { type: 'button', class: `an-person${cells ? ' has-cols' : ''}${masked ? ' is-masked' : ''}`, 'aria-pressed': String(selected),
    tabindex: tabStop ? '0' : '-1',
    dataset: { act: 'person', row: String(person.row), fk: `pe:${person.row}` } },
  avatarNode({ id: person.avatar, text: who(person) }),
  h('span', { class: 'an-pe-text' }, h('span', { class: 'an-pe-name' }, person.name), person.title ? h('span', { class: 'an-pe-sub' }, person.title) : null),
  masked && t ? maskedPill(t) : null,
  // les colonnes et la pastille : dans la grille de la liste à large ; étroit, elles se rangent à droite du nom (css/annuaire.css), et seule une valeur qui ne
  // se dit pas d'elle-même (tout sauf l'adresse et le numéro) y garde son libellé
  h('span', { class: 'an-pe-more' }, ...(cells || []).map(([label, text, plain]) =>
    h('span', { class: `an-pe-col${plain ? ' is-plain' : ''}`, title: text, dataset: { label } }, text)),
  h('span', { class: 'an-pe-pills', title: [...pathOf(person), ...extra].join(' › ') },
    ...[...pathOf(person).slice(-1), ...extra].slice(0, 3).map(value => h('span', { class: 'an-pill' }, value)))));
}

// La ligne de titres au-dessus des lignes d'une liste à colonnes : le nom, puis le libellé de chaque colonne (même grille que les lignes).
// Chaque titre est un bouton : un clic trie par cette colonne (croissant, puis décroissant, puis plus de tri), une flèche dit le sens du tri en cours.
export function columnHead(columns, t, sort = null) {
  const cell = (key, label) => {
    const on = Boolean(sort) && sort.key === key;
    const name = on ? t(sort.dir === 'desc' ? 'an.sort.desc' : 'an.sort.asc', { col: label }) : t('an.sort.by', { col: label });
    return h('button', { type: 'button', class: `an-ch${on ? ' is-sorted' : ''}`, title: name, 'aria-label': name,
      dataset: { act: 'sort', key, fk: `sort:${key}` } },
      h('span', { class: 'an-ch-t' }, label), on ? icon(sort.dir === 'desc' ? 'chev-down' : 'chev-up') : null);
  };
  return h('div', { class: 'an-cols-head', role: 'presentation' }, h('span', null), cell('name', t('an.col.name')),
    ...columns.map(col => cell(col.key, col.label)),
    h('span', null));
}

// Une carte de contact (la vue « Cartes ») : l'avatar, le nom, le poste, les deux derniers niveaux, l'adresse et le téléphone.
export function personCard(person, { selected, tabStop, extra = [], masked = false, t = null }) {
  return h('button', { type: 'button', class: `an-pcard${masked ? ' is-masked' : ''}`, 'aria-pressed': String(selected), tabindex: tabStop ? '0' : '-1',
    dataset: { act: 'person', row: String(person.row), fk: `pe:${person.row}` } },
  avatarNode({ id: person.avatar, text: who(person), cls: 'an-av-l' }), logoNode(person.logo),
  h('span', { class: 'an-pe-name' }, person.name), person.title ? h('span', { class: 'an-pe-sub' }, person.title) : null, masked && t ? maskedPill(t) : null,
  h('span', { class: 'an-pe-pills' }, ...[...pathOf(person).slice(-2), ...extra].slice(0, 4).map(value => h('span', { class: 'an-pill' }, value))),
  person.email ? h('span', { class: 'an-pc-line' }, icon('mail'), person.email) : null,
    person.phone ? h('span', { class: 'an-pc-line' }, icon('phone'), person.phone) : null);
}

// Une ligne de la fiche : son libellé, sa valeur, et un bouton pour la copier quand elle s'y prête.
function ficheRow(label, content, copy, t) {
  return h('div', { class: 'an-fr' }, h('dt', null, label), h('dd', null, content,
    copy ? h('button', { type: 'button', class: 'an-ib an-copy', title: t('an.copy', { what: label }), 'aria-label': t('an.copy', { what: label }),
      dataset: { act: 'copy', value: copy, fk: `cp:${label}` } }, icon('copy')) : null));
}

// Les personnes d'une relation, en boutons (un clic ouvre la fiche de l'autre) ; au-delà de CHIPS_SHOWN, « +n ».
function peopleLinks(list, key, t) {
  const first = list.slice(0, CHIPS_SHOWN);
  return h('span', { class: 'an-fr-vals' }, ...first.map(each => h('button', { type: 'button', class: 'an-link-b',
    dataset: { act: 'person', row: String(each.row), fk: `${key}:${each.row}` } }, each.name)),
  list.length > first.length ? h('span', { class: 'an-pill' }, t('an.rel.more', { n: list.length - first.length })) : null);
}

// Les lignes de la fiche que les relations donnent : ce que la personne désigne (« Assistant·e : Camille »), puis ce qui la désigne (« Assistant·e de : … »),
// seulement quand la relation a un sens inverse. Une relation sans personne n'a pas de ligne (retour du porteur, 25/11 : « ne les afficher que si valeur
// présente »). `ctx.relations` et `ctx.index` : voir js/annuaire/annuaire-relations.js.
function relationRows(person, ctx) {
  const { t, relations = [], index } = ctx;
  if (!index) return [];
  return relations.flatMap(rel => {
    const to = index.direct(person, rel);
    const from = rel.inverse ? index.inverse(person, rel) : [];
    return [to.length ? ficheRow(rel.label, peopleLinks(to, `${rel.key}>`, t), '', t) : null,
      from.length ? ficheRow(rel.inverse, peopleLinks(from, `${rel.key}<`, t), '', t) : null].filter(Boolean);
  });
}

// Une section de la fiche : son titre en petites capitales, puis son contenu (retour du porteur, 25/11 : la fiche de sa carte du suivi de projet).
const section = (title, ...content) => h('section', { class: 'an-fs' }, h('h4', { class: 'an-fs-h' }, title), ...content);

// Ce qu'une ligne dit quand la personne n'a rien : un tiret (la ligne reste : on voit que la donnée manque).
const emptyValue = t => h('span', { class: 'an-empty', title: t('an.fiche.empty') }, '—');

// Le rattachement de la personne : ses niveaux du plus haut au plus bas, puis son poste, chacun un cran sous le précédent (un trait en équerre les lie). Rien
// quand la personne n'a aucun niveau.
function attachment(person, ctx) {
  const { t } = ctx;
  const steps = person.levels.map((value, i) => ({ value, label: levelLabel(ctx.levels[i]) })).filter(each => each.value);
  if (!steps.length) return null;
  // les groupes du regroupement dont la personne est membre (22/12, js/annuaire/annuaire-group-layer.js), au-dessus de ses niveaux
  const groups = person.groups || [];
  if (groups.length) steps.unshift({ value: groups.join(' · '), label: t('an.gb.groups', { n: groups.length }) });
  if (person.title) steps.push({ value: person.title, label: t('an.fiche.post') });
  return h('ol', { class: 'an-hp', 'aria-label': t('an.fiche.attach') }, ...steps.map((step, depth) => h('li', { class: `an-hp-step${depth ? ' is-sub' : ''}`,
    vars: { '--d': depth } }, h('span', { class: 'an-hp-k' }, step.label), h('span', { class: 'an-hp-v' }, step.value))));
}

// Les lignes de coordonnées : l'adresse, le numéro (un lien d'appel), puis les relations qui ont une personne.
function contactRows(person, ctx) {
  const { t } = ctx;
  const rows = [];
  if (person.email) rows.push(ficheRow(t('an.mail'), h('a', { class: 'an-link', href: mailHref(person.email), target: '_blank', rel: 'noopener' },
    person.email),
    person.email, t));
  const call = telHref(person.phone);
  if (person.phone) rows.push(ficheRow(t('an.phone'), call ? h('a', { class: 'an-link', href: call, title: t('an.call', { what: person.phone }),
    target: '_blank', rel: 'noopener' }, person.phone) : person.phone, person.phone, t));
  rows.push(...relationRows(person, ctx));
  return rows;
}

// Les champs que le réglage met dans la fiche : un texte long en paragraphes, une adresse en lien (14/12, js/annuaire/annuaire-shapes.js), le reste en
// pastilles ; un champ vide garde sa ligne (un tiret).
function fieldRows(person, ctx) {
  const { t, config } = ctx;
  return config.fields.map(field => {
    const own = shapedNode(person, field, ctx.genres[field.col]);
    const values = (person.fields[field.col] || []).map(value => shown(value, ctx.genres[field.col], ctx));
    return ficheRow(fieldLabel(field), own || (values.length ? h('span', { class: 'an-fr-vals' },
      ...values.map(value => h('span', { class: 'an-pill' }, value))) :
      emptyValue(t)),
    '', t);
  });
}

// Les boutons de l'en-tête de la fiche : « Écrire » (une adresse), « Modifier », « Insérer dans… » et, pour une salle de réunion, « Réserver ».
function ficheActions(person, ctx) {
  const { t } = ctx;
  const mail = person.email ? h('a', { class: 'btn sm an-write', href: mailHref(person.email), target: '_blank', rel: 'noopener',
    title: t('an.writeTo', { name: person.name }), dataset: { fk: 'write' } }, icon('mail'), t('an.write')) : null;
  // « Modifier » : grisé, jamais masqué, quand le document ne s'écrit pas ou que la règle de l'annuaire ne l'ouvre pas à cette personne (`ctx.editBlock` dit
  // pourquoi) ; un clic le redit dans le pied de la fenêtre
  const blocked = ctx.editBlock ? ctx.editBlock(person) : ctx.writeBlock;
  const edit = h('button', { type: 'button', class: 'btn sm an-edit-b', 'aria-disabled': blocked ? 'true' : null, title: blocked || t('an.edit.tip'),
    dataset: { act: 'edit', row: String(person.row), fk: 'edit' } }, icon('edit'), t('an.edit'));
  const reserve = ctx.reserve ? ctx.reserve(person) : null; // une salle de réunion : « Réserver » (js/annuaire/annuaire-reserve.js), grisé sans agenda
  return h('div', { class: 'an-fiche-acts' }, mail, edit, ctx.insert ? insertButton(person, t) : null,
    reserve ? reserveButton(person, t, reserve.block) : null);
}

// La ligne « Carte en ligne » de la fiche d'un lieu : le lien « Ouvrir dans Google Maps » (js/annuaire/annuaire-places-link.js), ou, sans position ni adresse,
// ce qu'il faut remplir (jamais une ligne qui disparaît). `found` : { url, place, own } ou null.
function mapRow(found, t) {
  const text = found ? h('a', { class: 'an-link', href: found.url, target: '_blank', rel: 'noopener noreferrer', dataset: { fk: 'gmaps' },
    title: found.own ? t('an.pl.map.hint') : t('an.pl.map.via', { name: found.place.name }) }, t('an.pl.map.open')) :
    h('span', { class: 'an-note', dataset: { fk: 'gmaps-none' } }, t('an.pl.map.none'));
  return ficheRow(t('an.pl.map'), text, '', t);
}

// Les sections de la fiche qui viennent d'ailleurs : « Lieu » (le plan), « Démarches » (le guide) et, pour un lieu, son emplacement (annuaire des lieux).
function ficheExtras(person, ctx) {
  const { t } = ctx;
  const where = ctx.where ? ctx.where(person) : null;
  const rows = [...(where || []).map(([label, text]) => ficheRow(label, text, '', t)), ctx.mapLink ? mapRow(ctx.mapLink(person), t) : null].filter(Boolean);
  return [[t('an.fiche.place'), placeContent(person, ctx)], [t('an.fiche.guide'), ctx.guide ? guideContent(person, ctx) : null],
    [t('an.pl.where'), rows.length ? [h('dl', { class: 'an-fiche-rows' }, ...rows)] : null]]
    .filter(([, body]) => body).map(([title, body]) => section(title, ...body));
}

// La fiche d'une personne, en sections comme la carte du suivi de projet du porteur : l'en-tête (avatar, nom, poste, « Écrire »), « Coordonnées »,
// « Rattachement » (le découpage hiérarchique), « Informations » (les champs). `ctx` : { t, locale, levels, config, genres: { colonne: genre }, relations,
// index, plan (le plan lu : js/annuaire/annuaire-plan.js ; la section « Lieu »), writeBlock (ce qui empêche d'écrire : le texte, ou rien), editBlock(personne)
// (ce qui empêche de modifier cette fiche : le texte, ou rien), masked
// (Set : les fiches masquées qu'on voit grisées), presence(personne) -> { on, can, blocked } ou rien : la ligne « Apparaître dans l'annuaire » quand l'option
//   « Ma présence » est allumée, insert (vrai : le bouton « Insérer dans… » est posé ; js/annuaire/annuaire-insert-menu.js), reserve(personne) -> { block }
//   pour une salle de réunion (le bouton « Réserver » ;
// `block` le grise et dit pourquoi), rien sinon, groups(personne) -> { state, items
//   } ou
// rien : les sections « Groupes » et « Fiche modifiable par » (js/annuaire/annuaire-fiche-groups.js) }.
export function fiche(person, ctx) {
  const { t } = ctx;
  const contact = contactRows(person, ctx);
  const fields = fieldRows(person, ctx);
  const path = attachment(person, ctx);
  const extras = ficheExtras(person, ctx);
  const write = ficheActions(person, ctx);
  return h('div', { class: 'an-fiche-card' },
    h('div', { class: 'an-fiche-head' }, avatarNode({ id: person.avatar, text: who(person), cls: 'an-av-xl' }),
      h('div', { class: 'an-fiche-id' }, h('h3', null, person.name), person.title ? h('p', { class: 'an-pe-sub' }, person.title) : null,
        ctx.masked && ctx.masked.has(person.row) ? maskedPill(t) : null), logoNode(person.logo, 'an-logo-l')), write,
    ctx.presence && ctx.presence(person) ? presenceRow(person, ctx.presence(person), t) : null,
    contact.length ? section(t('an.fiche.contact'), h('dl', { class: 'an-fiche-rows' }, ...contact)) : null, path ? section(t('an.fiche.attach'), path) : null,
    ...groupsSections(person, ctx), ...extras,
    fields.length ? section(t('an.fiche.fields'), h('dl', { class: 'an-fiche-rows' }, ...fields)) : null,
    contact.length || path || extras.length || fields.length ? null : h('p', { class: 'an-note' }, t('an.fiche.bare')));
}

// La fiche d'une structure (un clic sur sa carte de l'organigramme) : son nom, son niveau, combien de personnes, qui en est responsable, puis `people`, la
// liste de ses personnes (js/annuaire/annuaire-node-people.js ; rien de plus quand on ne la donne pas). `ctx` : { t, levels }.
export function nodeFiche(node, ctx, people = null) {
  const { t } = ctx;
  const heads = headsOf(node);
  const level = nodeLevelLabel(node, ctx.levels, t);
  const names = heads.map(person => h('button', { type: 'button', class: 'an-link-b',
    dataset: { act: 'person', row: String(person.row), fk: `ph:${person.row}` } }, person.name));
  return h('div', { class: 'an-fiche-card' },
    h('div', { class: 'an-fiche-head' }, h('span', { class: 'an-av an-av-xl' }, icon('users')),
      h('div', { class: 'an-fiche-id' }, h('h3', null, nodeName(node, t)), level ? h('p', { class: 'an-pe-sub' }, level) : null),
        logoNode(node.logo, 'an-logo-l')),
    h('div', { class: 'an-fiche-levels' }, h('span', { class: 'an-pill' }, t('an.count', { n: node.count }))),
    heads.length ? h('dl', { class: 'an-fiche-rows' }, ficheRow(t('an.heads', { n: heads.length }), h('span', { class: 'an-fr-vals' }, ...names), '', t)) :
      null,
    people);
}
