// Un fichier ZIP fait à la main, sans compression (méthode « stocké ») : l'atelier PDF y range les images des pages (lot 2b) et l'explorateur les fichiers d'un
// dossier ou d'un choix (« Télécharger en ZIP », demande du porteur du 10/12), pour qu'un seul téléchargement les porte tous. Les fichiers qu'on y met (PDF,
// images, pièces jointes) sont déjà compressés : compresser de plus ne gagnerait presque rien. Du code sans écran ni bibliothèque (essayé sous Node). Les noms
// sont en UTF-8 (bit 11 des drapeaux) ; la date d'une entrée est la sienne, sinon celle de `now`.
//
// Deux façons de faire le même fichier : `makeZip` (les octets de chaque fichier en mémoire, un seul `Uint8Array` à la sortie : de quoi faire quelques images)
// et `zipBlob` (chaque fichier est un `Blob` que le navigateur garde où il veut, y compris sur le disque ; le ZIP est un `Blob` de morceaux : en-tête, fichier,
// en-tête, fichier… Seule la somme de contrôle d'un fichier se lit, par morceaux : jamais plus d'un morceau de fichier dans la mémoire du script). Limite du
// format sans extension « zip64 » : 65 535 entrées et 4 Gio ; `planParts` coupe un lot trop gros en plusieurs ZIP avant d'y arriver.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

// La somme de contrôle se calcule par morceaux : `state` part de 0xffffffff, et se termine par `finish`.
const crcUpdate = (state, bytes) => {
  let crc = state;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return crc;
};
const crcFinish = state => (state ^ 0xffffffff) >>> 0;

export function crc32(bytes) { return crcFinish(crcUpdate(0xffffffff, bytes)); }

// La somme de contrôle d'un `Blob`, lue par morceaux (la mémoire ne tient jamais le fichier entier).
export async function crc32OfBlob(blob) {
  const reader = blob.stream().getReader();
  let state = 0xffffffff;
  for (let part = await reader.read(); !part.done; part = await reader.read()) state = crcUpdate(state, part.value);
  return crcFinish(state);
}

// L'heure et la date au format du ZIP (MS-DOS : deux secondes de pas, années depuis 1980).
function dosStamp(now) {
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  return { time, date };
}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const FLAGS = 0x0800; // noms en UTF-8
const DIR_ATTR = 0x10; // « dossier » pour le système de fichiers de MS-DOS

export const MAX_ENTRIES = 0xffff;
export const MAX_BYTES = 0xffffffff;
// Un ZIP d'au plus 2 Gio : ce qu'un navigateur garde d'un seul `Blob` sans peine ; un lot plus gros se coupe en plusieurs ZIP.
export const PART_BYTES = 2 * 1024 * 1024 * 1024;

// Ce que le format ne porte pas : `kind` vaut 'count' (plus de 65 535 entrées) ou 'size' (4 Gio).
export class ZipLimitError extends Error {
  constructor(kind) {
    super(`Un ZIP ne tient pas ce lot (${kind}).`);
    this.kind = kind;
  }
}

function localHeader({ name, crc, size, stamp }) {
  const out = new Uint8Array(30 + name.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, LOCAL, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, FLAGS, true);
  view.setUint16(8, 0, true); // stocké
  view.setUint16(10, stamp.time, true);
  view.setUint16(12, stamp.date, true);
  view.setUint32(14, crc, true);
  view.setUint32(18, size, true);
  view.setUint32(22, size, true);
  view.setUint16(26, name.length, true);
  out.set(name, 30);
  return out;
}

function centralHeader({ name, crc, size, stamp, offset, dir }) {
  const out = new Uint8Array(46 + name.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, CENTRAL, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 20, true);
  view.setUint16(8, FLAGS, true);
  view.setUint16(12, stamp.time, true);
  view.setUint16(14, stamp.date, true);
  view.setUint32(16, crc, true);
  view.setUint32(20, size, true);
  view.setUint32(24, size, true);
  view.setUint16(28, name.length, true);
  view.setUint32(38, dir ? DIR_ATTR : 0, true);
  view.setUint32(42, offset, true);
  out.set(name, 46);
  return out;
}

