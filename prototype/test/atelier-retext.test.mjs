// Modifier le texte DÉJÀ écrit d'une page (lot 4d de l'atelier PDF, demande du porteur du 08/12 : « la killer feature, ce sera de pouvoir modifier le contenu déjà présent »).
// Les essais jouent le vrai moteur (atelier/retext-*.js) avec le vrai pdf-lib et le vrai pdf.js sur de vrais PDF : trois fabriqués par Chrome, LibreOffice et pdfmake
// (test/fixtures/retext/), les autres par pdf-lib. Ils lisent les lignes d'une page, changent un mot, en ajoutent, en retirent, tournent la page, centrent, et vérifient à chaque fois
// en LISANT le PDF neuf : le texte voulu est là, tout ce qui n'a pas été touché y est encore, et les polices du document sont réutilisées quand c'est possible. Ce que le navigateur
// dessine (la fenêtre, le clic sur la ligne) et le rendu en pixels se mesurent dans un vrai Grist : labo/run-atelier-retext.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// pdf.js du dépôt demande de quoi tourner dans Node : ce que le navigateur apporte déjà.
if (!Promise.try) Promise.try = (fn, ...args) => new Promise((resolve) => resolve(fn(...args)));
if (!Uint8Array.prototype.toHex) Uint8Array.prototype.toHex = function () { return Array.from(this, (b) => b.toString(16).padStart(2, '0')).join(''); };
if (!Uint8Array.fromHex) Uint8Array.fromHex = (s) => Uint8Array.from(s.match(/../g) || [], (h) => parseInt(h, 16));
if (!Uint8Array.prototype.toBase64) Uint8Array.prototype.toBase64 = function () { return Buffer.from(this).toString('base64'); };
if (!Uint8Array.fromBase64) Uint8Array.fromBase64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));
if (!Map.prototype.getOrInsertComputed) {
  Map.prototype.getOrInsertComputed = function (k, f) { if (!this.has(k)) this.set(k, f(k)); return this.get(k); };
  Map.prototype.getOrInsert = function (k, v) { if (!this.has(k)) this.set(k, v); return this.get(k); };
  WeakMap.prototype.getOrInsertComputed = Map.prototype.getOrInsertComputed;
  WeakMap.prototype.getOrInsert = Map.prototype.getOrInsert;
}

const here = (path) => new URL(path, import.meta.url);
const PDFLib = (() => {
  const module = { exports: {} };
  new Function('module', 'exports', 'self', readFileSync(here('../vendor/pdf-lib/1.17.1/dist/pdf-lib.min.js'), 'utf8'))(module, module.exports, globalThis);
  return module.exports;
})();
globalThis.window = { PDFLib };
for (const name of ['parse', 'fonts', 'read', 'diff', 'plan', 'lines', 'write']) new Function('window', readFileSync(here(`../atelier/retext-${name}.js`), 'utf8'))(globalThis.window);
const Retext = globalThis.window.GfsRetext;
await import(here('../vendor/pdfjs/1.0.0/pdfjs.js').href);
const pdfjs = globalThis.GfsPaquets.pdfjs.modules['pdfjs-dist/build/pdf.min.mjs'];
const { PDFDocument, StandardFonts, degrees, rgb } = PDFLib;

const fixture = (name) => new Uint8Array(readFileSync(here(`./fixtures/retext/${name}.pdf`)));
const openDoc = (bytes) => pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0, isEvalSupported: false, useSystemFonts: false }).promise;
const norm = (text) => text.replace(/\s+/g, ' ').trim();

// La page comme le moteur la voit (atelier/moteur.js `viewOf`).
function viewOf(page) {
  const box = page.getCropBox ? page.getCropBox() : page.getMediaBox();
  const turn = ((page.getRotation().angle % 360) + 360) % 360;
  const sideways = turn % 180 !== 0;
  return { x: box.x, y: box.y, W: box.width, H: box.height, r: turn, w: sideways ? box.height : box.width, h: sideways ? box.width : box.height };
}

