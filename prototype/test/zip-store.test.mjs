// Le ZIP de l'explorateur (« Télécharger en ZIP », demande du porteur du 10/12) : `zipBlob` (des `Blob`, des dossiers, des dates), la somme de contrôle lue par
// morceaux, la coupe d'un lot trop gros en plusieurs ZIP (`planParts`) et les limites du format. Du code sans écran : le fichier produit est relu ici par un
// petit lecteur de ZIP (le répertoire central, pas les en-têtes locaux), et le même fichier est relu par Python `zipfile` dans l'essai du vrai Grist
// (labo/run-zip.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32, crc32OfBlob, makeZip, zipBlob, planParts, ZipLimitError, MAX_ENTRIES, PART_BYTES } from '../js/files/zip-store.js';

const decoder = new TextDecoder();
const bytesOf = text => new TextEncoder().encode(text);

// Un lecteur de ZIP minimal : le répertoire central d'abord, comme tout lecteur.
function readZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50, 'fin du répertoire central');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const entries = [];
  for (let i = 0; i < count; i++) {
    assert.equal(view.getUint32(at, true), 0x02014b50);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const offset = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    assert.equal(view.getUint32(offset, true), 0x04034b50);
    const start = offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
    entries.push({ name, size, crc: view.getUint32(at + 16, true), dir: (view.getUint32(at + 38, true) & 0x10) !== 0, time: view.getUint16(at + 12, true),
      date: view.getUint16(at + 14, true), flags: view.getUint16(at + 8, true), data: bytes.subarray(start, start + size) });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}
const bytesOfBlob = async blob => new Uint8Array(await blob.arrayBuffer());

test('la somme de contrôle d\'un Blob, lue par morceaux, est celle des octets', async () => {
  const bytes = new Uint8Array(300000).map((_, i) => (i * 31 + 7) & 255);
  assert.equal(await crc32OfBlob(new Blob([bytes])), crc32(bytes));
  assert.equal(await crc32OfBlob(new Blob([bytesOf('123456789')])), 0xcbf43926);
  assert.equal(await crc32OfBlob(new Blob([])), 0);
});

test('zipBlob : des fichiers dans des dossiers, noms en UTF-8, sommes de contrôle et octets exacts', async () => {
  const files = [
    { name: 'Rapport/Janvier.pdf', blob: new Blob([bytesOf('%PDF-un')]) },
    { name: 'Rapport/Été/Plan numéro 2.pdf', blob: new Blob([bytesOf('%PDF-deux')]) },
    { name: 'Vide.pdf', blob: new Blob([]) },
  ];
  const blob = await zipBlob(files, new Date(2026, 11, 10, 14, 30, 8));
  assert.equal(blob.type, 'application/zip');
  const entries = readZip(await bytesOfBlob(blob));
  assert.deepEqual(entries.map(entry => entry.name), files.map(file => file.name));
  assert.deepEqual(entries.map(entry => decoder.decode(entry.data)), ['%PDF-un', '%PDF-deux', '']);
  for (const entry of entries) {
    assert.equal(entry.crc, crc32(entry.data));
    assert.equal(entry.flags & 0x0800, 0x0800, 'nom en UTF-8');
    assert.equal(entry.dir, false);
  }
});

test('zipBlob : un dossier vide est une entrée qui finit par « / », reconnue comme dossier', async () => {
  const blob = await zipBlob([{ name: 'Archives', dir: true }, { name: 'Archives/Anciens/', dir: true }, { name: 'Archives/Note.pdf', blob: new Blob([bytesOf('x')]) }]);
  const entries = readZip(await bytesOfBlob(blob));
  assert.deepEqual(entries.map(entry => [entry.name, entry.dir, entry.size]), [['Archives/', true, 0], ['Archives/Anciens/', true, 0], ['Archives/Note.pdf', false, 1]]);
});

test('zipBlob : la date d\'une entrée est la sienne, sinon celle du lot (format MS-DOS)', async () => {
  const own = new Date(2025, 2, 4, 5, 6, 8);
  const blob = await zipBlob([{ name: 'a.pdf', blob: new Blob([bytesOf('a')]), date: own }, { name: 'b.pdf', blob: new Blob([bytesOf('b')]) }], new Date(2026, 11, 10, 14, 30, 8));
  const [a, b] = readZip(await bytesOfBlob(blob));
  const decode = entry => ({ year: (entry.date >> 9) + 1980, month: (entry.date >> 5) & 15, day: entry.date & 31, hour: entry.time >> 11, minute: (entry.time >> 5) & 63 });
  assert.deepEqual(decode(a), { year: 2025, month: 3, day: 4, hour: 5, minute: 6 });
  assert.deepEqual(decode(b), { year: 2026, month: 12, day: 10, hour: 14, minute: 30 });
});

test('zipBlob fait le même fichier que makeZip (même contenu, mêmes octets) quand rien ne les distingue', async () => {
  const now = new Date(2026, 0, 2, 3, 4, 6);
  const a = makeZip([{ name: 'x/a.txt', bytes: bytesOf('un') }, { name: 'b.txt', bytes: bytesOf('deux') }], now);
  const b = await bytesOfBlob(await zipBlob([{ name: 'x/a.txt', blob: new Blob([bytesOf('un')]) }, { name: 'b.txt', blob: new Blob([bytesOf('deux')]) }], now));
  assert.deepEqual([...b], [...a]);
});

test('zipBlob refuse un lot que le format ne porte pas, avec la raison', async () => {
  const many = Array.from({ length: MAX_ENTRIES + 1 }, (_, i) => ({ name: `d${i}`, dir: true }));
  await assert.rejects(zipBlob(many), error => error instanceof ZipLimitError && error.kind === 'count');
  // 4 Gio : un faux Blob qui dit sa taille sans la porter (la somme de contrôle n'est lue que si on arrive jusque-là)
  const fake = { size: 0x7fffffff, stream: () => new Blob([]).stream() };
  await assert.rejects(zipBlob([{ name: 'a', blob: fake }, { name: 'b', blob: fake }, { name: 'c', blob: fake }]), error => error instanceof ZipLimitError && error.kind === 'size');
});

test('planParts : un seul ZIP tant que ça tient, puis coupe à la taille, au nombre d\'entrées, et un gros fichier a son ZIP', () => {
  const sized = sizes => sizes.map((size, i) => ({ size, id: i }));
  assert.deepEqual(planParts(sized([1, 2, 3])).map(part => part.length), [3]);
  assert.deepEqual(planParts(sized([4, 4, 4, 4]), 10).map(part => part.map(entry => entry.id)), [[0, 1], [2, 3]]);
  assert.deepEqual(planParts(sized([5, 20, 5]), 10).map(part => part.map(entry => entry.id)), [[0], [1], [2]], 'le fichier trop gros a son ZIP à lui');
  assert.deepEqual(planParts(sized([1, 1, 1, 1, 1]), PART_BYTES, 2).map(part => part.length), [2, 2, 1]);
  assert.deepEqual(planParts([]), [[]], 'toujours une partie, même vide');
  assert.deepEqual(planParts(sized([0, 0, 6, 6]), 10).map(part => part.map(entry => entry.id)), [[0, 1, 2], [3]], 'les dossiers vides (0 octet) ne comptent pas');
});