function endRecord(count, size, start) {
  const out = new Uint8Array(22);
  const view = new DataView(out.buffer);
  view.setUint32(0, END, true);
  view.setUint16(8, count, true);
  view.setUint16(10, count, true);
  view.setUint32(12, size, true);
  view.setUint32(16, start, true);
  return out;
}

// Les fichiers `[{ name, bytes }]` (`bytes` : un Uint8Array) dans un ZIP : rend un Uint8Array.
export function makeZip(files, now = new Date()) {
  const encoder = new TextEncoder();
  const stamp = dosStamp(now);
  const entries = files.map(file => ({ name: encoder.encode(file.name), bytes: file.bytes, crc: crc32(file.bytes), size: file.bytes.length, stamp }));
  const locals = entries.map(entry => localHeader(entry));
  const local = entries.reduce((sum, entry, i) => sum + locals[i].length + entry.size, 0);
  const centrals = [];
  let at = 0;
  entries.forEach((entry, i) => {
    centrals.push(centralHeader({ ...entry, offset: at, dir: false }));
    at += locals[i].length + entry.size;
  });
  const central = centrals.reduce((sum, header) => sum + header.length, 0);
  const out = new Uint8Array(local + central + 22);
  at = 0;
  entries.forEach((entry, i) => {
    out.set(locals[i], at);
    out.set(entry.bytes, at + locals[i].length);
    at += locals[i].length + entry.size;
  });
  for (const header of centrals) { out.set(header, at); at += header.length; }
  out.set(endRecord(entries.length, central, local), at);
  return out;
}

// Les entrées `[{ name, blob, date?, dir? }]` dans un ZIP : rend un `Blob`. Un nom contient des « / » pour ses dossiers ; `dir: true` (sans `blob`) est un
// dossier vide. `date` : la date du fichier (un `Date`), sinon `now`. Lève `ZipLimitError` quand le format ne porte pas le lot (`planParts` l'évite).
export async function zipBlob(entries, now = new Date()) {
  if (entries.length > MAX_ENTRIES) throw new ZipLimitError('count');
  const encoder = new TextEncoder();
  const parts = [];
  const central = [];
  let at = 0;
  for (const entry of entries) {
    const dir = entry.dir === true;
    const size = dir ? 0 : entry.blob.size;
    const name = encoder.encode(dir && !entry.name.endsWith('/') ? `${entry.name}/` : entry.name);
    const fact = { name, crc: dir ? 0 : await crc32OfBlob(entry.blob), size, stamp: dosStamp(entry.date || now), offset: at, dir };
    const header = localHeader(fact);
    parts.push(header);
    if (!dir) parts.push(entry.blob);
    central.push(centralHeader(fact));
    at += header.length + size;
    if (at > MAX_BYTES) throw new ZipLimitError('size');
  }
  const size = central.reduce((sum, header) => sum + header.length, 0);
  if (at + size + 22 > MAX_BYTES) throw new ZipLimitError('size');
  return new Blob([...parts, ...central, endRecord(entries.length, size, at)], { type: 'application/zip' });
}

// Coupe `entries` ([{ size, … }], dans l'ordre) en ZIP d'au plus `cap` octets de fichiers et `maxEntries` entrées : rend une liste de listes. Un fichier plus
// gros que `cap` a son ZIP à lui. Les dossiers vides (taille 0) vont avec les premiers fichiers.
export function planParts(entries, cap = PART_BYTES, maxEntries = MAX_ENTRIES) {
  const parts = [[]];
  let bytes = 0;
  for (const entry of entries) {
    const current = parts[parts.length - 1];
    const full = current.length > 0 && (bytes + entry.size > cap || current.length >= maxEntries);
    if (full) { parts.push([]); bytes = 0; }
    parts[parts.length - 1].push(entry);
    bytes += entry.size;
  }
  return parts;
}
