// La fenêtre « Gérer les partages » (contrats 11.7, point 13, i ; maquettes du 06/11) : trois onglets — Options (la structure du document), Groupes (créer,
// lire d'une table, supprimer) et Catégories (un droit sur tous les fichiers). Un geste de propriétaire ; les autres lisent à qui le demander. Elle ne parle
// pas à Grist : `load()` rend l'état, les `on…` écrivent (js/sharing/manage-control.js). Sur la base commune des fenêtres
// (js/ui/modal.js) : titre, onglets et bouton restent en place, seul le contenu défile. Un geste impossible est grisé avec sa raison, jamais masqué (charte).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { leaveGuard } from '../ui/leave-guard.js';
import { openMenu } from '../ui/menu.js';
import { CATEGORIES } from './sharing-model.js';
import { addressField } from './address-field.js';
import { posteField } from './poste-field.js';
import { closeSuggest } from '../ui/suggest-list.js';
import { otherManageTab } from './manage-other-tab.js';
import { formerSection } from './manage-former.js';
import { authorlessSection } from './manage-authorless.js';
import { optionGestures } from './manage-gestures.js';
import { groupGestures } from './manage-groups.js';
import { peopleTab } from './people-window.js';
import { peopleGestures } from './people-gestures.js';
import { replaceKeepingFocus, tabList } from '../ui/tabs.js';

const TABS = Object.freeze(['options', 'groups', 'spaces', 'cats', 'people', 'other']);
const CATS = Object.freeze([{ who: CATEGORIES.editeurs, key: 'editeurs', glyph: 'edit' }, { who: CATEGORIES.tous, key: 'tous', glyph: 'globe' }]);
const RIGHTS = Object.freeze(['lecture', 'ecriture']);

const lead = (t, key) => h('p', { class: 'rt-lead' }, icon('lock'), h('span', null, t(key)));

// Le partage n'est pas activé : jamais une impasse (demande du 30/11). La phrase, et le geste ici même : le même que « Activer le partage… » de la fenêtre
// « Partager » (il vaut pour tout le document ; la question dit ce que GFS écrit, puis la page se recharge et cette fenêtre se rouvre sur le même onglet).
function inactiveTab(ctx) {
  const { t } = ctx;
  const activate = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'manage-activate' } }, t('share.inactive.activate'));
  activate.addEventListener('click', () => void ctx.activate());
  return h('div', null, lead(t, 'manage.inactive'), h('p', { class: 'sg-actions' }, activate));
}

// Les protections de l'audit du 25/11 (js/sharing/hardening.js) : le bouton « Renforcer le partage… » (grisé, jamais masqué, quand tout est posé) et ce qu'il
// écrit.
function hardenSection(ctx) {
  const { t, state } = ctx;
  const harden = state.harden;
  const open = Boolean(harden && harden.kind);
  const button = h('button', { type: 'button', class: 'btn', 'aria-disabled': open ? null : 'true', dataset: { fk: 'manage-harden' } },
    t('manage.options.harden.button'));
  button.addEventListener('click', () => (open ? void ctx.harden() : ctx.say(t(harden ? harden.why : 'rights.act.why.unreadable'))));
  return [h('div', { class: 'sec' }, t('manage.options.harden')), h('p', { class: 'fine' }, t('manage.options.harden.text')),
    h('p', { class: 'sg-actions' }, button),
    ...(open ? harden.items.map(kind => h('p', { class: 'fine' }, t(`rights.ask.sharing.harden.${kind}`))) :
      [h('p', { class: 'fine' }, t('manage.options.harden.done'))])];
}

function optionsTab(ctx) {
  const { t, state } = ctx;
  const structure = state.structure;
  const button = h('button', { type: 'button', class: 'btn', 'aria-disabled': structure && structure.kind ? null : 'true',
    dataset: { fk: 'manage-structure' } }, structure ? t(structure.label) : t('rights.act.close'));
  button.addEventListener('click', () => (structure && structure.kind ? void ctx.structure() :
    ctx.say(t(structure ? structure.why : 'rights.act.why.unreadable'))));
  return h('div', null,
    h('div', { class: 'sec' }, t('manage.options.structure')),
    h('p', { class: 'fine' }, t('manage.options.structure.text')),
    h('p', { class: 'sg-actions' }, button),
    structure && structure.kind ? h('p', { class: 'fine' }, t(structure.hint)) : null,
    ...hardenSection(ctx),
    ...authorlessSection(ctx),
    ...formerSection(ctx),
    h('div', { class: 'sec' }, t('manage.options.links')),
    h('p', { class: 'fine' }, t('manage.options.links.text')));
}