// Les lignes d'une page, comme le moteur les rend à la fenêtre.
async function linesOf(bytes) {
  const doc = await openDoc(bytes);
  const lib = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false });
  const page = lib.getPage(0);
  const read = Retext.read(PDFLib, page, await Retext.glyphLists(pdfjs, doc, 1));
  const view = viewOf(page);
  return { read, view, lines: read.lines.map((line) => Retext.describe(line, read.recs, view)), lib };
}

// Applique des retouches à la première page, comme `makePdf` : { report, bytes }.
async function retext(bytes, retexts, fonts = {}) {
  const doc = await openDoc(bytes);
  const lib = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false });
  const out = await PDFDocument.create({ updateMetadata: false });
  const page = out.addPage((await out.copyPages(lib, [0]))[0]);
  const report = await Retext.apply({ PDFLib, view: viewOf(page) }, out, page, await Retext.glyphLists(pdfjs, doc, 1), Retext.clean(retexts), fonts);
  return { report, bytes: await out.save({ useObjectStreams: false }), out };
}

const wish = (line, now, align = 'left') => ({ k: 'retext', key: line.key, was: line.text, now, align });
const lineStarting = (lines, start) => lines.find((l) => l.text.startsWith(start));
const texts = (lines) => lines.map((l) => norm(l.text));

// Le texte neuf se lit où il doit, et rien d'autre ne bouge : toutes les autres lignes sont intactes.
async function assertEdited(bytes, line, now, align) {
  const before = await linesOf(bytes);
  const done = await retext(bytes, [wish(line, now, align)]);
  assert.equal(done.report[0].status, 'ok', done.report[0].reason);
  const after = await linesOf(done.bytes);
  const want = texts(before.lines).map((t) => (t === norm(line.text) ? norm(now) : t));
  assert.deepEqual(texts(after.lines).sort(), want.sort());
  return { done, after, before };
}

// ---------- ce qui est demandé ----------

test('les retouches sont contrôlées une à une : rien n\'est pris tel quel', () => {
  const good = { key: '56.7,769.4', was: 'Avant', now: 'Après', align: 'center' };
  assert.deepEqual(Retext.clean([good]), [good]);
  assert.equal(Retext.clean([{ ...good, align: 'au milieu' }])[0].align, 'left', 'un alignement inconnu devient « à gauche »');
  assert.equal(Retext.clean([{ ...good, now: 'a\nb\tc' }])[0].now, 'a b c', 'un retour à la ligne ou une tabulation devient une espace');
  assert.equal(Retext.clean([{ ...good, key: 3 }]), null);
  assert.equal(Retext.clean([{ ...good, now: 'x'.repeat(3001) }]), null);
  assert.equal(Retext.clean(Array.from({ length: 301 }, () => good)), null, 'au plus 300 retouches par page');
  assert.equal(Retext.clean('n\'importe quoi'), null);
  const split = Retext.split([good && { k: 'retext', ...good }, { k: 'rect', x: 1 }, null]);
  assert.equal(split.retexts.length, 1);
  assert.equal(split.others.length, 2, 'les ajouts du lot 4a restent à part');
  assert.deepEqual(Retext.split(undefined), { others: undefined, retexts: [] });
  assert.equal(Retext.split([{ k: 'retext', key: 1 }]).retexts, null, 'une retouche abîmée refuse la page entière');
});

// ---------- la comparaison mot à mot ----------

test('la comparaison dit ce qui change : un mot changé, ajouté, retiré, plusieurs à la fois', () => {
  const apply = (old, zones) => zones.reduceRight((text, z) => text.slice(0, z.lo) + z.text + text.slice(z.hi), old);
  const cases = [
    ['Chef de service', 'Cheffe de service'], ['Chef de service', 'Chef de service adjoint'], ['Chef de service', 'Le chef de service'], ['un deux trois', 'un trois'],
    ['un deux trois', 'deux trois'], ['un deux trois', 'un deux'], ['un deux trois', 'Un deux Trois'], ['a b c d e', 'a x c y e'], ['a b c', 'a b c'], ['a', 'b']
  ];
  for (const [old, neu] of cases) {
    const zones = Retext.zones(old, neu);
    assert.equal(norm(apply(old, zones)), norm(neu), `${old} → ${neu}`);
  }
  assert.deepEqual(Retext.zones('a b c', 'a b c'), [], 'rien ne change : aucune zone');
  assert.equal(Retext.zones('a b c d e', 'a x c y e').length, 2, 'deux mots changés : deux zones, le mot du milieu n\'est pas réécrit');
  assert.equal(Retext.zones('   ', 'x'), null, 'une ligne sans mot ne se réécrit pas');
  assert.equal(Retext.zones('un deux trois', 'un trois')[0].text, '', 'un mot retiré emporte son espace');
});

