// Le module Guide de GFS (demande du porteur du 27/11) : il tient la lecture des guides du document (js/guide/guide-store.js), la fenêtre qui les montre
// (js/guide/guide-window.js) et le réglage (js/guide/guide-setup.js). Le module ne se charge qu'au premier clic sur son bouton (js/shell/guide-entry.js) : GFS
// ne paie rien tant que la personne n'ouvre pas le guide. Lire ne crée rien ; créer un guide écrit une ligne dans `GFS_Guides`, que GFS crée alors avec
// l'accord de la personne. Les démarches restent dans leur table : GFS la lit, ne l'écrit pas (sauf la table que la personne lui demande de créer, avec son
// accord). Les contacts viennent de l'annuaire que le guide a choisi, vu comme le voit n'importe quel lecteur (sans les fiches que « Ma présence » masque).

import { GuideStore, MissingTable, NameTaken, TableDeclined } from './guide-store.js';
import { GuideWindow } from './guide-window.js';
import { GuideSetup } from './guide-setup.js';
import { guideWizard } from './guide-wizard.js';
import { GuideEdit } from './guide-edit-window.js';
import { fieldsOf, recordOf, quickRecord } from './guide-write.js';
import { missingBuiltins, withBuiltins, KIND_COLUMN } from './guide-types.js';
import { starterPlan, starterRows } from './guide-starter.js';
import { demoNames, demoCounts } from './guide-demo.js';
import { buildDemo } from './guide-demo-run.js';
import { verifiedValue } from './guide-checks.js';
import { PROCEDURE_COLUMNS, PROCEDURE_TABLE, GUIDES_TABLE, readConfig } from './guide-config.js';
import { rolesFor } from './guide-model.js';
import { directoryOf, answerOf } from './guide-contacts.js';
import { AnnuaireStore } from '../annuaire/annuaire-store.js';
import { presenceView } from '../annuaire/annuaire-presence.js';
import { columnOf } from '../annuaire/annuaire-schema.js';
import { copyText } from '../annuaire/annuaire-copy.js';
import { normalize } from '../ui/search.js';
import { pickFrom } from '../ui/pick-window.js';
import { redirect } from '../ui/redirect.js';
import { tablesAsk } from '../ui/ask-tables.js';
import { ANNUAIRES_TABLE } from '../files/annuaire-files.js';

const NEW = '__new__';

export class GuideControl {
  #o;
  #store;
  #annuaires;
  #window;
  #list = [];
  #row = null; // le guide montré (le numéro de sa ligne)
  #reading = 0; // le numéro de la dernière lecture lancée : une lecture plus ancienne qui finit après ne montre rien
  #loaded = false;
  #agreed = false; // vrai pendant que l'assistant crée : son bouton « Créer le guide » est l'accord pour les tables qu'il a nommées
  #data = null; // la dernière lecture du guide montré (celle que l'éditeur lit)
  #wanted = {}; // ce que « Créer un guide… » demande d'avance à l'assistant (`createNew`)
  #focus = null; // la personne dont la fenêtre doit montrer les démarches dès que la lecture est finie (la ligne dans l'annuaire du guide)

