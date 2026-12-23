// « Ouvrir comme document dans Publipostage+ » côté GFS (lot 1, décidé le 11/12) : le compte rendu du moteur (contrôlé, dit en phrases), le geste (octets du PDF,
// conversion, fenêtre de compte rendu, refus avec un bouton, ouverture du fichier Word), l'article du menu d'un PDF (grisé jamais masqué) et le choix de l'article
// « Word » de « Importer ». Du code sans écran, avec des doublures pour les interfaces de GFS ; la conversion dans le vrai cadre et l'ouverture dans la vraie
// Publipostage+ se mesurent dans le labo (labo/run-pdf-document.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanReport, lossy, reportItems } from '../js/atelier/atelier-document-report.js';
import { DocumentGesture, wordNameOf, WORD_TYPE } from '../js/atelier/atelier-document.js';
import { AtelierError } from '../js/atelier/atelier-frame.js';
import { documentItem } from '../js/explorer/explorer-document.js';
import { rowItems } from '../js/explorer/explorer-menus.js';
import { wordEntryOf } from '../js/files/import-file.js';
import { FR, EN } from './kept-setup.mjs';

const t = FR.t;
const PDF = '%PDF-1.7\n1 0 obj\n<<>>\nendobj\n';
const calm = { pages: 3, words: 120, headings: 2, lists: 1, links: 0, header: false, footer: true, fonts: [], lost: { images: 0, tables: 0, columns: 0, pale: 0, rotated: 0, mismatch: 0 }, slides: false };

test('le compte rendu du moteur est contrôlé : des nombres entiers raisonnables, des noms courts, jamais plus de huit polices', () => {
  assert.deepEqual(cleanReport(null), cleanReport({}));
  const raw = { pages: '3', words: -4, headings: 1.5, lists: 2, lost: { images: 4, tables: 'x', columns: 1e12 }, slides: 'oui', header: 1,
    fonts: [{ from: 'A'.repeat(300), to: 'Arial\u0000' }, null, ...Array.from({ length: 20 }, (_, index) => ({ from: `F${index}`, to: 'Arial' }))] };
  const report = cleanReport(raw);
  assert.deepEqual([report.pages, report.words, report.headings, report.lists], [0, 0, 0, 2], 'ce qui n\'est pas un entier ≥ 0 devient 0');
  assert.deepEqual([report.lost.images, report.lost.tables, report.lost.columns], [4, 0, 0]);
  assert.deepEqual([report.slides, report.header], [false, false], 'seul `true` compte');
  assert.equal(report.fonts.length, 8);
  assert.equal(report.fonts[0].from.length, 80);
  assert.equal(report.fonts[0].to, 'Arial ');
});