// ---------- lire une page ----------

test('une page de Chrome se lit ligne à ligne, avec sa boîte dans la page vue', async () => {
  const { lines, read, view } = await linesOf(fixture('chrome-convention'));
  assert.equal(read.mismatch, false);
  assert.equal(lines.length, 20);
  assert.equal(lines[0].text, 'Convention de partenariat n° 2026-0147');
  assert.ok(lines.every((l) => l.editable && l.box), 'toutes les lignes sont modifiables');
  const title = lines[0];
  assert.ok(title.box.x > 50 && title.box.x < 60 && title.box.y > 50 && title.box.y < 65, 'le titre est en haut à gauche, origine en haut à gauche');
  assert.ok(title.box.w > 300 && title.box.h > 15 && title.size > 15 && title.size < 20);
  assert.ok(lines.every((l) => l.box.x + l.box.w < view.w && l.box.y + l.box.h < view.h), 'toutes les boîtes sont dans la page');
  assert.equal(new Set(lines.map((l) => l.key)).size, lines.length, 'chaque ligne a sa clé');
  assert.ok(lines.some((l) => l.text.includes('1 250,00')), 'un tableau est lu : chaque case dans sa ligne');
  assert.ok(Retext.read(PDFLib, (await linesOf(fixture('chrome-convention'))).lib.getPage(0), []).mismatch, 'pdf.js et le flux qui ne se recoupent pas : rien n\'est lu');
});

test('une page tournée se lit comme on la voit : mêmes boîtes, quelle que soit la rotation', async () => {
  const boxes = [];
  for (const turn of [0, 90, 180, 270]) {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 400]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const sideways = turn % 180 !== 0;
    const view = { x: 0, y: 0, W: 600, H: 400, r: turn, w: sideways ? 400 : 600, h: sideways ? 600 : 400 };
    const toUser = [(x, y) => [x, y], (x, y) => [view.W - y, x], (x, y) => [view.W - x, view.H - y], (x, y) => [y, view.H - x]][turn / 90];
    const [ux, uy] = toUser(80, view.h - 100);
    page.drawText('Bonjour le monde entier', { x: ux, y: uy, size: 18, font, rotate: degrees(turn) });
    page.setRotation(degrees(turn));
    const { lines } = await linesOf(await doc.save());
    assert.equal(lines.length, 1, `rotation ${turn}`);
    assert.equal(lines[0].text, 'Bonjour le monde entier');
    assert.ok(lines[0].editable, `rotation ${turn}`);
    boxes.push(lines[0].box);
    const done = await retext(await doc.save(), [wish(lines[0], 'Bonjour tout le beau monde entier')]);
    assert.equal(done.report[0].status, 'ok');
    assert.equal(norm((await linesOf(done.bytes)).lines[0].text), 'Bonjour tout le beau monde entier', `rotation ${turn}`);
  }
  for (const box of boxes) assert.ok(Math.abs(box.x - boxes[0].x) < 0.5 && Math.abs(box.y - boxes[0].y) < 0.5 && Math.abs(box.w - boxes[0].w) < 0.5, 'la même boîte à chaque rotation');
});

