// Le dossier spécial « Pièces jointes de Grist » de l'explorateur (demande du porteur du 08/12, accord du 08/12 12:27) : à côté de la corbeille, un dossier que
// GFS ne range pas, qui MONTRE les fichiers que les colonnes « Pièces jointes » du document portent. Une table est un sous-dossier, une colonne est un
// sous-dossier de sa table, puis les fichiers. Rien n'est copié : la liste se lit dans les cellules, à chaque ouverture d'un dossier, une table à la fois, et
// ce que Grist ne donne pas à la personne (une table, une colonne, une ligne fermées par une règle d'accès) n'y est pas.
//
// Lecture seule : ces fichiers sont dans les cellules de Grist, ils se changent là. GFS les lit, les télécharge, et envoie un PDF à l'atelier. Les noms
// viennent de `_grist_Attachments` quand la personne peut la lire ; dès qu'une règle d'accès existe Grist la rend VIDE à qui n'est pas propriétaire (faits
// vérifiés 265) : les pièces s'y listent alors sans nom (« Pièce jointe n° 12 »).
//
// Les fonctions pures (`kindOf`, `readEntries`) s'essaient sous Node ; `PjFolder` lit avec les interfaces que l'explorateur lui donne.
//
// deps : { t, schema() -> Promise<schéma> (js/files/doc-tools.js), fetchTable(nom) -> Promise<colonnes>, download(numéro) -> Promise<Blob>, deliver(nom, blob)
//   (le fichier part sur l'ordinateur), restricted() (GFS n'a pas l'accès complet), notice(texte), changed() (la liste est à redessiner),
//   reader() ({ app, name, lock } : l'app qui lit les PDF, ou null : rien ne les lit), unlock(lock) (dit ce qui débloque l'app), readIn(reader, pièce, File)
//   (l'app reçoit le PDF : js/broker/openings.js `readPiece`) }

import { normalize } from '../ui/search.js';
import { downloadReason } from '../files/download-reason.js';
import { idsOf, rowName, fileColumns, namesOf } from '../files/attachment-cells.js';

export const PJ_APP = 'gfs.pj';

// La clé d'une ligne du dossier : « pj:Table.Colonne.ligne.pièce » (un identifiant de Grist ne porte ni point ni barre oblique).
export const pjKey = (table, column, row, attachment) => `pj:${table}.${column}.${row}.${attachment}`;

const IMAGES = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'tif', 'tiff', 'heic', 'heif', 'avif']);
const SHEETS = new Set(['xls', 'xlsx', 'xlsm', 'ods', 'csv', 'tsv']);
const EXTENSIONS = Object.freeze({ 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
  'text/plain': 'txt',
  'text/csv': 'csv', 'application/zip': 'zip' });

// Ce que le nom d'un fichier dit de lui : { type (« PDF », « PNG »… ; vide sans extension), icon, pdf (vrai, faux, ou null quand le nom ne le dit pas) }.
export function kindOf(name) {
  const match = /\.([A-Za-z0-9]{1,6})$/.exec(String(name || ''));
  if (!match) return { type: '', icon: 'doc', pdf: null };
  const extension = match[1].toLowerCase();
  let icon = 'doc';
  if (extension === 'pdf') icon = 'pdf';
  else if (IMAGES.has(extension)) icon = 'picture';
  else if (SHEETS.has(extension)) icon = 'grid';
  return { type: extension.toUpperCase(), icon, pdf: extension === 'pdf' };
}

// L'extension que dit le type d'un contenu, pour donner un nom complet à une pièce sans nom au téléchargement (rien quand on ne la connaît pas).
export const extensionOf = type => EXTENSIONS[String(type || '').split(';')[0].trim().toLowerCase()] || '';

// Un PDF commence par « %PDF » (les premiers octets suffisent : la visionneuse en tolère quelques-uns avant, jusqu'à 1 024).
export async function looksLikePdf(blob) {
  try { return (await blob.slice(0, 1024).text()).includes('%PDF-'); } catch { return false; }
}

