// Remplir un formulaire PDF dans l'atelier (lot 4c). Les essais couvrent ce qui n'a pas besoin d'un navigateur, avec le vrai pdf-lib et le vrai pdf.js : lire les champs d'une page
// (atelier/forms.js `read`), contrôler ce qui est rempli (`split`, `clean`), remplir puis aplatir un PDF relu à part (`document`), et le côté page (js/atelier/atelier-form-model.js). Ce que
// le navigateur fait vraiment — les champs posés sur la page, la frappe, le PDF enregistré lu par d'autres lecteurs — se mesure dans un vrai Grist : labo/run-atelier-form.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PDFLib, PDFDocument, StandardFonts, openDoc } from './retext-engine.mjs';
import * as model from '../js/atelier/atelier-form-model.js';
import * as edits from '../js/atelier/atelier-edits.js';

new Function('window', readFileSync(new URL('../atelier/forms.js', import.meta.url), 'utf8'))(globalThis.window);
const { GfsForms } = globalThis.window;

// Un formulaire de deux pages : texte, texte à plusieurs lignes, case, deux boutons radio, liste, champ en lecture seule ; puis un champ qui n'est que sur la page 2.
async function makeForm() {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const one = doc.addPage([595, 842]);
  const form = doc.getForm();
  one.drawText('Formulaire d\'essai', { x: 50, y: 790, size: 18, font });
  const name = form.createTextField('identite.nom');
  name.addToPage(one, { x: 120, y: 740, width: 200, height: 20 });
  name.setText('Dupont');
  const notes = form.createTextField('remarques');
  notes.enableMultiline();
  notes.addToPage(one, { x: 120, y: 650, width: 300, height: 60 });
  form.createCheckBox('accord').addToPage(one, { x: 120, y: 620, width: 14, height: 14 });
  const radio = form.createRadioGroup('civilite');
  radio.addOptionToPage('madame', one, { x: 120, y: 590, width: 14, height: 14 });
  radio.addOptionToPage('monsieur', one, { x: 200, y: 590, width: 14, height: 14 });
  const city = form.createDropdown('ville');
  city.addOptions(['Paris', 'Lyon', 'Brest']);
  city.addToPage(one, { x: 120, y: 550, width: 150, height: 20 });
  const fixed = form.createTextField('fixe');
  fixed.setText('verrouillé');
  fixed.enableReadOnly();
  fixed.addToPage(one, { x: 120, y: 510, width: 150, height: 20 });
  const two = doc.addPage([595, 842]);
  form.createTextField('seconde').addToPage(two, { x: 100, y: 700, width: 120, height: 20 });
  return new Uint8Array(await doc.save({ useObjectStreams: false }));
}

const fill = (name, value) => ({ k: 'field', id: `f:${name}`.slice(0, 24), name, value });
const textOf = async (bytes, at = 1) => (await (await (await openDoc(bytes)).getPage(at)).getTextContent()).items.map(item => item.str).join('|');
const source = bytes => ({ bytes, forms: null });

// ---------- ce que la personne a rempli ----------

test('split sépare les remplissages du reste ; clean ne garde que des noms et des valeurs valables', () => {
  const list = [{ k: 'text', id: 'a' }, fill('nom', 'Marie'), { k: 'retext', key: 'x' }, fill('accord', true)];
  const parts = GfsForms.split(list);
  assert.deepEqual(parts.fills.map(item => item.name), ['nom', 'accord']);
  assert.deepEqual(parts.rest.map(item => item.k), ['text', 'retext']);
  assert.deepEqual(GfsForms.split(undefined).fills, []);
  assert.deepEqual(GfsForms.clean(parts.fills), [{ name: 'nom', value: 'Marie' }, { name: 'accord', value: true }]);
  assert.deepEqual(GfsForms.clean([]), []);
  assert.equal(GfsForms.clean([{ k: 'field', name: '', value: 'a' }]), null, 'un nom vide est refusé');
  assert.equal(GfsForms.clean([{ k: 'field', name: 'a', value: 12 }]), null, 'ni nombre ni objet : un texte ou vrai/faux');
  assert.equal(GfsForms.clean([{ k: 'field', name: 'x'.repeat(201), value: 'a' }]), null);
  assert.equal(GfsForms.clean([{ k: 'field', name: 'a', value: 'z'.repeat(5000) }])[0].value.length, 4000, 'un texte trop long est coupé, pas refusé');
  assert.equal(GfsForms.clean(Array.from({ length: GfsForms.MAX_FIELDS + 1 }, (_, at) => ({ name: `n${at}`, value: 'a' }))), null);
});

// ---------- lire les champs d'une page ----------