// Les personnes d'un groupe de l'organigramme, en pastilles (les premières ; « +n » pour le reste).
const MEMBERS_SHOWN = 9;
function memberChips(t, group) {
  const shown = group.members.slice(0, MEMBERS_SHOWN);
  return h('span', { class: 'sg-members' }, ...(group.members.length ? shown.map(address => h('span', { class: 'an-pill' }, address)) :
    [h('small', null, t('manage.groups.org.none'))]), group.members.length > shown.length ?
      h('span', { class: 'an-pill' }, `+${group.members.length - shown.length}`) : null);
}

// Ce que dit la ligne d'un groupe que l'annuaire détermine : le nombre de personnes, son origine (le niveau de l'organigramme, ou le poste), et ce qui manque.
function derivedNotes(t, group) {
  const count = t('manage.groups.count', { n: group.count });
  if (group.poste) {
    const follow = (group.poste.follow || []).length > 0;
    const key = !follow ? 'manage.groups.poste' : group.poste.ids.length ? 'manage.groups.poste.follow' : 'manage.groups.follow';
    return [count, t(key, { table: group.poste.table }), group.count === 0 && !follow ? t('manage.groups.poste.empty') : null].filter(Boolean);
  }
  return [count, t('manage.groups.org', { table: group.org.table }), group.org.scope === 'only' ? t('manage.groups.org.only') : null,
    group.count === 0 ? t('manage.groups.org.empty') : null].filter(Boolean);
}

// Un groupe que l'annuaire détermine (organigramme, 03/12 ; poste, 22/12) : il se lit dans l'annuaire, il ne se saisit pas ici. Son origine, ses personnes (le
// bouton « Voir »), l'annuaire sur ce niveau (un groupe d'organigramme seulement), la suppression.
function orgRow(ctx, group) {
  const { t } = ctx;
  const open = ctx.members.has(group.name);
  const show = h('button', { type: 'button', class: 'btn xs', 'aria-expanded': String(open), dataset: { fk: `manage-members-${group.name}` } },
    t(open ? 'manage.groups.org.hide' : 'manage.groups.org.show'));
  show.addEventListener('click', () => ctx.toggleMembers(group));
  const where = group.org ? h('button', { type: 'button', class: 'btn xs', title: t('manage.groups.org.open.tip'),
    dataset: { fk: `manage-where-${group.name}` } },
    icon('annuaire'), t('manage.groups.org.open')) : null;
  if (where) where.addEventListener('click', () => ctx.openDirectory(group));
  // Un groupe de postes se modifie dans le formulaire (ses adresses, ses postes) ; un groupe de l'organigramme, dans l'annuaire.
  const edit = group.poste ? h('button', { type: 'button', class: 'btn xs', dataset: { fk: `manage-edit-${group.name}` } }, t('manage.groups.edit')) : null;
  if (edit) edit.addEventListener('click', () => ctx.edit(group));
  const remove = h('button', { type: 'button', class: 'btn xs', dataset: { fk: `manage-remove-${group.name}` } }, t('manage.groups.remove'));
  remove.addEventListener('click', () => void ctx.removeGroup(group));
  return h('li', { class: 'rr', dataset: { group: group.name, origin: group.org ? 'org' : 'poste' } }, icon('users', 'big'),
    h('span', { class: 'nm' }, h('b', null, group.name), h('small', null, derivedNotes(t, group).join(' · ')), open ? memberChips(t, group) : null), show,
      where, edit, remove);
}

function groupRow(ctx, group) {
  const { t } = ctx;
  if (group.org || group.poste) return orgRow(ctx, group);
  const notes = [t('manage.groups.count', { n: group.count }), group.source ? t('manage.groups.source', { table: group.source }) : null].filter(Boolean);
  const edit = group.source ? null : h('button', { type: 'button', class: 'btn xs', dataset: { fk: `manage-edit-${group.name}` } }, t('manage.groups.edit'));
  if (edit) edit.addEventListener('click', () => ctx.edit(group));
  const remove = h('button', { type: 'button', class: 'btn xs', dataset: { fk: `manage-remove-${group.name}` } }, t('manage.groups.remove'));
  remove.addEventListener('click', () => void ctx.removeGroup(group));
  return h('li', { class: 'rr', dataset: { group: group.name } }, icon('users', 'big'),
    h('span', { class: 'nm' }, h('b', null, group.name), h('small', null, notes.join(' · '))), edit, remove);
}

