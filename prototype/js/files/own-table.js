// Une table que GFS crée et écrit lui-même dans le document (`GFS_Filing`, contrats 6.4 ; `GFS_Files`, contrats 6.6) : la relire, la créer avec l'accord
// de la personne, lui ajouter une colonne absente. Un seul lieu pour ces règles, pour que chaque table de GFS les suive :
//   lire ne crée rien ; écrire relit d'abord, et ne crée la table qu'avec l'accord de la personne (6.2, point 1) ;
//   après `AddTable`, l'identifiant réel est relu (6.2, point 2) ; une colonne absente est ajoutée avant d'être écrite (6.1, point 3) : une seule colonne
//   inconnue annulerait tout le lot.
// Un document dont les tables de GFS portent encore leurs noms d'avant (js/files/gfs-names.js) n'en reçoit jamais une seconde à côté : tant que la mise à jour
// des noms n'a pas eu lieu (propriétaire absent, refus), GFS ne crée rien et n'ajoute aucune colonne.

import { isLegacyForm } from './gfs-names.js';
import { aliased } from '../sharing/helper-names.js';
import { applyAddingColumns, renamedForConflict } from './add-columns.js';

const sameName = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

// Qui veut savoir qu'une table de GFS vient de naître (js/files/page-tree.js range sa page sous celle de GFS) : `listener(tableId)`, appelé après chaque
// `AddTable` réussi ; ce qu'il lève ou rejette ne gêne jamais la création. Rend la fonction qui retire l'écoute.
const creationListeners = new Set();
export function onTableCreated(listener) {
  creationListeners.add(listener);
  return () => creationListeners.delete(listener);
}
function announceCreated(tableId) {
  for (const listener of creationListeners) {
    try { Promise.resolve(listener(tableId)).catch(() => {}); } catch (error) { /* une écoute ne gêne pas la création */ }
  }
}

// La personne a refusé de créer la table : rien ne s'installe, rien ne se range.
export class TableDeclined extends Error {
  code = 'GFS_TABLE_REFUSEE';
  constructor(table) {
    super(`La personne a refusé de créer la table ${table}.`);
    this.table = table;
  }
}

// La table est encore sous son nom d'avant : rien n'est créé ni ajouté, la mise à jour des noms doit passer d'abord. Comme un refus de la personne, pour qui
// l'attrape : rien n'a été écrit.
export class LegacyNames extends TableDeclined {
  code = 'GFS_NOMS_D_AVANT';
  constructor(table) {
    super(table);
    this.message = `La table ${table} porte encore ses noms d'avant : la mise à jour des noms de GFS doit passer d'abord.`;
  }
}

export class OwnTable {
  #port;
  #name;
  #columns;
  #consent;
  #tableId;
  #seen = null; // l'identifiant que Grist a donné à la table la dernière fois qu'elle a été lue ou créée ; null tant qu'elle n'a jamais été vue

  // `port` : { doc } (les interfaces brutes de Grist) ; `columns` : [{ id, type, … }] telles que `AddTable` les reçoit ; `consent()` : une promesse, `true`
  //   quand la personne accepte la création.
  constructor({ port, name, columns, consent }) {
    this.#port = port;
    this.#name = name;
    this.#columns = columns;
    this.#consent = consent;
    this.#tableId = name;
  }

