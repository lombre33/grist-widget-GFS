// La lecture et l'écriture d'un annuaire dans le document (module Annuaire, demande du porteur du 25/11). La définition vit dans `GFS_Directories` (une table
// de GFS, créée avec l'accord de la personne : js/files/own-table.js et js/annuaire/annuaire-config.js) ; les personnes restent dans la table que la définition
// désigne : GFS la lit et n'en garde aucune copie (cahier 2, « deux zones ») ; elle ne l'écrit que sur le geste « Enregistrer » de la fenêtre « Modifier »
// (`update`). Lire ne crée rien ; seule la création d'un annuaire, qui écrit
// une ligne, peut demander à la personne de créer la table. Les gestes s'enchaînent l'un après l'autre.

import { OwnTable, TableDeclined } from '../files/own-table.js';
import { DocTools } from '../files/doc-tools.js';
import { ANNUAIRES_TABLE, ANNUAIRES_COLUMNS, PEOPLE_COLUMNS, PLAN_COLUMNS, PLAN_TABLE, annuairesOf, newRecord, addAction, updateAction, writeConfig, readConfig,
  effectiveConfig } from './annuaire-config.js';
import { planOf } from './annuaire-plan.js';
import { placesConfig } from './annuaire-places.js';
import { SHARES_TABLE, PLACE_TABLE } from '../sharing/sharing-model.js';
import { TABLE as FILING_TABLE } from '../files/rangement.js';
import { tablesNeeded } from './annuaire-schema.js';
import { columnIndex, followRenames, stampRefs } from './annuaire-renames.js';
import { aliased } from '../sharing/helper-names.js';
import { buildPeople, buildTree, buildView, regroupState, structureRows } from './annuaire-model.js';
import { isSub, unpackFiches, subRecord, refreshRecord } from './annuaire-sub.js';
import { readLists } from './annuaire-lists.js';

export { TableDeclined };

// La table que l'annuaire désigne n'existe plus dans le document (supprimée ou renommée) : l'annuaire reste dans la liste, la personne peut le corriger.
export class MissingTable extends Error {
  code = 'GFS_TABLE_ABSENTE';
  constructor(table) {
    super(`La table ${table} n'existe plus dans le document.`);
    this.table = table;
  }
}

// Un annuaire du même nom existe déjà : deux annuaires de même nom ne se distingueraient pas dans la liste.
export class NameTaken extends Error {
  code = 'GFS_NOM_PRIS';
}

const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

export class AnnuaireStore {
  #port;
  #own;
  #tools;
  #queue = Promise.resolve();
  #agreed = false;