// Le formulaire d'un groupe tapé dans GFS : son nom (fixe à la modification) et ses personnes, une à la fois en pastilles (js/sharing/address-field.js ; la
// zone « plusieurs adresses à la fois » est une option). `draft` : le groupe qu'on crée depuis un espace, { space, name } (le nom est déjà tapé ; le groupe
// entre dans l'espace en lecture seule, dans la même écriture).
function groupForm(ctx, group, draft = null) {
  const { t } = ctx;
  const name = h('input', { type: 'text', autocomplete: 'off', 'aria-label': t('manage.groups.name'), placeholder: t('manage.groups.name'),
    disabled: group ? true : null, dataset: { fk: 'manage-group-name' } });
  name.value = group ? group.name : (draft ? draft.name : '');
  // Les postes se choisissent à côté des adresses (23/12) : le groupe prend les deux, deux champs l'un sous l'autre (le second se voit sans défiler à
  // 700 × 400) ; le formulaire d'un groupe qu'on crée depuis un espace reste aux adresses.
  const postes = draft ? null : ctx.newPosteField(group);
  const people = addressField({ t, value: group ? group.here : '', below: postes && postes.node, suggest: ctx.addressSuggest() });
  name.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); people.focus(); } });
  const yes = h('button', { type: 'button', class: 'btn sm primary', dataset: { fk: 'manage-group-save' } },
    group ? t('manage.groups.save') : t('manage.groups.create'));
  const no = h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'manage-group-cancel' } }, t('share.cancel'));
  // Ce qui est saisi dans le formulaire ne se perd pas sans le dire (js/ui/leave-guard.js) : un groupe qu'on crée a de la saisie dès qu'il a un nom ou une
  // adresse (le nom tiré de la liste d'un espace n'existe nulle part ailleurs), un groupe qu'on modifie quand ses personnes ont changé.
  const edited = () => people.changed() || Boolean(postes && postes.changed());
  ctx.form = { dirty: () => (group ? edited() : Boolean(name.value.trim()) || edited()) };
  no.addEventListener('click', () => ctx.guard.request(() => (draft ? ctx.leaveDraft() : ctx.edit(null))));
  yes.addEventListener('click', () => {
    const text = people.take();
    const values = { name: name.value, people: text, postes: postes ? postes.ids() : [], follow: postes ? postes.follow() : [],
      postesChanged: Boolean(postes && postes.changed()) };
    if (text !== null) void (draft ? ctx.saveSpaceGroup(draft, values) : ctx.saveGroup(group, values));
  });
  return h('div', { class: 'sg-new' }, h('div', { class: 'field' }, icon('users'), name), people.node,
    h('p', { class: 'sg-actions mg-form' }, ...suggestButtons(ctx, people, postes), no, yes));
}

// Les adresses à proposer en tapant (choix du 13/11) : une liste des adresses connues, et le choix d'une colonne d'adresses d'une table (grisé sans table qui
// en ait). Les deux boutons partagent la ligne de « Annuler » et « Créer le groupe » (le formulaire ne grandit pas à 700 × 400) ; la colonne choisie se dit
// pied de la fenêtre, qui ne défile pas.
function suggestButtons(ctx, people, postes) {
  const { t, state } = ctx;
  const known = h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'manage-group-suggest' } }, icon('plus'), t('manage.suggest.button'));
  known.addEventListener('click', async () => {
    const address = await ctx.suggest(people.text());
    if (address) people.add(address);
    people.focus();
  });
  const hasTable = Boolean(state.mail && state.mail.length);
  const column = h('button', { type: 'button', class: `btn sm${postes ? '' : ' mg-more'}`, 'aria-disabled': hasTable ? null : 'true',
    dataset: { fk: 'manage-group-column' } },
    icon('table'), t('manage.suggest.column'));
  column.addEventListener('click', async () => {
    if (!hasTable) return void ctx.say(t('manage.suggest.noTable'));
    const answer = await ctx.chooseColumn();
    if (!answer) return;
    if (answer.ok) ctx.loadAddresses(true);
    ctx.say(answer.ok ? answer.label : answer.message || '');
  });
  // Le troisième : choisir des postes et des personnes par l'organigramme (23/12) ; il n'y est que là où le champ « postes » est (jamais masqué : sans
  // annuaire lisible, un clic dit pourquoi).
  const org = postes ? h('button', { type: 'button', class: 'btn sm mg-more', title: t('orgpick.button.tip'), dataset: { fk: 'manage-group-org-pick' } },
    icon('org'), t('orgpick.button')) : null;
  if (org) org.addEventListener('click', () => void ctx.orgPick(people, postes));
  // la liste propre des personnes du groupe, et les postes qui ne tiennent pas dans le champ (le choix à cases ouvert sur « Cochés »)
  if (postes) postes.on({ people: () => void ctx.listPeople(people, postes), more: () => void ctx.orgPick(people, postes, { only: true }) });
  return [known, column, org].filter(Boolean);
}