  // L'identifiant que Grist a vraiment donné à la table (le nom voulu tant qu'elle n'est pas lue).
  get id() { return this.#tableId; }

  // La table a-t-elle été vue (lue ou créée) ? Un geste qui n'a pas à la créer peut alors s'afficher avant d'être écrit (js/explorer/pending.js).
  get known() { return this.#seen !== null; }

  // Une lecture qu'un autre a faite dit où en est la table : son identifiant réel, ou null quand elle n'existe pas.
  note(id) {
    this.#seen = id || null;
    if (id) this.#tableId = id;
  }

  // La table telle qu'elle est : { exists, columns, data, legacy }. Ne crée rien. `legacy` : elle est encore sous la forme d'avant (js/files/gfs-names.js). Une
  // table déjà vue est lue en même temps que la liste des tables qui confirme son nom (un aller-retour de réseau de moins avant chaque écriture) : la liste
  // fait foi, et la lecture d'avance est jetée si la table a changé de nom ou disparu. `data: false` : seulement l'existence et les colonnes (lues dans les
  // tables internes de Grist), jamais les lignes ; `data` vaut alors null. Pour une écriture qui n'a pas besoin des lignes : la corbeille garde la copie de
  // chaque fichier et grossit à chaque geste, la relire en entier avant chaque écriture coûtait des mégaoctets par fichier supprimé (fait 311).
  async load({ data: withData = true } = {}) {
    const known = this.#seen;
    const guess = withData && known !== null ? this.#port.doc.fetchTable(known).catch(() => null) : null;
    const tables = (await this.#port.doc.listTables()).map(String);
    const found = tables.find(name => sameName(name, this.#name));
    if (!found) {
      this.#seen = null;
      return { exists: false, columns: [], data: null, legacy: isLegacyForm(this.#name, tables) };
    }
    this.#tableId = found;
    this.#seen = found;
    const fetched = withData ? (guess && found === known && (await guess)) || (await this.#port.doc.fetchTable(found)) : null;
    const columns = withData ? Object.keys(fetched || {}) : await this.#columnIds(found);
    // Les colonnes d'aide d'une table que Sync+ tient gardent leur nom d'avant dans `columns` ; `data` les rend aussi sous celui d'arrivée
    // (js/sharing/helper-names.js).
    return { exists: true, columns, data: withData ? aliased(fetched) : null, legacy: isLegacyForm(this.#name, tables, columns) };
  }

  // Les colonnes de la table `tableId`, lues dans les tables internes de Grist (deux lectures qui partent ensemble, petites : une ligne par colonne du
  // document). Sans elles (accès refusé, table introuvable), la table est lue en entier : le résultat est le même, seulement plus lourd.
  async #columnIds(tableId) {
    const { doc } = this.#port;
    try {
      const [tables, columns] = await Promise.all([doc.fetchTable('_grist_Tables'), doc.fetchTable('_grist_Tables_column')]);
      const at = (tables.tableId || []).findIndex(name => sameName(name, tableId));
      if (at >= 0) {
        const ids = ['id'];
        (columns.id || []).forEach((_, i) => { if (columns.parentId[i] === tables.id[at] && columns.colId[i]) ids.push(String(columns.colId[i])); });
        return ids;
      }
    } catch (error) { /* le repli ci-dessous donne les mêmes colonnes */ }
    return Object.keys((await doc.fetchTable(tableId)) || {});
  }

  // La table prête à être écrite, relue juste avant, avec les colonnes `needed` : sans table, l'accord de la personne, puis la création. `created` : la table
  // vient de naître (ou la personne vient d'être interrogée) : ce que l'appelant a lu pendant ce temps est à relire.
  async ready(needed = [], { data = true } = {}) {
    let state = await this.load({ data });
    let created = false;
    if (state.legacy) throw new LegacyNames(this.#name);
    if (!state.exists) {
      created = true;
      if (!(await this.#consent())) throw new TableDeclined(this.#name);
      state = await this.load({ data }); // la table a pu naître pendant la question
      if (!state.exists) state = await this.#create();
    }
    for (const column of needed.filter(name => !state.columns.includes(name))) await this.addColumn(column);
    return created ? { ...state, created } : state;
  }

  // La table seulement si elle existe, relue juste avant, avec les colonnes `needed` ajoutées au besoin ; null sans table. Pour un geste sur une ligne qui y
  // est déjà (mettre un fichier à la corbeille, le restaurer) : un geste de ce genre ne crée jamais la table, et ne demande donc jamais son accord.
  async existing(needed = []) {
    const state = await this.load();
    if (!state.exists || state.legacy) return null;
    for (const column of needed.filter(name => !state.columns.includes(name))) await this.addColumn(column);
    return state;
  }

  // Ajoute une colonne que la table n'a pas encore, avec le type et la formule que `columns` lui donne. `present` : les colonnes de la table, quand l'appelant
  // les
  // connaît : une colonne qui porte `backfill` (la colonne d'avant dont elle reprend les valeurs, déclarée dans `columns`) naît alors en formule qui la
  //   recopie, puis devient la colonne ordinaire que Grist remplit à la création (mesuré le 09/11 : les valeurs restent), au lieu de naître vide.
  async addColumn(id, present = []) {
    const { backfill, id: columnId, type, ...rest } = this.#columns.find(column => column.id === id);
    const actions = backfill && present.includes(backfill)
      ? [['AddColumn', this.#tableId, id, { type, isFormula: true, formula: `$${backfill}` }], ['ModifyColumn', this.#tableId, id, rest]]
      : [['AddColumn', this.#tableId, id, { type, ...rest }]];
    await applyAddingColumns(this.#port.doc, actions); // une autre page qui l'ajoute au même instant ne laisse pas de seconde colonne (fait 335)
  }

  // La table naît avec toutes ses colonnes ; l'identifiant que Grist a vraiment donné est celui des écritures suivantes. Sauf quand une autre page vient de
  // créer la même table au même instant (fait 335) : Grist crée alors la seconde sous un nom libre, avec sa page et sa vue (`GFS_Neuve2`), et personne ne la
  // lit. Si le nom rendu est le nom demandé suivi de chiffres et que la table demandée existe, celle que CET appel vient de créer est retirée (par le nom que
  // Grist a rendu, page et vue avec elle : mesuré dans un vrai Grist), jamais annoncée, et la page continue sur la table qui existe.
  async #create() {
    const { doc } = this.#port;
    const result = await doc.applyUserActions([['AddTable', this.#name, this.#columns.map(({ backfill, ...column }) => column)]]);
    const made = result && Array.isArray(result.retValues) && result.retValues[0];
    const given = (made && made.table_id) || this.#name;
    if (renamedForConflict(this.#name, given) && (await this.#existsAsAsked())) return this.#adopt(given);
    this.#tableId = given;
    this.#seen = this.#tableId;
    if (!sameName(this.#tableId, this.#name)) console.warn(`GFS : Grist a nommé la table ${this.#tableId} au lieu de ${this.#name}`);
    announceCreated(this.#tableId);
    return { exists: true, columns: this.#columns.map(column => column.id), data: null };
  }

  // La table demandée existe-t-elle sous son nom exact (créée par une autre page) ?
  async #existsAsAsked() {
    return (await this.#port.doc.listTables()).map(String).some(name => sameName(name, this.#name));
  }

  // Retire la table en double que Grist a rendue et reprend la table qui existe : un retrait refusé laisse la table en trop (comme avant) sans gêner la suite.
  async #adopt(duplicate) {
    try { await this.#port.doc.applyUserActions([['RemoveTable', duplicate]]); }
      catch (error) { console.warn(`GFS : la table en double ${duplicate} n'a pas pu être retirée`, error); }
    const state = await this.load({ data: false });
    return { exists: true, columns: state.columns, data: null };
  }
}