// L'entrée de la liste pour une pièce, de la forme d'un fichier de l'explorateur (js/explorer/explorer-model.js) : elle ne se range, ne se déplace ni ne se
// supprime (`pj` la marque). `info` : ce que dit `_grist_Attachments` de la pièce, ou null.
function entryOf({ table, column, row, attachment, label, info, unnamed }) {
  const named = Boolean(info && info.name);
  const name = named ? info.name : unnamed(attachment);
  const kind = named ? kindOf(name) : { type: '', icon: 'doc', pdf: null };
  const folder = `${table}/${column}`;
  return { key: pjKey(table, column, row, attachment), app: PJ_APP, id: String(attachment), table, row, name, type: kind.type, typeInfo: null, known: false,
    family: '', icon: kind.icon, ts: info ? info.ts : null, by: '', folder, pinned: false, trashed: null, weight: info ? info.size : 0, pieces: [],
      search: normalize(`${name} ${table} ${column} ${label}`),
    pj: { table, column, row, attachment, label, named, pdf: kind.pdf } };
}

// Les fichiers d'une table : toutes ses colonnes « Pièces jointes », ligne par ligne. `layout` : { table, columns: [id] } (js/files/attachment-cells.js),
// `definition` : les colonnes du schéma de la table (pour le nom de la ligne), `data` : ce que `fetchTable` rend, `names` : `namesOf(meta)`, `unnamed(n)` : le
//   nom d'une pièce sans nom. Une pièce que Grist dit supprimée n'est pas montrée.
export function readEntries({ layout, definition, data, names, unnamed }) {
  const files = [];
  if (!data || !Array.isArray(data.id)) return files;
  for (const column of layout.columns) {
    if (!Array.isArray(data[column])) continue;
    data.id.forEach((row, index) => {
      for (const attachment of idsOf(data[column][index])) {
        const info = names.get(attachment) || null;
        if (info && info.gone) continue;
        files.push(entryOf({ table: layout.table, column, row, attachment, label: rowName(definition.columns, data, index, row), info, unnamed }));
      }
    });
  }
  return files;
}

// Sans le dossier (les essais de l'explorateur seul) : la vue n'existe pas, le volet n'en montre pas la ligne.
export const NO_PJ = Object.freeze({ facts: () => ({ available: false, phase: 'idle', reason: '', none: false, sweeping: false,
  of: () => ({ phase: 'unread', count: null, reason: '' }) }),
  folders: () => [], files: () => [], enter: async () => {}, visit: async () => {}, retry: async () => {}, readAll: async () => {}, open: async () => false,
    download: async () => false,
  reader: () => null });

const reasonOf = error => String((error && error.message) || error || '');

export class PjFolder {
  #o;
  // `phase` : 'idle' (jamais ouvert), 'reading' (le schéma se lit), 'ok', 'failed' (Grist refuse de le lire : `reason`), 'restricted' (pas l'accès complet)
  #phase = 'idle';
  #reason = '';
  #layout = []; // [{ table, columns }] : les tables qui ont une colonne « Pièces jointes »
  #schema = {};
  #tables = new Map(); // table -> { phase: 'reading' | 'ok' | 'failed', files, reason }
  #files = []; // les fichiers de toutes les tables lues, à jour
  #run = 0; // le numéro de la dernière lecture du schéma : une réponse plus ancienne est ignorée
  #reads = new Map(); // table -> le numéro de sa dernière lecture
  #sweeping = false; // « Partout » lit les tables qui ne l'étaient pas encore

