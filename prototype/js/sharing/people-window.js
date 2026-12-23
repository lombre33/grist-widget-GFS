// L'onglet « Personnes » de « Gérer les partages » (22/12 ; js/sharing/people-model.js dit ce qu'on lit, js/sharing/people-control.js le lit). Il ne parle pas
// à
// Grist : `ctx.person` (l'adresse choisie), `ctx.view` (ses accès, null pendant la lecture) et les gestes `ctx.choosePerson()`, `ctx.toggleGiven()` viennent de
//   la fenêtre (js/sharing/manage-window.js). Un propriétaire voit tout ; un administrateur du document ou d'un espace voit ce que Grist lui laisse lire, et la
//   fenêtre le lui dit (jamais caché : ce qu'il ne voit pas est écrit en dessous, grisé et jamais promis). Chaque accès dit d'où il vient.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { dateText, initials } from './share-window.js';
import { groupButtons, howPanel, lineButtons, spaceButtons } from './people-buttons.js';
import { transferRow } from './people-transfer-row.js';

const lead = (t, text) => h('p', { class: 'rt-lead' }, icon('info'), h('span', null, text));
// Le titre d'une section, avec son nombre : les compteurs de l'en-tête ne redisent plus ce que les sections montrent (23/12, planche PA-3).
const title = (t, key, n = 0) => [h('div', { class: 'sec' }, n ? t('people.count', { title: t(`people.${key}`), n }) : t(`people.${key}`)),
  h('p', { class: 'fine' }, t(`people.${key}.sub`))];
const row = (glyph, fk, name, notes, ...buttons) => h('li', { class: 'rr', dataset: { fk } }, icon(glyph, 'big'),
  h('span', { class: 'nm' }, h('b', null, name), ...notes.filter(Boolean).map(text => h('small', null, text))),
  buttons.length ? h('span', { class: 'pp-acts' }, ...buttons) : null);
const list = rows => h('ul', { class: 'rt-list sg-list' }, ...rows);
const none = (t, key) => h('p', { class: 'rt-none' }, t(key));
// Un administrateur d'espace ne lit que les lignes posées sur ses espaces : « aucun partage reçu ou donné » serait faux, la fenêtre dit qu'elle ne le lit pas.
const limitedTo = state => state.owner !== true && Boolean(state.admin) && state.admin.kind === 'spaces';

// Ce que la personne qui ouvre l'écran y administre, dit en haut : tout le document, ou ses espaces.
function scopeLead(ctx) {
  const { t, state } = ctx;
  const admin = state.owner === true ? null : state.admin;
  if (!admin) return null;
  if (admin.kind === 'document') return lead(t, t('people.lead.document'));
  const names = admin.keys.map(key => `« ${(state.spaceRows.find(item => String(item.Key) === key) || {}).Name || key} »`).join(', ');
  return lead(t, t('people.lead.spaces', { names }));
}

// La personne : son nom et son poste quand l'annuaire les connaît (`ctx.card`, lus à part : js/sharing/people-gestures.js), son adresse toujours.
function head(ctx) {
  const { t, person } = ctx;
  const card = ctx.card && ctx.card.name ? ctx.card : null;
  const change = h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'people-change' } }, t('people.change'));
  change.addEventListener('click', () => void ctx.choosePerson());
  return h('div', { class: 'rr pp-head', dataset: { fk: 'people-person' } }, h('span', { class: 'who' }, initials(card ? card.name : person)),
    h('span', { class: 'nm' }, h('b', null, card ? card.name : person), card ? h('small', null, [person, card.title].filter(Boolean).join(' · ')) : null),
      change);
}

// La ligne d'un groupe : d'où il vient, combien de personnes, combien d'accès il ouvre ; un groupe lu ailleurs dit où il se change.
function groupRow(ctx, group) {
  const { t } = ctx;
  const origin = group.origin === 'typed' ? t('people.group.typed') : t(`people.group.${group.origin}`, { table: group.source });
  const notes = [[origin, t('people.group.count', { n: group.count }), t('people.group.opens', { n: group.opens })].join(' · '),
    group.origin === 'typed' ? null : t(`people.group.why.${group.origin}`, { table: group.source })];
  return row('users', `people-group-${group.name}`, group.name, notes, ...groupButtons(ctx, group));
}

function groupsSection(ctx, view) {
  const { t } = ctx;
  if (!view.membersKnown) return [...title(t, 'groups'), none(t, 'people.groups.hidden')];
  return view.groups.length ? [...title(t, 'groups', view.groups.length), list(view.groups.map(group => groupRow(ctx, group)))] : [];
}

