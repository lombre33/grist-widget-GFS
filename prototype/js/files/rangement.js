// La table du document où GFS retient ce qui vaut pour tout le document et le rangement des fichiers : `GFS_Filing` (contrats 6.4). Quatre sortes de lignes
// (la dernière, les dossiers suivis, plus bas) : la ligne réservée des apps installées (`@document` / `gfs` / `apps`, la valeur en JSON dans `Value`, contrats
// 7.4), la ligne-sonde qui apprend à GFS l'adresse de la personne (`@sonde`, ajoutée puis retirée aussitôt, 6.4 point 6) et une ligne par (personne, app,
// fichier) qui a un favori ou un dossier (6.4, point 1). GFS seul l'écrit, par sa propre connexion à Grist. Les règles d'une table de GFS (lire ne crée rien,
// 7.4 point 6 ; écrire relit d'abord et ne crée la table qu'avec l'accord de la personne, 6.2 point 1 ; l'identifiant réel relu après `AddTable`, 6.2 point 2 ;
// une colonne absente ajoutée avant d'être écrite, 6.1 point 3) sont celles de `OwnTable` (js/files/own-table.js).

import { OwnTable, TableDeclined } from './own-table.js';
import { appActions, carryOver, usable } from './app-filing.js';
import { readGfsFolderRows } from '../explorer/explorer-model.js';
import { lookValue } from './folder-looks.js';
import { spacePinActions } from './space-pins.js';
import { receivedPinActions } from './received-pins.js';
import { isReceivedPin, receivedPinId, receivedName } from '../sharing/received-folders.js';
import { DocumentNewer, STRUCTURE, STRUCTURE_ROW, isNewer, stamped, structureFrom } from './structure.js';
import { CHOICE_COLUMNS } from './app-choices.js';

export { TableDeclined, DocumentNewer };

export const TABLE = 'GFS_Filing';
export const RESERVED = Object.freeze({ User: '@document', App: 'gfs', File: 'apps' });
// La ligne-sonde : ajoutée puis retirée aussitôt, c'est elle seule que Grist remplit de l'adresse de la personne (formule déclenchée de `Address`, 6.4 point
// 6).
const PROBE = Object.freeze({ User: '@sonde' });
export const COLUMNS = Object.freeze([
  { id: 'User', type: 'Text' }, { id: 'App', type: 'Text' }, { id: 'File', type: 'Text' },
  { id: 'Favorite', type: 'Bool' }, { id: 'Folder', type: 'Text' }, { id: 'Collapsed', type: 'Bool' }, { id: 'Value', type: 'Text' },
  // Une formule déclenchée (`recalcWhen: 0` : à la création d'une ligne ; `recalcDeps: null` : jamais ensuite) : Grist y écrit `user.Email` pour la
  // ligne-sonde, rien pour les autres.
  { id: 'Address', type: 'Text', isFormula: false, formula: `user.Email if $User == '${PROBE.User}' else ''`, recalcWhen: 0, recalcDeps: null },
  // Le nom de la personne (22/12, choix du porteur « Oui, le nom ») : la même formule déclenchée sur `user.Name`, pour les apps qui déclarent `identite` (6.4,
  // point 6).
  { id: 'Name', type: 'Text', isFormula: false, formula: `(user.Name or '') if $User == '${PROBE.User}' else ''`, recalcWhen: 0, recalcDeps: null },
]);
// Les colonnes sans lesquelles la ligne réservée ne s'écrit pas, puis celles d'une ligne de rangement.
const REQUIRED = Object.freeze(['User', 'App', 'File', 'Value']);
// Les dossiers partagés « à jour » avec un document relié (11/11) : une ligne par (personne, document relié, dossier), `App` = FOLLOW_APP, `File` = l'export
// du lien, `Folder` = le chemin, `Value` = la liste JSON des fichiers du dossier au dernier passage (js/share-follow.js). Ni un fichier rangé ni un dossier
// gardé : `readGfsFiling` ne trouve aucun fichier sous cette app.
export const FOLLOW_APP = 'gfs-suivi';
const FOLLOW = Object.freeze(['User', 'App', 'File', 'Folder', 'Value']);
const followKey = (identity, link, path) => ({ User: identity, App: FOLLOW_APP, File: String(link), Folder: path });
const FILING = Object.freeze(['User', 'App', 'File', 'Favorite', 'Folder']);

const ANONYMOUS = 'anon@getgrist.com'; // l'adresse que Grist donne à quiconque n'est pas connecté

// Ce que Grist a écrit dans `Address`, ou '' quand ce n'est pas l'adresse d'une personne : rien, une erreur de la formule, l'anonyme de Grist, un nom réservé à
// GFS (en « @ »).
function addressOf(value) {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  return /^[^@\s]+@[^@\s]+$/.test(text) && text.toLowerCase() !== ANONYMOUS ? text : '';
}