function groupsTab(ctx) {
  const { t, state } = ctx;
  if (!state.active) return inactiveTab(ctx);
  if (ctx.editing !== null) return h('div', null, h('div', { class: 'sec' }, t(ctx.editing ? 'manage.groups.editing' : 'manage.groups.new')),
    groupForm(ctx, ctx.editing || null));
  const create = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'manage-group-new' } }, icon('plus'), t('manage.groups.new'));
  create.addEventListener('click', () => ctx.edit(false));
  const read = h('button', { type: 'button', class: 'btn', 'aria-disabled': state.tables.length ? null : 'true', dataset: { fk: 'manage-group-read' } },
    icon('table'), t('manage.read.button'));
  read.addEventListener('click', () => (state.tables.length ? void ctx.readTable() : ctx.say(t('manage.read.noTable'))));
  const fromOrg = h('button', { type: 'button', class: 'btn', title: t('manage.groups.fromOrg.tip'), dataset: { fk: 'manage-group-org' } }, icon('annuaire'),
    t('manage.groups.fromOrg'));
  fromOrg.addEventListener('click', () => void ctx.orgGroup());
  return h('div', null, h('p', { class: 'fine' }, t('manage.groups.lead')), h('p', { class: 'sg-actions' }, create, fromOrg, read),
    h('div', { class: 'sec' }, t('manage.groups.title')),
    state.groups.length ? h('ul', { class: 'rt-list sg-list' }, ...state.groups.map(group => groupRow(ctx, group))) :
      h('p', { class: 'rt-none' }, t('manage.groups.none')));
}

function spaceRow(ctx, space) {
  const { t } = ctx;
  const notes = [t('manage.groups.count', { n: space.people }), space.groups.length ? t('manage.spaces.groups', { n: space.groups.length }) :
    t('manage.spaces.noGroup')];
  const open = h('button', { type: 'button', class: 'btn xs', dataset: { fk: `manage-space-${space.key}` } }, t('manage.spaces.open'));
  open.addEventListener('click', () => ctx.openSpace(space));
  return h('li', { class: 'rr', dataset: { space: space.key } }, icon('folder', 'big'),
    h('span', { class: 'nm' }, h('b', null, space.name), h('small', null, notes.join(' · '))), open);
}

// Un groupe de l'espace : son rôle (un menu : lecture, écriture, retirer).
function spaceGroupRow(ctx, space, item) {
  const { t } = ctx;
  const level = h('button', { type: 'button', class: 'lvl', 'aria-haspopup': 'menu', dataset: { fk: `manage-space-group-${item.group}` } },
    t(`share.right.${item.right}`), icon('chev-down'));
  level.addEventListener('click', () => openMenu(level, [
    ...RIGHTS.map(right => ({ label: t(`share.right.${right}`), icon: right === 'lecture' ? 'read' : 'edit', hint: t(`share.right.${right}.hint`),
      check: right === item.right, run: () => void ctx.spaceGroup(space, item.group, right) })),
    '-', { label: t('share.remove'), icon: 'x', run: () => void ctx.spaceGroup(space, item.group, null) },
  ], { host: ctx.container, align: 'right', label: item.group }));
  return h('li', { class: 'rr', dataset: { spaceGroup: item.group } }, icon('users', 'big'), h('span', { class: 'nm' }, h('b', null, item.group)), level);
}