test('read : chaque champ de la page, sa boîte dans la page vue (origine en haut à gauche), sa valeur, ses choix, ce qui le verrouille', async () => {
  const doc = await openDoc(await makeForm());
  const first = await GfsForms.read(await doc.getPage(1));
  assert.deepEqual([first.w, first.h], [595, 842]);
  const by = name => first.fields.filter(field => field.name === name);
  assert.equal(first.fields.length, 7, 'sept champs sur la page 1 (la case radio compte deux boutons)');
  const nom = by('identite.nom')[0];
  assert.deepEqual([nom.kind, nom.value, nom.lock, nom.multi], ['text', 'Dupont', '', false]);
  assert.ok(Math.abs(nom.x - 119.5) < 1 && Math.abs(nom.y - 81.5) < 1.2 && Math.abs(nom.w - 201) < 1.5 && Math.abs(nom.h - 21) < 1.5, `la boîte est en bas-gauche inversé : ${JSON.stringify(nom)}`);
  assert.equal(by('remarques')[0].multi, true);
  assert.deepEqual([by('accord')[0].kind, by('accord')[0].value], ['check', false]);
  assert.deepEqual(by('civilite').map(field => [field.kind, field.option]), [['radio', 'madame'], ['radio', 'monsieur']]);
  const ville = by('ville')[0];
  assert.deepEqual([ville.kind, ville.combo, ville.options.map(option => option.value)], ['choice', true, ['Paris', 'Lyon', 'Brest']]);
  assert.equal(by('fixe')[0].lock, 'readonly', 'un champ en lecture seule se montre, grisé');
  const second = await GfsForms.read(await doc.getPage(2));
  assert.deepEqual(second.fields.map(field => field.name), ['seconde']);
});

// ---------- remplir et aplatir ----------

test('document : les champs sont remplis puis aplatis, le PDF d\'origine ne bouge pas, les renvois cassés de pdf-lib sont retirés', async () => {
  const bytes = await makeForm();
  const before = Buffer.from(bytes).toString('hex');
  const clean = GfsForms.clean([fill('identite.nom', 'Éloïse Œuvre'), fill('remarques', 'ligne 1\nligne 2'), fill('accord', true), fill('civilite', 'monsieur'), fill('ville', 'Lyon')]);
  const filled = await GfsForms.document(PDFLib, source(bytes), clean);
  const out = await PDFDocument.create({ updateMetadata: false });
  const [page] = await out.copyPages(filled, [0]);
  out.addPage(page);
  const saved = new Uint8Array(await out.save());
  const text = await textOf(saved);
  for (const word of ['Éloïse Œuvre', 'ligne 1', 'ligne 2', 'Lyon', 'verrouillé']) assert.ok(text.includes(word), `« ${word} » est écrit dans la page : ${text}`);
  assert.equal((await (await openDoc(saved)).getPage(1).then(page => page.getAnnotations())).length, 0, 'plus aucun champ : tout est aplati');
  assert.equal(Buffer.from(bytes).toString('hex'), before, 'le PDF d\'origine est resté ce qu\'il était');
  const reread = await PDFDocument.load(saved, { updateMetadata: false });
  assert.equal(reread.getForm().getFields().length, 0);
  const annots = reread.getPage(0).node.Annots();
  assert.equal(annots ? annots.size() : 0, 0, 'aucun renvoi vers un champ supprimé dans /Annots');
  const raw = Buffer.from(saved).toString('latin1');
  const refs = new Set([...raw.matchAll(/(\d+) 0 R/g)].map(hit => Number(hit[1])));
  const defined = new Set([...raw.matchAll(/(?:^|\n)(\d+) 0 obj/g)].map(hit => Number(hit[1])));
  assert.deepEqual([...refs].filter(number => !defined.has(number) && !raw.includes('/Type /ObjStm')), [], 'aucun renvoi vers un objet qui n\'existe pas');
});

test('document : un champ inconnu, en lecture seule, ou une valeur qu\'il refuse laissent le champ comme il était ; les lettres que la police ne trace pas deviennent « ? »', async () => {
  const bytes = await makeForm();
  const clean = GfsForms.clean([fill('inconnu', 'x'), fill('fixe', 'changé'), fill('ville', 'Marseille'), fill('identite.nom', 'Zoé 日本')]);
  const filled = await GfsForms.document(PDFLib, source(bytes), clean);
  const out = await PDFDocument.create({ updateMetadata: false });
  out.addPage((await out.copyPages(filled, [0]))[0]);
  const text = await textOf(new Uint8Array(await out.save()));
  assert.ok(text.includes('verrouillé') && !text.includes('changé'), 'la lecture seule est respectée');
  assert.ok(!text.includes('Marseille'), 'un choix qui n\'existe pas n\'est pas écrit');
  assert.ok(text.includes('Zoé ??'), `les lettres hors police : ${text}`);
});