  // opts : { port ({ doc }), container, t, locale(), inertTargets(), ask(opts) -> Promise<boolean>, notice(texte), writeBlock() -> texte ou null, fullAccess(),
  //   identity() -> l'adresse de la personne, ou '' tant qu'on ne la connaît pas, refreshFiles()? (relit la liste de l'explorateur : la démonstration y ajoute
  //   deux fichiers) }
  constructor(opts) {
    this.#o = opts;
    const consent = () => (this.#agreed ? Promise.resolve(true) : opts.ask(tablesAsk(opts.t, { title: opts.t('gd.table.title'),
      tables: [GUIDES_TABLE], note: opts.t('gd.table.note'), details: opts.t('gd.table.details') })));
    this.#store = new GuideStore({ port: opts.port, consent });
    this.#annuaires = new AnnuaireStore({ port: opts.port, consent: () => Promise.resolve(false) }); // le guide lit les annuaires, il n'en crée jamais
    this.#window = new GuideWindow({ container: opts.container, t: opts.t, inertTargets: opts.inertTargets, onSwitch: () => void this.#switch(),
      onConfigure: () => void this.#configure(), onNew: () => void this.#create(), onNewProc: parent => void this.#editProc(null, parent),
        onEditProc: row => void this.#editProc(row), onQuickAdd: (title, parent) => this.#quickAdd(title, parent),
          onRemoveStarter: () => void this.#removeStarter(), onMark: row => void this.#mark(row),
      writeBlock: () => opts.writeBlock(), onCopy: text => copyText(text, opts.container.ownerDocument),
        onClose: () => {} });
  }

  get isOpen() { return this.#window.isOpen; }
  get element() { return this.#window.element; }

  // Ouvre la fenêtre sur « Lecture… », puis lit les guides du document. `row` : le numéro de la ligne du guide à montrer ; sans lui, le dernier vu, sinon le
  // premier.
  async open(row = null) {
    if (this.#window.isOpen) return;
    if (Number.isFinite(row)) this.#row = row;
    this.#window.show({ state: 'loading', error: '' });
    this.#window.open();
    await this.#load();
  }

  // Le bouton « Démarches » de la fiche d'une personne dans l'annuaire : ouvre le premier guide qui s'appuie sur cet annuaire (la ligne `directory`), sur les
  // démarches de la personne (la ligne `personRow`). Rend vrai quand le guide s'est ouvert ; sinon la personne en est prévenue.
  async openForPerson(directory, personRow, beforeOpen = null) {
    const { t } = this.#o;
    if (!this.#o.fullAccess()) { this.#o.notice(t('gd.needsAccess')); return false; }
    let list;
    try {
      list = await this.#store.list();
    } catch (error) {
      console.error('GFS : lecture des guides impossible', error);
      this.#o.notice(t('gd.readFailed', { reason: String(error && error.message) }));
      return false;
    }
    const found = list.find(each => each.config.directory === String(directory));
    if (!found) return this.#offerCreate(directory, personRow, beforeOpen);
    this.#focus = personRow;
    if (beforeOpen) beforeOpen();
    if (this.#window.isOpen) { this.#row = found.row; await this.#load(); } else await this.open(found.row);
    return true;
  }

  // Aucun guide ne s'appuie sur cet annuaire : jamais une impasse, le bouton « Créer un guide… » (l'annuaire de la fiche est choisi d'avance) ; le guide créé
  // s'ouvre sur les démarches de la personne, là où « Démarches » allait. Annulé, la personne reste sur la fiche.
  #offerCreate(directory, personRow, beforeOpen) {
    const { t } = this.#o;
    return redirect({ ask: this.#o.ask, t, title: t('imp.guide.title'), message: t('gd.person.noGuide'), label: t('imp.guide.create'),
      blocked: this.#o.writeBlock(),
      go: async () => { if (beforeOpen) beforeOpen(); await this.createNew({ directory: String(directory), focus: personRow }); } });
  }

  close() { this.#window.close(); }

  relocalize() { this.#window.relocalize({ t: this.#o.t }); }

  // « Nouveau > Guide » de l'explorateur : la fenêtre s'ouvre, puis le réglage d'un nouveau guide. Une lecture qui a échoué se dit dans la fenêtre : rien n'est
  // proposé.
  // `wanted` : { directory (l'annuaire proposé d'avance), focus (la personne dont le guide montrera les démarches) }.
  async createNew(wanted = {}) {
    this.#wanted = wanted;
    if (!this.#window.isOpen) await this.open(null);
    if (this.#loaded) await this.#create();
    this.#wanted = {};
  }

  // « Nouveau > Depuis un modèle > Guide de démonstration » : la fenêtre s'ouvre, puis la question qui dit tout ce qui s'écrit, puis l'écriture. « Annuler »
  // referme la fenêtre qu'il a ouverte : la personne retrouve ce qu'elle avait.
  async createDemo() {
    const opened = !this.#window.isOpen;
    if (opened) await this.open(null);
    if (this.#loaded && await this.#runDemo() === 'declined' && opened) this.#window.close();
  }

  get #current() { return this.#list.find(each => each.row === this.#row) || null; }

  async #load() {
    const t = this.#o.t;
    this.#loaded = false;
    if (!this.#o.fullAccess()) { this.#window.show({ state: 'error', error: t('gd.needsAccess'), guides: [], current: null, data: null }); return; }
    try {
      this.#list = await this.#store.list();
    } catch (error) {
      console.error('GFS : lecture des guides impossible', error);
      this.#window.show({ state: 'error', error: t('gd.readFailed', { reason: String(error && error.message) }), guides: [], current: null, data: null });
      return;
    }
    this.#loaded = true;
    if (!this.#list.length) { this.#row = null; this.#window.show({ state: 'none', guides: [], current: null, data: null }); return; }
    if (!this.#current) this.#row = this.#list[0].row;
    await this.#read();
  }

  // Lit le guide montré : ses démarches, et l'annuaire dont viennent les contacts.
  async #read() {
    const current = this.#current;
    const t = this.#o.t;
    const mine = ++this.#reading;
    const focus = this.#focus;
    this.#focus = null;
    this.#data = null;
    this.#window.show({ state: 'loading', guides: this.#list, current, data: null });
    try {
      const data = await this.#viewOf(await this.#store.read(current));
      if (mine === this.#reading) {
        this.#data = data;
        this.#window.show({ state: 'ready', guides: this.#list, current, data, error: '' });
        if (focus !== null) this.#window.focusPerson(focus);
      }
    } catch (error) {
      if (mine !== this.#reading) return;
      if (!(error instanceof MissingTable)) console.error('GFS : lecture du guide impossible', error);
      const text = error instanceof MissingTable ? t('gd.tableGone', { table: error.table }) : t('gd.readFailed', { reason: String(error && error.message) });
      this.#window.show({ state: 'error', guides: this.#list, current, data: null, error: text });
    }
  }

  // L'annuaire du guide, vu d'un lecteur ordinaire (une fiche masquée par « Ma présence » ne se contacte pas) ; null sans annuaire, ou quand il ne se lit
  // plus : les rôles se lisent alors comme du texte.
  async #directory(row, schema) {
    if (!row) return null;
    try {
      const found = (await this.#annuaires.list()).find(each => String(each.row) === row);
      if (!found) return null;
      return directoryOf(presenceView(await this.#annuaires.read(found, schema), { admin: false, identity: this.#o.identity() }));
    } catch (error) {
      console.warn('GFS : l\'annuaire du guide ne se lit pas', error);
      return null;
    }
  }

  // Ce que la fenêtre montre d'un guide : sa lecture, et pour chaque démarche la réponse « qui contacter » (héritage et repli compris), calculée à la demande.
  async #viewOf(read) {
    const directory = await this.#directory(read.config.directory, read.schema);
    const colOf = col => columnOf(read.schema, read.guide.table, col);
    const cache = new Map();
    const answerFor = row => {
      if (!cache.has(row)) cache.set(row, answerOf(rolesFor(read.index, read.config, row), colOf, directory));
      return cache.get(row);
    };
    const verified = read.config.verified ? colOf(read.config.verified) : null;
    return { ...read, directory, answerFor, today: new Date().toISOString().slice(0, 10), verifiedGenre: verified ? verified.genre : '' };
  }

  async #schema() {
    try {
      return await this.#store.schema();
    } catch (error) {
      console.error('GFS : lecture des tables impossible', error);
      this.#o.notice(this.#o.t('gd.needsAccess'));
      return null;
    }
  }

  // Les annuaires du document, pour le choix des contacts : [{ row, name, table, show }].
  async #directories() {
    try {
      return (await this.#annuaires.list()).filter(each => !each.parent).map(each =>
        ({ row: each.row, name: each.name, table: each.table, show: each.config.name }));
    } catch (error) {
      console.warn('GFS : les annuaires du document ne se lisent pas', error);
      return [];
    }
  }

  // Le nom que la table des démarches prendrait : `Guide_Procedures`, ou ce nom suivi d'un numéro quand il est pris.
  #newTableName(schema) {
    const taken = new Set(Object.keys(schema).map(normalize));
    let name = PROCEDURE_TABLE.id;
    for (let n = 2; taken.has(normalize(name)); n += 1) name = `${PROCEDURE_TABLE.id}_${n}`;
    return name;
  }

  // Crée la table des démarches (ses colonnes, puis la colonne de la mère, une référence à la table elle-même) : rend les colonnes que le guide lira, ou null.
  async #addProcedureTable(schema, name) {
    const { t } = this.#o;
    try {
      const made = await this.#store.addTable(name, PROCEDURE_COLUMNS);
      schema[made.id] = { columns: made.columns.map(col => ({ id: col.id, type: col.type, genre: 'text', ref: '', visible: '' })) };
      const [title, keywords, steps, details] = made.columns.map(col => col.id);
      const parent = await this.#store.addColumn(made.id, PROCEDURE_TABLE.parent, `Ref:${made.id}`, title);
      schema[made.id].columns.push({ id: parent.id, type: `Ref:${made.id}`, genre: 'ref', ref: made.id, visible: title });
      return { table: made.id, title, parent: parent.id, keywords, steps, details };
    } catch (error) {
      console.error('GFS : création de la table des démarches impossible', error);
      this.#o.notice(t('gd.tbl.failed', { reason: String(error && error.message) }));
      return null;
    }
  }

  // « Créer une table pour ce guide » (réglage avancé) : la personne dit oui dans une fenêtre qui nomme la table et ses colonnes ; GFS crée la table, puis la
  // colonne de la démarche mère. Rend les colonnes que le guide lira, ou null.
  async #makeTable(schema) {
    const { t } = this.#o;
    const name = this.#newTableName(schema);
    const ok = await this.#o.ask(tablesAsk(t, { title: t('gd.tbl.askTitle'), tables: [{ name, role: t('gd.tbl.role') }],
      details: t('gd.tbl.details', { columns: PROCEDURE_COLUMNS.map(col => col.id).join(', ') }) }));
    return ok ? this.#addProcedureTable(schema, name) : null;
  }

  // Des colonnes de texte pour les champs et le type des démarches : la personne dit oui dans une fenêtre qui les nomme, GFS les ajoute à la table du guide.
  // Rend { clé : identifiant réel de la colonne } (Grist choisit l'identifiant), ou null quand elle refuse.
  async #makeColumns(schema, table, specs) {
    const { t } = this.#o;
    const ok = await this.#o.ask({ title: t('gd.fld.askTitle'), message: t('gd.fld.askText', { table }), items: specs.map(spec => spec.name),
      confirmLabel: t('table.create'), cancelLabel: t('table.cancel') });
    if (!ok) return null;
    const made = {};
    try {
      for (const spec of specs) {
        const col = await this.#store.addColumn(table, spec.name, 'Text');
        made[spec.key] = col.id;
        if (schema[table]) schema[table].columns.push({ id: col.id, type: 'Text', genre: 'text', ref: '', visible: '' });
      }
    } catch (error) {
      console.error('GFS : création des colonnes du guide impossible', error);
      this.#o.notice(t('gd.fld.failed', { reason: String(error && error.message) }));
    }
    return made;
  }

  async #setup(guide, { name = '', typed = false } = {}) {
    const schema = await this.#schema();
    if (!schema) return null;
    return new GuideSetup({ container: this.#o.container, inertTargets: this.#o.inertTargets, t: this.#o.t, schema, guide, name, typed,
      taken: guide ? [] : this.#list.map(each => each.name),
      directories: await this.#directories(), createTable: () => this.#makeTable(schema),
        createColumns: (table, specs) => this.#makeColumns(schema, table, specs),
        createColumn: (table, name, type, show) => this.#store.addColumn(table, name, type, show),
      writeBlock: () => this.#o.writeBlock() }).run();
  }

  // Un nouveau guide : l'assistant (le nom, l'annuaire ; le reste par défaut), ou le réglage complet quand la personne le demande. La table `GFS_Guides` naît
  // avec l'accord de la personne (celui de l'assistant, ou sa propre fenêtre dans le réglage complet).
  async #create() {
    const t = this.#o.t;
    const blocked = this.#o.writeBlock();
    if (blocked) { this.#o.notice(blocked); return; }
    const schema = await this.#schema();
    if (!schema) return;
    const directories = await this.#directories();
    const choice = await guideWizard({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, taken: this.#list.map(each => each.name),
      directories, directory: this.#wanted.directory,
      table: this.#newTableName(schema), guidesExist: Boolean(schema[GUIDES_TABLE]), writeBlock: () => this.#o.writeBlock() });
    if (!choice) return;
    this.#agreed = !choice.advanced;
    try {
      const made = choice.advanced ? await this.#setup(null, choice) : await this.#quickGuide(choice, schema, directories);
      if (!made) return;
      const guide = await this.#store.create(made);
      if (!choice.advanced) await this.#writeStarter(guide);
      this.#row = guide.row;
      if (Number.isFinite(this.#wanted.focus)) this.#focus = this.#wanted.focus;
      await this.#load();
    } catch (error) {
      if (error instanceof TableDeclined) this.#o.notice(t('gd.declined'));
      else if (error instanceof NameTaken) this.#o.notice(t('gd.set.errTaken'));
      else { console.error('GFS : création du guide impossible', error); this.#o.notice(t('gd.saveFailed', { reason: String(error && error.message) })); }
    } finally {
      this.#agreed = false;
    }
  }

  // Le guide de démonstration (js/guide/guide-demo-run.js) : la question nomme les tables et ce qu'elles reçoivent, « Créer la démonstration » est l'accord de
  // la personne (aucune autre question : l'écriture des tables de GFS en tient pour accordée) ; le guide créé s'ouvre.
  // Rend 'declined' quand la personne répond « Annuler » à la question (rien n'est écrit).
  async #runDemo() {
    const { t } = this.#o;
    const blocked = this.#o.writeBlock();
    if (blocked) { this.#o.notice(blocked); return; }
    const schema = await this.#schema();
    if (!schema) return;
    const directories = (await this.#directories()).map(each => each.name);
    const names = demoNames(schema, t, this.#list.map(each => each.name), directories);
    const counts = demoCounts();
    const role = (key, name) => ({ name, role: t(`gd.demo.role.${key}`, counts) });
    const tables = [role('services', names.services), role('people', names.people), role('procedures', names.procedures),
      ...[ANNUAIRES_TABLE, GUIDES_TABLE].filter(name => !schema[name])];
    if (!await this.#o.ask(tablesAsk(t, { title: t('gd.demo.askTitle'), tables, confirmLabel: t('gd.demo.create') }))) return 'declined';
    this.#agreed = true;
    try {
      const made = await buildDemo({ t, port: this.#o.port, store: this.#store, names, today: new Date().toISOString().slice(0, 10),
        procedureTable: name => this.#addProcedureTable(schema, name), typeColumns: (table, config) => this.#addTypeColumns(table, config) });
      if (!made) return;
      this.#row = made.guide.row;
      await this.#load();
      if (this.#o.refreshFiles) void this.#o.refreshFiles(); // le guide et l'annuaire sont dans l'explorateur dès la fermeture de la fenêtre
      this.#window.say(t('gd.demo.done', { n: made.procedures, p: counts.p }));
    } catch (error) {
      console.error('GFS : création du guide de démonstration impossible', error);
      this.#o.notice(t('gd.demo.failed', { reason: String(error && error.message) }));
    } finally {
      this.#agreed = false;
    }
  }

  // Le guide de l'assistant : une table de démarches neuve et une colonne « Contact » (une référence à l'annuaire choisi, sinon du texte) pour le rôle « Pour
  // demander ». Rend { name, table, config } à écrire, ou null.
  async #quickGuide(choice, schema, directories) {
    const { t } = this.#o;
    const cols = await this.#addProcedureTable(schema, this.#newTableName(schema));
    if (!cols) return null;
    const directory = directories.find(each => String(each.row) === choice.directory) || null;
    try {
      const contact = await this.#store.addColumn(cols.table, t('gd.wiz.contactColumn'), directory ? `Ref:${directory.table}` : 'Text',
        directory ? directory.show : '');
      const base = readConfig({ ...cols, directory: directory ? String(directory.row) : '',
        roles: [{ col: contact.id, label: t('gd.preset.ask'), preset: 'ask' }] });
      return { name: choice.name, table: cols.table, config: withBuiltins(base, await this.#addTypeColumns(cols.table, base)) };
    } catch (error) {
      console.error('GFS : création de la colonne de contact impossible', error);
      this.#o.notice(t('gd.fld.failed', { reason: String(error && error.message) }));
      return null;
    }
  }

  // Les colonnes de texte des six types livrés, ajoutées d'un coup à la table (l'accord est celui de l'assistant, qui les a nommées). Rend { champ ou 'kind' :
  // l'identifiant réel de la colonne }.
  async #addTypeColumns(table, config) {
    const todo = missingBuiltins(config);
    const specs = [...todo.fields.map(field => ({ key: field.id, name: field.col })), ...(todo.kind ? [{ key: 'kind', name: KIND_COLUMN }] : [])];
    const made = {};
    for (const spec of specs) made[spec.key] = (await this.#store.addColumn(table, spec.name, 'Text')).id;
    return made;
  }

  // Le tuto et les exemples d'un guide neuf : écrits parents d'abord, leurs numéros de ligne gardés dans la configuration (pour les retirer d'un geste). Un
  // échec en route laisse ce qui est écrit (et gardé) : le guide existe, la personne en est prévenue.
  async #writeStarter(guide) {
    const { t } = this.#o;
    const { config } = guide;
    const rows = new Map();
    try {
      for (const node of starterPlan(config, t, { contactText: !config.directory })) {
        const record = config.parent ? { ...node.record, [config.parent]: node.parent ? rows.get(node.parent) || 0 : 0 } : node.record;
        rows.set(node.id, await this.#store.saveProcedure(guide, null, record));
      }
    } catch (error) {
      console.error('GFS : écriture du tuto impossible', error);
      this.#o.notice(t('gd.starter.failed', { reason: String(error && error.message) }));
    }
    if (rows.size) await this.#store.save(guide, { config: { ...config, starter: starterRows([...rows.values()]) } });
  }

  // « Retirer le tuto et les exemples » : après confirmation, les démarches écrites à la création partent d'un seul lot (même modifiées) ; les démarches de la
  // personne qui étaient dessous passent à la racine.
  async #removeStarter() {
    const { t } = this.#o;
    const data = this.#data;
    const current = this.#current;
    if (!data || !current) return;
    const blocked = this.#o.writeBlock();
    if (blocked) { this.#o.notice(blocked); return; }
    const rows = current.config.starter.filter(row => data.index.byRow.has(row));
    const ok = await this.#o.ask({ title: t('gd.starter.rm.title'), message: t('gd.starter.rm.text', { n: rows.length, table: current.table }),
      confirmLabel: t('gd.starter.rm.yes'), cancelLabel: t('table.cancel') });
    if (!ok) return;
    try {
      const list = rows.map(row => ({ row, kids: (data.index.children.get(row) || []).map(kid => kid.row).filter(kid => !rows.includes(kid)) }));
      if (list.length) await this.#store.removeProcedures(current, list);
      const saved = await this.#store.save(current, { config: { ...current.config, starter: [] } });
      this.#list = this.#list.map(each => (each.row === saved.row ? saved : each));
      await this.#read();
      this.#window.say(t('gd.starter.removed', { n: rows.length }));
    } catch (error) {
      console.error('GFS : retrait du tuto impossible', error);
      this.#o.notice(t('gd.proc.saveFailed', { reason: String(error && error.message) }));
    }
  }

  // Le réglage du guide montré.
  async #configure() {
    const t = this.#o.t;
    const current = this.#current;
    if (!current) { await this.#create(); return; }
    const blocked = this.#o.writeBlock();
    if (blocked) { this.#o.notice(blocked); return; }
    const done = await this.#setup(current);
    if (!done) return;
    try {
      const saved = await this.#store.save(current, done);
      this.#list = this.#list.map(each => (each.row === saved.row ? saved : each));
      await this.#read();
    } catch (error) {
      console.error('GFS : enregistrement du guide impossible', error);
      this.#o.notice(t('gd.saveFailed', { reason: String(error && error.message) }));
    }
  }

  // Écrire une démarche (`row` null : une neuve, sous `parent`) ou la retirer : la fenêtre de saisie, puis l'écriture dans la table du guide, puis la
  // relecture.
  async #editProc(row, parent = null) {
    const { t } = this.#o;
    const data = this.#data;
    const current = this.#current;
    if (!data || !current) return;
    const blocked = this.#o.writeBlock();
    if (blocked) { this.#o.notice(blocked); return; }
    const proc = row === null ? null : data.index.byRow.get(row) || null;
    const fields = fieldsOf(data.config, data.schema, current.table, data.directory);
    const editor = new GuideEdit({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, fields, read: data, directory: data.directory, proc,
      parent, writeBlock: () => this.#o.writeBlock(), ask: opts => this.#o.ask(opts) });
    const done = await this.#writeLoop(editor, await this.#window.edit(editor), { proc, data, current });
    this.#window.endEdit();
    if (!done || done.remove) return;
    await this.#read();
    if (Number.isFinite(done.saved)) this.#window.showProc(done.saved);
    this.#window.say(t(proc ? 'gd.proc.saved' : 'gd.proc.created', { title: String(done.values.title).trim() }));
  }

  // Écrit ce que l'éditeur rend ; si l'écriture échoue, la saisie reste et on attend un autre geste. Rend ce qui a été écrit (`saved`), `{ remove }` si la
  // démarche est retirée, ou null si la personne a quitté.
  async #writeLoop(editor, first, { proc, data, current }) {
    const { t } = this.#o;
    let done = first;
    while (done) {
      try {
        if (done.remove) { if (await this.#remove(proc, data, current)) return done; done = await editor.wait(); continue; }
        const saved = await this.#store.saveProcedure(current, proc ? proc.row : null, recordOf(done.fields, done.values, done.before));
        return { ...done, saved };
      } catch (error) {
        console.error('GFS : écriture de la démarche impossible', error);
        this.#o.notice(t('gd.proc.saveFailed', { reason: String(error && error.message) }));
        done = await editor.wait(); // la saisie reste : la personne corrige ou réessaie
      }
    }
    return null;
  }

  // L'ajout rapide : une démarche par son titre (sous la démarche dont la liste montre le dessous). Rend vrai si elle est écrite.
  async #quickAdd(title, parent) {
    const { t } = this.#o;
    const data = this.#data;
    const current = this.#current;
    if (!data || !current) return false;
    const blocked = this.#o.writeBlock();
    if (blocked) { this.#o.notice(blocked); return false; }
    const made = quickRecord(fieldsOf(data.config, data.schema, current.table, data.directory), title, parent);
    if (made.problem) { this.#o.notice(t(made.problem)); return false; }
    try {
      await this.#store.saveProcedure(current, null, made.record);
    } catch (error) {
      console.error('GFS : écriture de la démarche impossible', error);
      this.#o.notice(t('gd.proc.saveFailed', { reason: String(error && error.message) }));
      return false;
    }
    await this.#read();
    this.#window.say(t(made.values.draft ? 'gd.quick.addedDraft' : 'gd.quick.added', { title: made.values.title }));
    return true;
  }

  // « Marquer vérifiée » (vue « À vérifier ») : écrit la date du jour dans la colonne « Vérifiée le » de la démarche, rien d'autre.
  async #mark(row) {
    const { t } = this.#o;
    const data = this.#data;
    const current = this.#current;
    const proc = data && data.index.byRow.get(row);
    if (!proc || !current) return;
    const blocked = this.#o.writeBlock();
    const value = verifiedValue(data.verifiedGenre, data.today);
    if (blocked || value === null || !data.config.verified) { this.#o.notice(blocked || t('gd.chk.noColumn')); return; }
    try {
      await this.#store.saveProcedure(current, row, { [data.config.verified]: value });
      await this.#read();
      this.#window.say(t('gd.chk.marked', { title: proc.title }));
    } catch (error) {
      console.error('GFS : écriture de la relecture impossible', error);
      this.#o.notice(t('gd.proc.saveFailed', { reason: String(error && error.message) }));
    }
  }

  // Retirer une démarche : la personne confirme dans une fenêtre qui dit ce qui devient de ses sous-démarches (elles passent à la racine). Rend vrai si
  // la démarche est retirée.
  async #remove(proc, data, current) {
    const { t } = this.#o;
    const kids = (data.index.children.get(proc.row) || []).map(kid => kid.row);
    const ok = await this.#o.ask({ title: t('gd.proc.del.title', { title: proc.title }),
      message: t(kids.length ? 'gd.proc.del.text' : 'gd.proc.del.none', { table: current.table, n: kids.length }),
      confirmLabel: t('gd.proc.remove'), cancelLabel: t('table.cancel') });
    if (!ok) return false;
    await this.#store.removeProcedure(current, proc.row, kids);
    this.#window.endEdit();
    await this.#read();
    this.#window.say(t('gd.proc.removed', { title: proc.title }));
    return true;
  }

  // Un autre guide du document, ou un nouveau.
  async #switch() {
    const t = this.#o.t;
    const items = [...this.#list.map(each => ({ value: String(each.row), label: each.name, glyph: 'guide', hint: each.table })),
      { value: NEW, label: t('gd.new'), glyph: 'plus', hint: '' }];
    const chosen = await pickFrom({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, title: t('gd.switch'), items,
      current: String(this.#row), none: t('an.noneFound') });
    if (chosen === null) return;
    if (chosen === NEW) { await this.#create(); return; }
    if (Number(chosen) === this.#row) return;
    this.#row = Number(chosen);
    await this.#read();
  }
}

// Le contrôle monté pour le contrôleur de GFS (`c`).
export function createGuide(c) {
  return new GuideControl({ port: c.port, container: c.$('stage'), t: c.t, locale: () => c.locale, inertTargets: c.inertTargets, ask: opts => c.ask(opts),
    notice: text => c.notice(text),
    writeBlock: () => c.writeBlock(), fullAccess: () => c.fullAccess, identity: () => c.identity || '', refreshFiles: () => c.refreshFiles({ quiet: true }) });
}