  constructor(deps) { this.#o = deps; }

  // Ce que les dessins demandent : la phase, ce qui n'a pas pu se lire, « aucune colonne » (le schéma est lu et n'en a pas), et l'état d'un dossier.
  facts() {
    return { available: true, phase: this.#phase, reason: this.#reason, none: this.#phase === 'ok' && this.#layout.length === 0, sweeping: this.#sweeping,
      of: path => this.statusOf(path) };
  }

  // L'état du dossier `path` (« », « Table » ou « Table/Colonne ») : { phase: 'unread' | 'reading' | 'ok' | 'failed', count (ou null tant qu'il n'est pas lu),
  // reason }. La racine dit l'état du schéma.
  statusOf(path) {
    const [table, column] = String(path || '').split('/');
    if (!table) return { phase: this.#phase === 'ok' ? 'ok' : this.#phase, count: this.#layout.length || null, reason: this.#reason };
    const read = this.#tables.get(table);
    if (!read) return { phase: 'unread', count: null, reason: '' };
    const count = read.phase === 'ok' ? read.files.filter(file => !column || file.pj.column === column).length : null;
    return { phase: read.phase, count, reason: read.reason };
  }

  // Les chemins de tous les dossiers (une table, puis chacune de ses colonnes), lus ou non : le schéma suffit.
  folders() { return this.#layout.flatMap(item => [item.table, ...item.columns.map(column => `${item.table}/${column}`)]); }

  // Les fichiers des tables déjà lues.
  files() { return this.#files; }

  // On entre dans le dossier : le schéma se lit (jamais les données), ce qui avait été lu s'oublie. Sans l'accès complet rien ne se lit : la phase le dit.
  async enter() {
    const run = ++this.#run;
    this.#tables.clear();
    this.#reads.clear();
    this.#files = [];
    this.#layout = [];
    if (this.#o.restricted()) { this.#phase = 'restricted'; this.#o.changed(); return; }
    this.#phase = 'reading';
    this.#reason = '';
    this.#o.changed();
    try {
      const schema = await this.#o.schema();
      if (run !== this.#run) return;
      this.#schema = schema;
      this.#layout = fileColumns(schema);
      this.#phase = 'ok';
    } catch (error) {
      if (run !== this.#run) return;
      console.warn('GFS : les colonnes « Pièces jointes » du document ne se lisent pas', error);
      this.#phase = 'failed';
      this.#reason = reasonOf(error);
    }
    this.#o.changed();
  }

  // On ouvre le dossier `path` : la table qu'il nomme se lit (une seule, et de nouveau à chaque visite : la liste est celle de Grist à cet instant).
  async visit(path) {
    const table = String(path || '').split('/')[0];
    const layout = this.#layout.find(item => item.table === table);
    if (!layout || this.#phase !== 'ok') return;
    await this.#read(layout);
  }

  // Lit la table ; pendant une relecture la liste garde ce qu'elle montrait, un échec le dit sans rien casser.
  async #read(layout) {
    const { table } = layout;
    const mine = (this.#reads.get(table) || 0) + 1;
    this.#reads.set(table, mine);
    const before = this.#tables.get(table);
    if (!before || before.phase === 'failed') { this.#tables.set(table, { phase: 'reading', files: [], reason: '' }); this.#o.changed(); }
    try {
      const [data, meta] = await Promise.all([this.#o.fetchTable(table), this.#o.fetchTable('_grist_Attachments').catch(() => null)]);
      if (this.#reads.get(table) !== mine) return;
      const unnamed = number => this.#o.t('pj.unnamed', { n: number });
      const files = readEntries({ layout, definition: this.#schema[table], data, names: namesOf(meta), unnamed });
      this.#tables.set(table, { phase: 'ok', files, reason: '' });
    } catch (error) {
      if (this.#reads.get(table) !== mine) return;
      console.warn(`GFS : la table « ${table} » ne se lit pas`, error);
      this.#tables.set(table, { phase: 'failed', files: [], reason: reasonOf(error) });
    }
    this.#files = [...this.#tables.values()].flatMap(read => read.files);
    this.#o.changed();
  }

  // « Partout » (la recherche sort du dossier, js/explorer/explorer-scope.js) : toutes les tables à pièces jointes se lisent, une à la fois, celles qui ne
  // l'étaient pas encore ; la recherche couvre alors tout le document. Une table qui ne se lit pas est dite (la recherche ne la couvre pas).
  async readAll() {
    if (this.#phase !== 'ok' || this.#sweeping) return;
    this.#sweeping = true;
    this.#o.changed();
    try {
      for (const layout of this.#layout) if (!this.#tables.has(layout.table)) await this.#read(layout);
    } finally { this.#sweeping = false; }
    const failed = [...this.#tables.values()].filter(read => read.phase === 'failed').length;
    if (failed) this.#o.notice(this.#o.t('pj.sweepFailed', { n: failed }));
    this.#o.changed();
  }

  // Relit ce qui a échoué : le schéma s'il ne s'est pas lu, sinon la table du dossier `path`.
  retry(path) { return this.#phase === 'failed' || this.#phase === 'restricted' ? this.enter() : this.visit(path); }

  // Qui lit cette pièce : { app, name, lock } (l'app qui lit les PDF ; `lock` quand elle n'est pas prête), ou null (rien ne la lit : elle se télécharge). Une
  // pièce dont le nom dit qu'elle n'est pas un PDF ne se lit pas ; une pièce sans nom est jugée sur son contenu, à l'ouverture.
  reader(file) { return file.pj.pdf === false ? null : this.#o.reader(); }

  // Le geste principal (Entrée, double-clic) : « Ouvrir » dans l'app qui lit les PDF (demande du porteur du 08/12, contrats 5.4, point 8), sinon « Télécharger
  // ». Une app pas prête dit ce qui la débloque, sans rien télécharger. Rend vrai quand la pièce est partie (vers l'app ou l'ordinateur).
  async open(file) {
    const reader = this.reader(file);
    if (!reader) return this.download(file);
    if (reader.lock) { await this.#o.unlock(reader.lock); return false; }
    return this.#openInReader(file, reader);
  }

  // Lire : GFS télécharge lui-même la pièce (l'app ne reçoit aucun jeton), en fait un `File` à son nom et le donne à l'app. Un contenu qui n'est pas un PDF
  // (une pièce sans nom) se télécharge, avec la phrase qui le dit. L'échec dit sa raison ; l'explorateur reste ouvert.
  async #openInReader(file, reader) {
    const { t, notice } = this.#o;
    notice(t('files.reading', { name: file.name }));
    let blob;
    try { blob = await this.#o.download(file.pj.attachment); } catch (error) {
      console.warn('GFS : la pièce jointe ne se lit pas', error);
      notice(t('pj.readFailed', { name: file.name, reason: downloadReason(error, t) }));
      return false;
    }
    if (!(await looksLikePdf(blob))) { notice(t('pj.notPdf', { name: file.name })); return this.#deliver(file, blob); }
    const name = /\.pdf$/i.test(file.name) ? file.name : `${file.name}.pdf`;
    return this.#o.readIn(reader, file.pj.attachment, new File([blob], name, { type: 'application/pdf' }));
  }

  // « Télécharger » : la pièce part sur l'ordinateur sous son nom (une pièce sans nom reçoit l'extension que dit son contenu). Le serveur refuse ce que la
  // personne ne peut pas lire : la phrase le dit, rien n'est écrit.
  async download(file) {
    const { t, notice } = this.#o;
    notice(t('pj.downloading', { name: file.name }));
    let blob;
    try { blob = await this.#o.download(file.pj.attachment); } catch (error) {
      console.warn('GFS : la pièce jointe ne se télécharge pas', error);
      notice(t('pj.downloadFailed', { name: file.name, reason: downloadReason(error, t) }));
      return false;
    }
    return this.#deliver(file, blob);
  }

  // Pour le « Télécharger en ZIP » (js/explorer/download-control.js) : le contenu de la pièce, et l'extension que dit son type quand elle n'a pas de nom
  // lisible (comme `download`). Une erreur du serveur remonte : la tâche du ZIP la dit, avec sa raison.
  async fetch(file) {
    const blob = await this.#o.download(file.pj.attachment);
    return { blob, extension: file.pj.named ? '' : extensionOf(blob.type) };
  }

  #deliver(file, blob) {
    const extension = file.pj.named ? '' : extensionOf(blob.type);
    this.#o.deliver(extension ? `${file.name}.${extension}` : file.name, blob);
    return true;
  }
}