// Le nom que Grist a écrit dans `Name` : sans chevrons, 120 signes au plus (la limite que le kit applique aussi), '' quand il n'y en a pas.
function nameOf(value) {
  return typeof value === 'string' ? value.replace(/[<>]/g, '').trim().slice(0, 120) : '';
}

function parseValue(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  try { return JSON.parse(text); } catch (error) { return null; }
}

// Une liste JSON de textes (les fichiers d'un dossier suivi), ou [] quand la cellule n'en est pas une.
function parseList(text) {
  const value = parseValue(text);
  return Array.isArray(value) ? value.map(String) : [];
}

// La ligne de `data` (une table telle que `fetchTable` la rend) dont les colonnes valent `values`, ou -1.
function findRow(data, values) {
  const rows = (data && data.id) || [];
  return rows.findIndex((rowId, i) => Object.keys(values).every(column => data[column] && data[column][i] === values[column]));
}

// Les numéros de toutes les lignes de `data` dont les colonnes valent `values`.
const rowsOf = (data, values) => ((data && data.id) || []).filter((rowId, i) => Object.keys(values).every(column => data[column] &&
  data[column][i] === values[column]));

// Les lignes-sondes que le retrait n'a pas enlevées et que la personne a laissées elle-même : celles dont `Address` est son adresse (celle de quelqu'un d'autre
// est à lui, il la retire à son tour). Sans adresse connue, aucune.
function leftProbes(data, address) {
  const me = String(address || '').toLowerCase();
  if (!me || !data || !data.User || !data.Address) return [];
  return data.id.filter((rowId, i) => data.User[i] === PROBE.User && String(data.Address[i] || '').trim().toLowerCase() === me);
}

// Le temps que GFS laisse passer, une fois lancé, avant de retirer en tâche de fond les lignes-sondes restées (la personne navigue déjà).
const SWEEP_DELAY = 8000;

// La ligne d'état d'un dossier que la personne garde sans fichier : ni app ni fichier (6.4, point 11).
const folderKey = (identity, path) => ({ User: identity, App: '', File: '', Folder: path });

// La ligne `rowId` de `data` est-elle en favori ?
const isFavorite = (data, rowId) => Array.isArray(data.Favorite) && data.Favorite[data.id.indexOf(rowId)] === true;

// Le favori d'un dossier qui se fond dans un dossier qui existe déjà : celui d'arrivée l'est aussi, si l'autre l'était (une ligne d'état d'arrivée est ajoutée
// quand le dossier n'en a pas : il n'existait que par ses fichiers). Rien quand le dossier qui arrive n'était pas en favori.
function followedPin(tableId, data, identity, from, to) {
  if (!rowsOf(data, { ...folderKey(identity, from), Favorite: true }).length) return [];
  const arrival = rowsOf(data, folderKey(identity, to));
  if (!arrival.length) return [['AddRecord', tableId, null, { ...folderKey(identity, to), Favorite: true }]];
  return arrival.filter(rowId => !isFavorite(data, rowId)).map(rowId => ['UpdateRecord', tableId, rowId, { Favorite: true }]);
}

// Les dossiers gardés qui changent de chemin (`moved` : [[de, vers]]) : leur ligne d'état change de chemin, sur place (le favori la suit) ; sans ligne, le
// chemin d'arrivée est gardé comme avant ; si le chemin d'arrivée a déjà sa ligne, celle du dossier qui arrive est retirée (le dossier d'arrivée garde ses
// partages, et devient favori si l'autre l'était).
function movedActions(tableId, data, identity, moved) {
  const actions = [];
  for (const [from, to] of moved) {
    const rows = rowsOf(data, folderKey(identity, from));
    const taken = findRow(data, folderKey(identity, to)) >= 0;
    if (!rows.length) { if (!taken) actions.push(['AddRecord', tableId, null, { ...folderKey(identity, to), Favorite: false }]); continue; }
    actions.push(...rows.map(rowId => (taken ? ['RemoveRecord', tableId, rowId] : ['UpdateRecord', tableId, rowId, { Folder: to }])));
    if (taken) actions.push(...followedPin(tableId, data, identity, from, to));
  }
  return actions;
}

// Les dossiers qui entrent dans les favoris (`pin`) ou en sortent (`unpin`) : la colonne « Favori » de leur ligne d'état, toutes leurs lignes ; un dossier qui
// n'en a pas (il n'existe que par ses fichiers) reçoit la sienne, dans `created`. Un dossier qui revient avec son apparence (`looks`) l'écrit dans `Value`.
function pinActions(tableId, data, identity, { pin, unpin, created, looks }) {
  const change = (paths, on) => paths.flatMap(path => rowsOf(data, folderKey(identity, path)).filter(rowId => isFavorite(data, rowId) !== on)
    .map(rowId => ['UpdateRecord', tableId, rowId, { Favorite: on }]));
  return [...change(pin, true), ...change(unpin, false), ...pin.filter(path => created.has(path)).map(path => ['AddRecord', tableId, null,
    { ...folderKey(identity, path), Favorite: true, ...(looks[path] ? { Value: lookValue(looks[path]) } : {}) }])];
}

