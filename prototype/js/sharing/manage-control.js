// Ce que le contrôleur fait de « Gérer les partages » (contrats 11.7, point 13, i) : lit les groupes, les partages de tout le document (la racine `*`), la
// structure et les tables lisibles pour un groupe lu d'une table, ouvre la fenêtre (js/sharing/manage-window.js) et écrit. Un geste de propriétaire : les
// autres lisent à qui le demander. Une écriture se fait en UNE `applyUserActions`.

import { rowsOf } from '../rights/rights.js';
import { actionsOf } from '../rights/rights-plan.js';
import { runAction, writeActions } from '../rights/rights-actions.js';
import { ask } from '../ui/ask-window.js';
import { openManage } from './manage-window.js';
import { pickFrom } from '../ui/pick-window.js';
import { CATEGORIES, GROUPS_TABLE, PLACE_TABLE, ROOT, SHARES_TABLE, SPACES_TABLE, groupName, groupRecord, groupsOf, isIdent, planGroupAdd, planGroupPosteUpdate,
  planGroupsRead,
  planSpaceAdd,
  planSpaceGroup, planSpaceRemove, shareRecord, spacesOf } from './sharing-model.js';
import { askName } from '../explorer/filing-window.js';
import { TABLE as FILING_TABLE } from '../files/rangement.js';
import { addressesOfColumn, knownAddresses, suggestionsFor } from './group-suggest.js';
import { ownerAuthors, planFormerOwner } from './former-owner.js';
import { adminScope } from './people-model.js';
import { PeopleControl } from './people-control.js';
import { PeopleActions } from './people-actions.js';
import { TransferControl } from './transfer-control.js';

const GROUP_TYPES = ['Text', 'Choice'];
const EMAIL_TYPES = ['Text', 'Choice', 'Any'];

// Le geste « Renforcer le partage » (js/sharing/hardening.js) : possible quand le plan du partage a des protections à poser (`items` : lesquelles) ; sinon
// grisé, avec sa raison (jamais masqué) : tout est posé, des règles d'un autre auteur sont là, ou les règles ne se lisent pas.
const hardenOf = plans => {
  if (!plans) return { kind: null, why: 'rights.act.why.unreadable' };
  const plan = plans.sharing;
  if (plan.ok && plan.hardening && plan.hardening.length) return { kind: 'sharing', items: plan.hardening };
  return { kind: null, why: !plan.ok && plan.reason === 'foreign' ? 'rights.act.why.sharing.foreign' : 'manage.options.harden.done' };
};

export class ManageControl {
  #o;
  #fixed = null; // ce que la fenêtre ouverte garde d'une première lecture : les tables lisibles et la structure ne changent pas avec un groupe ou un espace
  #dirty = false; // une écriture a réussi depuis l'ouverture : l'explorateur relit ses fichiers à la fermeture (un espace de plus s'y voit)
  #column = null; // la colonne d'adresses choisie pour les suggestions, le temps de la fenêtre : { table, column, addresses }