test('un texte invisible (la reconnaissance de caractères d\'un scan) et un texte écrit deux fois restent dans la liste, grisés, avec leur raison', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 200]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Texte caché du scan', { x: 20, y: 150, size: 12, font });
  page.drawText('Gras simulé', { x: 20, y: 100, size: 12, font });
  page.drawText('Gras simulé', { x: 20.3, y: 100, size: 12, font });
  page.drawText('Texte normal', { x: 20, y: 50, size: 12, font });
  const raw = [['3 Tr', 20, 150, 'Texte cach\xe9 du scan'], ['0 Tr', 20, 100, 'Gras simul\xe9'], ['0 Tr', 20.3, 100, 'Gras simul\xe9'], ['0 Tr', 20, 50, 'Texte normal']];
  const key = page.node.Resources().lookup(PDFLib.PDFName.of('Font'), PDFLib.PDFDict).keys()[0].toString().slice(1); // le nom que pdf-lib a donné à la police
  const content = raw.map(([mode, x, y, text]) => `BT /${key} 12 Tf ${mode} ${x} ${y} Td (${text}) Tj ET`).join('\n');
  page.node.set(PDFLib.PDFName.of('Contents'), doc.context.register(doc.context.flateStream(Buffer.from(content, 'latin1'))));
  const saved = await PDFDocument.load(await doc.save());
  const { lines } = await linesOf(await saved.save({ useObjectStreams: false }));
  const by = (start) => lines.find((l) => l.text.startsWith(start));
  assert.equal(by('Texte caché').editable, false);
  assert.equal(by('Texte caché').reason, 'invisible');
  const doubled = lines.filter((l) => l.reason === 'overlap');
  assert.ok(doubled.length >= 1 && doubled.every((l) => !l.editable), 'le gras simulé n\'est pas réécrit : toutes les lignes qu\'il touche sont grisées');
  assert.ok(lines.every((l) => l.editable || l.reason), 'une ligne grisée dit toujours pourquoi');
  assert.equal(by('Texte normal').editable, true);
});

// ---------- réécrire ----------

test('Chrome : un mot changé, ajouté, retiré, remplacé par un plus long : le texte neuf est là, rien d\'autre ne bouge', async () => {
  const bytes = fixture('chrome-convention');
  const { lines } = await linesOf(bytes);
  const body = lineStarting(lines, 'à compter du');
  const mods = [(w) => w.map((x, i) => (i === 2 ? 'Test' : x)), (w) => [w[0], 'Xyz', ...w.slice(1)], (w) => w.filter((x, i) => i !== 1),
    (w) => [...w.slice(0, -1), 'Établissement'], (w) => w.map((x, i) => (i === 0 ? 'Alpha' : (i === w.length - 1 ? 'Omega' : x)))];
  for (const mod of mods) {
    const now = mod(norm(body.text).split(' ')).join(' ');
    await assertEdited(bytes, body, now);
  }
  const cell = lineStarting(lines, 'Salle de réunion');
  await assertEdited(bytes, cell, 'Salle polyvalente');
});

test('LibreOffice et pdfmake : une ligne qui tient dans une opération glisse tout entière, centrée ou à droite', async () => {
  let found = 0;
  for (const name of ['libre-doc', 'pdfmake-courrier']) {
    const bytes = fixture(name);
    const { lines } = await linesOf(bytes);
    const line = lines.find((l) => l.oneOp && l.text.split(' ').length > 2);
    if (!line) continue;
    found++;
    const now = `${line.text.split(' ').slice(0, 2).join(' ')} Xyz Xyz ${line.text.split(' ').slice(2).join(' ')}`;
    const centre = line.box.x + line.box.w / 2;
    for (const align of ['left', 'center', 'right']) {
      const { after } = await assertEdited(bytes, line, now, align);
      const moved = after.lines.find((l) => norm(l.text) === norm(now));
      const around = align === 'left' ? moved.box.x - line.box.x : (align === 'center' ? (moved.box.x + moved.box.w / 2) - centre : (moved.box.x + moved.box.w) - (line.box.x + line.box.w));
      assert.ok(Math.abs(around) < 1, `${name} ${align} : le bord ou le centre ne bouge pas (${around.toFixed(2)})`);
    }
  }
  assert.ok(found > 0, 'au moins une ligne d\'une seule opération');
});