  // opts : { port ({ doc }), consent() -> Promise<boolean> (créer `GFS_Directories` ?) }
  constructor({ port, consent }) {
    this.#port = port;
    this.#tools = new DocTools(port);
    this.#own = new OwnTable({ port, name: ANNUAIRES_TABLE, columns: ANNUAIRES_COLUMNS,
      consent: () => (this.#agreed ? Promise.resolve(true) : consent()) });
  }

  // La personne vient de cliquer « Créer » dans une fenêtre qui nomme `GFS_Directories` (js/annuaire/create-window.js) : pas de deuxième question pendant
  // `task`.
  async agreed(task) {
    this.#agreed = true;
    try { return await task(); } finally { this.#agreed = false; }
  }

  // Les tables et les colonnes du document, lues dans les tables internes de Grist (il faut l'accès complet : sans lui, Grist refuse cette lecture).
  schema() { return this.#tools.schema(); }

  // La personne lit-elle cette table ? Grist refuse la lecture d'une table que ses droits lui ferment (contrats 5.4, point 17 : les annuaires donnés à une
  // app).
  async canRead(table) {
    try { await this.#port.doc.fetchTable(table); return true; } catch (error) { return false; }
  }

  // Les lignes d'une table du document, telles que Grist les rend (une lecture, jamais une écriture) : l'agenda qui désigne les lieux
  // (js/annuaire/annuaire-occupation.js).
  rows(table) { return this.#port.doc.fetchTable(table); }

  // Les annuaires du document : [] quand `GFS_Directories` n'existe pas (lire ne la crée jamais). Les colonnes qu'un annuaire suit et qui ont été renommées
  // depuis son dernier « Enregistrer » y portent leur nom d'aujourd'hui (22/12, js/annuaire/annuaire-renames.js) : en mémoire seulement, rien ne s'écrit.
  async list() {
    const state = await this.#own.load();
    return state.exists ? this.#followed(annuairesOf(state.data)) : [];
  }

  // Les numéros de colonne que Grist donne, lus dans ses tables internes ; null quand elle refuse cette lecture (il faut l'accès complet) : on lit alors comme
  // avant.
  async #columns() {
    try {
      const [tables, columns] = await Promise.all([this.#port.doc.fetchTable('_grist_Tables'), this.#port.doc.fetchTable('_grist_Tables_column')]);
      return columnIndex(tables, columns);
    } catch (error) {
      return null;
    }
  }

  // Les annuaires de `list` dont les colonnes renommées ont retrouvé leur nom. Seuls ceux qui ont des numéros (`refs`) demandent la lecture des colonnes ; un
  // sous-annuaire est une copie figée de ses personnes, il garde la définition de sa copie.
  async #followed(list) {
    const todo = list.filter(each => !isSub(each) && each.config.refs);
    const index = todo.length ? await this.#columns() : null;
    return index ? list.map(each => (todo.includes(each) ? { ...each, config: followRenames(each.config, each.table, index) } : each)) : list;
  }

  // La définition avec les numéros de colonne d'aujourd'hui, pour qu'un renommage ultérieur se suive ; telle quelle quand Grist refuse la lecture des colonnes.
  async #stamped(config, table) {
    const index = await this.#columns();
    return index ? stampRefs(config, table, index) : config;
  }

  // Un annuaire lu : { annuaire, config, schema, people, empties, tree, regroup, view }. `config` est celle que les écrans suivent (`effectiveConfig` : sans le
  // poste ni les niveaux quand l'option « postes et hiérarchie » est éteinte). Une lecture par table (celle des personnes et celles que ses niveaux et ses
  // champs suivent) ; `cache` (une Map) garde les tables lues, pour que le réglage, qui relit à chaque choix, ne les lise qu'une fois.
  async read(annuaire, knownSchema = null, cache = null) {
    if (isSub(annuaire)) return this.#readSub(annuaire);
    const schema = knownSchema || await this.schema();
    if (!schema[annuaire.table]) throw new MissingTable(annuaire.table);
    const config = placesConfig(effectiveConfig(annuaire.config), schema, annuaire.table);
    const data = {};
    const fetch = name => {
      if (!cache) return this.#port.doc.fetchTable(name);
      if (!cache.has(name)) cache.set(name, this.#port.doc.fetchTable(name));
      return cache.get(name);
    };
    await Promise.all([...tablesNeeded(config, annuaire.table, schema)].map(async name => { data[name] = await fetch(name); }));
    const people = buildPeople(config, annuaire.table, data, schema);
    // `empties` : les structures de la table des niveaux, même sans personne (l'option « afficher aussi les structures sans personne »)
    const empties = config.emptyStructures ? structureRows(config, annuaire.table, data, schema) : [];
    // `regroup` et `view` (22/12, « regrouper les établissements ») : l'arbre regroupé que le volet et l'organigramme montrent, quand un niveau choisit des
    // groupes
    const regroup = regroupState(config, annuaire.table, schema);
    return { annuaire, config, schema, people, empties, tree: buildTree(people, config.levels, annuaire.name, empties), regroup,
      view: buildView(people, config.levels, annuaire.name, empties, regroup), data, plan: planOf(config, annuaire.table, data) };
  }

  // Un sous-annuaire lu : sa copie (js/annuaire/annuaire-sub.js), sans toucher à la table des personnes ni lire le schéma du document : la copie porte le sien.
  // `data` est vide : rien dans la copie ne se modifie (les fiches se modifient dans l'annuaire d'origine) et « Ma présence » n'y a pas de colonne à lire.
  #readSub(annuaire) {
    const base = effectiveConfig(annuaire.config);
    // « Ma présence » se règle et se lit dans l'annuaire d'origine, le plan aussi (la copie ne porte pas les lieux)
    const config = { ...base, presence: { ...base.presence, on: false }, plan: { table: '', office: '', map: false } };
    const { people, schema, at } = unpackFiches(annuaire.fiches, config.levels.length);
    return { annuaire, config, schema, people, tree: buildTree(people, config.levels, annuaire.name), data: {}, copy: { at }, plan: null };
  }

  // Écrit la fiche d'une personne : `action` est l'`UpdateRecord` de js/annuaire/annuaire-edit.js (une ligne, les colonnes changées). Le geste vient du bouton
  // « Enregistrer » d'une fenêtre qui a dit ce qui change ; Grist répond par ses règles d'accès (une erreur dit pourquoi : la fenêtre la montre telle quelle).
  // Plusieurs actions d'un coup (le tracé des locaux : js/annuaire/annuaire-trace.js) : une liste d'actions, que Grist applique ensemble (une seule étape
  // d'annulation).
  update(action) {
    return this.#then(() => this.#port.doc.applyUserActions(Array.isArray(action[0]) ? action : [action]));
  }

  // Une table du document, en tableaux de colonnes (pour les exemples du réglage).
  table(name) { return this.#port.doc.fetchTable(name).then(aliased); }

  // Ajoute la colonne `name` (vide, du type `type` : « Text », « Ref:Personnes »…) à `table` : { id } (js/files/doc-tools.js). Le geste vient d'une fenêtre qui
  // a dit ce qui s'écrit (js/annuaire/annuaire-setup-path.js). Une référence montre la colonne `show` de sa table (le nom de la personne, pas son numéro).
  addColumn(table, name, type, show = '', choices = []) { return this.#then(() => this.#tools.addColumn(table, name, type, show, choices)); }

  // Crée la table `name` : { id, columns: [{ id, type }] }, avec son nom et son adresse e-mail (la table des personnes) ou les colonnes que la fenêtre a dites
  // (`columns`, « Nouveau > Répertoire… » : js/annuaire/repertoire-create.js). Le geste vient d'une fenêtre qui a dit ce qui s'écrit
  // (js/annuaire/annuaire-setup-table.js).
  addTable(name, columns = PEOPLE_COLUMNS) { return this.#then(() => this.#tools.addTable(name, columns)); }

  // Crée la table des lieux du plan `name` : { id, name, parent } (l'identifiant réel de la table, la colonne du nom, la colonne `Parent`). `Parent` s'ajoute
  // juste après, une référence à la table qu'on vient de créer qui montre `Name` (Grist ne connaît pas la table avant qu'elle naisse ; `visibleCol` : sans lui,
  // la colonne ne montrerait que des numéros, mesuré dans un vrai Grist : faits vérifiés, 200). Le geste vient d'une fenêtre qui a dit ce qui s'écrit
  // (js/annuaire/annuaire-setup-table.js) ; si `Parent` échoue, la table reste créée sans lui et l'erreur remonte.
  addPlanTable(name) {
    return this.#then(async () => {
      const made = await this.#tools.addTable(name, PLAN_COLUMNS);
      const shows = made.columns[0].id;
      const parent = await this.#tools.addColumn(made.id, PLAN_TABLE.parent, `Ref:${made.id}`, shows);
      return { id: made.id, name: shows, parent: parent.id };
    });
  }

  // Ce que Grist garde d'une colonne, pour changer son type ou ses valeurs (js/annuaire/annuaire-field-edit.js) : { ids (les numéros de ligne), cells, raw (le
  // texte de ses options, que le changement réécrit sans perdre les autres réglages) }, relus à l'instant ; une colonne qu'on ne trouve pas donne des cellules
  // vides.
  columnState(table, column) {
    return this.#then(async () => {
      const [data, tables, columns] = await Promise.all([this.#port.doc.fetchTable(table), this.#port.doc.fetchTable('_grist_Tables'),
        this.#port.doc.fetchTable('_grist_Tables_column')]);
      const parent = tables.id[tables.tableId.indexOf(table)];
      const at = columns.id.findIndex((ref, i) => columns.parentId[i] === parent && columns.colId[i] === column);
      return { ids: [...data.id], cells: Array.isArray(data[column]) ? [...data[column]] : [], raw: at >= 0 ? String(columns.widgetOptions[at] || '') : '' };
    });
  }

  // Écrit un changement de colonne : les actions de js/annuaire/annuaire-field-edit.js (`modifyActions`), en un seul lot. Le geste vient du bouton d'une
  // fenêtre qui a dit ce qui s'écrit ; Grist répond par ses règles d'accès (une erreur dit pourquoi : la fenêtre la montre telle quelle).
  modify(actions) {
    return this.#then(() => this.#port.doc.applyUserActions(actions));
  }

  #then(task) {
    const run = this.#queue.then(task);
    this.#queue = run.catch(() => {});
    return run;
  }

  // Crée l'annuaire `name` sur la table `table` : { annuaire } ; `TableDeclined` quand la personne refuse de créer `GFS_Directories`, `NameTaken` quand le nom
  // est pris.
  create({ name, table, config }) {
    return this.#then(async () => {
      const state = await this.#own.ready(ANNUAIRES_COLUMNS.map(column => column.id));
      const found = state.data ? annuairesOf(state.data) : [];
      if (found.some(each => sameName(each.name, name))) throw new NameTaken(name);
      const stamped = await this.#stamped(config, table);
      const result = await this.#port.doc.applyUserActions([addAction(this.#own.id, newRecord(name, table, stamped))]);
      const row = result && Array.isArray(result.retValues) ? result.retValues[0] : null;
      return { row, name: String(name).trim(), table, config: stamped, parent: '' };
    });
  }

  // Crée le sous-annuaire `name` : une ligne de `GFS_Directories` qui porte sa copie des personnes. `parent` : l'annuaire d'origine ; `sub` : { key, label,
  // values } ;
  // `read` : la lecture de l'annuaire d'origine. Rend { annuaire } (la ligne relue) ; `TableDeclined` quand la personne refuse de créer la table, `NameTaken`
  //   quand le nom est pris. La ligne n'est écrite qu'une fois les règles du partage en place (js/annuaire/annuaire-control.js : le verrou d'abord, la copie
  //   ensuite).
  createSub({ name, parent, sub, read, at }) {
    return this.#then(async () => {
      const state = await this.#own.ready(ANNUAIRES_COLUMNS.map(column => column.id));
      if ((state.data ? annuairesOf(state.data) : []).some(each => sameName(each.name, name))) throw new NameTaken(name);
      const { people, record } = subRecord({ name, parent, sub, read, at });
      const result = await this.#port.doc.applyUserActions([addAction(this.#own.id, record)]);
      const row = result && Array.isArray(result.retValues) ? result.retValues[0] : null;
      return { row, name: record.Name, table: record.Table, config: readConfig(record.Config), parent: record.Parent, fiches: record.Copy,
        count: people.length };
    });
  }

