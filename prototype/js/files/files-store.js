// Les fichiers que GFS garde, côté données (contrats 6.6) : la table `GFS_Files`, une ligne par PDF, le fichier en pièce jointe Grist. Ce module ajoute,
// remplace, retire et lit un fichier ; il ne montre rien à la personne (les fenêtres et les phrases sont à js/files/kept-files.js) et ne parle à Grist que par
// le port de GFS et le cadre d'envoi (js/broker/transfer.js).
//
// Les règles : la table ne naît qu'avec l'accord de la personne, avant tout envoi (un refus ne laisse rien derrière lui) ; le fichier part d'abord, la ligne
// s'écrit ensuite (un envoi qui échoue n'ajoute aucune ligne) ; au moment d'écrire, la table est relue : ce qui a changé pendant que la personne décidait (un
// nom pris entre-temps, un fichier retiré par une autre personne) est pris en compte, pas écrasé. L'ancienne pièce jointe d'un fichier remplacé n'est plus
// citée par aucune cellule : Grist l'efface seul au bout de 7 jours (faits vérifiés 14). Les écritures se font l'une après l'autre.
//
// La corbeille (contrats 6.6, point 7) : mettre un fichier à la corbeille marque sa ligne (`SupprimeLe`, `SupprimePar`), rien ne s'efface et la pièce jointe
// reste citée ; le restaurer vide le marqueur ; seul « supprimer définitivement » retire la ligne. Un fichier à la corbeille ne compte plus pour les noms : un
// nouveau fichier peut reprendre son nom, et c'est le restauré qui prend alors un numéro. Ces gestes agissent sur des lignes qui existent déjà : ils ne créent
// jamais la table, donc ne demandent jamais son accord.
//
// La copie (« Dupliquer », Ctrl+C puis Ctrl+V) : une nouvelle ligne, un nouvel identifiant, le premier nom libre (« Nom (1).pdf »), et la même pièce jointe :
// la cellule de la copie cite le numéro de celle de l'original, Grist ne la duplique pas et la garde tant qu'une cellule la cite (mettre l'original à la
// corbeille, puis le supprimer pour de bon, n'ôte rien à la copie).

import { OwnTable } from './own-table.js';
import { filesNames, filesNamesOfColumns, filesTableColumns, filesColumnIds, stampColumnId, trashColumnIds, sameName, freeName, newId, newRecord,
  replacementRecord, trashRecord,
  restoreRecord } from './gfs-files.js';

const cell = (data, column, i) => (Array.isArray(data[column]) ? data[column][i] : undefined);
const text = value => (typeof value === 'string' ? value : '');

// La pièce jointe d'une cellule `content` (`Contenu` dans un document d'avant) : `['L', numéro, …]`, le premier numéro ; null quand il n'y en a pas.
function attachmentOf(value) {
  return Array.isArray(value) && value[0] === 'L' && Number.isInteger(value[1]) ? value[1] : null;
}

// Les fichiers d'une table lue : [{ row, id, name, ts, by, size, origin, attachment, trashed }]. Une ligne sans identifiant est ignorée (GFS ne sait pas la
// désigner). `trashed` : { ts, by } (la date du geste, son auteur) quand le fichier est à la corbeille, sinon null ; une table plus ancienne n'a pas ces
// colonnes : aucun fichier n'y est à la corbeille.
export function filesOf(data, names = filesNames()) {
  const files = [];
  const rows = (data && Array.isArray(data.id)) ? data.id : [];
  rows.forEach((row, i) => {
    const id = text(cell(data, names.id, i));
    const deleted = cell(data, names.deletedAt, i);
    const trashed = typeof deleted === 'number' && deleted > 0 ? { ts: deleted, by: text(cell(data, names.deletedBy, i)) } : null;
    const size = cell(data, names.size, i);
    if (id) files.push({ row, id, name: text(cell(data, names.name, i)), ts: cell(data, names.date, i), by: text(cell(data, names.author, i)),
      size: Number.isFinite(size) ? size : 0, origin: text(cell(data, names.origin, i)), attachment: attachmentOf(cell(data, names.content, i)), trashed });
  });
  return files;
}