// D'où un espace est ouvert à la personne : l'adresse, un groupe (lequel), un groupe qu'on ne peut pas nommer, l'exception posée, les dossiers donnés.
function spaceNotes(t, space) {
  const notes = [];
  if (space.right) notes.push(t(`share.right.${space.right}`));
  if (space.direct) notes.push(t('people.space.direct'));
  for (const line of space.through) notes.push(t('people.space.group', { group: line.who.slice(1) }));
  if (space.unknownVia) notes.push(t('people.space.unknown', { groups: space.candidates.join(', ') }));
  else if (!space.direct && !space.through.length && space.seen) notes.push(t('people.space.seen'));
  if (space.exception) notes.push(t('people.space.exception'));
  if (space.folders.length) notes.push(t('people.space.folders', { n: space.folders.length }));
  return notes;
}

// Les lignes de dossier de l'espace qui visent la personne (par son adresse ou par un groupe) : sous la ligne de l'espace.
function folderRows(ctx, space) {
  const { t } = ctx;
  return space.folders.map(line => {
    const direct = line.whoL === ctx.view.person;
    const node = row('folder', `people-folder-${line.id}`, `${space.name} / ${line.path}`, [[t(`share.right.${line.right}`),
      direct ? t('people.space.direct') : t('people.space.group', { group: line.who.slice(1) })].join(' · ')],
    ...(direct ? lineButtons(ctx, line, `${space.name} / ${line.path}`, `people-folder-${line.id}`) : []));
    node.className += ' pp-sub';
    return node;
  });
}

function spacesSection(ctx, view) {
  const { t } = ctx;
  const rows = view.spaces.flatMap(space => [row('folder', `people-space-${space.key}`, space.name, [spaceNotes(t, space).join(' · ')],
    ...spaceButtons(ctx, space)),
    ...(space.through.length && ctx.howOpen.has(space.key) ? [howPanel(ctx, space, view)] : []), ...folderRows(ctx, space)]);
  return rows.length ? [...title(t, 'spaces', view.spaces.length), list(rows)] : [];
}

// Un partage reçu : ce qu'il ouvre, le droit, de qui, jusqu'à quand.
function receivedRow(ctx, item) {
  const { t, locale } = ctx;
  const name = item.kind === 'root' ? t('people.received.root') : item.name;
  const notes = [[t(`share.right.${item.right}`), item.by ? t('people.received.by', { by: item.by }) : '',
    item.end ? t('people.received.until', { date: dateText(item.end, locale) }) : '',
    item.kind === 'moi' ? t('people.received.moi', { owner: item.owner }) : ''].filter(Boolean).join(' · ')];
  return row(item.kind === 'moi' ? 'folder' : (item.kind === 'root' ? 'globe' : 'doc'), `people-received-${item.id}`, name, notes,
    ...lineButtons(ctx, item.line, name, `people-received-${item.id}`));
}

function receivedSection(ctx, view) {
  const { t, state } = ctx;
  if (limitedTo(state)) return [...title(t, 'received'), none(t, 'people.received.hidden')];
  return view.received.length ? [...title(t, 'received', view.received.length), list(view.received.map(item => receivedRow(ctx, item)))] : [];
}

// Ce que la personne a créé : un résumé (les fichiers, où ils sont rangés, combien sont donnés, combien de dossiers de « Moi » sont partagés).
function createdSection(ctx, view) {
  const { t, state } = ctx;
  const made = view.created;
  if (!made.count && !made.sharedFolders) return [];
  const named = Object.entries(made.inSpaces).map(([key, n]) => t('people.created.space',
    { n, name: (state.spaceRows.find(item => String(item.Key) === key) || {}).Name || key }));
  const notes = [[made.inMoi ? t('people.created.moi', { n: made.inMoi, m: made.folders }) : '', ...named,
    made.shared ? t('people.created.shared', { n: made.shared }) : '',
    made.sharedFolders ? t('people.created.folders', { n: made.sharedFolders }) : ''].filter(Boolean).join(' · ')];
  return [...title(t, 'created'), list([row('doc', 'people-created', t('people.created.main', { n: made.count }), notes)])];
}