test('on ne demande rien quand rien ne se perd ; sinon une phrase par perte, puis les polices remplacées', () => {
  assert.equal(lossy(cleanReport(calm)), false);
  assert.equal(lossy(cleanReport({ ...calm, fonts: [{ from: 'Garamond', to: 'Times New Roman' }] })), false, 'une police remplacée ne demande pas à elle seule');
  assert.deepEqual(reportItems(cleanReport({ ...calm, fonts: [{ from: 'Garamond', to: 'Times New Roman' }] }), t), []);
  const report = cleanReport({ ...calm, lost: { ...calm.lost, images: 1, columns: 2, pale: 1 }, slides: true, fonts: [{ from: 'Garamond', to: 'Times New Roman' }] });
  assert.equal(lossy(report), true);
  const items = reportItems(report, t);
  assert.equal(items.length, 5);
  assert.match(items[0], /présentation/);
  assert.match(items[1], /1 image n’est pas reprise \(image de fond/);
  assert.match(items[2], /2 pages/);
  assert.match(items[4], /Garamond → Times New Roman/);
  assert.match(reportItems(cleanReport({ ...calm, lost: { ...calm.lost, images: 3 } }), EN.t)[0], /3 images are not kept/);
  assert.match(reportItems(cleanReport({ ...calm, lost: { ...calm.lost, tables: 2 } }), t)[0], /2 tableaux ne sont pas repris : le texte reste, sans les cases/);
  assert.match(reportItems(cleanReport({ ...calm, lost: { ...calm.lost, tables: 1 } }), EN.t)[0], /1 table is not kept: the text stays, without the cells/);
});

test('le fichier Word porte le nom du PDF sans son extension', () => {
  assert.equal(wordNameOf('Rapport annuel.PDF'), 'Rapport annuel.docx');
  assert.equal(wordNameOf('.pdf'), 'document.docx');
  assert.equal(wordNameOf(''), 'document.docx');
  assert.equal(wordNameOf('notes.v2'), 'notes.v2.docx');
});

// Les doublures du geste : tout ce que la personne verrait est noté dans `log`.
function gesture({ convert, asks = [], kept = null, attachments = null, open = async () => true } = {}) {
  const log = { asks: [], notices: [], hidden: 0, opened: [], atelier: [], converted: [] };
  const answers = [...asks];
  const o = {
    converter: { convert: async buffer => { log.converted.push(buffer.byteLength); return convert(log.converted.length); } },
    kept: kept || { load: async () => new Blob([PDF]) },
    attachments: attachments || { download: async () => new Blob([PDF]) },
    t, ask: async opts => { log.asks.push(opts); return answers.length ? answers.shift() : true; },
    notice: text => log.notices.push(text), hideNotice: () => { log.hidden += 1; }, appName: id => `App ${id}`, app: () => 'publipostage',
    open: async file => { log.opened.push(file); return open(file); }, atelier: file => log.atelier.push(file),
  };
  return { log, run: file => new DocumentGesture(o).run(file) };
}
const word = () => new Uint8Array([80, 75, 3, 4]).buffer;
const kept = name => ({ key: 'gfs-fichiers:a', app: 'gfs-fichiers', id: 'a', name });

test('un PDF qui se convertit sans perte s\'ouvre tout de suite, sans fenêtre : le fichier Word porte le nom du PDF', async () => {
  const { log, run } = gesture({ convert: () => ({ buffer: word(), report: calm }) });
  assert.equal(await run(kept('Arrêté 12.pdf')), true);
  assert.equal(log.asks.length, 0);
  assert.equal(log.opened.length, 1);
  assert.deepEqual([log.opened[0].name, log.opened[0].type], ['Arrêté 12.docx', WORD_TYPE]);
  assert.equal(log.opened[0].size, 4);
  assert.match(log.notices[0], /Conversion de « Arrêté 12\.pdf »/);
  assert.equal(log.hidden, 1, 'la phrase de conversion s\'efface à la fin');
});

test('un PDF qui perd quelque chose : la fenêtre le dit, « Ouvrir quand même » ouvre, « Annuler » n\'ouvre rien', async () => {
  const lost = { ...calm, lost: { ...calm.lost, columns: 2 } };
  const yes = gesture({ convert: () => ({ buffer: word(), report: lost }), asks: [true] });
  assert.equal(await yes.run(kept('A.pdf')), true);
  const ask = yes.log.asks[0];
  assert.equal(ask.title, t('pdoc.report.title', { name: 'A.pdf' }));
  assert.equal(ask.items.length, 1);
  assert.equal(ask.confirmLabel, t('pdoc.report.open'));
  assert.equal(ask.cancelLabel, t('at.cancel'));
  assert.match(ask.note, /App publipostage/);
  assert.equal(yes.log.opened.length, 1);
  const no = gesture({ convert: () => ({ buffer: word(), report: lost }), asks: [false] });
  assert.equal(await no.run(kept('A.pdf')), false);
  assert.equal(no.log.opened.length, 0);
});

test('un scan, un PDF trop long : la phrase dit pourquoi et son bouton ouvre le PDF dans l\'Atelier PDF ; « Fermer » ne fait rien de plus', async () => {
  for (const reason of ['notext', 'big']) {
    const { log, run } = gesture({ convert: () => ({ failed: true, reason, images: 0 }), asks: [true] });
    assert.equal(await run(kept('Scan.pdf')), false);
    assert.equal(log.asks.length, 1);
    assert.equal(log.asks[0].message, t(`pdoc.fail.${reason}`, { name: 'Scan.pdf' }));
    assert.equal(log.asks[0].confirmLabel, t('pdoc.fail.atelier'));
    assert.equal(log.atelier.length, 1, 'jamais d\'impasse : le PDF se lit au moins dans l\'atelier');
    assert.equal(log.opened.length, 0);
  }
  const closed = gesture({ convert: () => ({ failed: true, reason: 'notext', images: 0 }), asks: [false] });
  await closed.run(kept('Scan.pdf'));
  assert.deepEqual([closed.log.atelier.length, closed.log.opened.length], [0, 0]);
});

test('un moteur qui ne démarre pas : « Réessayer » relance la conversion, qui réussit au second essai', async () => {
  const { log, run } = gesture({ convert: n => { if (n === 1) throw new AtelierError('library'); return { buffer: word(), report: calm }; }, asks: [true] });
  assert.equal(await run(kept('A.pdf')), true);
  assert.equal(log.asks[0].confirmLabel, t('pdoc.fail.retry'));
  assert.equal(log.converted.length, 2);
  assert.equal(log.opened.length, 1);
});

test('un PDF protégé ou abîmé est refusé avec la phrase de l\'atelier et le bouton de l\'atelier ; un cadre refermé ne dit rien', async () => {
  const refused = gesture({ convert: () => { throw new AtelierError('password'); }, asks: [true] });
  assert.equal(await refused.run(kept('Secret.pdf')), false);
  assert.equal(refused.log.asks[0].message, t('at.refused.password', { name: 'Secret.pdf' }));
  assert.equal(refused.log.asks[0].confirmLabel, t('pdoc.fail.atelier'));
  assert.equal(refused.log.atelier.length, 1);
  const closed = gesture({ convert: () => { throw new AtelierError('closed'); } });
  assert.equal(await closed.run(kept('A.pdf')), false);
  assert.equal(closed.log.asks.length, 0);
});

test('une pièce jointe de Grist : téléchargée par sa cellule et jugée sur son contenu ; un fichier qui n\'est pas un PDF est dit sans convertir', async () => {
  const piece = { key: 'pj:9', name: 'Devis.pdf', pj: { table: 'T', column: 'C', row: 4, attachment: 9, pdf: true } };
  const asked = [];
  const good = gesture({ convert: () => ({ buffer: word(), report: calm }), attachments: { download: async item => { asked.push(item); return new Blob([PDF]); } } });
  assert.equal(await good.run(piece), true);
  assert.deepEqual(asked, [{ table: 'T', column: 'C', row: 4, attachment: 9 }]);
  assert.equal(good.log.opened[0].name, 'Devis.docx');
  const fake = gesture({ convert: () => ({ buffer: word(), report: calm }), attachments: { download: async () => new Blob(['<html>pas un PDF</html>']) } });
  assert.equal(await fake.run(piece), false);
  assert.equal(fake.log.converted.length, 0);
  assert.equal(fake.log.asks[0].message, t('at.notPdf', { name: 'Devis.pdf' }));
  const refused = gesture({ convert: () => ({ buffer: word(), report: calm }), attachments: { download: async () => { throw new Error('HTTP 403'); } } });
  assert.equal(await refused.run(piece), false);
  assert.equal(refused.log.converted.length, 0);
  assert.equal(refused.log.asks.length, 1, 'la phrase dit le refus du serveur, avec son bouton « Fermer »');
});

// L'article « Word » de « Importer » et l'article du menu d'un PDF.
const word1 = (extra = {}) => ({ app: 'publipostage', valeur: 'word', type: 'document', extensions: ['.docx'], greyed: false, ...extra });
const pdfEntry = { app: 'gfs-fichiers', valeur: 'pdf', type: 'pdf', extensions: ['.pdf'] };

test('l\'article « Word » : celui d\'une app prête, sinon le premier (grisé, avec sa raison), sinon rien ; ni le PDF ni « D\'un autre document »', () => {
  assert.equal(wordEntryOf([pdfEntry, { action: 'receive', greyed: false }]), null);
  assert.equal(wordEntryOf([]), null);
  const grey = word1({ greyed: true, reason: 'à installer' });
  assert.equal(wordEntryOf([pdfEntry, grey]), grey);
  const ready = word1({ app: 'autre' });
  assert.equal(wordEntryOf([grey, ready]), ready);
  assert.equal(wordEntryOf([{ ...word1(), kind: 'guide' }]), null);
});

function menuContext(entries, extra = {}) {
  const calls = [];
  const x = { t, calls, choice: false, opts: { importTypes: () => entries, appName: id => `App ${id}`, onDocument: file => calls.push(file.key), ...extra } };
  return x;
}

test('le menu d\'un PDF : « Ouvrir comme document dans {app} » ; grisé (jamais masqué) sans app ou app non prête ; le clic appelle toujours le geste, qui dit pourquoi', () => {
  const ready = documentItem(menuContext([word1()]), kept('A.pdf'))[0];
  assert.equal(ready.label, 'Ouvrir comme document dans App publipostage');
  assert.equal(ready.icon, 'doc');
  assert.equal(ready.greyed, false);
  const none = menuContext([pdfEntry]);
  const missing = documentItem(none, { ...kept('A.pdf'), key: 'k1' })[0];
  assert.equal(missing.label, t('pdoc.menuNone'));
  assert.equal(missing.greyed, true);
  missing.run();
  assert.deepEqual(none.calls, ['k1']);
  assert.equal(documentItem(menuContext([word1({ greyed: true })]), kept('A.pdf'))[0].greyed, true);
  assert.deepEqual(documentItem(menuContext([word1()], { onDocument: null }), kept('A.pdf')), [], 'sans la porte du geste (l\'explorateur seul) : rien');
  assert.deepEqual(documentItem({ ...menuContext([word1()]), choice: true }, kept('A.pdf')), [], 'pendant le choix d\'un fichier pour une app : rien');
  assert.match(documentItem({ ...menuContext([word1()]), t: EN.t }, kept('A.pdf'))[0].label, /^Open as a document in /);
});

test('dans le menu d\'une ligne de l\'explorateur, l\'article est là pour un PDF gardé, après « Atelier PDF », et n\'est pas là pour un autre fichier', () => {
  const calls = [];
  const base = {
    t, view: 'folder', choice: false, rows: [], shown: [],
    opts: { notice: () => {}, appName: id => id, importTypes: () => [word1()], onAtelier: () => {}, onDocument: file => calls.push(file.key),
      filing: {}, sharing: { whyNot: () => null, open: () => {} } },
    bin: { handles: () => true }, copying: { handles: () => true }, shared: { menu: () => null }, openAs: () => ({ label: t('ex.open'), icon: 'open', greyed: false }),
    act: { activate: () => {} },
  };
  const pdfFile = { key: 'gfs-fichiers:a', name: 'A.pdf', app: 'gfs-fichiers', id: 'a', pinned: false };
  const withPdf = { ...base, shown: [pdfFile], kept: { has: () => true, extras: () => [] } };
  const labels = rowItems(withPdf, pdfFile.key).map(entry => (entry === '-' ? '-' : entry.label));
  const at = labels.indexOf(t('at.menu'));
  assert.ok(at >= 0);
  assert.ok(labels.indexOf('Ouvrir comme document dans publipostage') > at);
  const doc = { key: 'publipostage:7', name: 'Convocation', app: 'publipostage', id: 7, pinned: false };
  const withDoc = { ...base, shown: [doc], kept: { has: () => false, extras: () => [] } };
  assert.ok(!rowItems(withDoc, doc.key).some(entry => entry !== '-' && String(entry.label).startsWith('Ouvrir comme document')));
});