const alive = file => !file.trashed;

// Le nom sous lequel un fichier REÇU se télécharge : celui que l'envoyeur lui a donné, sans chemin ni caractère de commande, et toujours en `.pdf` (GFS ne
// reçoit que des PDF : un nom en `.exe` ne sort pas d'ici, audit « contournement » du 11/11).
export function receivedName(name) {
  const clean = String(name ?? '').replace(/[\u0000-\u001f\u007f/\\]+/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+/, '').trim();
  if (!clean) return 'fichier.pdf';
  return /\.pdf$/i.test(clean) ? clean : `${clean}.pdf`;
}

export class FilesStore {
  #port;
  #consent;
  #tables = new Map();
  #transfer;
  #identity;
  #now;
  #queue = Promise.resolve();
  // `onAsk` de l'ajout en cours : la liste d'import dit « en attente de votre réponse » pendant la question de la table (js/explorer/import-work.js)
  #asking = null;

  // opts : { port ({ doc }), transfer (js/broker/transfer.js), consent() -> Promise<boolean> (créer la table ?), identity() -> l'adresse de la personne ou '',
  //   now()
  //   -> millisecondes }
  constructor({ port, transfer, consent, identity = () => '', now = () => Date.now() }) {
    this.#port = port;
    this.#transfer = transfer;
    this.#identity = identity;
    this.#now = now;
    this.#consent = async () => {
      const told = this.#asking;
      if (told) told(true);
      try { return await consent(); } finally { if (told) told(false); }
    };
  }

  // La table des fichiers sous les noms que le document utilise (`filesNames`, dits à l'ouverture, après la mise à jour des noms).
  get #table() {
    const names = filesNames();
    if (!this.#tables.has(names)) this.#tables.set(names, new OwnTable({ port: this.#port, name: names.table, columns: filesTableColumns(names),
      consent: this.#consent }));
    return this.#tables.get(names);
  }

  // Un seul geste d'écriture à la fois : le suivant part de la table telle que le précédent l'a laissée.
  #exclusive(task) {
    const run = this.#queue.then(task);
    this.#queue = run.catch(() => {});
    return run;
  }

  // Ajoute un PDF. `file` : l'objet File ; `name` : son nom pour GFS (avec « .pdf ») ; `decide(existant, copie)` : appelé seulement quand un fichier porte déjà
  // ce nom (`copie` : le nom libre « Nom (1).pdf »), rend 'replace' (le fichier existant garde sa place et prend ce contenu), 'both' (le nouveau prend le nom
  // de la copie) ou null (la personne renonce) ; `onUpload()` : appelé juste avant l'envoi ; `onProgress(part)` : la part envoyée, de 0 à 1 ; `onAsk(vrai |
  // faux)` : la question de la création de la table s'ouvre ou se ferme. Rend null si elle renonce, sinon { status: 'added' | 'replaced', id, name, row }.
  // TableDeclined quand la personne refuse de créer la table.
  add({ file, name, decide, onUpload = () => {}, onProgress = null, onAsk = null, origin = 'import' }) {
    return this.#exclusive(async () => {
      this.#asking = onAsk;
      let state;
      try { state = await this.#table.ready(filesColumnIds()); } finally { this.#asking = null; }
      const present = filesOf(state.data).filter(alive);
      const existing = present.find(other => sameName(other.name, name)) || null;
      const copy = freeName(name, present.map(other => other.name));
      const choice = existing ? await decide(existing, copy) : 'new';
      if (choice === null || choice === undefined) return null;
      // Le nom que Grist garde avec la pièce jointe est celui que la personne verra : celui du fichier remplacé, ou le nom libre d'une copie.
      const wanted = { replace: () => existing.name, both: () => copy, new: () => name }[choice]();
      onUpload();
      const attachment = await this.#transfer.upload(file, wanted, onProgress);
      return this.#write({ choice, existing, file, name: wanted, attachment, origin });
    });
  }

  // L'auteur écrit par Grist (js/files/gfs-files.js, `stampColumn`) : une table d'avant le reçoit au premier fichier ajouté, sans perdre les auteurs déjà
  // écrits. Seul un propriétaire change le schéma : pour un éditeur, l'ajout échoue sans bruit, et le fichier est ajouté comme avant (un propriétaire attribue
  // plus tard ceux qui n'ont pas d'auteur, js/sharing/authorless.js).
  async #stamp(state) {
    const id = stampColumnId();
    if (state.columns.some(column => sameName(column, id))) return;
    try { await this.#table.addColumn(id, state.columns); } catch (error) { /* la personne ne change pas le schéma */ }
  }

  // L'écriture, sur la table relue : un fichier à remplacer qui n'est plus là devient un fichier ajouté ; un nom pris entre-temps reçoit son numéro.
  async #write({ choice, existing, file, name, attachment, origin }) {
    const loaded = await this.#table.load();
    await this.#stamp(loaded);
    const fresh = filesOf(loaded.data).filter(alive);
    const values = { attachment, size: file.size, author: this.#identity(), now: this.#now(), origin };
    const target = choice === 'replace' ? fresh.find(other => other.id === existing.id) : null;
    const tableId = this.#table.id;
    if (target) {
      await this.#port.doc.applyUserActions([['UpdateRecord', tableId, target.row, replacementRecord(values)]]);
      return { status: 'replaced', id: target.id, name: target.name, row: target.row };
    }
    const taken = fresh.map(other => other.name);
    const kept = taken.some(other => sameName(other, name)) ? freeName(name, taken) : name;
    const id = newId();
    const result = await this.#port.doc.applyUserActions([['AddRecord', tableId, null, newRecord({ ...values, id, name: kept })]]);
    const row = result && Array.isArray(result.retValues) ? result.retValues[0] : null;
    return { status: 'added', id, name: kept, row };
  }

  // Copie un fichier : une ligne de plus, sous un nouvel identifiant et le premier nom libre, qui cite la même pièce jointe (aucun envoi : l'octet n'est pas
  // dupliqué). La copie est de la personne qui la fait, d'aujourd'hui ; son origine est celle de l'original. Rend { id, name, row }, ou null quand le fichier
  // n'est plus là ou est à la corbeille. Lève quand il n'a pas de contenu.
  copy(file) {
    return this.#exclusive(async () => {
      const state = await this.#table.existing(filesColumnIds());
      const all = state ? filesOf(state.data) : [];
      const found = all.find(other => other.id === file.id && !other.trashed);
      if (!found) return null;
      if (found.attachment === null) throw new Error('Ce fichier n’a pas de contenu.');
      const name = freeName(found.name, all.filter(alive).map(other => other.name));
      const id = newId();
      const record = newRecord({ id, name, attachment: found.attachment, size: found.size, author: this.#identity(), now: this.#now(), origin: found.origin });
      const result = await this.#port.doc.applyUserActions([['AddRecord', this.#table.id, null, record]]);
      return { id, name, row: result && Array.isArray(result.retValues) ? result.retValues[0] : null };
    });
  }

  // Change le nom d'un fichier (l'atelier PDF range l'original sous « Nom (avant).pdf » avant d'enregistrer la version finale sous le nom d'origine). Un nom
  // pris par un autre fichier qui n'est pas à la corbeille n'est pas écrasé : le fichier prend le premier nom libre, « Nom (1).pdf ». Rend { name }, ou null
  // quand le fichier n'est plus là (ou est à la corbeille).
  rename(file, name) {
    return this.#exclusive(async () => {
      const state = await this.#table.existing();
      const all = state ? filesOf(state.data) : [];
      const found = all.find(other => other.id === file.id && !other.trashed);
      if (!found) return null;
      const taken = all.filter(other => alive(other) && other.id !== found.id).map(other => other.name);
      const next = taken.some(other => sameName(other, name)) ? freeName(name, taken) : name;
      await this.#port.doc.applyUserActions([['UpdateRecord', this.#table.id, found.row, { [filesNames().name]: next }]]);
      return { name: next };
    });
  }

  // Met un fichier à la corbeille : sa ligne reste, marquée de la date et de l'auteur du geste (les deux colonnes sont ajoutées à une table plus ancienne) ;
  // rien ne s'efface. Rend false quand le fichier n'est plus là, ou y est déjà.
  trash(file) {
    return this.#exclusive(async () => {
      const state = await this.#table.existing(trashColumnIds());
      const found = state && filesOf(state.data).find(other => other.id === file.id);
      if (!found || found.trashed) return false;
      await this.#port.doc.applyUserActions([['UpdateRecord', this.#table.id, found.row, trashRecord({ now: this.#now(), author: this.#identity() })]]);
      return true;
    });
  }

  // Sort un fichier de la corbeille : le marqueur se vide, le fichier retrouve son dossier et ses favoris (le rangement n'a pas bougé). Un nom pris entre-temps
  // par un fichier qui n'est pas à la corbeille n'est pas écrasé : le restauré prend le premier nom libre, « Nom (1).pdf ». Rend { name, renamed }, ou null
  // quand le fichier n'est plus à la corbeille.
  restore(file) {
    return this.#exclusive(async () => {
      const state = await this.#table.existing();
      const all = state ? filesOf(state.data) : [];
      const found = all.find(other => other.id === file.id && other.trashed);
      if (!found) return null;
      const taken = all.filter(alive).map(other => other.name);
      const name = taken.some(other => sameName(other, found.name)) ? freeName(found.name, taken) : found.name;
      await this.#port.doc.applyUserActions([['UpdateRecord', this.#table.id, found.row,
        { ...restoreRecord(), ...(name === found.name ? {} : { [filesNames().name]: name }) }]]);
      return { name, renamed: name !== found.name };
    });
  }

  // Supprime pour de bon les fichiers `files`, s'ils sont toujours à la corbeille : un fichier restauré entre-temps, ou déjà supprimé, n'est pas touché. Leurs
  // pièces jointes, plus citées, seront effacées par Grist au bout de 7 jours (faits vérifiés 14). Rend le nombre de lignes retirées.
  empty(files) {
    return this.#exclusive(async () => {
      const state = await this.#table.existing();
      const ids = new Set(files.map(file => file.id));
      const rows = state ? filesOf(state.data).filter(other => other.trashed && ids.has(other.id)) : [];
      if (rows.length) await this.#port.doc.applyUserActions(rows.map(other => ['RemoveRecord', this.#table.id, other.row]));
      return rows.length;
    });
  }

  // Le contenu d'un fichier : { blob, name }. La ligne est relue (un fichier retiré par une autre personne, ou une cellule sans pièce jointe, est dit) ; rien
  // n'est écrit. Un fichier reçu d'un autre document (`file.received`, js/sharing/received-files.js) est lu dans sa table `GFS_Received*` (ou `GFS_Recus*`),
  // par le numéro de sa ligne.
  async download(file) {
    const stored = file.received ? await this.#port.doc.fetchTable(file.received.table) : (await this.#table.load()).data;
    // une table reçue a les colonnes de l'envoyeur, françaises ou anglaises (js/sharing/received-files.js)
    const found = filesOf(stored, file.received ? filesNamesOfColumns(Object.keys(stored || {})) :
      filesNames()).find(other => (file.received ? other.row === file.received.row : other.id === file.id));
    if (!found) throw new Error('Ce fichier n’est plus dans le document.');
    if (found.trashed) throw new Error('Ce fichier est à la corbeille.');
    if (found.attachment === null) throw new Error('Ce fichier n’a pas de contenu.');
    return { blob: await this.#transfer.download(found.attachment), name: file.received ? receivedName(found.name) : found.name };
  }
}