// Les listes d'un lot de dossiers (voir `setFiling`) : sans doublon, vides quand elles manquent. Un dossier qui revient avec son apparence (Ctrl+Z d'une
// suppression, `looks`) écrit la cellule `Value` : la colonne est lue avec les autres, ou ajoutée (jamais écrire une colonne absente).
function folderBatch(folders) {
  const looks = folders.looks || {};
  const once = kind => [...new Set(folders[kind] || [])];
  // Un dossier reçu d'un autre document (« grp:<id> ») n'a pas de ligne d'état : son épingle est une ligne à part (js/files/received-pins.js).
  const [pin, unpin] = [once('pin'), once('unpin')];
  const recvPin = pin.filter(isReceivedPin).map(path => ({ id: receivedPinId(path), name: receivedName(receivedPinId(path)) }));
  const recvUnpin = unpin.filter(isReceivedPin).map(receivedPinId);
  const spacePin = folders.spacePin || [];
  return { add: once('add'), drop: once('drop'), pin: pin.filter(path => !isReceivedPin(path)), unpin: unpin.filter(path => !isReceivedPin(path)),
    moved: folders.moved || [],
    merged: folders.merged || [], spacePin, spaceUnpin: folders.spaceUnpin || [], recvPin, recvUnpin, extra: folders.extra || [], looks,
    columns: Object.keys(looks).length || spacePin.length || recvPin.length ? [...FILING, 'Value'] : FILING };
}

// Les actions sur les lignes d'état des dossiers gardés (`add`, `drop`, `moved`, `merged`, `pin`, `unpin` : voir `setFiling`) : celles qu'on retire (le favori
// part avec la ligne), celles qu'on ajoute (si le chemin n'a pas déjà sa ligne : en favori quand `pin` le nomme aussi), celles qui changent de chemin sur
// place, celles qui se fondent dans un dossier qui existe déjà, puis les favoris qui s'allument ou s'éteignent.
function folderActions(tableId, data, identity, { add, drop, moved, merged, pin, unpin, looks = {} }) {
  const removal = rowId => ['RemoveRecord', tableId, rowId];
  const fresh = [...new Set([...add, ...pin])].filter(path => !drop.includes(path) && findRow(data, folderKey(identity, path)) < 0);
  return [...drop.flatMap(path => rowsOf(data, folderKey(identity, path)).map(removal)),
    ...fresh.filter(path => !pin.includes(path)).map(path => (
      ['AddRecord', tableId, null, { ...folderKey(identity, path), Favorite: false, ...(looks[path] ? { Value: lookValue(looks[path]) } : {}) }])),
    ...movedActions(tableId, data, identity, moved),
    ...merged.flatMap(([from, to]) => [...followedPin(tableId, data, identity, from, to), ...rowsOf(data, folderKey(identity, from)).map(removal)]),
    ...pinActions(tableId, data, identity, { pin, unpin, created: new Set(fresh), looks })];
}

export class Rangement {
  #port;
  #table;
  #canWrite;
  #onIdentity;
  #appFilings;
  #appTables = new Map(); // une `OwnTable` par table d'app : elle retient l'identifiant vu, la lecture suivante part d'avance (js/files/own-table.js)
  #identity = null; // null : pas encore lue ; '' : lue, sans adresse de personne ; sinon l'adresse
  #name = ''; // le nom que Grist donne à la personne, lu avec son adresse ('' : aucun)
  #pending = null;
  #stamped = false; // le numéro de structure a été tenté (noté ou refusé) pendant cette ouverture
  #sweeping = false; // le retrait des lignes-sondes restées est programmé ou fait pendant cette ouverture

  // `port` : { doc } (les interfaces brutes de Grist) ; `consent()` : une promesse, true quand la personne accepte la création de la table ;
  // `canWrite()` : faux quand le document est en lecture seule (la sonde n'écrirait que des refus) ; `onIdentity(adresse)` : appelé quand GFS apprend l'adresse
  //   de la personne ; `appFilings()` : les rangements que les apps tiennent elles-mêmes et que GFS écrit (js/files/app-filing.js, `appFilingOf`), lus au
  //   moment
  //   de ranger.
  constructor({ port, consent, canWrite = () => true, onIdentity = () => {}, appFilings = () => [] }) {
    this.#port = port;
    this.#table = new OwnTable({ port, name: TABLE, columns: COLUMNS, consent });
    this.#canWrite = canWrite;
    this.#onIdentity = onIdentity;
    this.#appFilings = appFilings;
  }