test('document : un texte trop long pour sa limite est coupé ; les mêmes remplissages relisent le même document (la mesure fabrique quatre fois)', async () => {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage([300, 300]);
  const field = doc.getForm().createTextField('court');
  field.setMaxLength(5);
  field.addToPage(page, { x: 20, y: 200, width: 150, height: 20 });
  const bytes = new Uint8Array(await doc.save({ useObjectStreams: false }));
  const one = source(bytes);
  const fills = GfsForms.clean([fill('court', 'abcdefghij')]);
  const filled = await GfsForms.document(PDFLib, one, fills);
  assert.equal(await GfsForms.document(PDFLib, one, fills), filled, 'le même document, pas une seconde lecture');
  const out = await PDFDocument.create({ updateMetadata: false });
  out.addPage((await out.copyPages(filled, [0]))[0]);
  const text = await textOf(new Uint8Array(await out.save()));
  assert.ok(text.includes('abcde') && !text.includes('abcdef'), text);
  assert.notEqual(await GfsForms.document(PDFLib, one, GfsForms.clean([fill('court', 'x')])), filled, 'd\'autres remplissages, un autre document');
});

// ---------- le côté page ----------

test('le modèle : un remplissage est une entrée { k: \'field\' } ; le remettre comme au départ la retire ; les autres entrées ne bougent pas', () => {
  const field = { name: 'identite.nom', kind: 'text', value: 'Dupont', option: '', lock: '' };
  const a = model.filled([], field, 'Durand');
  assert.deepEqual(a.map(item => [item.k, item.name, item.value]), [['field', 'identite.nom', 'Durand']]);
  const text = edits.newEdit('rect', { x: 1, y: 2, w: 3, h: 4 });
  const b = model.filled([text, ...a], field, 'Martin');
  assert.deepEqual(b.map(item => item.k), ['rect', 'field'], 'une seule entrée par champ, les ajouts ne bougent pas');
  assert.equal(b[1].value, 'Martin');
  assert.equal(b[0], text);
  const c = model.filled(b, field, 'Dupont');
  assert.deepEqual(c, [text], 'remettre la valeur d\'origine retire l\'entrée : rien n\'est écrit pour rien');
  assert.notEqual(c, b, 'la liste n\'est jamais changée sur place');
  const check = { name: 'accord', kind: 'check', value: false, option: '', lock: '' };
  assert.equal(model.filled([], check, true)[0].value, true);
  assert.deepEqual(model.filled(model.filled([], check, true), check, false), []);
  const radio = { name: 'civilite', kind: 'radio', value: '', option: 'monsieur', lock: '' };
  assert.equal(model.filled([], radio, 'monsieur')[0].value, 'monsieur');
  assert.equal(model.filled([], { ...field, lock: 'readonly' }, 'x').length, 0, 'un champ verrouillé ne se remplit pas');
});

test('le modèle : la valeur montrée est celle de la personne, sinon celle du PDF ; le nombre de pages remplies se compte', () => {
  const field = { name: 'ville', kind: 'choice', value: '', option: '', lock: '' };
  const done = model.filled([], field, 'Lyon');
  assert.equal(model.shown(done, field), 'Lyon');
  assert.equal(model.shown([], { ...field, value: 'Paris' }), 'Paris');
  assert.equal(model.shown(model.filled([], { ...field, value: 'Paris' }, ''), { ...field, value: 'Paris' }), '', 'vider un champ prérempli est un geste : le champ reste vide');
  const pages = [{ edits: done }, { edits: [] }, { edits: model.filled([], { name: 'a', kind: 'text', value: '', option: '', lock: '' }, 'x') }, {}];
  assert.equal(model.filledPages(pages), 2);
  assert.equal(model.filledPages(null), 0);
  assert.deepEqual(edits.cleanEdits(done).map(item => item.k), ['field'], 'la liste de la page garde l\'entrée (brouillon, retour au plan)');
  assert.equal(edits.cleanEdits([{ k: 'field', name: '', value: 'a' }]).length, 0);
  assert.equal(edits.cleanEdits([{ k: 'field', name: 'a', value: 3 }]).length, 0);
});

test('le modèle : la lecture des champs rendus par le moteur est contrôlée, et rangée dans l\'ordre de lecture', () => {
  const raw = { w: 595, h: 842, fields: [
    { name: 'b', kind: 'text', x: 300, y: 100, w: 50, h: 10, value: '', option: '', options: [], lock: '' },
    { name: 'a', kind: 'text', x: 20, y: 101, w: 50, h: 10, value: 'x', option: '', options: [], lock: '' },
    { name: 'c', kind: 'text', x: 20, y: 200, w: 50, h: 10, value: '', option: '', options: [], lock: '' },
    { name: 'mauvais', kind: 'inconnu', x: 1, y: 1, w: 1, h: 1 },
    { name: 'sans-taille', kind: 'text', x: 1, y: 1, w: 0, h: 10 },
    null,
  ] };
  const read = model.readFields(raw);
  assert.deepEqual(read.fields.map(field => field.name), ['a', 'b', 'c'], 'de haut en bas, de gauche à droite, une même ligne à deux points près');
  assert.deepEqual([read.w, read.h], [595, 842]);
  assert.equal(model.readFields({ w: 0, h: 842, fields: [] }), null);
  assert.equal(model.readFields(null), null);
});