function spaceDetail(ctx, space) {
  const { t } = ctx;
  const back = h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'manage-space-back' } }, icon('chev-left'), t('work.back'));
  back.addEventListener('click', () => ctx.openSpace(null));
  const add = h('button', { type: 'button', class: 'btn', dataset: { fk: 'manage-space-add-group' } }, icon('plus'), t('manage.spaces.addGroup'));
  add.addEventListener('click', () => void ctx.addGroupTo(space));
  const remove = h('button', { type: 'button', class: 'btn', dataset: { fk: 'manage-space-remove' } }, t('manage.spaces.remove'));
  remove.addEventListener('click', () => void ctx.removeSpace(space));
  return h('div', null, h('p', { class: 'sg-actions mg-back' }, back), h('div', { class: 'sec' }, space.name),
    h('p', { class: 'fine' }, t('manage.spaces.detail')),
    h('p', { class: 'sg-actions' }, remove, add),
    space.groups.length ? h('ul', { class: 'rt-list sg-list' }, ...space.groups.map(item => spaceGroupRow(ctx, space, item))) :
      h('p', { class: 'rt-none' }, t('manage.spaces.noGroup')),
    h('p', { class: 'fine' }, t('manage.spaces.rights')));
}

function spacesTab(ctx) {
  const { t, state } = ctx;
  if (!state.active) return inactiveTab(ctx);
  const open = ctx.space && state.spaces.find(item => item.key === ctx.space);
  if (open && ctx.draft && ctx.draft.space === open.key) return h('div', null, h('div', { class: 'sec' }, t('manage.spaces.newGroup', { name: open.name })),
    groupForm(ctx, null, ctx.draft));
  if (open) return spaceDetail(ctx, open);
  const create = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'manage-space-new' } }, icon('plus'), t('manage.spaces.new'));
  create.addEventListener('click', () => void ctx.addSpace());
  return h('div', null, h('p', { class: 'fine' }, t('manage.spaces.lead')), h('p', { class: 'sg-actions' }, create),
    h('div', { class: 'sec' }, t('manage.spaces.title')),
    state.spaces.length ? h('ul', { class: 'rt-list sg-list' }, ...state.spaces.map(space => spaceRow(ctx, space))) :
      h('p', { class: 'rt-none' }, t('manage.spaces.none')));
}

function categoryRow(ctx, cat) {
  const { t, state } = ctx;
  const current = state.root[cat.who] ? state.root[cat.who].right : null;
  const label = current ? t(`share.right.${current}`) : t('manage.cats.none');
  const level = h('button', { type: 'button', class: 'lvl', 'aria-haspopup': 'menu', dataset: { fk: `manage-cat-${cat.key}` } }, label, icon('chev-down'));
  level.addEventListener('click', () => openMenu(level, [
    { label: t('manage.cats.none'), icon: 'lock', check: !current, run: () => void ctx.root(cat.who, null) },
    ...RIGHTS.map(right => ({ label: t(`share.right.${right}`), icon: right === 'lecture' ? 'read' : 'edit', hint: t(`share.right.${right}.hint`),
      check: right === current, run: () => void ctx.root(cat.who, right) })),
  ], { host: ctx.container, align: 'right', label: t(`share.cat.${cat.key}`) }));
  return h('li', { class: 'rr', dataset: { cat: cat.key } }, icon(cat.glyph, 'big'),
    h('span', { class: 'nm' }, h('b', null, t(`share.cat.${cat.key}`)), h('small', null, t(`share.cat.${cat.key}.hint`))), level);
}

function catsTab(ctx) {
  const { t, state } = ctx;
  if (!state.active) return inactiveTab(ctx);
  return h('div', null, h('p', { class: 'fine' }, t('manage.cats.lead')), h('ul', { class: 'rt-list sg-list' }, ...CATS.map(cat => categoryRow(ctx, cat))),
    h('p', { class: 'fine' }, t('manage.cats.hint')));
}

