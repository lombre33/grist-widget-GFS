// Les anciens formats d'Office (js/files/legacy-formats.js) : reconnus à leur nom, puis à leurs premiers octets (un `.doc` qui est un `.docx` mal nommé se lit),
// avec la phrase et le bouton qui évitent l'impasse du 08/12 (un `.doc` glissé ou choisi : « n'est pas un format que GFS sait importer », sans un geste). Les octets des
// fichiers sont ceux des vrais fichiers (une signature de conteneur binaire d'Office, un paquet zip) ; les vrais fichiers eux-mêmes sont lus par le lecteur de
// Publipostage+ dans labo/run-formats-reels.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEGACY, legacyOf, sniff, legacyRefusal, judgePicked, pickerAccept, legacyText } from '../js/files/legacy-formats.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]; // l'en-tête d'un conteneur binaire (.doc, .xls, .ppt, ou un fichier protégé)
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const named = (name, bytes) => Object.assign(new Blob([Uint8Array.from(bytes)]), { name });
const WORD = { app: 'publipostage', valeur: 'word', label: 'Word', extensions: ['.docx', '.docm', '.dotx', '.dotm'], quiet: true };
const EXCEL = { app: 'publipostage', valeur: 'excel', label: 'Excel', extensions: ['.xlsx', '.xlsm'], quiet: true };

test('le nom annonce un ancien format : `.doc`, `.dot`, `.xls`, `.xlt`, `.ppt`, `.pps`, `.pot`, quelle que soit la casse, jamais le format d\'aujourd\'hui', () => {
  const found = name => (legacyOf(name) || {}).valeur || null;
  assert.deepEqual(['Avenant.doc', 'MODELE.DOT', 'a(1)(1).DoC'].map(found), ['word', 'word', 'word']);
  assert.deepEqual(['Budget.xls', 'modele.XLT'].map(found), ['excel', 'excel']);
  assert.deepEqual(['cours.ppt', 'show.pps', 'base.pot'].map(found), ['powerpoint', 'powerpoint', 'powerpoint']);
  for (const name of ['a.docx', 'a.docm', 'a.dotx', 'a.xlsx', 'a.xlsm', 'a.pptx', 'a.potx', 'a.ppsx', 'doc', 'a.doc.txt', 'a.md']) assert.equal(found(name), null, name);
  assert.deepEqual(LEGACY.map(item => item.target), ['.docx', '.xlsx', '.pptx']);
});

test('les premiers octets : un conteneur binaire d\'Office, un paquet zip, autre chose ; un fichier vide ou illisible n\'est ni l\'un ni l\'autre', async () => {
  assert.equal(await sniff(named('a.doc', OLE)), 'ole');
  assert.equal(await sniff(named('a.docx', ZIP)), 'zip');
  assert.equal(await sniff(named('a.doc', [0x48, 0x65, 0x6c, 0x6c, 0x6f])), 'other');
  assert.equal(await sniff(named('a.doc', [])), 'other');
  const warned = [];
  const warn = console.warn;
  console.warn = (...args) => warned.push(args);
  try { assert.equal(await sniff({ slice: () => { throw new Error('illisible'); } }), 'other'); } finally { console.warn = warn; }
  assert.equal(warned.length, 1, 'un fichier illisible est dit à la console, sans rien casser');
});

test('un ancien format de la liste d\'import : la phrase dit le logiciel et l\'extension, le bouton choisit le fichier converti parmi les extensions du format d\'aujourd\'hui', async () => {
  const legacy = legacyOf('Avenant.doc');
  const refused = await legacyRefusal({ file: named('Avenant.doc', OLE), entry: WORD, legacy }, t);
  assert.deepEqual(refused, { state: 'failed', text: legacyText(t, 'Avenant.doc', legacy), help: { label: 'ex.imp.pickConverted', accept: '.docx,.docm,.dotx,.dotm' } });
  assert.match(refused.text, /« Avenant\.doc » est un ancien format Word \(avant 2007\)/);
  assert.match(refused.text, /Enregistrez-le en \.docx depuis Word ou LibreOffice/);
});

test('un `.doc` qui est un paquet zip (un `.docx` mal nommé), ou dont on ne sait rien, n\'est pas refusé par GFS : l\'app en décide', async () => {
  const legacy = legacyOf('a.doc');
  assert.equal(await legacyRefusal({ file: named('a.doc', ZIP), entry: WORD, legacy }, t), null);
  assert.equal(await legacyRefusal({ file: named('a.doc', [0x41, 0x42]), entry: WORD, legacy }, t), null);
});

test('le fichier choisi pour un article « Importer » : bon format, ancien nom d\'un paquet zip, ancien format du même logiciel, ou pas le bon format', async () => {
  assert.deepEqual(await judgePicked(named('a.docx', ZIP), WORD), { kind: 'ok' });
  assert.deepEqual(await judgePicked(named('a.doc', ZIP), WORD), { kind: 'ok' }, 'un .docx qui porte l\'extension .doc se lit');
  assert.deepEqual(await judgePicked(named('a.doc', OLE), WORD), { kind: 'legacy', legacy: legacyOf('a.doc') });
  assert.deepEqual(await judgePicked(named('a.xls', OLE), WORD), { kind: 'wrong' }, 'un .xls choisi pour Word n\'est pas un ancien format de Word');
  assert.deepEqual(await judgePicked(named('a.xls', OLE), EXCEL), { kind: 'legacy', legacy: legacyOf('a.xls') });
  assert.deepEqual(await judgePicked(named('photo.png', [1, 2, 3]), WORD), { kind: 'wrong' });
  assert.deepEqual(await judgePicked(named('a.doc', [0x41]), WORD), { kind: 'wrong' }, 'un .doc qui n\'est ni binaire ni zip n\'est pas un document Word');
});

test('le sélecteur d\'un article propose les anciens noms du même logiciel : la personne voit son `.doc` et apprend pourquoi il ne s\'importe pas', () => {
  assert.equal(pickerAccept(WORD), '.docx,.docm,.dotx,.dotm,.doc,.dot');
  assert.equal(pickerAccept(EXCEL), '.xlsx,.xlsm,.xls,.xlt');
  assert.equal(pickerAccept({ valeur: 'markdown', extensions: ['.md'] }), '.md', 'un format sans ancien nom garde sa liste');
});
