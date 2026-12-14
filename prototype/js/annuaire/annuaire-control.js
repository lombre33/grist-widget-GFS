// Le module Annuaire de GFS (demande du porteur du 25/11) : il tient la lecture des annuaires du document (js/annuaire/annuaire-store.js), la fenêtre qui les
// montre (js/annuaire/annuaire-window.js) et le réglage (js/annuaire/annuaire-setup.js). Le module ne se charge qu'au premier clic sur son bouton
// (js/shell/annuaire-entry.js) : GFS ne paie rien tant que la personne n'ouvre pas l'annuaire. Lire ne crée rien ; créer un annuaire écrit une ligne dans
// `GFS_Directories`, que GFS crée alors avec l'accord de la personne. Les personnes restent dans leur table : GFS la lit, ne l'écrit pas.

import { AnnuaireStore, MissingTable, NameTaken, TableDeclined } from './annuaire-store.js';
import { AnnuaireWindow } from './annuaire-window.js';
import { AnnuaireSetup } from './annuaire-setup.js';
import { pickFrom } from '../ui/pick-window.js';
import { askSlot } from './annuaire-slot-window.js';
import { openGuideForPerson } from '../shell/guide-entry.js';
import { shown } from './annuaire-panes.js';
import { EditWindow } from './annuaire-edit-window.js';
import { openAdd } from './annuaire-add-window.js';
import { addBlock } from './annuaire-add.js';
import { liveNameOf } from './annuaire-edit-card.js';
import { editableFields, personValues } from './annuaire-edit.js';
import { CheckWindow } from './annuaire-check-window.js';
import { runChecks, checkNeeds } from './annuaire-check.js';
import { presenceView, presenceCol, presenceCell } from './annuaire-presence.js';
import { isPlacesTable, placesPlan, occupantsOf } from './annuaire-places.js';
import { wording } from './annuaire-kind.js';
import { occupationSource, eventsOf } from './annuaire-occupation.js';
import { editRight, editorRows, editWhy } from './annuaire-edit-rights.js';
import { CHECK_KINDS, updateAction } from './annuaire-config.js';
import { columnOf } from './annuaire-schema.js';
import { fieldGenres } from './annuaire-model.js';
import { SubControl } from './annuaire-sub-control.js';
import { LockControl } from './annuaire-lock-control.js';
import { GroupsControl } from './annuaire-groups-control.js';
import { ListsControl } from './annuaire-lists-control.js';
import { redirect } from '../ui/redirect.js';
import { isSub, parentOf, orderAnnuaires } from './annuaire-sub.js';
import { MergedView, canMerge } from './annuaire-merge-view.js';
import { MERGED_ROW, mergeReads } from './annuaire-merge.js';
import { directoriesOf, placesOf, sourceOf } from './annuaire-directories.js';
import { PickWindow, personPayload } from './annuaire-pick.js';
import { useImages } from './annuaire-images.js';
import { writePlanImage } from './annuaire-plan-image.js';
import { imageWhy, traceWhy } from './annuaire-plan-pane.js';
import { traceRooms } from './annuaire-trace-go.js';
import { createPlacesDirectory } from './annuaire-places-create.js';
import { runRepertoire } from './repertoire-create.js';

const NEW = '__new__';
const NEW_SUB = '__new_sub__';
const MERGED = '__merged__';
const SUB_WHY = Object.freeze({ refresh: 'an.sub.refreshWhy', share: 'an.sub.shareWhy', remove: 'an.sub.removeWhy' });

export class AnnuaireControl {
  #o;
  #store;
  #window;
  #list = [];
  #row = null; // l'annuaire montré (le numéro de sa ligne)
  #reading = 0; // le numéro de la dernière lecture lancée : une lecture plus ancienne qui finit après ne montre rien
  #data = null; // la dernière lecture de l'annuaire montré (le formulaire « Modifier » en prend les valeurs et les choix), vue de la personne qui lit
  #sub; // les gestes d'un sous-annuaire (js/annuaire/annuaire-sub-control.js)
  #lock; // le verrou réel dans Grist, sur demande (js/annuaire/annuaire-lock-control.js)
  #groups; // les groupes de l'organigramme (js/annuaire/annuaire-groups-control.js)
  #lists; // les listes de diffusion (js/annuaire/annuaire-lists-control.js)
  #merge = new MergedView(); // la vue « Tous mes annuaires » (js/annuaire/annuaire-merge-view.js)
  #picker = null; // la fenêtre « Choisir une personne » qu'une app a demandée (js/annuaire/annuaire-pick.js)
  #abandoned = false; // l'app qui demandait le choix n'est plus là : le choix ne revient pas après un geste de la fenêtre
  #loaded = false; // la liste des annuaires a été lue (sans erreur) à la dernière lecture
  #admin = null; // la preuve qu'a GFS que la personne administre le document (une promesse, demandée une fois : js/broker/transfer.js, `isOwner`)