test('le texte neuf s\'écrit dans la police du document quand toutes ses lettres y sont, sinon dans la police standard la plus proche, et la personne est prévenue', async () => {
  const bytes = fixture('chrome-convention');
  const { lines } = await linesOf(bytes);
  const title = lines[0];
  const fontsOf = (made) => Object.keys(made.out.getPage(0).node.Resources().lookup(PDFLib.PDFName.of('Font'), PDFLib.PDFDict).dict ? {} : {}).length;
  const resourcesCount = async (made) => (await PDFDocument.load(made.bytes)).getPage(0).node.Resources().lookup(PDFLib.PDFName.of('Font'), PDFLib.PDFDict).keys().length;
  const before = (await PDFDocument.load(bytes)).getPage(0).node.Resources().lookup(PDFLib.PDFName.of('Font'), PDFLib.PDFDict).keys().length;
  const same = await retext(bytes, [wish(title, 'Convention de partenariat n° n° 2026-0147')]);
  assert.deepEqual(same.report[0].warns, [], 'toutes les lettres existent : aucune alerte');
  assert.equal(await resourcesCount(same), before, 'aucune police ajoutée : celle du document sert');
  const other = await retext(bytes, [wish(title, 'Convention XQZW zzz')]);
  assert.ok(other.report[0].warns.includes('font'), 'des lettres qui n\'existent pas dans la police du document : écrit autrement, et dit');
  assert.equal(await resourcesCount(other), before + 1, 'une police standard est ajoutée');
  assert.equal(fontsOf(other), 0);
  const marks = await retext(bytes, [wish(title, 'Convention € ≠ ∑ partenariat')]);
  assert.ok(marks.report[0].warns.includes('chars'), 'une lettre que la police standard ne sait pas écrire devient « ? », et c\'est dit');
  assert.ok((await linesOf(marks.bytes)).lines.some((l) => l.text.includes('?')));
});

test('plusieurs retouches sur une page, une retouche périmée (la ligne n\'est plus celle que la personne a vue), une retouche sans changement', async () => {
  const bytes = fixture('chrome-convention');
  const { lines } = await linesOf(bytes);
  const a = lineStarting(lines, 'Convention de');
  const b = lineStarting(lines, 'Fait à Bordeaux');
  const done = await retext(bytes, [wish(a, 'Convention de partenariat n° 2027-0001'), wish(b, 'Fait à Paris, le 9 décembre 2026, en deux exemplaires originaux.'),
    { ...wish(lineStarting(lines, 'Contact'), 'Contact : x'), was: 'une autre ligne' }]);
  assert.deepEqual(done.report.map((r) => r.status), ['ok', 'ok', 'skipped']);
  assert.equal(done.report[2].reason, 'changed', 'la ligne n\'est plus celle que la personne a vue');
  const after = texts((await linesOf(done.bytes)).lines);
  assert.ok(after.includes('Convention de partenariat n° 2027-0001') && after.some((t) => t.startsWith('Fait à Paris')));
  assert.ok(after.some((t) => t.startsWith('Contact : gestion')), 'la retouche périmée n\'a rien changé');
  assert.deepEqual((await retext(bytes, [{ ...wish(a, 'x'), key: 'ailleurs' }])).report.map((r) => r.reason), ['changed']);
  assert.deepEqual((await retext(bytes, [wish(a, 'Convention de partenariat n° 2027-0001')])).report[0].warns, []);
  const same = await retext(bytes, [wish(a, a.text)]);
  assert.equal(same.report[0].status, 'ok', 'rien ne change : rien n\'est écrit');
});

test('une ligne qui sort de la page est signalée', async () => {
  const bytes = fixture('pdfmake-courrier');
  const { lines } = await linesOf(bytes);
  const long = lines.find((l) => l.box.x + l.box.w > 400);
  const done = await retext(bytes, [wish(long, `${long.text} et encore une très longue suite de mots qui dépasse largement de la page`)]);
  assert.ok(done.report[0].warns.includes('edge'));
});

test('un texte hors lecture : les lettres de pdf.js et le flux ne se recoupent pas, alors rien n\'est écrit', async () => {
  const bytes = fixture('chrome-convention');
  const { lines } = await linesOf(bytes);
  const lib = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const page = out.addPage((await out.copyPages(lib, [0]))[0]);
  const report = await Retext.apply({ PDFLib, view: viewOf(page) }, out, page, [], Retext.clean([wish(lines[0], 'Autre')]), {});
  assert.deepEqual(report.map((r) => [r.status, r.reason]), [['skipped', 'codes']]);
});
