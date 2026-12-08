// Un fichier ZIP fait à la main, sans compression (méthode « stocké ») : l'atelier PDF y range les images des pages (lot 2b) pour qu'un seul téléchargement les
// porte toutes. Les images (PNG, JPEG) sont déjà compressées : compresser de plus ne gagnerait rien. Du code sans écran ni bibliothèque (essayé sous Node). Les
// noms sont en UTF-8 (bit 11 des drapeaux) ; les dates sont celles de `now`. Limite du format sans extension « zip64 » : 65 535 fichiers et 4 Gio, bien au-delà
// de ce que l'atelier fait.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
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

// Les fichiers `[{ name, bytes }]` (`bytes` : un Uint8Array) dans un ZIP : rend un Uint8Array.
export function makeZip(files, now = new Date()) {
  const encoder = new TextEncoder();
  const { time, date } = dosStamp(now);
  const entries = files.map(file => ({ name: encoder.encode(file.name), bytes: file.bytes, crc: crc32(file.bytes) }));
  const local = entries.reduce((sum, entry) => sum + 30 + entry.name.length + entry.bytes.length, 0);
  const central = entries.reduce((sum, entry) => sum + 46 + entry.name.length, 0);
  const out = new Uint8Array(local + central + 22);
  const view = new DataView(out.buffer);
  let at = 0;
  const offsets = [];
  for (const entry of entries) {
    offsets.push(at);
    view.setUint32(at, LOCAL, true);
    view.setUint16(at + 4, 20, true);
    view.setUint16(at + 6, FLAGS, true);
    view.setUint16(at + 8, 0, true); // stocké
    view.setUint16(at + 10, time, true);
    view.setUint16(at + 12, date, true);
    view.setUint32(at + 14, entry.crc, true);
    view.setUint32(at + 18, entry.bytes.length, true);
    view.setUint32(at + 22, entry.bytes.length, true);
    view.setUint16(at + 26, entry.name.length, true);
    out.set(entry.name, at + 30);
    out.set(entry.bytes, at + 30 + entry.name.length);
    at += 30 + entry.name.length + entry.bytes.length;
  }
  const start = at;
  entries.forEach((entry, i) => {
    view.setUint32(at, CENTRAL, true);
    view.setUint16(at + 4, 20, true);
    view.setUint16(at + 6, 20, true);
    view.setUint16(at + 8, FLAGS, true);
    view.setUint16(at + 12, time, true);
    view.setUint16(at + 14, date, true);
    view.setUint32(at + 16, entry.crc, true);
    view.setUint32(at + 20, entry.bytes.length, true);
    view.setUint32(at + 24, entry.bytes.length, true);
    view.setUint16(at + 28, entry.name.length, true);
    view.setUint32(at + 42, offsets[i], true);
    out.set(entry.name, at + 46);
    at += 46 + entry.name.length;
  });
  view.setUint32(at, END, true);
  view.setUint16(at + 8, entries.length, true);
  view.setUint16(at + 10, entries.length, true);
  view.setUint32(at + 12, at - start, true);
  view.setUint32(at + 16, start, true);
  return out;
}
