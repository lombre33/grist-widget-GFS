// Les PDF des colonnes « Pièces jointes » du document, pour l'atelier PDF (demande du porteur du 08/12, retour sur le lot 1) : GFS les lit là où ils sont, sans
// les copier ; seul le PDF qu'on choisit est téléchargé, et il n'est écrit nulle part tant qu'on n'enregistre pas le travail. Ce que Grist montre fait foi,
// jamais ce que GFS devine : la liste vient des CELLULES que la personne peut lire (`fetchTable` ne rend pas une colonne ou une ligne fermée par une règle
// d'accès), et le téléchargement passe par le serveur, qui refuse une pièce que la personne ne peut plus atteindre (mesuré dans un vrai Grist, faits vérifiés
// 265).
//
// Les noms viennent de `_grist_Attachments` quand la personne peut la lire. Dès que le document a une règle d'accès, Grist la rend VIDE à qui n'est pas
// propriétaire
// (mesuré : éditeur et lecteur) : les pièces s'y listent alors sans nom (« Pièce jointe n° 12 »), et c'est le contenu qui dit si c'est un PDF, au choix. Une
// pièce dont le nom dit qu'elle n'en est pas un (une image, un tableur) n'est jamais proposée quand le nom est connu.
//
// `collectPdfs` est du code sans navigateur (essayé sous Node) ; la lecture est à `AttachmentPdfs`, que le contrôle de l'atelier crée avec les interfaces de
// GFS.

const isPdfName = name => /\.pdf$/i.test(String(name || ''));
const skipTable = id => /^(_grist_|GFS_)/i.test(id);

// Les numéros de pièces qu'une cellule cite : `['L', 3, 5]` (ou `[3, 5]`), rien pour une cellule vide ou qui n'en est pas une.
export function idsOf(cell) {
  if (!Array.isArray(cell)) return [];
  return cell.filter(item => Number.isInteger(item) && item > 0);
}

// Un nom lisible pour la ligne d'une table : la première colonne de texte (non calculée) qui dit quelque chose, sinon son numéro.
function rowName(columns, data, index, id) {
  for (const column of columns) {
    if (column.genre !== 'text' || column.formula) continue;
    const value = data[column.id] && data[column.id][index];
    if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 60);
  }
  return String(id);
}

// Les PDF possibles : [{ key, table, column, row, rowName, attachment, name (ou ''), size (ou 0) }], dans l'ordre des tables, des colonnes et des lignes.
// `schema` : { Table: { columns: [{ id, genre, formula }] } } (js/annuaire/annuaire-schema.js), `tables` : { Table: { id: [...], Colonne: [...] } } (ce que
// `fetchTable` rend), `meta` : la table des pièces en colonnes, ou null quand elle ne se lit pas.
export function collectPdfs({ schema, tables, meta }) {
  const named = new Map();
  if (meta && Array.isArray(meta.id)) {
    meta.id.forEach((id, i) => named.set(id, { name: String(meta.fileName[i] ?? ''), size: Number(meta.fileSize ? meta.fileSize[i] : 0) || 0,
      gone: Boolean(meta.timeDeleted && meta.timeDeleted[i]) }));
  }
  const found = [];
  for (const [table, definition] of Object.entries(schema)) {
    const data = tables[table];
    if (skipTable(table) || !data || !Array.isArray(data.id)) continue;
    for (const column of definition.columns.filter(each => each.genre === 'file')) {
      if (!Array.isArray(data[column.id])) continue;
      data.id.forEach((row, index) => {
        for (const attachment of idsOf(data[column.id][index])) {
          const info = named.get(attachment) || null;
          if (info && (info.gone || !isPdfName(info.name))) continue;
          found.push({ key: `${table}.${column.id}.${row}.${attachment}`, table, column: column.id, row, rowName: rowName(definition.columns, data, index, row),
            attachment,
            name: info ? info.name : '', size: info ? info.size : 0 });
        }
      });
    }
  }
  return found;
}

export class AttachmentPdfs {
  #o;

  // opts : { schema() -> Promise<schéma> (js/files/doc-tools.js), fetchTable(nom) -> Promise<colonnes>, download(numéro) -> Promise<Blob> (le cadre d'envoi) }
  constructor(opts) { this.#o = opts; }

  // Les PDF des colonnes « Pièces jointes » que la personne peut lire. Rend [] quand le document n'en a pas ; une lecture que Grist refuse fait échouer
  // l'appel.
  async list() {
    const schema = await this.#o.schema();
    const withFiles = Object.entries(schema).filter(([table, definition]) => !skipTable(table) && definition.columns.some(column => column.genre === 'file'));
    if (!withFiles.length) return [];
    const tables = {};
    for (const [table] of withFiles) tables[table] = await this.#o.fetchTable(table);
    let meta = null;
    try { meta = await this.#o.fetchTable('_grist_Attachments'); } catch (error) { meta = null; }
    return collectPdfs({ schema: Object.fromEntries(withFiles), tables, meta });
  }

  // Les octets d'une pièce choisie ; le serveur dit non à une pièce qui n'est plus lisible pour la personne (la phrase est celle de l'appelant).
  download(item) { return this.#o.download(item.attachment); }
}