  // opts : { port, reader, writer, t, locale(), container, inertTargets(), fullAccess(), writeBlock(), otherLinks() → les documents reliés
  //   (js/sharing/share-other.js),
  //   otherStop(lien) → { ok, message? }, otherNew() (relier un document sans fichier), ask?(options) (la question ; par défaut la fenêtre du widget,
  //   js/ui/ask-window.js), askName?(options) (la saisie du nom d'un espace ; par défaut la fenêtre du widget), pick?(options) (la liste avec recherche des
  //   adresses proposées ; par défaut js/ui/pick-window.js), orgGroup?() → vrai quand un groupe de l'organigramme s'est écrit, posteSource?() → les postes du
  //   champ « postes »
  //   du formulaire d'un groupe, savePoste?(charge) → l'écriture d'un groupe qui suit des postes (js/annuaire/annuaire-groups-control.js),
  //   openDirectory?(groupe)
  //   (l'annuaire sur
  //   son niveau : js/annuaire/annuaire-groups-control.js), identity?() (l'adresse de la personne : elle
  //   entre dans l'espace qu'elle crée), refresh?() (relire les fichiers de l'explorateur), openWindow?(options) (la fenêtre ; par défaut
  //   js/sharing/manage-window.js), namePerson?(adresse) → { name, title } d'après l'annuaire, ou null }
  constructor(opts) {
    this.#o = opts;
    // L'onglet « Personnes » (js/sharing/people-control.js) : il lit et écrit par les mêmes gestes que cette fenêtre.
    this.people = new PeopleControl({ ...opts, rows: table => this.#rows(table) });
    this.peopleActions = new PeopleActions({ ...opts, rows: table => this.#rows(table), write: actions => this.#write(actions),
      choose: (state, options) => this.people.choose(state, options) });
    // Lot 3 : « Tout transférer à… », « Retirer tous ses accès… » et les dernières reprises (js/sharing/transfer-control.js), écrits par le même geste que le
    // reste.
    this.transfer = new TransferControl({ ...opts, write: actions => this.#write(actions), people: this.people,
      choose: (state, options) => this.people.choose(state, options) });
  }

  // Pourquoi « Gérer les partages » est grisé (une phrase), ou null.
  whyNot() { return this.#o.fullAccess() ? null : this.#o.t('share.noAccess'); }

  async #rows(table) {
    try { return rowsOf(await this.#o.port.doc.fetchTable(table)); } catch (error) { return null; }
  }

  // Les tables du document que GFS peut lire : leurs colonnes de texte, jamais les tables internes ni celles de GFS. `tables` : celles qui disent qui est dans
  // quel groupe (une colonne d'adresses et une autre de groupes) ; `mail` : celles qui ont une colonne d'adresses, pour les suggestions.
  #readable(raw) {
    const tables = (raw.tables || []).filter(row => isIdent(row.tableId) && !row.tableId.startsWith('_grist_') && !row.tableId.startsWith('GFS_'));
    const all = tables.map(table => {
      const columns = (raw.columns || []).filter(col => col.parentId === table.id && isIdent(col.colId) && !col.colId.startsWith('gristHelper_'));
      return { id: table.tableId, emails: columns.filter(col => EMAIL_TYPES.includes(col.type)).map(col => col.colId),
        groups: columns.filter(col => GROUP_TYPES.includes(col.type)).map(col => col.colId) };
    });
    return { tables: all.filter(table => table.emails.some(email => table.groups.some(group => group !== email))),
      mail: all.filter(table => table.emails.length) };
  }

  // L'état que la fenêtre dessine. Les tables lisibles et la structure (les règles d'accès) ne se lisent qu'une fois par ouverture : écrire un groupe ou un
  // espace ne les change pas (la structure change par `structure()`, qui recharge la page). Les quatre tables du partage se lisent ensemble, une seule fois
  // chacune.
  async load() {
    const owner = await this.#o.reader.owner();
    if (owner !== true) return this.#loadGuest(owner);
    const fixed = this.#fixed || (this.#fixed = this.#readFixed().catch(error => { this.#fixed = null; throw error; }));
    const [shares, groupRows, spaceRows, placeRows, { tables, mail, structure, harden, rules }] = await Promise.all(
      [this.#rows(SHARES_TABLE), this.#rows(GROUPS_TABLE), this.#rows(SPACES_TABLE), this.#rows(PLACE_TABLE), fixed]);
    const rootRows = (shares || []).filter(row => row.Target === ROOT);
    const root = Object.fromEntries(Object.values(CATEGORIES).map(who => {
      const row = rootRows.find(item => String(item.Person) === who); return [who, row ? { id: row.id, right: row.Right } : null]; }));
    return {
      owner, active: shares !== null && groupRows !== null && spaceRows !== null, groups: groupsOf(groupRows || []), rows: groupRows || [], root, tables, mail,
      spaces: spacesOf(spaceRows || [], shares || []), spaceRows: spaceRows || [], shareRows: shares || [], placeRows: placeRows || [],
      structure, harden, rules, blocked: this.#o.writeBlock(),
    };
  }

  // Ce que lit quelqu'un qui n'est pas propriétaire : seulement à qui s'adresser, sauf s'il administre le document ou un espace (une ligne de partage en
  // administration à son adresse) : l'onglet « Personnes » est alors pour lui, avec ce que Grist lui laisse lire (mesuré, labo/run-acces-personne-lecture.mjs).
  async #loadGuest(owner) {
    const base = { owner, active: false, admin: null, groups: [], rows: [], spaces: [], spaceRows: [], shareRows: [], placeRows: [], root: {}, structure: null,
      harden: null, tables: [], mail: [], rules: null };
    if (owner !== false) return base;
    const [shares, groupRows, spaceRows, placeRows] = await Promise.all([SHARES_TABLE, GROUPS_TABLE, SPACES_TABLE,
      PLACE_TABLE].map(table => this.#rows(table)));
    const me = (this.#o.identity ? this.#o.identity() : '') || (this.#o.rangement ? await this.#o.rangement.identify() : '');
    const admin = adminScope(shares || [], me);
    if (!admin) return base;
    return { ...base, active: true, admin, groups: groupsOf(groupRows || []), rows: groupRows || [], spaceRows: spaceRows || [], shareRows: shares || [],
      placeRows: placeRows || [], spaces: spacesOf(spaceRows || [], shares || []), blocked: this.#o.writeBlock() };
  }

  // Les règles d'accès lues une fois (sans les tables de fichiers : « Gérer les partages » n'en a pas besoin) : les tables lisibles pour un groupe, et le geste
  // de structure (fermer ou rouvrir) que les règles permettent.
  async #readFixed() {
    const raw = await this.#o.reader.raw({ files: false });
    const plans = raw ? this.#o.writer.plansFrom(raw) : null;
    return { ...(raw ? this.#readable(raw) : { tables: [], mail: [] }), structure: plans ? actionsOf(plans)[1] : null, harden: hardenOf(plans),
      rules: raw ? { resources: raw.resources, rules: raw.rules } : null };
  }

  async #write(actions) {
    const answer = await writeActions(this.#o, actions);
    if (answer.ok) this.#dirty = true;
    return answer;
  }

  addGroup(state, { name, people }) {
    const plan = planGroupAdd(state.rows, groupRecord({ name, people }));
    return plan.ok ? this.#write(plan.actions) : Promise.resolve({ ok: false, message: this.#o.t(`manage.groups.${plan.reason}`) });
  }

  updateGroup(id, people) { return this.#write([['UpdateRecord', GROUPS_TABLE, id, { People: String(people || '').trim() }]]); }

  // Un groupe qui ne suit plus aucun poste : il redevient un groupe d'adresses (js/sharing/sharing-model.js, `planGroupPosteUpdate`).
  clearPostes(state, group, people) {
    const plan = planGroupPosteUpdate(state.rows, group.id, { people, poste: null }, this.#haveColumns(state));
    return plan.ok ? this.#write(plan.actions) : Promise.resolve({ ok: false, message: this.#o.t(`manage.groups.${plan.reason}`) });
  }

  // Les colonnes que porte la table des groupes d'après les lignes lues (une colonne absente ne s'écrit jamais).
  #haveColumns(state) { return new Set(Object.keys((state.rows || [])[0] || {})); }
  removeGroup(id) { return this.#write([['RemoveRecord', GROUPS_TABLE, id]]); }

  // Un droit sur tous les fichiers pour une catégorie (la racine `*`) ; `right` null : le retirer.
  setRoot(state, who, right) {
    const current = state.root[who];
    if (!right) return current ? this.#write([['RemoveRecord', SHARES_TABLE, current.id]]) : Promise.resolve({ ok: true });
    if (current) return this.#write([['UpdateRecord', SHARES_TABLE, current.id, { Right: right }]]);
    return this.#write([['AddRecord', SHARES_TABLE, null, shareRecord({ target: ROOT, who, right })]]);
  }

  // Les espaces : créer (le nom se demande dans une fenêtre du widget), supprimer (avec la question), donner un rôle à un groupe, choisir le groupe à ajouter.
  async addSpace(state) {
    const { t, container } = this.#o;
    const name = await (this.#o.askName || askName)({ container, inertTargets: this.#o.inertTargets, t, title: t('manage.spaces.new'),
      label: t('manage.spaces.name'), value: '',
      confirmLabel: t('manage.spaces.create'),
      refuse: text => (text ? (state.spaceRows.some(row => String(row.Name || '').trim().toLowerCase() === text.toLowerCase()) ? t('manage.spaces.exists') :
        null) : t('manage.spaces.invalid')), clean: text => text.replace(/\s+/g, ' ').trim() });
    if (!name) return null;
    // Les trois tables se relisent juste avant d'écrire : le nom et la clé se jugent sur les espaces d'à présent, et les lignes de partage ou de placement qui
    // visent déjà la clé (des restes sans espace) partent dans la même écriture, pour qu'un espace neuf ne reprenne aucun droit.
    const fresh = await this.#fresh();
    if (!fresh) return { ok: false, message: t('manage.unreadable') };
    const plan = planSpaceAdd(fresh.spaceRows, name, this.#o.identity ? this.#o.identity() : '', fresh);
    return plan.ok ? this.#write(plan.actions) : { ok: false, message: t(`manage.spaces.${plan.reason}`) };
  }

  // Les espaces, les partages et les placements d'à présent (jamais l'état que la fenêtre a lu à son ouverture : un autre propriétaire, un autre onglet ou un
  // administrateur d'espace a pu écrire depuis) ; null quand l'une des trois ne se lit pas : rien ne s'écrit d'après un état qu'on ne connaît plus.
  async #fresh() {
    const [spaceRows, shareRows, placeRows] = await Promise.all([this.#rows(SPACES_TABLE), this.#rows(SHARES_TABLE), this.#rows(PLACE_TABLE)]);
    return spaceRows && shareRows && placeRows ? { spaceRows, shareRows, placeRows } : null;
  }

  async removeSpace(state, space) {
    const { t, container } = this.#o;
    if (!(await (this.#o.ask || ask)({ container, inertTargets: this.#o.inertTargets, title: t('manage.spaces.remove.title', { name: space.name }),
      message: t('manage.spaces.remove.message'), confirmLabel: t('manage.spaces.remove.confirm'), cancelLabel: t('rights.ask.cancel'),
      safeFirst: true }))) return null;
    // Une lecture fraîche, pas `state` : un partage posé depuis l'ouverture de la fenêtre resterait sans espace, et vaudrait pour un espace recréé sous le même
    // nom.
    const fresh = await this.#fresh();
    if (!fresh) return { ok: false, message: t('manage.unreadable') };
    const plan = planSpaceRemove(space, fresh.shareRows, fresh.placeRows, fresh.spaceRows.filter(row => String(row.Key) === space.key).map(row => row.id));
    if (!plan.ok) return { ok: false, message: t('manage.spaces.invalid') };
    return plan.actions.length ? this.#write(plan.actions) : { ok: true };
  }

  setSpaceGroup(state, space, group, right) {
    const plan = planSpaceGroup(space, state.shareRows, group, right);
    return plan.ok ? (plan.actions.length ? this.#write(plan.actions) : Promise.resolve({ ok: true })) :
      Promise.resolve({ ok: false, message: this.#o.t('manage.spaces.invalid') });
  }

  // Le groupe à ajouter à l'espace : un groupe qui existe, ou « Créer le groupe … » avec le nom tapé dans la recherche (rend alors { create: nom }). La liste
  // n'est jamais une impasse : sans groupe, le dernier choix reste là, grisé avec ce qu'il faut taper.
  pickGroup(state, space) {
    const { t, container } = this.#o;
    const taken = new Set(space.groups.map(item => item.group.toLowerCase()));
    const named = new Set(state.groups.map(group => group.name.toLowerCase()));
    return (this.#o.pick || pickFrom)({ container, inertTargets: this.#o.inertTargets, t, title: t('manage.spaces.pick'),
      text: t('manage.spaces.pickText', { name: space.name }),
      none: t('pick.none'),
      items: state.groups.filter(group => !taken.has(group.name.toLowerCase())).map(group => ({ value: group.name, label: group.name, glyph: 'users' })),
      create: { glyph: 'plus', label: typed => (typed ? t('manage.spaces.pick.create', { name: typed }) : t('manage.spaces.pick.new')),
        hint: () => t('manage.spaces.pick.hint'), blank: t('manage.spaces.pick.blank'), empty: t('manage.spaces.pick.empty'),
        refuse: typed => (!groupName(typed) ? t('manage.groups.invalid') : (named.has(groupName(typed).toLowerCase()) ? t('manage.groups.exists') : null)) } });
  }

  // Un groupe créé depuis l'espace (le formulaire à pastilles rend { name, people }) : la ligne du groupe, avec ses personnes, et son rôle de lecture dans
  // l'espace, en UNE écriture.
  addSpaceGroup(state, space, { name, people = '' }) {
    const created = planGroupAdd(state.rows, groupRecord({ name, people }));
    if (!created.ok) return Promise.resolve({ ok: false, message: this.#o.t(`manage.groups.${created.reason}`) });
    const entered = planSpaceGroup(space, state.shareRows, groupName(name), 'lecture');
    return entered.ok ? this.#write([...created.actions, ...entered.actions]) : Promise.resolve({ ok: false, message: this.#o.t('manage.spaces.invalid') });
  }

  // Activer le partage d'ici (jamais une impasse, demande du 30/11) : le même geste et la même question que dans « Partager… » d'un fichier ; il vaut pour tout
  // le document. Grist recharge alors la page, et la fenêtre se rouvre sur le même onglet (`manage:<onglet>`). Rend la phrase de ce qui l'empêche, ou null.
  async activate(tab) {
    const { t, container, inertTargets } = this.#o;
    const plans = await this.#o.writer.plans();
    const action = actionsOf(plans)[2];
    if (action.kind !== 'sharing') return t(action.why || 'manage.unreadable');
    const question = this.#o.ask || ask;
    await runAction({ kind: 'sharing', plans, t, ask: options => question({ container, inertTargets, ...options }), writer: this.#o.writer,
      resume: `manage:${tab}` });
    return null;
  }

  // Renforcer le partage : poser les protections que l'audit du 25/11 a trouvées manquantes (js/sharing/hardening.js), avec la question qui dit ce qui
  // s'écrit ; la page se recharge, la fenêtre se rouvre (clé `manage`).
  async harden() {
    const { t, container } = this.#o;
    const plans = await this.#o.writer.plans();
    return plans && hardenOf(plans).kind ? runAction({ kind: 'sharing', plans, t,
      ask: options => ask({ container, inertTargets: this.#o.inertTargets, ...options }),
      writer: this.#o.writer, resume: 'manage' }) : false;
  }

  // Les partages d'un ancien propriétaire (défaut 6 de l'audit du 25/11) : la personne se choisit dans la liste de ceux qui ont écrit des lignes en
  // propriétaire (Grist ne dit pas à GFS qui l'est encore), la question dit combien de lignes partent, puis elles se retirent en UNE écriture. Rend { ok,
  // message? } ou null si la personne renonce.
  async formerOwner(state) {
    const { t, container, inertTargets } = this.#o;
    const me = String(this.#o.identity ? this.#o.identity() : '').trim().toLowerCase();
    const address = await (this.#o.pick || pickFrom)({ container, inertTargets, t, title: t('manage.former.pick'), text: t('manage.former.pickText'),
      none: t('pick.none'), items: ownerAuthors(state.shareRows).map(item => ({ value: item.address, label: item.address, glyph: 'user',
        hint: [t('manage.former.count', { n: item.count }), item.address === me ? t('manage.former.me') : null].filter(Boolean).join(' · ') })) });
    if (!address) return null;
    const plan = planFormerOwner(state.shareRows, address);
    if (!plan.ok) return { ok: false, message: t('manage.options.former.none') };
    const text = { name: address, n: plan.count, self: plan.self };
    const mine = address === me;
    if (!(await (this.#o.ask || ask)({ container, inertTargets, title: t('manage.former.ask.title', text),
      message: t(mine ? 'manage.former.ask.me' : 'manage.former.ask.message', text),
      details: mine ? null : { label: t('ask.details'), text: t('manage.former.ask.again') }, confirmLabel: t('manage.former.ask.confirm'),
      cancelLabel: t('rights.ask.cancel'), safeFirst: true }))) return null;
    return this.#write(plan.actions);
  }

  // La structure : fermer ou rouvrir, avec la question qui dit le prix ; la page se recharge, la fenêtre se rouvre (clé `manage`).
  async structure() {
    const { t, container } = this.#o;
    const plans = await this.#o.writer.plans();
    const kind = actionsOf(plans)[1].kind;
    return kind ? runAction({ kind, plans, t, ask: options => ask({ container, inertTargets: this.#o.inertTargets, ...options }),
      writer: this.#o.writer, resume: 'manage' }) : false;
  }

  // Lire les groupes d'une table : la table, la colonne des adresses, la colonne des groupes (trois listes avec recherche), puis les groupes que la table
  // nomme. Rend { ok, message? } ou null si la personne renonce.
  async readTable(state) {
    const { t, container } = this.#o;
    const base = { container, inertTargets: this.#o.inertTargets, t };
    const table = await pickFrom({ ...base, title: t('manage.read.table'), text: t('manage.read.tableText'),
      items: state.tables.map(item => ({ value: item.id, label: item.id, glyph: 'table' })), none: t('pick.none') });
    if (!table) return null;
    const found = state.tables.find(item => item.id === table);
    const email = await pickFrom({ ...base, title: t('manage.read.email', { table }),
      items: found.emails.map(id => ({ value: id, label: id, glyph: 'mail' })) });
    if (!email) return null;
    const group = await pickFrom({ ...base, title: t('manage.read.group', { table }),
      items: found.groups.filter(id => id !== email).map(id => ({ value: id, label: id, glyph: 'users' })), none: t('pick.none') });
    if (!group) return null;
    const rows = await this.#rows(table);
    if (!rows) return { ok: false, message: t('manage.read.unreadable', { table }) };
    const plan = planGroupsRead(state.rows, { table, email, group }, rows.map(row => row[group]));
    if (!plan.ok) return { ok: false, message: t(`manage.read.${plan.reason}`) };
    if (!(await ask({ container, inertTargets: this.#o.inertTargets, title: t('manage.read.ask.title'),
      message: t('manage.read.ask.message', { n: plan.added, table, group, email }), confirmLabel: t('manage.read.ask.confirm'),
      cancelLabel: t('rights.ask.cancel'), safeFirst: true }))) return null;
    return this.#write(plan.actions);
  }

  // Les adresses à proposer pour les membres d'un groupe (choix du 13/11, js/sharing/group-suggest.js) : celles que GFS connaît (le rangement de chacun, que
  // seul un propriétaire lit en entier, se lit à la demande) et celles de la colonne choisie. Rend l'adresse choisie, ou null.
  async suggest(state, typed) {
    const { t, container, inertTargets } = this.#o;
    const known = await this.#known(state);
    const column = this.#column;
    return (this.#o.pick || pickFrom)({ container, inertTargets, t, title: t('manage.suggest.title'),
      text: column ? t('manage.suggest.from', column) : t('manage.suggest.known'),
      items: suggestionsFor({ known, column: column ? column.addresses : [], typed }), none: t('manage.suggest.none') });
  }

  // Les adresses que GFS connaît déjà dans ce document (voir `knownAddresses`).
  async #known(state) {
    const filing = (await this.#rows(FILING_TABLE)) || [];
    return knownAddresses({ me: this.#o.identity ? this.#o.identity() : '', shares: state.shareRows, groups: state.rows, filing });
  }

  // Les adresses de l'autocomplétion du champ des personnes d'un groupe (23/12) : celles que GFS connaît et celles de la colonne choisie.
  async suggestions(state) {
    return [...new Set([...(await this.#known(state)), ...(this.#column ? this.#column.addresses : [])])];
  }

  // La colonne d'adresses des suggestions : la table, puis la colonne (deux listes avec recherche). Rien n'est écrit : le choix vaut le temps de la fenêtre.
  // Rend { ok, label?, message? } ou null si la personne renonce.
  async chooseColumn(state) {
    const { t, container, inertTargets } = this.#o;
    const base = { container, inertTargets, t };
    const pick = this.#o.pick || pickFrom;
    const table = await pick({ ...base, title: t('manage.suggest.table'), text: t('manage.suggest.tableText'),
      items: (state.mail || []).map(item => ({ value: item.id, label: item.id, glyph: 'table' })), none: t('pick.none') });
    if (!table) return null;
    const found = state.mail.find(item => item.id === table);
    const column = await pick({ ...base, title: t('manage.read.email', { table }), items: found.emails.map(id => ({ value: id, label: id, glyph: 'mail' })) });
    if (!column) return null;
    const rows = await this.#rows(table);
    if (!rows) return { ok: false, message: t('manage.read.unreadable', { table }) };
    const addresses = addressesOfColumn(rows.map(row => row[column]));
    if (!addresses.length) return { ok: false, message: t('manage.suggest.empty', { table, column }) };
    this.#column = { table, column, addresses };
    return { ok: true, label: t('manage.suggest.chosen', { table, column, n: addresses.length }) };
  }

  // « Autres documents » : arrêter un lien, ou annuler une invitation qui attend sa réponse, après la question. Rend { ok, message? } ou null si la personne
  // renonce.
  async stopLink(link) {
    const { t, container, inertTargets } = this.#o;
    const kind = link.state === 'pending' ? 'cancel' : 'stop';
    const yes = await (this.#o.ask || ask)({ container, inertTargets, title: t(`manage.other.${kind}.title`, { name: link.doc.name || link.name }),
      message: t(`manage.other.${kind}.message`), confirmLabel: t(`manage.other.${kind}.confirm`), cancelLabel: t('rights.ask.cancel'), safeFirst: true });
    return yes ? this.#o.otherStop(link) : null;
  }

  // Ouvre la fenêtre (sur l'onglet `tab`, « Groupes » par défaut) ; rend la promesse de sa fermeture. À la fermeture, si quelque chose a été écrit,
  // l'explorateur relit ses fichiers (un espace créé s'y voit sans recharger la page : mesuré, labo/run-partager-vitesse.mjs).
  open(tab) {
    const { t, container, inertTargets } = this.#o;
    this.#fixed = null;
    this.#dirty = false;
    this.#column = null;
    const closed = (this.#o.openWindow || openManage)({
      startTab: tab, onActivate: current => this.activate(current),
      onLinks: () => (this.#o.otherLinks ? this.#o.otherLinks() : []), onStopLink: link => this.stopLink(link),
        onNewLink: () => (this.#o.otherNew ? this.#o.otherNew() : null),
      container, t, inertTargets, load: () => this.load(), onAddGroup: (state, group) => this.addGroup(state, group),
        onUpdateGroup: (id, people) => this.updateGroup(id, people), onRemoveGroup: id => this.removeGroup(id),
      onReadTable: state => this.readTable(state), onSuggest: (state, typed) => this.suggest(state, typed), onColumn: state => this.chooseColumn(state),
        onAddSpace: state => this.addSpace(state), onRemoveSpace: (state, space) => this.removeSpace(state, space),
        onSpaceGroup: (state, space, group, right) => this.setSpaceGroup(state, space, group, right),
        onPickGroup: (state, space) => this.pickGroup(state, space), onNewSpaceGroup: (state, space, name) => this.addSpaceGroup(state, space, name),
          onRoot: (state, who, right) => this.setRoot(state, who, right),
        onChoosePerson: state => this.people.choose(state), onReadPerson: (state, person) => this.people.read(state, person),
          onNamePerson: address => (this.#o.namePerson ? this.#o.namePerson(address) : null),
        onPeopleAct: (state, view, act) => this.peopleActions.run(state, view, act),
        onTransfer: (state, view, mode) => this.transfer.run(state, view, mode), onReprises: () => this.transfer.list(),
        locale: () => (this.#o.locale ? this.#o.locale() : 'fr'),
        onStructure: () => this.structure(), onHarden: () => this.harden(), onFormerOwner: state => this.formerOwner(state),
          onAuthorless: () => (this.#o.authorless ? this.#o.authorless.run() : null),
          onOrgGroup: () => this.#o.orgGroup ? this.#o.orgGroup() : false,
          onPosteSource: this.#o.posteSource ? () => this.#o.posteSource() : null,
            onSavePoste: payload => (this.#o.savePoste ? this.#o.savePoste(payload) : null),
          onClearPostes: (state, group, people) => this.clearPostes(state, group, people), onSuggestions: state => this.suggestions(state),
        onOpenDirectory: group => (this.#o.openDirectory ? this.#o.openDirectory(group) : undefined),
      onConfirmRemove: name => ask({ container, inertTargets, title: t('manage.groups.remove.title', { name }), message: t('manage.groups.remove.message'),
        confirmLabel: t('manage.groups.remove.confirm'), cancelLabel: t('rights.ask.cancel'), safeFirst: true }),
    });
    return Promise.resolve(closed).then(value => {
      if (this.#dirty && this.#o.refresh) void Promise.resolve(this.#o.refresh()).catch(error =>
        console.warn('GFS : relecture des fichiers impossible', error));
      this.#dirty = false;
      return value;
    });
  }
}