  // opts : { port ({ doc }), container, t, locale(), inertTargets(), ask(opts) -> Promise<boolean>, notice(texte), writeBlock() -> texte ou null, fullAccess(),
  //   images ({ download(numéro) -> Blob, upload(fichier, nom) -> numéro } : les pièces jointes des photos et des logos, js/annuaire/annuaire-images.js),
  //   isOwner() -> Promise<vrai, faux ou null> (jamais deviné : seul « vrai » compte), identity() -> l'adresse de la personne, ou '' tant qu'on ne la connaît
  //   pas }
  constructor(opts) {
    this.#o = opts;
    useImages(opts.images || null);
    const consent = () => opts.ask({ title: opts.t('an.table.title'), message: opts.t('an.table.text'), confirmLabel: opts.t('table.create'),
      cancelLabel: opts.t('table.cancel') });
    this.#store = new AnnuaireStore({ port: opts.port, consent });
    this.#sub = new SubControl({ store: this.#store, t: opts.t, locale: opts.locale, container: opts.container, inertTargets: opts.inertTargets,
      ask: o => opts.ask(o),
      notice: text => opts.notice(text), say: text => this.#window.say(text), writeBlock: () => opts.writeBlock(), admin: () => this.#admin,
        identity: opts.identity,
      rights: opts.rights, origin: parent => this.#origin(parent), reload: row => this.#reload(row) });
    this.#groups = new GroupsControl({ t: opts.t, container: opts.container, inertTargets: opts.inertTargets, ask: o => opts.ask(o),
      notice: text => opts.notice(text),
      port: opts.port, rights: opts.rights, schema: () => this.#schema(), writeBlock: () => opts.writeBlock(), annuaires: () => this.#plainList(),
      read: annuaire => this.#readFor(annuaire), createAnnuaire: () => this.#createFromGroups(),
      levels: (annuaire, message) => this.#offerLevels(message, annuaire) });
    this.#lists = new ListsControl({ t: opts.t, locale: opts.locale, container: opts.container, inertTargets: opts.inertTargets, ask: o => opts.ask(o),
      writeBlock: () => opts.writeBlock(), store: this.#store });
    this.#lock = new LockControl({ t: opts.t, locale: opts.locale, container: opts.container, inertTargets: opts.inertTargets, ask: o => opts.ask(o),
      notice: text => opts.notice(text), port: opts.port, rights: opts.rights, schema: () => this.#schema(), writeBlock: () => opts.writeBlock(),
      orgGroups: table => this.#groups.onTable(table) });
    this.#window = new AnnuaireWindow({ container: opts.container, t: opts.t, locale: opts.locale, inertTargets: opts.inertTargets, writeBlock: opts.writeBlock,
      onSwitch: () => void this.#switch(), onConfigure: () => void this.#configure(), onNew: () => void this.#create(), onEdit: row => this.#edit(row),
        onAdd: () => this.#addPeople(), onGroup: node => void this.#group(node), onLevels: message => void this.#levelsFromOrg(message),
          onPlan: { image: (id, file) => void this.#planImage(id, file), trace: id => void this.#planTrace(id), places: () => void this.#planPlaces() },
      onCheck: () => this.#check(), onMail: (people, view) => this.#mail(people, view), onPresence: (row, on) => this.#setPresence(row, on),
        onSub: key => this.#subGesture(key), onMergePick: row => this.#mergePick(row), targets: () => (opts.targets ? opts.targets() : []),
      onInsert: (id, person) => this.#insert(id, person), onUnlock: target => (opts.unlock ? opts.unlock(target) : undefined),
      onApps: () => (opts.apps ? opts.apps() : undefined), onGuide: opts.guide ? row => void this.#guide(row) : null,
      onFilterMore: (col, option) => this.#more(col, option), onSlot: (current, extra) => this.#slot(current, extra),
        onReserve: (id, reservation) => this.#reserve(id, reservation),
      reserveTargets: () => (opts.reserveTargets ? opts.reserveTargets() : []), onSortPick: (keys, sort) => this.#pickSort(keys, sort),
        onClose: () => {} });
  }

  get isOpen() { return this.#window.isOpen; }
  get element() { return this.#window.element; }

  // Ouvre la fenêtre sur « Lecture… », puis lit les annuaires du document. `row` : le numéro de la ligne de l'annuaire à montrer (celui qu'on a choisi dans
  // l'explorateur) ; sans lui, le dernier vu, sinon le premier.
  async open(row = null) {
    // déjà ouverte : elle montre l'annuaire demandé (le répertoire qu'on vient de créer)
    if (this.#window.isOpen) { if (Number.isFinite(row)) await this.#reload(row); return; }
    if (Number.isFinite(row)) this.#row = row;
    this.#proof();
    this.#window.show({ state: 'loading', error: '' });
    this.#window.open();
    await this.#load();
  }

  // « Créer un groupe depuis ce niveau » (js/annuaire/annuaire-groups-control.js) : le bouton de la barre de la liste, sur le niveau qu'on voit.
  async #group(node) {
    const current = this.#current;
    if (!current || !this.#data) return;
    const blocked = this.#groups.block(this.#data);
    if (blocked && blocked !== this.#o.t('an.grp.noLevels')) this.#window.say(blocked); // le bouton grisé redit sa raison dans le pied
    else await this.#groups.create({ annuaire: current, data: this.#data, node }); // sans niveau : la question « Régler l'organigramme… »
  }

  // « Depuis l'organigramme… » de « Gérer les partages » : l'annuaire se choisit, puis le niveau (la fenêtre de l'annuaire n'a pas besoin d'être ouverte).
  createGroup() { return this.#groups.fromManage(); }

  // « Annuaire » d'un groupe de l'organigramme (« Gérer les partages ») : la fenêtre s'ouvre sur l'annuaire de la table du groupe, au niveau du groupe.
  async openAt({ table, node }) {
    await this.open(null);
    const found = this.#list.find(each => each.table === table && !isSub(each));
    if (found && this.#row !== found.row) { this.#row = found.row; await this.#read(); }
    if (node && this.#window.isOpen) this.#window.pickNode(node);
  }

  // Les annuaires que la personne lit, sans les copies (le groupe se crée dans l'annuaire d'origine) ; null quand la liste ne se lit pas (la phrase est dite).
  async #plainList() {
    const { t } = this.#o;
    if (!this.#o.fullAccess()) { this.#o.notice(t('an.needsAccess')); return null; }
    try { return orderAnnuaires(await this.#store.list()).filter(each => !isSub(each)); } catch (error) {
      console.error('GFS : lecture des annuaires impossible', error);
      this.#o.notice(t('an.readFailed', { reason: String(error && error.message) }));
      return null;
    }
  }

  // Ce que la fenêtre de l'annuaire montrerait de cet annuaire, ou null quand il ne se lit pas (la phrase est dite).
  async #readFor(annuaire) {
    const { t } = this.#o;
    await this.#proof();
    try { return await this.#viewOf(await this.#store.read(annuaire)); } catch (error) {
      if (!(error instanceof MissingTable)) console.error('GFS : lecture de l\'annuaire impossible', error);
      this.#o.notice(error instanceof MissingTable ? t('an.tableGone', { table: error.table }) :
        t('an.readFailed', { reason: String(error && error.message) }));
      return null;
    }
  }

  // La preuve que GFS a que la personne administre le document, demandée une fois.
  #proof() {
    this.#admin ??= Promise.resolve().then(() => this.#o.isOwner()).then(owner => owner === true, () => false);
    return this.#admin;
  }

  close() { this.#window.close(); }

  // « Nouveau > Annuaire » de l'explorateur (retour du porteur, 25/11 : « si c'est le premier, on bascule sur le réglage du premier, sinon c'est un
  // sous-annuaire qui hérite des paramètres du premier ») : la fenêtre s'ouvre, puis le réglage d'un premier annuaire quand le document n'en a aucun, sinon un
  // sous-annuaire de celui qu'on voit (il reprend sa définition ; seul un propriétaire en crée un, et la phrase le dit sinon). Une lecture qui a échoué se dit
  // dans la fenêtre : rien n'est proposé.
  async createNew() {
    if (!this.#window.isOpen) await this.open(null);
    if (!this.#loaded) return;
    if (!this.#list.length) { await this.#create(); return; }
    if (!(await this.#proof())) { this.#o.notice(this.#o.t('an.sub.newWhy')); return; }
    await this.#newSub();
  }

  // « Créer un annuaire… » depuis les groupes (jamais d'impasse) : la fenêtre de l'annuaire s'ouvre pour le réglage ; l'annuaire créé, elle se referme et la
  // personne retrouve le choix de son groupe.
  async #createFromGroups() {
    await this.createNew();
    this.#window.close();
  }

  // ---------- les liens avec les apps (contrats 5.4, point 16) ----------

  // « Insérer dans… » : l'app s'ouvre avec la personne ; la fenêtre de l'annuaire se referme quand l'ouverture est partie.
  async #insert(appId, person) {
    if (!this.#o.insert) return false;
    const opened = await this.#o.insert(appId, person);
    if (opened) this.#window.close();
    return opened;
  }

  // « Réserver » : l'app s'ouvre avec la salle et le créneau ; la fenêtre de l'annuaire se referme quand l'ouverture est partie.
  async #reserve(appId, reservation) {
    if (!this.#o.reserve) return false;
    const opened = await this.#o.reserve(appId, reservation);
    if (opened) this.#window.close();
    return opened;
  }

  // « Démarches » d'une fiche : le guide du document s'ouvre sur les démarches de la personne ; la fenêtre de l'annuaire se referme juste avant qu'il s'ouvre
  // (sinon la fenêtre qui se ferme rendrait la page cliquable sous celle qui s'ouvre). Grisé, le bouton dit pourquoi (le document n'a pas de guide) et le clic
  // propose « Créer un guide… » (jamais une impasse : js/guide/guide-control.js, `openForPerson`) ; un guide qui ne s'appuie pas sur cet annuaire fait de même.
  async #guide(row) {
    const current = this.#current;
    if (current) await this.#o.guide(current.parent || current.row, row, () => this.#window.close());
  }

  // Les groupes de la fenêtre « Choisir une personne » : « Tous mes annuaires » (quand il y en a plusieurs : une adresse e-mail ne fait qu'une personne), puis
  // chaque annuaire que la personne lit, vu comme dans la fenêtre de l'annuaire (sans les fiches masquées, sauf pour un administrateur).
  async #pickGroups() {
    const { t } = this.#o;
    const admin = (await this.#proof()) === true;
    const identity = this.#o.identity();
    const list = orderAnnuaires(await this.#store.list());
    const settled = await Promise.all(list.map(async annuaire => {
      try { return { annuaire, read: presenceView(await this.#store.read(annuaire), { admin, identity }) }; } catch (error) { return null; }
    }));
    const sources = settled.filter(Boolean);
    const labels = { origin: t('an.merge.origin'), path: t('an.merge.path') };
    const path = person => person.levels.filter(Boolean).join(' · ');
    // Ce qui empêche d'ajouter des personnes à un annuaire vide (la raison du bouton grisé : contrats 5.4, point 16) : une copie, un document en lecture, la
    // personne qui n'administre pas.
    const writeBlock = this.#o.writeBlock ? this.#o.writeBlock() : null;
    const addBlocked = annuaire => addBlock({ sub: isSub(annuaire), admin }, writeBlock, t);
    const groups = sources.map(({ annuaire, read }) => ({ label: annuaire.name, people: read.people, path, origin: () => annuaire.name, annuaire,
      addBlocked: addBlocked(annuaire), source: person => sourceOf(annuaire, person) }));
    if (sources.length < 2) return groups;
    const merged = mergeReads(sources, labels);
    return [{ label: t('an.merge.title'), people: merged.people, path: person => (person.fields[labels.path] || []).join(' ; '), annuaire: sources[0].annuaire,
      addBlocked: addBlocked(sources[0].annuaire), origin: person => (person.fields[labels.origin] || [])[0] || '', source: person => person.source || null },
    ...groups];
  }

  // `choisirPersonne` d'une app : la fenêtre s'ouvre par-dessus l'app ; rend la personne choisie, ou null (annulé). Une seule à la fois. Jamais d'impasse
  // (règle du porteur du 04/12) : devant un document sans annuaire, ou un annuaire sans personne, la fenêtre propose le geste qui le règle (« Créer un
  // annuaire… », « Ajouter des personnes… ») ; ce geste fait, ou refusé, la fenêtre revient au choix, jusqu'à ce que la personne choisisse ou renonce.
  async pick({ title = '', app = '' } = {}) {
    if (this.#picker) return null;
    this.#abandoned = false;
    for (;;) {
      const answer = await this.#pickOnce({ title, app });
      if (!answer || !answer.redirect) return answer;
      await this.#pickGo(answer);
      if (this.#abandoned) return null; // l'app qui demandait est partie pendant le geste
    }
  }

  async #pickOnce({ title, app }) {
    const { t } = this.#o;
    let groups = [];
    let problem = '';
    let none = false; // le document n'a aucun annuaire à lire : « Créer un annuaire… » sort de l'impasse
    try {
      groups = this.#o.fullAccess() ? await this.#pickGroups() : [];
      if (!this.#o.fullAccess()) problem = t('an.needsAccess');
      else if (!groups.length) { problem = t('an.pick.noAnnuaire'); none = true; }
    } catch (error) {
      console.error('GFS : lecture des personnes impossible', error);
      problem = t('an.pick.failed', { reason: String(error && error.message ? error.message : error) });
    }
    const blocked = (this.#o.writeBlock && this.#o.writeBlock()) || '';
    const redirects = { create: none ? { label: t('an.pick.create'), tip: t('an.pick.createTip'), blocked } : null,
      add: { label: t('an.pick.add'), blocked, tip: name => t('an.pick.addTip', { name }) } };
    this.#picker = new PickWindow({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, title, app, groups, problem, redirects });
    try { return await this.#picker.run(); } finally { this.#picker = null; }
  }

  // Le geste que la personne a pris depuis la fenêtre de choix : la création du premier annuaire, ou l'ajout de personnes à l'annuaire vide. Ce qui l'empêche
  // (un annuaire en lecture, une table refusée) est dit par une notice ; la fenêtre de choix revient dans tous les cas.
  async #pickGo({ redirect, annuaire }) {
    const { t } = this.#o;
    if (redirect === 'create') {
      const made = await this.createFirst();
      if (!made.cree && made.raison === 'existe') this.#o.notice(t('an.pick.existsHidden'));
      return;
    }
    const read = annuaire ? await this.#readFor(annuaire) : null;
    if (read) await this.#addTo(read, text => this.#o.notice(text));
  }

  // Les annuaires du document que la personne lit, tels que l'app qui pose une Référence vers l'annuaire les reçoit (contrats 5.4, point 17) : { nom, table,
  // colonneNom } ; rien sans l'accès complet (Grist refuserait la lecture de la liste).
  async directories() {
    return this.#o.fullAccess() ? directoriesOf(this.#store, await this.#store.list()) : [];
  }

  // Les tables de lieux du document que la personne lit, telles que l'app qui pose une Référence vers les lieux les reçoit (contrats 5.4, point 21) ; rien
  // sans l'accès complet.
  async places() {
    return this.#o.fullAccess() ? placesOf(this.#store, await this.#store.list()) : [];
  }

  // L'app qui demandait n'est plus là : la fenêtre se ferme sans rien rendre.
  cancelPick() {
    this.#abandoned = true;
    if (this.#picker) this.#picker.cancel();
  }

  relocalize() { this.#window.relocalize({ t: this.#o.t }); }

  // L'annuaire montré ; la vue fusionnée n'existe qu'avec deux annuaires au moins.
  get #current() {
    if (this.#row === MERGED_ROW) return canMerge(this.#list) ? this.#merge.annuaire(this.#o.t, this.#merge.on(this.#list).length) : null;
    return this.#list.find(each => each.row === this.#row) || null;
  }

  // Lit la liste des annuaires, puis celui qu'on montre (le dernier vu, sinon le premier).
  async #load() {
    const t = this.#o.t;
    this.#loaded = false;
    if (!this.#o.fullAccess()) { this.#window.show({ state: 'error', error: t('an.needsAccess'), annuaires: [], current: null, data: null }); return; }
    try {
      this.#list = orderAnnuaires(await this.#store.list());
    } catch (error) {
      console.error('GFS : lecture des annuaires impossible', error);
      this.#window.show({ state: 'error', error: t('an.readFailed', { reason: String(error && error.message) }), annuaires: [], current: null, data: null });
      return;
    }
    this.#loaded = true;
    if (!this.#list.length) { this.#row = null; this.#window.show({ state: 'none', annuaires: [], current: null, data: null }); return; }
    if (!this.#current) this.#row = this.#row === null && canMerge(this.#list) ? MERGED_ROW : this.#list[0].row; // la première fois : tous les annuaires réunis
    await this.#read();
  }

  // Lit l'annuaire montré (ses personnes et sa hiérarchie) ; `silent` : sans repasser par « Lecture… » (la fiche qu'on vient d'écrire se relit sur place).
  async #read(silent = false) {
    const current = this.#current;
    const t = this.#o.t;
    const mine = ++this.#reading;
    if (!silent) this.#window.show({ state: 'loading', annuaires: this.#list, current, data: null });
    try {
      const data = current.merged ? await this.#readMerged() : await this.#viewOf(await this.#store.read(current));
      this.#data = data;
      if (mine === this.#reading) this.#window.show({ state: 'ready', annuaires: this.#list, current, data, error: '' });
    } catch (error) {
      if (mine !== this.#reading) return;
      if (!(error instanceof MissingTable)) console.error('GFS : lecture de l\'annuaire impossible', error);
      const text = error instanceof MissingTable ? t('an.tableGone', { table: error.table }) : t('an.readFailed', { reason: String(error && error.message) });
      this.#window.show({ state: 'error', annuaires: this.#list, current, data: null, error: text });
    }
  }

  // La vue fusionnée : chaque annuaire coché se lit comme pour un seul (sans les fiches masquées, sauf pour un administrateur), puis la réunion.
  async #readMerged() {
    const admin = (await this.#admin) === true;
    const identity = this.#o.identity();
    return this.#merge.read(this.#list, { t: this.#o.t, admin, identity, read: async annuaire =>
      presenceView(await this.#store.read(annuaire), { admin, identity }) });
  }

  // Une case du panneau « Annuaires affichés » : la vue se relit sur place (sans repasser par « Lecture… »). Faux : c'était le dernier annuaire coché.
  async #mergePick(row) {
    if (!this.#merge.toggle(row, this.#list)) return false;
    await this.#read(true);
    return true;
  }

  // Ce que la personne qui lit voit : sans les fiches masquées (sauf si elle administre ou si c'est la sienne), et les points de « À vérifier » (calculés pour
  // les administrateurs seulement).
  async #viewOf(read) {
    const admin = (await this.#admin) === true;
    const identity = this.#o.identity();
    const view = presenceView(read, { admin, identity });
    if (isSub(read.annuaire)) { // la copie : ni « À vérifier » ni « Modifier » (ils se font dans l'annuaire d'origine), des gestes que Grist garde
      const parent = parentOf(this.#list, read.annuaire);
      return { ...view, admin, identity, found: { issues: [], counts: {}, total: 0 }, checks: { admin: false, on: false, total: 0, sub: true },
        sub: { at: read.copy.at, parent: parent ? parent.name : '', can: this.#sub.can(read.annuaire, admin) } };
    }
    const on = CHECK_KINDS.some(kind => view.config.checks.includes(kind) && !checkNeeds(kind, view.config));
    const found = admin && on ? runChecks(view) : { issues: [], counts: {}, total: 0 };
    return { ...view, admin, identity, found, checks: { admin, on, total: found.total }, editors: editorRows(view),
      groups: await this.#groups.forFiche(admin), places: isPlacesTable(read.schema, read.annuaire.table) ? await this.#placesView(read, { admin, identity }) :
        null };
  }

  // L'annuaire des lieux (js/annuaire/annuaire-places.js) : le plan de sa table, et qui y est installé d'après les annuaires de personnes dont le plan est
  // cette table (ceux que « Ma présence » masque ne se disent pas ici non plus). Une lecture qui échoue n'en retire que ses occupants.
  async #placesView(read, { admin, identity }) {
    const table = read.annuaire.table;
    const people = this.#list.filter(each => !isSub(each) && each.table !== table && each.config.plan && each.config.plan.table === table &&
      each.config.plan.office);
    const reads = await Promise.all(people.map(each => this.#store.read(each, read.schema).then(one => presenceView(one, { admin, identity }), () => null)));
    const source = occupationSource(read.schema, table);
    const rows = source && await this.#store.canRead(source.table) ? await this.#store.rows(source.table) : null;
    return { table, plan: placesPlan(table, read.data), occupants: occupantsOf(reads), occupation: rows ?
      { source, events: eventsOf(rows, source, Date.now() / 1000) } : null };
  }

  // « Modifier » une fiche : le formulaire des colonnes directes de la personne, la relecture, puis l'écriture (une ligne de la table des personnes, sur le
  // geste « Enregistrer »). Rien d'autre n'est écrit ; la fiche se relit sur place.
  async #edit(row) {
    const { t, data: read } = wording(this.#o.t, this.#data); // les mots d'un lieu dans un annuaire des lieux (js/annuaire/annuaire-places.js)
    const person = read && read.people.find(each => each.row === row);
    if (!person) return;
    // la fenêtre grise déjà « Modifier » : une seconde garde
    if (!editRight(person, read).can) { this.#o.notice(editWhy(read.config, t, this.#o.locale(), read.identity || '')); return false; }
    const table = read.annuaire.table;
    const { fields, locked } = editableFields(read.config, read.schema, table, t);
    const saved = await new EditWindow({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, locale: this.#o.locale(), person, table, fields,
      locked,
      values: personValues(fields, read.data[table], row), options: { data: read.data, people: read.people, table, plan: read.plan },
      nameOf: liveNameOf({ fields, config: read.config, person }),
      lockedText: entry => (['name', 'title', 'email', 'phone'].includes(entry.key) ? person[entry.key] : (person.fields[entry.key] || []).join(', ')),
      save: action => this.#store.update(action) }).run();
    if (!saved) return false;
    await this.#read(true);
    this.#window.say(t('an.edit.saved', { name: person.name }));
    return true;
  }

  // « Ajouter » : la fenêtre « Modifier » à vide, avec les fiches préparées l'une après l'autre ; une seule relecture, puis une seule écriture (les lignes
  // s'ajoutent à la table des personnes, rien d'autre). La liste se relit, le pied dit combien de personnes sont ajoutées.
  async #addPeople() {
    const done = await this.#addTo(this.#data, text => this.#window.say(text));
    if (!done) return false;
    await this.#read(true);
    this.#window.say(done);
    return true;
  }

  // La fenêtre d'ajout sur la lecture `data` d'un annuaire (celui que la fenêtre montre, ou celui d'une liste vide de « Choisir une personne ») ; `say` dit ce
  // qui l'empêche. Rend la phrase « n personnes ajoutées », ou rien quand rien n'est écrit.
  async #addTo(data, say) {
    const { t, data: read } = wording(this.#o.t, data);
    if (!read) return '';
    const blocked = addBlock(read, this.#o.writeBlock ? this.#o.writeBlock() : null, t);
    if (blocked) { say(blocked); return ''; } // le bouton grisé redit sa raison dans le pied
    const { saved, names } = await openAdd({ read, t, locale: this.#o.locale(), container: this.#o.container, inertTargets: this.#o.inertTargets,
      save: action => this.#store.update(action) });
    if (!saved) return '';
    return t('an.add.done', { n: names.length, names: names.length > 3 ? `${names.slice(0, 3).join(', ')}…` : names.join(', ') });
  }

  // « À vérifier » : la fenêtre des points, avec les gestes qui les règlent (ouvrir la fiche, la modifier, comparer, masquer) ; elle relit l'annuaire après
  // chaque écriture et relance les contrôles.
  async #check() {
    const read = this.#data;
    if (!read) return;
    const { t } = this.#o;
    if (read.sub) { this.#window.say(t('an.check.sub')); return; }
    const locale = this.#o.locale();
    const genres = fieldGenres(read.config, read.annuaire.table, read.schema);
    await new CheckWindow({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, locale, name: read.annuaire.name,
      result: read.found, config: read.config, format: (col, value) => shown(value, genres[col], { t, locale }),
        person: row => (this.#data ? this.#data.people.find(each => each.row === row) : null),
      canHide: Boolean(presenceCol(read.config)), open: row => this.#window.showPerson(row), edit: row => this.#edit(row),
        hide: row => this.#setPresence(row, false),
      recheck: async () => { await this.#read(true); return this.#data.found; } }).run();
  }

  // « Écrire » : la fenêtre « Listes de diffusion » (js/annuaire/annuaire-lists-control.js) sur les personnes affichées ; une liste écrite ou supprimée relit
  // l'annuaire (la définition a changé), une fiche demandée s'ouvre sur la liste.
  async #mail(people, view) {
    const read = this.#data;
    if (!read) return;
    const { changed, open, lists } = await this.#lists.open({ read, shown: people, view });
    // Les listes écrites valent tout de suite pour une ouverture qui suit ; la relecture complète vient après.
    if (changed && this.#data === read) this.#data = { ...read, config: { ...read.config, lists } };
    if (changed) this.#list = this.#list.map(each => (each.row === read.annuaire.row ? { ...each, config: { ...each.config, lists } } : each));
    if (changed) await this.#read(true);
    if (open) this.#window.showPerson(open);
  }

  // « Ma présence » : la personne (ou un administrateur) choisit d'apparaître ou non ; une seule case de la table des personnes s'écrit, sur le geste. Grist
  // garde le dernier mot (ses règles d'accès) : un refus est dit tel quel. Rend vrai quand le choix est écrit.
  async #setPresence(row, on) {
    const { t } = this.#o;
    const read = this.#data;
    const col = read ? presenceCol(read.config) : '';
    const person = read && read.people.find(each => each.row === row);
    if (!col || !person) return false;
    const blocked = this.#o.writeBlock();
    if (blocked) { this.#o.notice(blocked); return false; }
    const table = read.annuaire.table;
    try {
      if (!columnOf(read.schema, table, col)) throw new Error(t('an.tableGone', { table: `${table}.${col}` })); // jamais une colonne qui n'existe plus
      await this.#store.update(updateAction(table, row, { [col]: presenceCell(read.config, on) })); // « masquée » ou « apparaît » : le sens de la case
    } catch (error) {
      this.#window.say(t('an.pres.refused', { reason: String(error && error.message ? error.message : error) }));
      return false;
    }
    await this.#read(true);
    this.#window.say(t(on ? 'an.pres.shown' : 'an.pres.hidden', { name: person.name }));
    return true;
  }

  // L'image du plan d'un lieu : choisie, remplacée ou retirée (`file` : null). Réservée aux administrateurs ; une seule cellule s'écrit
  // (js/annuaire/annuaire-plan-image.js).
  async #planImage(id, file) {
    const { t } = this.#o;
    const read = this.#data;
    if (!read || !read.plan) return;
    const blocked = this.#o.writeBlock();
    if (blocked) { this.#o.notice(blocked); return; }
    const why = imageWhy(read);
    if (why) { this.#window.say(t(why)); return; }
    const done = await writePlanImage({ store: this.#store, plan: read.plan, id, file, t });
    if (done.ok) await this.#read(true);
    this.#window.say(done.say);
  }

  // Le tracé des locaux d'un plan : la fenêtre de tracé, puis une seule écriture (js/annuaire/annuaire-trace-go.js). Réservé aux administrateurs, comme
  // l'image.
  async #planTrace(id) {
    const read = this.#data;
    if (!read || !read.plan) return;
    const blocked = this.#o.writeBlock();
    if (blocked) { this.#o.notice(blocked); return; }
    const why = traceWhy(read);
    if (why) { this.#window.say(this.#o.t(why)); return; }
    const o = this.#o;
    const done = await traceRooms({ store: this.#store, read, id, t: o.t, container: o.container, inertTargets: o.inertTargets, ask: x => o.ask(x) });
    if (done.ok) await this.#read(true);
    if (done.say) this.#window.say(done.say);
  }

  // « Ajouter un lieu… » d'un plan sans lieu (jamais d'impasse) : les lieux se saisissent dans l'annuaire des lieux du document (sa table est celle des lieux),
  // qui s'ouvre sur « Ajouter des lieux ». Sans lui, la question propose d'en créer un : le réglage demande sa table, celle des lieux.
  async #planPlaces() {
    const read = this.#data;
    if (!read || !read.plan) return;
    const { t } = this.#o;
    const places = this.#list.find(each => !each.parent && isPlacesTable(read.schema, each.table));
    if (places) { await this.#reload(places.row); await this.#addPeople(); return; }
    await redirect({ ask: x => this.#o.ask(x), t, title: t('imp.place.title'), message: t('imp.place.noAnnuaire', { table: read.plan.table }),
      label: t('imp.place.create'), blocked: this.#o.writeBlock(),
      go: async () => {
        const made = (await this.#create()) === null;
        if (made && this.#data && isPlacesTable(this.#data.schema, this.#data.annuaire.table)) await this.#addPeople();
      } });
  }

  // La lecture d'un annuaire principal, vue d'un administrateur (les fiches masquées y sont) : de quoi prendre la copie d'un sous-annuaire.
  async #origin(parent) {
    return presenceView(await this.#store.read(parent), { admin: true, identity: this.#o.identity() });
  }

  // Relit la liste et montre l'annuaire `row` (celui qu'on montrait, sans numéro).
  async #reload(row) {
    if (row !== null && row !== undefined) this.#row = row;
    await this.#load();
  }

  // Un nouveau sous-annuaire de l'annuaire montré (ou, dans un sous-annuaire, de son annuaire d'origine).
  async #newSub() {
    const current = this.#current;
    const parent = current && current.merged ? await this.#parentFor() : current && isSub(current) ? parentOf(this.#list, current) : current;
    if (!parent) { if (!(current && current.merged)) this.#o.notice(this.#o.t('an.sub.parentGone')); return; }
    await this.#sub.create(parent, this.#list);
  }

  // Dans la vue fusionnée, l'annuaire d'origine d'un nouveau sous-annuaire se choisit (le seul annuaire principal, sinon la liste avec recherche).
  async #parentFor() {
    const mains = this.#list.filter(each => !isSub(each));
    if (mains.length <= 1) return mains[0] || null;
    const t = this.#o.t;
    const chosen = await pickFrom({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, title: t('an.merge.newSubTitle'),
      items: mains.map(each => ({ value: String(each.row), label: each.name, glyph: 'annuaire', hint: each.table })), none: t('an.noneFound') });
    return chosen === null ? null : mains.find(each => String(each.row) === chosen) || null;
  }

  // Le menu d'un sous-annuaire : actualiser, partager, supprimer. Un geste que la personne ne peut pas faire dit pourquoi.
  async #subGesture(key) {
    const current = this.#current;
    const can = this.#data && this.#data.sub ? this.#data.sub.can : null;
    if (!current || !isSub(current) || !can) return;
    if (!can[key]) { this.#window.say(this.#o.t(SUB_WHY[key])); return; }
    if (key === 'refresh') await this.#sub.refresh(current, this.#list, this.#data.people.length);
    else if (key === 'share') await this.#sub.share(current);
    else await this.#sub.remove(current, this.#list);
  }

  // Un autre annuaire du document, ou un nouveau.
  async #switch() {
    const t = this.#o.t;
    const parentName = each => (parentOf(this.#list, each) || { name: '' }).name;
    const items = [...(canMerge(this.#list) ? [{ value: MERGED, label: t('an.merge.title'), glyph: 'users',
      hint: t('an.merge.foot', { n: this.#list.length }) }] : []),
    ...this.#list.map(each => ({ value: String(each.row), label: each.name, glyph: isSub(each) ? 'lock' : 'annuaire',
      hint: isSub(each) ? t('an.sub.of', { name: parentName(each) }) : each.table })),
    { value: NEW, label: t('an.new'), glyph: 'plus', hint: '' },
    ...(this.#list.length ? [{ value: NEW_SUB, label: t('an.sub.new'), glyph: 'plus', hint: t('an.sub.newHint') }] : [])];
    const chosen = await pickFrom({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, title: t('an.switch'), items,
      current: this.#row === MERGED_ROW ? MERGED : String(this.#row),
      none: t('an.noneFound') });
    if (chosen === null) return;
    if (chosen === MERGED) { if (this.#row !== MERGED_ROW) { this.#row = MERGED_ROW; await this.#read(); } return; }
    if (chosen === NEW) { await this.#create(); return; }
    if (chosen === NEW_SUB) { await this.#newSub(); return; }
    if (Number(chosen) === this.#row) return;
    this.#row = Number(chosen);
    await this.#read();
  }

  // Un nouvel annuaire : le réglage, puis l'écriture (la table `GFS_Directories` naît avec l'accord de la personne). Rend `null` quand l'annuaire est né, sinon
  // la raison (`creerAnnuaire`, contrats 5.4, point 19) : ecriture (le document ne s'écrit pas), acces (les tables ne se lisent pas), annule (la personne a
  // renoncé, au réglage ou à la table), existe (le nom est pris), inconnue. `list` : les annuaires connus (les noms pris) ; `show` : relire et montrer la liste
  // après.
  async #create(list = this.#list, show = true) {
    const t = this.#o.t;
    const blocked = this.#o.writeBlock();
    if (blocked) { this.#o.notice(blocked); return 'ecriture'; }
    const schema = await this.#schema();
    if (!schema) return 'acces';
    const made = await new AnnuaireSetup({ ...this.#setupTools(schema), annuaire: null, taken: list.map(each => each.name) }).run();
    if (!made) return 'annule';
    try {
      const annuaire = await this.#store.create(made);
      this.#row = annuaire.row;
      if (show) await this.#load();
      return null;
    } catch (error) {
      if (error instanceof TableDeclined) { this.#o.notice(t('an.declined')); return 'annule'; }
      if (error instanceof NameTaken) { this.#o.notice(t('an.set.errTaken')); return 'existe'; }
      console.error('GFS : création de l\'annuaire impossible', error);
      this.#o.notice(t('an.saveFailed', { reason: String(error && error.message) }));
      return 'inconnue';
    }
  }

  // `creerAnnuaire` d'une app (contrats 5.4, point 19) : la fenêtre « Nouvel annuaire » s'ouvre par-dessus l'app, quand le document n'a aucun annuaire ;
  // l'annuaire la fenêtre de l'annuaire n'est ni ouverte ni relue (elle se relira à son ouverture). Rend `{ cree: true }` ou `{ cree: false, raison }`.
  async createFirst() {
    if (!this.#o.fullAccess()) return { cree: false, raison: 'acces' };
    let list;
    try { list = await this.#store.list(); } catch (error) {
      console.error('GFS : lecture des annuaires impossible', error); return { cree: false, raison: 'inconnue' }; }
    if (list.length) return { cree: false, raison: 'existe' };
    const reason = await this.#create(list, false);
    return reason ? { cree: false, raison: reason } : { cree: true };
  }

  // `creerLieux` d'une app (contrats 5.4, point 28) : la table des lieux, puis l'annuaire des lieux (js/annuaire/annuaire-places-create.js).
  createPlaces() {
    return createPlacesDirectory({ ...this.#o, store: this.#store });
  }

  // « Nouveau > Répertoire… » (js/annuaire/repertoire-create.js) : ce qu'on répertorie, puis le réglage qui convient. Rend 'guide' quand la personne veut des
  // démarches.
  createRepertoire() { return runRepertoire({ ...this.#o, store: this.#store }, this); }

  // Le réglage de l'annuaire montré.
  async #configure() {
    const t = this.#o.t;
    const current = this.#current;
    if (!current) { await this.#create(); return; }
    if (isSub(current)) { this.#window.say(t('an.sub.noConfig')); return; }
    await this.#setupOf(current);
  }

  // Le réglage de `current`, ouvert sur l'onglet `tab` (« Hiérarchie » pour « Régler l'organigramme… »). Rend vrai quand le réglage est enregistré.
  async #setupOf(current, tab = 'people') {
    const t = this.#o.t;
    const blocked = this.#o.writeBlock();
    if (blocked) { this.#o.notice(blocked); return false; }
    const schema = await this.#schema();
    if (!schema) return false;
    const admin = (await this.#proof()) === true;
    const setup = new AnnuaireSetup({ ...this.#setupTools(schema), annuaire: current, taken: [], lock: this.#lock.forSetup(current, admin), tab,
      groups: this.#groups.forSetup(current, admin),
      read: (draft, cache) => this.#store.read({ ...current, ...draft },
      schema, cache) });
    const done = await setup.run();
    if (!done) {
      // une colonne créée ou modifiée pendant le réglage : l'annuaire se relit avec ce que Grist a maintenant
      if (setup.wrote && this.#window.isOpen) await this.#read();
      return false;
    }
    try {
      const saved = await this.#store.save(current, done.config, done.table);
      this.#list = this.#list.map(each => (each.row === saved.row ? saved : each));
      if (this.#window.isOpen) await this.#read();
      return true;
    } catch (error) {
      console.error('GFS : enregistrement de l\'annuaire impossible', error);
      this.#o.notice(t('an.saveFailed', { reason: String(error && error.message) }));
      return false;
    }
  }

  // Jamais une impasse : « réglez d'abord son organigramme » (un annuaire sans niveau) porte « Régler l'organigramme… », qui ouvre le réglage de l'annuaire sur
  // « Hiérarchie » (js/ui/redirect.js). Rend vrai quand le réglage est enregistré.
  async #offerLevels(message, annuaire) {
    const { t } = this.#o;
    let saved = false;
    await redirect({ ask: o => this.#o.ask(o), t, title: t('imp.levels.title'), message, label: t('imp.levels.set'), blocked: this.#o.writeBlock() || '',
      go: async () => { saved = await this.#setupOf(annuaire, 'hier'); } });
    return saved;
  }

  // La vue « Organigramme » sans niveau : la phrase propose le réglage ; une fois les niveaux posés, la vue par structures s'ouvre.
  async #levelsFromOrg(message) {
    const current = this.#current;
    if (!current || current.merged || isSub(current)) { this.#window.say(message); return; }
    if (await this.#offerLevels(message, current)) this.#window.orgMode('structures');
  }

  // Ce que le réglage reçoit : la fenêtre, les tables du document, de quoi lire (l'aperçu et les exemples) et de quoi créer une colonne (l'accord est donné
  // dans sa propre fenêtre ; `writeBlock` dit ce qui empêche d'écrire).
  #setupTools(schema) {
    return { container: this.#o.container, inertTargets: this.#o.inertTargets, t: this.#o.t, schema,
      read: (draft, cache) => this.#store.read(draft, schema, cache),
      fetch: name => this.#store.table(name), createColumn: (table, name, type, show, choices) => this.#store.addColumn(table, name, type, show, choices),
      columnState: (table, column) => this.#store.columnState(table, column), modify: actions => this.#store.modify(actions),
      createTable: name => this.#store.addTable(name), createPlanTable: name => this.#store.addPlanTable(name),
        writeBlock: () => this.#o.writeBlock() };
  }

  // Les tables et les colonnes du document ; sans elles (l'accès complet manque), le réglage ne s'ouvre pas et la personne le sait.
  async #schema() {
    try {
      return await this.#store.schema();
    } catch (error) {
      console.error('GFS : lecture des tables impossible', error);
      this.#o.notice(this.#o.t('an.needsAccess'));
      return null;
    }
  }

  // Les colonnes qu'on peut trier : la liste avec recherche ; le premier geste trie en croissant, le second en décroissant. « Ordre de l'annuaire » rend
  // l'ordre par nom.
  #pickSort(keys, sort) {
    const t = this.#o.t;
    const items = [{ value: '__none', label: t('an.sort.none'), glyph: 'sort', alt: false },
      ...keys.map(entry => ({ value: entry.key, label: entry.label, glyph: 'sort' }))];
    return pickFrom({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, title: t('an.sort.title'), items,
      current: sort ? sort.key : '__none',
      none: t('an.noneFound'), alt: { icon: 'chev-down', label: item => t('an.sort.descFor', { col: item.label }), text: () => t('an.sort.descShort') } });
  }

  // Les valeurs d'un filtre au-delà des pastilles : la liste avec recherche.
  // La fenêtre du créneau précis du filtre « Libre … » (js/annuaire/annuaire-slot-window.js).
  // `extra` : { labels, check } pour « Réserver » (js/annuaire/annuaire-reserve.js).
  #slot(current, extra = {}) {
    return askSlot({ container: this.#o.container, inertTargets: this.#o.inertTargets, t: this.#o.t, now: Date.now() / 1000, current, ...extra });
  }

  #more(col, option) {
    const t = this.#o.t;
    const ctx = { t, locale: this.#o.locale() };
    const items = option.values.map(entry => ({ value: entry.value, label: shown(entry.value, option.genre, ctx), glyph: 'check', hint: String(entry.count) }));
    return pickFrom({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, title: col, items, none: t('an.noneFound') });
  }
}

// Le contrôle monté pour le contrôleur de GFS (`c`) : ce que la fenêtre lui demande (poser une question, dire une phrase, savoir si on peut écrire).
export function createAnnuaire(c) {
  return new AnnuaireControl({ port: c.port, container: c.$('stage'), t: c.t, locale: () => c.locale, inertTargets: c.inertTargets, ask: opts => c.ask(opts),
    notice: text => c.notice(text), writeBlock: () => c.writeBlock(), fullAccess: () => c.fullAccess, isOwner: () => c.transfer.isOwner(),
    images: { download: id => c.transfer.download(id), upload: (file, name) => c.transfer.upload(file, name) },
    identity: () => c.identity || '', rights: c.rights, targets: () => c.personTargets(), insert: (id, person) => c.openings.openPerson(id, person),
    reserveTargets: () => c.reserveTargets(), reserve: (id, reservation) => c.openings.openReservation(id, reservation),
    unlock: target => c.unlock({ text: target.lock, focus: target.focus }), apps: () => c.openModules(),
    guide: (directory, row, before) => openGuideForPerson(c, directory, row, before) });
}