  // La table du rangement existe-t-elle, d'après ce que GFS a lu ou écrit ? Sans elle, le premier geste de rangement pose une question (créer la table) : il ne
  // s'affiche pas avant d'être écrit (js/explorer/filing.js).
  get known() { return this.#table.known; }

  // La lecture des fichiers a vu la table du rangement sous ce nom (null : elle n'existe pas) : le geste suivant s'en sert sans la chercher.
  note(tableId) { this.#table.note(tableId); }

  // L'adresse de la personne, '' tant que GFS ne la connaît pas : son rangement est alors commun au document (contrats 6.4, point 4).
  get identity() { return this.#identity || ''; }

  // Le nom de la personne, lu en même temps que son adresse par la même ligne-sonde ('' tant que GFS ne l'a pas lu, sans nom, ou sans adresse).
  get personName() { return this.#name; }

  // Ce qui dit l'adresse sans rien refaire : la promesse de la sonde quand elle est en route, sinon ce que GFS en sait (`identity`). La lecture des fichiers
  // part sans attendre la sonde et ne l'attend qu'au moment de ranger (js/explorer/explorer-data.js).
  get learning() { return this.#pending || this.identity; }

  // Apprend l'adresse de la personne (6.4, point 6) : une ligne-sonde est ajoutée, Grist en remplit `Address`, GFS la lit et la retire. Une fois par
  // ouverture : la réponse, avec adresse ou sans, est gardée en mémoire (jamais dans le navigateur : une autre personne sur le même poste doit être reconnue).
  // Sans table (elle ne se crée pas ici), en lecture seule ou sur une erreur, rien n'est gardé et le geste suivant réessaie. Ne lève jamais : une adresse non
  // lue, c'est une personne inconnue.
  identify() {
    if (this.#identity !== null) return Promise.resolve(this.#identity);
    if (!this.#pending) {
      this.#pending = this.#probe()
        .then(found => this.#learn(found), error => {
          console.warn('GFS : l’adresse de la personne n’a pas pu être lue', error);
          return this.identity;
        })
        .finally(() => { this.#pending = null; });
    }
    return this.#pending;
  }

  // Les lignes-sondes que la personne a laissées dans le document (Grist refait la page entre l'ajout et le retrait, l'onglet se ferme : le retrait est perdu
  // et la ligne reste) : retirées d'un seul lot, et seulement s'il y en a. Rien sans adresse connue, sans droit d'écrire ni sur un document qu'une version plus
  // récente a préparé ; ni pendant qu'une sonde de cette page est en route. Rend le nombre de lignes retirées.
  async sweepProbes() {
    if (!this.#identity || this.#pending || !this.#canWrite()) return 0;
    const { exists, data } = await this.#table.load();
    if (!exists || isNewer(this.#structureIn(data).found)) return 0;
    const left = leftProbes(data, this.#identity);
    if (!left.length) return 0;
    await this.#port.doc.applyUserActions([['BulkRemoveRecord', this.#table.id, left]]);
    return left.length;
  }

  // Le retrait des lignes-sondes restées part en tâche de fond, une fois GFS lancé et pendant que la personne navigue (js/controller.js) : jamais au démarrage,
  // une seule fois par ouverture, et un échec ne se dit que dans la console (la ligne restera jusqu'à l'ouverture suivante).
  sweepLater(delay = SWEEP_DELAY) {
    if (this.#sweeping) return;
    this.#sweeping = true;
    setTimeout(() => this.sweepProbes().catch(error => console.warn('GFS : les lignes-sondes restées n’ont pas pu être retirées', error)), delay);
  }

  // `found` : { address, name } rendu par la sonde, ou null quand rien n'a pu être tenté. Le nom est retenu avant que l'adresse soit annoncée : l'app qui la
  // reçoit reçoit les deux.
  #learn(found) {
    if (found === null) return this.identity;
    this.#identity = found.address;
    this.#name = found.address ? found.name : '';
    if (found.address) this.#onIdentity(found.address);
    return found.address;
  }

  // La sonde : { address, name } que Grist a écrits dans `Address` et `Name` de la ligne ajoutée (l'adresse est '' si ce n'est pas celle d'une personne), ou
  // null quand rien ne peut être tenté (pas de table, lecture seule). Une colonne absente est ajoutée avant ; si `Name` ne peut pas l'être, le nom reste
  // inconnu sans que l'adresse en pâtisse.
  async #probe() {
    if (!this.#canWrite()) return null;
    const { exists, columns } = await this.#table.load();
    if (!exists || !columns.includes('User')) return null;
    const { doc } = this.#port;
    const tableId = this.#table.id;
    if (!columns.includes('Address')) await this.#table.addColumn('Address');
    if (!columns.includes('Name')) await this.#table.addColumn('Name').catch(error => console.warn('GFS : le nom de la personne ne peut pas être lu', error));
    const added = await doc.applyUserActions([['AddRecord', tableId, null, { ...PROBE }]]);
    const rowId = added && Array.isArray(added.retValues) ? added.retValues[0] : null;
    if (rowId == null) throw new Error(`AddRecord sur ${tableId} n’a renvoyé aucun identifiant de ligne`);
    try {
      const table = await doc.fetchTable(tableId);
      const at = (table.id || []).indexOf(rowId);
      // Une ligne qui n'est plus là (une autre page de la personne a retiré les lignes-sondes restées) ne dit rien : la personne n'est pas pour autant
      // inconnue.
      if (at < 0) return null;
      const address = addressOf(table.Address ? table.Address[at] : '');
      return { address, name: address && table.Name ? nameOf(table.Name[at]) : '' };
    } finally {
      // La ligne part sans que l'adresse l'attende : une écriture de plus à Grist, c'est un aller-retour de réseau (deux fois le prix d'une lecture) que
      // l'explorateur n'a pas à patienter pour une adresse déjà lue.
      doc.applyUserActions([['RemoveRecord', tableId, rowId]]).catch(error => console.warn('GFS : la ligne-sonde n’a pas pu être retirée', error));
    }
  }

  // Ce que la table dit : { exists, columns, rowId, raw, structure }. `raw` est la valeur JSON de la ligne réservée, ou null (pas de table, pas de ligne,
  // texte illisible) ; `structure` est le numéro de structure que le document a retenu (structure.js), ou null.
  async read() {
    const { exists, columns, data } = await this.#table.load();
    if (!exists) return { exists: false, columns: [], rowId: null, raw: null, structure: null };
    const at = findRow(data, RESERVED);
    return { exists: true, columns, rowId: at >= 0 ? data.id[at] : null, raw: at >= 0 && data.Value ? parseValue(data.Value[at]) : null,
      structure: this.#structureIn(data).found };
  }

  // Le numéro de structure que `data` (la table telle que `fetchTable` la rend, ou null) retient : { at, raw, found } (`at` : la ligne ou -1, `raw` : sa
  // valeur lue en JSON, `found` : le numéro ou null).
  #structureIn(data) {
    const at = findRow(data, STRUCTURE_ROW);
    const raw = at >= 0 && data.Value ? parseValue(data.Value[at]) : null;
    return { at, raw, found: structureFrom(raw) };
  }

  // Un document qu'une version plus récente a préparé ne s'écrit pas (structure.js) : l'erreur, avant tout geste.
  #guard(data) {
    const { found } = this.#structureIn(data);
    if (isNewer(found)) throw new DocumentNewer(found);
  }

  // Note le numéro de structure de cette version dans le document, après un geste qui a écrit dans la table : jamais avant (un geste refusé ne note rien),
  // jamais plus d'une fois par ouverture, et jamais en faisant échouer le geste (un document où la personne n'a pas le droit d'écrire les lignes `@document`
  // garde son rangement : GFS n'y note rien). La ligne se garde quand sa valeur porte autre chose (6.5, point 4) ; une valeur illisible n'est pas touchée.
  async #stamp(data) {
    if (this.#stamped) return;
    this.#stamped = true;
    const { at, raw, found } = this.#structureIn(data);
    if (found === STRUCTURE || (at >= 0 && raw === null)) return;
    const record = { Value: JSON.stringify(stamped(raw)) };
    const tableId = this.#table.id;
    try {
      await this.#port.doc.applyUserActions([at >= 0 ? ['UpdateRecord', tableId, data.id[at], record] :
        ['AddRecord', tableId, null, { ...STRUCTURE_ROW, ...record }]]);
    } catch (error) {
      console.warn('GFS : le numéro de structure n’a pas pu être noté dans le document', error);
    }
  }

  // La table prête à être écrite (js/files/own-table.js), avec les colonnes `needed`. La personne est reconnue avant la première écriture. Lève `DocumentNewer`
  // pour un document qu'une version plus récente a préparé.
  async #ready(needed) {
    const state = await this.#table.ready(needed);
    this.#guard(state.data);
    await this.identify();
    return state;
  }

  // Écrit la ligne réservée : relit, applique `mutate(raw) -> nouvelle valeur`, écrit. Rend la valeur écrite. Sans table : demande l'accord, puis la crée.
  async update(mutate) {
    const { data } = await this.#ready(REQUIRED);
    const at = findRow(data, RESERVED);
    const next = mutate(at >= 0 && data.Value ? parseValue(data.Value[at]) : null);
    const record = { Value: JSON.stringify(next) };
    const tableId = this.#table.id;
    await this.#port.doc.applyUserActions([at >= 0 ? ['UpdateRecord', tableId, data.id[at], record] :
      ['AddRecord', tableId, null, { ...RESERVED, ...record }]]);
    await this.#stamp(data);
    return next;
  }

  // Les dossiers que la personne partage « à jour » : [{ link, path, ids }] (`ids` : les fichiers du dossier au dernier passage). Sans table, ou sans la
  // colonne des valeurs : rien.
  async followed() {
    const { exists, columns, data } = await this.#table.load();
    if (!exists || FOLLOW.some(column => !columns.includes(column))) return [];
    await this.identify();
    const identity = this.identity;
    return data.id.map((rowId, i) => ({ user: data.User[i], app: data.App[i], link: String(data.File[i] || ''), path: String(data.Folder[i] || ''),
      ids: parseList(data.Value[i]) }))
      .filter(row => row.user === identity && row.app === FOLLOW_APP && row.link && row.path).map(({ link, path, ids }) => ({ link, path, ids }));
  }

  // Suit le dossier `path` pour le lien `link` (ou met à jour ses fichiers, `ids`). Sans la table du rangement, rien n'est écrit et rien n'est demandé (un
  // dossier d'espace peut n'en avoir aucune) : rend false.
  async follow(link, path, ids) {
    const state = await this.#table.existing(FOLLOW);
    if (!state || isNewer(this.#structureIn(state.data).found)) return false;
    await this.identify();
    const key = followKey(this.identity, link, path);
    const at = findRow(state.data, key);
    const record = { Value: JSON.stringify(ids) };
    const tableId = this.#table.id;
    await this.#port.doc.applyUserActions([at >= 0 ? ['UpdateRecord', tableId, state.data.id[at], record] :
      ['AddRecord', tableId, null, { ...key, ...record }]]);
    return true;
  }

  // Ne suit plus le dossier `path` pour le lien `link` (ses lignes s'en vont). Rend le nombre de lignes retirées.
  async unfollow(link, path) {
    const { exists, data } = await this.#table.load();
    if (!exists || isNewer(this.#structureIn(data).found)) return 0;
    await this.identify();
    const rows = rowsOf(data, followKey(this.identity, link, path));
    if (rows.length) await this.#port.doc.applyUserActions(rows.map(rowId => ['RemoveRecord', this.#table.id, rowId]));
    return rows.length;
  }

  // Les raccourcis de la personne (js/files/shortcuts.js) : une ligne de plus du rangement, sous l'app `gfs-shortcut`. `make({ data, tableId, identity })` rend
  // les actions d'après la table relue ; sans table, l'accord de la personne est demandé comme pour tout rangement (`TableDeclined` s'il est refusé). Rend true
  // quand un lot est parti. Un raccourci est à la personne seule : sans son adresse, rien ne s'écrit (`false`).
  writeShortcuts(make) { return this.#writeRows(make); }

  // Les fichiers que la personne suit (js/files/watching.js) : une ligne de plus du rangement, sous l'app `gfs-watch`. Mêmes règles que les raccourcis.
  writeWatch(make) { return this.#writeRows(make); }

  // L'apparence des dossiers de la personne (js/files/folder-looks.js) : la valeur de la ligne d'état du dossier. Mêmes règles que les raccourcis : l'accord
  // pour créer la table, rien sans l'adresse de la personne (l'apparence est à elle seule), true quand un lot est parti.
  writeLooks(make) { return this.#writeRows(make); }

  // Les choix de la personne dans les apps (js/files/app-choices.js) : la table du rangement telle qu'elle est, et l'adresse de la personne. Ne crée rien et
  // n'écrit aucune colonne ; sans table, sans les colonnes des choix ou sur une table encore sous ses noms d'avant : `data` est null.
  async readChoiceRows() {
    const { exists, columns, data, legacy } = await this.#table.load();
    if (!exists || legacy || CHOICE_COLUMNS.some(column => !columns.includes(column))) return { data: null, identity: '' };
    await this.identify();
    return { data, identity: this.identity };
  }

  // Une ligne réservée du document autre que celle des apps (`@document` / `gfs` / `file`, par exemple le thème du document : js/theme/theme-layers.js) : sa
  // valeur JSON, ou null (pas de table, pas de ligne, texte illisible). Ne crée rien, n'écrit rien et ne demande pas l'adresse : tout le monde la lit.
  async readReserved(file) {
    const { exists, data } = await this.#table.load();
    if (!exists || !data || !data.Value) return null;
    const at = findRow(data, { User: RESERVED.User, App: RESERVED.App, File: file });
    return at >= 0 ? parseValue(data.Value[at]) : null;
  }

  // Pose (`value`) ou retire (null) la ligne réservée `file` ; sans table, l'accord de la personne est demandé comme pour tout rangement (`TableDeclined` s'il
  // est refusé). Rend true quand un lot est parti. Réservé aux propriétaires par les règles de « Partagé » (contrats 11.4, point 2) : Grist refuse aux autres.
  async writeReserved(file, value) {
    const state = await this.#ready([...FILING, 'Value']);
    const key = { User: RESERVED.User, App: RESERVED.App, File: file };
    const at = findRow(state.data, key);
    const tableId = this.#table.id;
    if (value === null) {
      if (at < 0) return false;
      await this.#port.doc.applyUserActions([['RemoveRecord', tableId, state.data.id[at]]]);
      return true;
    }
    const record = { Value: JSON.stringify(value) };
    await this.#port.doc.applyUserActions([at >= 0 ? ['UpdateRecord', tableId, state.data.id[at], record] :
      ['AddRecord', tableId, null, { ...key, ...record }]]);
    await this.#stamp(state.data);
    return true;
  }

  // Écrit les choix de la personne : une ligne de plus du rangement, sous l'app `gfs-choix`. Mêmes règles que les raccourcis (l'accord pour créer la table,
  // rien sans l'adresse de la personne : `false`).
  writeChoices(make) { return this.#writeRows(make); }

  async #writeRows(make) {
    const state = await this.#ready([...FILING, 'Value']);
    if (!this.identity) return false;
    const actions = make({ data: state.data, tableId: this.#table.id, identity: this.identity });
    if (!actions.length) return false;
    await this.#port.doc.applyUserActions(actions);
    await this.#stamp(state.data);
    return true;
  }

  // La table du rangement telle qu'elle est, sans la créer ni poser de question : null quand elle manque ou qu'une colonne du rangement lui manque (aucune
  // n'est ajoutée ici). Pour ce qui ne vaut pas qu'on dérange la personne.
  async #loaded() {
    const state = await this.#table.load();
    if (!state.exists || FILING.some(column => !state.columns.includes(column)) || isNewer(this.#structureIn(state.data).found)) return null;
    await this.identify();
    return state;
  }

  // Les rangements que les apps tiennent elles-mêmes et que GFS écrit, pour celles dont la table est là avec ses colonnes (js/files/app-filing.js) : une Map,
  // app -> { filing, tableId, data }. Pour les autres (la table n'est pas née, une colonne manque), GFS range comme avant, dans `GFS_Filing`. Les tables des
  // apps se lisent toutes ensemble : un aller-retour de réseau pour toutes, non un par app.
  async #appTargets() {
    const found = await Promise.all(this.#appFilings().map(async filing => {
      if (!this.#appTables.has(filing.table)) this.#appTables.set(filing.table, new OwnTable(
        { port: this.#port, name: filing.table, columns: [], consent: async () => false }));
      const table = this.#appTables.get(filing.table);
      const { data } = await table.load();
      return usable(filing, data) ? [filing.app, { filing, tableId: table.id, data }] : null;
    }));
    return new Map(found.filter(Boolean));
  }

  // Les lignes d'état des dossiers de la personne, relues : [{ id, path }] (un dossier de « Moi » se désigne dans les partages par le numéro de sa ligne,
  // js/sharing/folder-identity.js). Sans la table : aucune.
  async folderRows() {
    const state = await this.#loaded();
    return state ? readGfsFolderRows(state.data, this.identity) : [];
  }

  // Le numéro de la ligne d'état de chaque dossier de `paths` : une Map chemin -> numéro. `create` : le dossier qui n'a pas de ligne en reçoit une (aux deux
  // endroits, comme un dossier gardé sans fichier : ici et chez l'app qui tient une ligne d'état) ; sans cela, les dossiers sans ligne manquent à la Map.
  async folderIds(paths, create = false) {
    if (create && paths.length) await this.setFiling([], { add: paths, quiet: true });
    const rows = await this.folderRows();
    return new Map(paths.map(path => [path, (rows.find(row => row.path === path) || {}).id]).filter(([, id]) => id !== undefined));
  }

  // Range des fichiers pour la personne que Grist connaît (`identity`, ou '' quand son adresse n'est pas lue : le rangement est alors commun au document, 6.4
  // point 4) : la ligne de chaque (personne, app, fichier) est mise à jour si elle existe, ajoutée sinon. `entries` : [{ app, file, pinned, folder }], le
  // dossier en chemin normalisé. **Les fichiers d'une app qui tient son rangement et le laisse écrire (6.4, point 8) sont rangés dans la table de l'app**, pas
  // ici ; ce que `GFS_Filing` disait déjà d'elle passe alors chez elle, dans le même lot.
  // `folders` : { add, drop, moved, merged, pin, unpin, extra, quiet }, les dossiers que la personne garde sans fichier (6.4, point 11) :
  // - `add` : les chemins à garder (une ligne chacun, s'il n'y en a pas déjà, ici et chez chaque app qui a une ligne d'état de dossier) ;
  // - `drop` : ceux à ne plus garder (toutes leurs lignes) ;
  // - `moved` : [[de, vers]], un dossier gardé qui change de chemin : sa ligne d'état est **changée sur place** ici (son numéro, que les partages portent, ne
  //   change pas ; js/sharing/folder-identity.js), et retirée puis ajoutée chez l'app ;
  // - `merged` : [[de, vers]], un dossier gardé qui se fond dans un dossier qui existe déjà : sa ligne est retirée (le dossier d'arrivée garde ses partages,
  //   ceux du dossier qui arrive ne le suivent pas ; son favori, lui, passe au dossier d'arrivée) ;
  // - `pin`, `unpin` : les dossiers qui entrent dans les favoris ou en sortent (la colonne « Favori » de leur ligne d'état, créée au besoin) ;
  // - `spacePin`, `spaceUnpin` : un espace ou un de ses dossiers qui entre dans les favoris ou en sort (une ligne `gfs-espaces`, js/files/space-pins.js) ;
  //   un chemin « grp:<id> » dans `pin` ou `unpin` est un dossier reçu d'un autre document : une ligne `gfs-dossiers-recus` (js/files/received-pins.js) ;
  // - `extra` : des actions de plus (les partages et les liens de ces dossiers) pour le même lot ;
  // - `quiet` : sans la table, rien n'est écrit et rien n'est demandé.
  // Relit d'abord ; fichiers et dossiers partent dans un seul lot, que Grist rejoue en entier ou pas du tout : un dossier déplacé n'est jamais rangé à moitié.
  // Rend true quand le lot est parti.
  async setFiling(entries, folders = {}) {
    const batch = folderBatch(folders);
    if (!entries.length && ['add', 'drop', 'moved', 'merged', 'pin', 'unpin', 'spacePin', 'spaceUnpin', 'recvPin',
      'recvUnpin'].every(kind => !batch[kind].length)) return false;
    // La table du rangement et celles des apps se lisent en même temps. Quand la table du rangement vient de naître (la personne a été interrogée entre-temps),
    // ce que les apps ont rendu peut avoir vieilli : leurs tables se relisent.
    const [state, firstTargets] = await Promise.all([folders.quiet === true ? this.#loaded() : this.#ready(batch.columns), this.#appTargets()]);
    if (!state) return false;
    const targets = state.created ? await this.#appTargets() : firstTargets;
    const actions = this.#actionsOf(state.data, targets, entries, batch);
    if (!actions.length) return false;
    await this.#port.doc.applyUserActions(actions);
    await this.#stamp(state.data);
    return true;
  }

  // Les actions d'un lot de rangement : les lignes des fichiers dans `GFS_Filing` (ceux des apps qui tiennent leur rangement vont chez elles), les lignes
  // d'état des dossiers, ce que les apps tiennent, puis les actions de plus (`extra`).
  #actionsOf(data, targets, entries, { add, drop, moved, merged, pin, unpin, spacePin, spaceUnpin, recvPin, recvUnpin, extra, looks }) {
    const identity = this.identity;
    const tableId = this.#table.id;
    const actions = entries.filter(({ app }) => !targets.has(app)).map(({ app, file, pinned, folder }) => {
      const key = { User: identity, App: app, File: String(file) };
      const at = findRow(data, key);
      const record = { Favorite: pinned === true, Folder: folder || '' };
      return at >= 0 ? ['UpdateRecord', tableId, data.id[at], record] : ['AddRecord', tableId, null, { ...key, ...record }];
    });
    actions.push(...folderActions(tableId, data, identity, { add, drop, moved, merged, pin, unpin, looks }),
      ...spacePinActions({ data, tableId, identity }, { pin: spacePin, unpin: spaceUnpin }), // les espaces en favori : leurs lignes, à elles (6.4 point 11)
      ...receivedPinActions({ data, tableId, identity }, { pin: recvPin, unpin: recvUnpin })); // les dossiers reçus de même
    // Chez une app, un dossier déplacé est une ligne d'état retirée puis ajoutée : son numéro ne désigne rien dans les partages.
    const batch = { entries, add: [...add, ...moved.map(([, to]) => to)], drop: [...drop, ...moved.map(([from]) => from), ...merged.map(([from]) => from)] };
    for (const [app, target] of targets) actions.push(...this.#appBatch(app, target, batch, { tableId, data }, identity));
    return [...actions, ...extra];
  }

  // Les actions d'un lot pour une app qui tient son rangement : ses fichiers du lot, les dossiers gardés ou retirés, et ce que `GFS_Filing` disait d'elle
  // (`carryOver`), que le lot reprend sans le doubler.
  #appBatch(app, target, { entries, add, drop }, gfs, identity) {
    const own = entries.filter(entry => entry.app === app).map(({ file, pinned, folder }) => ({ file, pinned, folder }));
    const carried = carryOver(target.filing, target, gfs, identity);
    const named = new Set(own.map(entry => String(entry.file)));
    const folders = [...new Set([...add, ...carried.folders.filter(path => !drop.includes(path))])];
    return [...appActions(target.filing, target.tableId, target.data, identity, {
      entries: [...own, ...carried.entries.filter(entry => !named.has(entry.file))], add: folders, drop }), ...carried.removed];
  }
}