// Le contenu d'après l'état : { owner, active, groups, rows, root, structure, tables, admin }. Un non-propriétaire lit seulement à qui s'adresser, sauf s'il
// administre le document ou un espace : l'onglet « Personnes » est alors le sien, sans les autres (js/sharing/people-window.js).
export function manageBody(ctx) {
  const { t, state } = ctx;
  if (state.owner === false && state.admin) return h('div', { class: 'rt-content' },
    h('div', { class: 'mg-panel', role: 'region', 'aria-label': t('manage.tab.people') },
    peopleTab(ctx, inactiveTab)));
  if (state.owner !== true) return lead(t, state.owner === false ? 'manage.other' : 'manage.unknown');
  const tabs = tabList({ keys: TABS, selected: ctx.tab, label: t('manage.title'), prefix: 'manage', text: key => t(`manage.tab.${key}`),
    onSelect: key => ctx.go(key) });
  const panel = { options: optionsTab, groups: groupsTab, spaces: spacesTab, cats: catsTab, people: context => peopleTab(context, inactiveTab),
    other: otherManageTab }[
    ctx.tab](ctx);
  return h('div', { class: 'rt-content' }, tabs, h('div', { class: 'mg-panel', role: 'tabpanel', 'aria-labelledby': `manage-tab-${ctx.tab}` }, panel));
}