  // Reprend la copie d'un sous-annuaire (et la définition de son annuaire d'origine) : « Actualiser ». Rend { annuaire, count } ; ne crée jamais la table.
  refreshSub(annuaire, { parent, read, at }) {
    return this.#then(async () => {
      const state = await this.#own.existing(ANNUAIRES_COLUMNS.map(column => column.id));
      if (!state || !annuairesOf(state.data).some(each => each.row === annuaire.row)) throw new MissingTable(ANNUAIRES_TABLE);
      const { people, record } = refreshRecord({ sub: annuaire.config.sub, parent, read, at });
      await this.#port.doc.applyUserActions([updateAction(this.#own.id, annuaire.row, record)]);
      return { annuaire: { ...annuaire, table: record.Table, config: readConfig(record.Config), fiches: record.Copy }, count: people.length };
    });
  }

  // Supprime un sous-annuaire : sa ligne (la copie avec elle) et les lignes qui parlaient de lui (partages, placement, rangement), pour qu'un numéro de ligne
  // que Grist réutilise n'hérite d'aucun droit. Un annuaire principal ne se supprime pas d'ici.
  removeSub(annuaire, { shares = [], places = [], filing = [] } = {}) {
    return this.#then(async () => {
      if (!isSub(annuaire)) throw new Error('GFS : seul un sous-annuaire se supprime');
      const state = await this.#own.existing();
      if (!state || !annuairesOf(state.data).some(each => each.row === annuaire.row)) throw new MissingTable(ANNUAIRES_TABLE);
      const gone = (table, rows) => (rows.length ? [['BulkRemoveRecord', table, rows]] : []);
      await this.#port.doc.applyUserActions([...gone(SHARES_TABLE, shares), ...gone(PLACE_TABLE, places), ...gone(FILING_TABLE, filing),
        ['RemoveRecord', this.#own.id, annuaire.row]]);
    });
  }

  // Change les listes de diffusion d'un annuaire : `change` est une fonction des listes (js/annuaire/annuaire-lists.js : `upsertList`, `removeList`). La ligne
  // est relue juste avant d'écrire, et seule la colonne `Config` est réécrite avec les listes changées : deux administrateurs qui changent chacun une liste ne
  // s'écrasent pas (un réglage du même annuaire écrit entre-temps se garde). Rend les listes écrites ; ne crée jamais la table `GFS_Directories`.
  updateLists(annuaire, change) {
    return this.#then(async () => {
      const state = await this.#own.existing();
      const found = state ? annuairesOf(state.data).find(each => each.row === annuaire.row) : null;
      if (!found) throw new MissingTable(ANNUAIRES_TABLE);
      const lists = readLists(change(found.config.lists));
      await this.#port.doc.applyUserActions([updateAction(this.#own.id, annuaire.row, { Config: writeConfig({ ...found.config, lists }) })]);
      return lists;
    });
  }

  // Réécrit la définition d'un annuaire qui existe déjà (ses niveaux, ses champs, et sa table quand elle a changé) : ne crée jamais la table `GFS_Directories`.
  save(annuaire, config, table = annuaire.table) {
    return this.#then(async () => {
      const state = await this.#own.existing();
      if (!state || !annuairesOf(state.data).some(each => each.row === annuaire.row)) throw new MissingTable(ANNUAIRES_TABLE);
      const stamped = isSub(annuaire) ? config : await this.#stamped(config, table);
      await this.#port.doc.applyUserActions([updateAction(this.#own.id, annuaire.row, { Config: writeConfig(stamped), Table: table })]);
      return { ...annuaire, config: stamped, table };
    });
  }
}