// Ce que la personne a donné : le nombre de lignes, à combien de personnes et de groupes, celles écrites en propriétaire ; les lignes se déplient.
function givenSection(ctx, view) {
  const { t, state } = ctx;
  if (limitedTo(state)) return [...title(t, 'given'), none(t, 'people.given.hidden')];
  if (!view.given.length) return [];
  const people = new Set(view.given.filter(line => !line.whoL.startsWith('#') && !line.whoL.startsWith('@')).map(line => line.whoL)).size;
  const groups = new Set(view.given.filter(line => line.whoL.startsWith('#')).map(line => line.whoL)).size;
  const owned = view.given.filter(line => line.authorOwner).length;
  const show = h('button', { type: 'button', class: 'btn sm', 'aria-expanded': String(ctx.givenOpen), dataset: { fk: 'people-given-toggle' } },
    t(ctx.givenOpen ? 'people.given.hide' : 'people.given.show'));
  show.addEventListener('click', () => ctx.toggleGiven());
  const main = row('user', 'people-given', t('people.given.main', { n: view.given.length }), [t('people.given.who', { p: people, g: groups }),
    owned ? t('people.given.owner', { n: owned }) : null], show);
  const lines = ctx.givenOpen ? list(view.given.map(line => row('doc', `people-given-${line.id}`, line.label === '*' ? t('people.received.root') : line.label,
    [`${line.who} · ${t(`share.right.${line.right}`)}`]))) : null;
  return [...title(t, 'given'), list([main]), lines];
}

// Les sections vides tiennent en une ligne (23/12, planche PA-3) : « Ailleurs : aucun espace, rien de partagé… ». Seulement ce que la personne qui ouvre
// l'écran a le droit de lire : ce qu'elle ne lit pas garde sa section et sa phrase.
function elsewhere(ctx, view) {
  const { t, state } = ctx;
  const full = !limitedTo(state);
  const empty = [['groups', view.membersKnown && !view.groups.length], ['spaces', !view.spaces.length], ['received', full && !view.received.length],
    ['created', !view.created.count && !view.created.sharedFolders], ['given', full && !view.given.length]].filter(item => item[1]);
  if (!empty.length) return null;
  const all = empty.length === (full && view.membersKnown ? 5 : 2 + (view.membersKnown ? 1 : 0) + (full ? 2 : 0));
  return h('p', { class: 'fine', dataset: { fk: 'people-elsewhere' } }, t(all ? 'people.nowhere' : 'people.elsewhere',
    { list: empty.map(([key]) => t(`people.${key}.none`)).join(', ') }));
}

// Ce que GFS ne voit pas et ne change pas : toujours là, jamais promis.
function limitsSection(ctx, view) {
  const { t, state } = ctx;
  const scoped = state.owner !== true;
  const tables = view.handRules.map(name => (name === '*' ? '*' : `« ${name} »`)).join(', ');
  const lines = scoped ? [t(state.admin.kind === 'document' ? 'people.limits.document' : 'people.limits.spaces'), t('people.limits.grist')] :
    [t('people.limits.grist'), view.handRules.length ? t('people.limits.rules', { tables }) : t('people.limits.rules.none'), t('people.limits.other')];
  return [h('div', { class: 'sec' }, t('people.limits')), h('p', { class: 'fine' }, t('people.limits.sub')), h('div', { class: 'pp-limits' },
    ...lines.map(text => h('p', { class: 'fine' }, text)))];
}

// Le contenu de l'onglet : la personne, ce qu'on peut faire pour tout reprendre d'un coup, puis ses accès (le partage est activé, sinon la fenêtre montre
// js/sharing/manage-inactive.js).
export function peopleTab(ctx) {
  const { t } = ctx;
  const top = scopeLead(ctx);
  if (!ctx.person) {
    const choose = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'people-choose' } }, icon('user'), t('people.choose'));
    choose.addEventListener('click', () => void ctx.choosePerson());
    return h('div', { class: 'pp' }, top, h('p', { class: 'fine' }, t('people.lead')), h('p', { class: 'sg-actions' }, choose));
  }
  const { view } = ctx;
  if (!view) return h('div', { class: 'pp' }, top, head(ctx),
    h('p', { class: 'rt-none', 'aria-live': 'polite' }, t(ctx.unreadable ? 'people.unreadable' : 'people.reading', { address: ctx.person })));
  return h('div', { class: 'pp' }, top, head(ctx), transferRow(ctx, view), ...groupsSection(ctx, view), ...spacesSection(ctx, view),
    ...receivedSection(ctx, view), ...createdSection(ctx, view), ...givenSection(ctx, view), elsewhere(ctx, view),
    h('p', { class: 'fine' }, t('people.transfer.note')), ...limitsSection(ctx, view));
}