// opts : { container, t, inertTargets, startTab ('options' par défaut), onActivate(onglet) → la phrase de ce qui empêche d'activer le partage, ou null, load()
//   → état, onAddGroup(state, { name, people }), onUpdateGroup(id, people), onRemoveGroup(id), onReadTable(state),
//   onOrgGroup() → vrai quand un groupe de l'organigramme est écrit (l'annuaire, puis le niveau : js/annuaire/annuaire-groups-control.js), onPosteSource() →
//   les postes
//   du champ « postes » du formulaire (null : pas de champ), onSavePoste({ source, group, name, people, ids, follow }) → { ok } ou null (renoncé : le
//   formulaire
//   reste), onClearPostes(state,
//   group, people) (le groupe ne suit plus de poste), onSuggestions(state) → les adresses de l'autocomplétion,
//   onOpenDirectory(groupe)
//   (l'annuaire sur le niveau du groupe), onSuggest(state, typed) → l'adresse choisie (ou null), onColumn(state) → { ok, label?, message? } (la colonne
//   d'adresses des suggestions), onRoot(state,
//   who, right), onStructure(), onConfirmRemove(name),
//   onAddSpace(state), onRemoveSpace(state, space), onSpaceGroup(state, space, group, right), onPickGroup(state, space) (un nom de groupe, { create: nom } ou
//   null),
//   onNewSpaceGroup(state, space, { name, people }) (créer le groupe, avec ses personnes, et l'ajouter à l'espace), onLinks() → les documents reliés
//   (js/sharing/share-links.js), onChoosePerson(state) → l'adresse choisie ou null, onReadPerson(state, adresse) → ses accès (js/sharing/people-control.js),
//   onPeopleAct(state, accès, geste) → { ok, message? } ou null (retirer, remplacer, exception : js/sharing/people-actions.js), onTransfer(state, accès, mode)
//   →
//   { ok, message? } ou null (« Tout transférer à… » ou « Retirer tous ses accès… » : l'aperçu, l'écriture, js/sharing/transfer-control.js), onReprises() →
//   idem (« Dernières reprises »),
//   onNewLink() (relier un document, sans fichier ; rend quand sa fenêtre est fermée), onStopLink(link) → { ok, message? }
//   (confirmé par
//   l'appelant), onFormerOwner(state) → { ok, message? } ou null (retirer les partages d'un ancien propriétaire : js/sharing/manage-control.js) }.
export function openManage(opts) {
  const { container, t } = opts;
  const body = h('div', { class: 'ask-body rt-body sh-body' }, h('p', { class: 'rt-none', 'aria-live': 'polite' }, t('share.loading')));
  const status = h('p', { class: 'mod-note', 'aria-live': 'polite' }, t('share.foot'));
  const close = h('button', { type: 'button', class: 'btn', dataset: { fk: 'manage-close' } }, t('share.done'));
  const dialog = h('section', { class: 'mod pt sh mg', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'manage-title' },
    h('header', { class: 'mod-head' }, h('h2', { id: 'manage-title' }, t('manage.title')), h('p', { class: 'mod-count' }, t('manage.sub'))), body,
      h('footer', { class: 'mod-foot' }, status, close));
  // Le formulaire d'un groupe (`ctx.form`, posé par `groupForm`) est la seule saisie de la fenêtre : Échap, « Terminé », « Annuler » du formulaire et un autre
  // onglet posent la question tant qu'il a de la saisie.
  const guard = leaveGuard({ container, inertTargets: opts.inertTargets, t, dirty: () => Boolean(ctx.form && ctx.form.dirty()) });
  const { done, result } = openModal({ container, section: dialog, inertTargets: opts.inertTargets, first: close, cancel: null,
    keepOpen: () => closeSuggest() || guard.hold(() => done(null)) });
  close.addEventListener('click', () => guard.request(() => done(null)));
  const ctx = { t, container, state: null, tab: TABS.includes(opts.startTab) ? opts.startTab : 'options', editing: null, space: null, draft: null, links: null,
    members: new Set(), form: null, guard, say: text => { status.textContent = text; },
    locale: opts.locale ? opts.locale() : 'fr', person: null, view: null, unreadable: false, givenOpen: false, howOpen: new Set() };
  const draw = () => { if (dialog.isConnected && ctx.state) { ctx.form = null; replaceKeepingFocus(body, manageBody(ctx)); } };
  const reload = async () => {
    try { ctx.state = await opts.load(); draw(); } catch (error) {
      if (dialog.isConnected) body.replaceChildren(h('p', { class: 'rt-none' }, t('manage.unreadable'))); }
  };
  const write = async job => {
    const answer = await job();
    ctx.say(answer && !answer.ok ? t('share.failed', { message: answer.message || '' }) : t('share.foot'));
    if (!answer || answer.ok) { ctx.editing = null; ctx.draft = null; await reload(); }
    return answer;
  };
  ctx.readLinks = async () => {
    ctx.links = null;
    draw();
    try { ctx.links = opts.onLinks ? await opts.onLinks() : []; } catch (error) { ctx.links = false; }
    draw();
  };
  // Dit dans le pied le résultat d'une écriture ; rend vrai quand elle a réussi.
  const report = answer => { ctx.say(answer.ok ? t('share.foot') : t('share.failed', { message: answer.message || '' })); return answer.ok; };
  ctx.stopLink = async link => { const answer = await opts.onStopLink(link); if (answer && report(answer)) await ctx.readLinks(); };
  ctx.newLink = async () => { if (opts.onNewLink) await opts.onNewLink(); await ctx.readLinks(); };
  ctx.go = key => guard.request(() => {
    ctx.tab = key; ctx.editing = null; ctx.space = null; ctx.draft = null; draw(); if (key === 'other') void ctx.readLinks(); });
  ctx.openSpace = space => { ctx.space = space ? space.key : null; ctx.draft = null; draw(); };
  ctx.addSpace = async () => { const answer = await opts.onAddSpace(ctx.state); if (answer && report(answer)) await reload(); };
  ctx.removeSpace = async space => {
    const answer = await opts.onRemoveSpace(ctx.state, space);
    if (answer && answer.ok) ctx.space = null;
    if (answer && report(answer)) await reload();
  };
  // Les groupes de l'organigramme : les personnes d'un groupe (se montrent et se replient), l'annuaire sur son niveau, un groupe de plus (l'annuaire, puis le
  // niveau).
  ctx.toggleMembers = group => { if (!ctx.members.delete(group.name)) ctx.members.add(group.name); draw(); };
  ctx.openDirectory = group => { if (opts.onOpenDirectory) void opts.onOpenDirectory(group); };
  ctx.orgGroup = async () => { if (opts.onOrgGroup && await opts.onOrgGroup()) await reload(); };
  ctx.removeGroup = async group => { if (await opts.onConfirmRemove(group.name)) await write(() => opts.onRemoveGroup(group.id)); };
  ctx.readTable = async () => { const answer = await opts.onReadTable(ctx.state); if (answer && report(answer)) await reload(); };
  ctx.suggest = typed => opts.onSuggest(ctx.state, typed);
  ctx.chooseColumn = () => opts.onColumn(ctx.state);
  // Activer le partage d'ici : la phrase de ce qui l'en empêche, ou rien (la question a été posée ; si la personne a dit oui, la page se recharge).
  ctx.activate = async () => { const why = await opts.onActivate(ctx.tab); if (why) ctx.say(why); };
  ctx.root = (who, right) => write(() => opts.onRoot(ctx.state, who, right));
  optionGestures(ctx, opts, { reload, report });
  groupGestures(ctx, opts, { body, draw, write, reload });
  peopleGestures(ctx, opts, { draw, reload, report });
  void reload();
  return result;
}
