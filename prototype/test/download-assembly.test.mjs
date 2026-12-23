// « Télécharger en ZIP », documents d'apps (lot 3 du 10/12 ; js/explorer/download-assembly.js) : un document que son app sait exporter (`actions.exporter`) entre dans
// le ZIP sous le nom de son document et l'extension de son format, les autres restent dehors. Des doublures du contrôleur : le vrai cadre caché se mesure dans le
// labo (labo/run-zip-app.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDownloads } from '../js/explorer/download-assembly.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const doc = (name, over = {}) => ({ key: `publipostage:${name}`, app: 'publipostage', id: '12', name, type: 'document', known: true, folder: 'Courriers', weight: 10, ts: 1, ...over });
const pdf = name => ({ key: `gfs:${name}`, app: 'gfs.files', id: name, name, type: 'pdf', known: true, folder: 'Courriers', weight: 5, ts: 1 });
const roots = files => files.map(file => ({ file }));
const FORMATS = { document: 'docx', email: 'eml' };

// Le ZIP que la tâche offre au navigateur : `saveText` pose un lien sur le document et le clique ; la doublure garde le Blob et le nom proposé.
function fakeDocument() {
  const saved = { names: [], blob: null };
  const link = { remove() {}, click() { saved.names.push(link.download); } };
  const original = URL.createObjectURL;
  const timer = globalThis.setTimeout;
  URL.createObjectURL = blob => { saved.blob = blob; return 'blob:essai'; };
  // `saveText` rend l'adresse au bout d'une minute : ce minuteur ne doit pas garder le processus des essais en vie.
  globalThis.setTimeout = (work, ms, ...rest) => { const handle = timer(work, ms, ...rest); if (ms >= 60000) handle.unref(); return handle; };
  return { saved, restore: () => { URL.createObjectURL = original; globalThis.setTimeout = timer; }, doc: { createElement: () => link, body: { append() {} } } };
}

// Le contrôleur en doublure : `lock` éteint l'app, `exportFile` est ce que fait son cadre caché, `calls` garde ce qu'on lui a demandé, `notices` les avis, `offers` les
// phrases offertes avec leur bouton « Ouvrir le fichier » (`offer: false` : l'explorateur monté sans le contrôleur de GFS, la phrase reste un avis).
const NAMES = { publipostage: 'Publipostage+', autre: 'Autre+' };
function build({ files, lock = null, apps = ['publipostage'], exportFile = async () => ({ fichier: new Blob(['PK']), type: 'docx' }), doc: page = null, offer = true, formats = FORMATS }) {
  const calls = [];
  const notices = [];
  const offers = [];
  const c = {
    t, locale: 'fr', doc: page, notice: text => notices.push(text), appName: id => NAMES[id] || id, explorer: { files, folders: [], state: { view: 'folder' } }, pjFolder: null,
    kept: { has: file => file.app === 'gfs.files', fetch: async () => ({ blob: new Blob(['%PDF-']) }) },
    appById: id => (apps.includes(id) ? { manifest: { id, actions: { exporter: formats } } } : null), lockOf: () => lock,
    fabrication: { exportFile: async args => { calls.push(args); return exportFile(args); } },
  };
  return { ...buildDownloads(c, offer ? (file, text) => offers.push({ file, text }) : undefined), calls, notices, offers };
}

// Les noms du répertoire central d'un ZIP.
async function entryNames(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const names = [];
  for (let at = 0; at + 46 < bytes.length; at++) {
    if (view.getUint32(at, true) !== 0x02014b50) continue;
    const length = view.getUint16(at + 28, true);
    names.push(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + length)));
  }
  return names;
}

const settled = async jobs => { for (let i = 0; i < 200 && jobs.busy; i++) await new Promise(resolve => setTimeout(resolve, 5)); };

test('un document d\'app que son app exporte entre dans le ZIP ; un type sans format, une app absente ou éteinte, un raccourci et la corbeille restent dehors', () => {
  const files = [doc('Courrier'), doc('Fiche', { type: 'macro' }), doc('Ailleurs', { app: 'autre' }), doc('Éteint', { id: '13' }), doc('Lien', { shortcut: true }),
    doc('Corbeille', { trashed: true }), pdf('Reçu.pdf')];
  const { control } = build({ files });
  const plan = control.plan(roots(files));
  assert.deepEqual(plan.items.map(item => item.path), ['Courrier', 'Éteint', 'Reçu.pdf']);
  assert.deepEqual(plan.left, { apps: 3, shortcuts: 1 }, 'un type sans format, une app absente, la corbeille : dehors ; le raccourci aussi');
  const locked = build({ files: [doc('Courrier')], lock: { text: 'éteinte' } }).control.plan(roots([doc('Courrier')]));
  assert.deepEqual([locked.items.length, locked.left.apps], [0, 1], 'une app éteinte : le document reste dehors, rien ne demande de la rallumer en plein lot');
});

test('l\'article de menu reste ouvert quand un document d\'app peut partir, grisé avec la phrase sinon', () => {
  const { control } = build({ files: [doc('Courrier')] });
  assert.equal(control.why(roots([doc('Courrier')]), false), null);
  const macro = doc('Fiche', { type: 'macro' });
  assert.equal(build({ files: [macro] }).control.why(roots([macro]), false), t('zip.none.apps', { apps: 'Publipostage+', a: 1, n: 1, name: 'Fiche' }));
});

// « Jamais d'impasse » (contrats 1.6) : « Rien de ceci ne peut entrer dans un ZIP » sans dire quelle app ni quoi faire était un cul-de-sac. La phrase nomme l'app et le document,
// et son bouton « Ouvrir le fichier » ouvre le document dans son app, où la personne l'exporte elle-même.
test('rien ne peut entrer dans le ZIP : la phrase nomme l\'app et le document, et le bouton ouvre le document dans son app', () => {
  const first = doc('Fiche', { type: 'macro' });
  const second = doc('Autre fiche', { id: '13', type: 'macro' });
  const files = [first, second];
  const { control, notices, offers } = build({ files });
  const item = control.item({ roots: roots(files), label: 'Télécharger en ZIP' });
  assert.equal(item.greyed, true, 'l\'article reste là, grisé : jamais masqué');
  item.run();
  assert.deepEqual(notices, [], 'pas un simple avis');
  assert.equal(offers.length, 1);
  assert.equal(offers[0].file, first, 'le bouton ouvre le premier document laissé dehors');
  assert.equal(offers[0].text, t('zip.none.apps', { apps: 'Publipostage+', a: 1, n: 2, name: 'Fiche' }));
  assert.match(offers[0].text, /Publipostage\+ ne sait pas encore exporter ces documents/);
  assert.match(offers[0].text, /Ouvrez « Fiche » dans son app/);
});

test('rien ne peut entrer : deux apps sont nommées ensemble, au pluriel ; une app éteinte dit sa raison, avec le même bouton', () => {
  const files = [doc('Fiche', { type: 'macro' }), doc('Plan', { app: 'autre', id: '3', type: 'macro' })];
  const both = build({ files, apps: ['publipostage', 'autre'] }).control.why(roots(files), false);
  assert.match(both, /Publipostage\+ et Autre\+ ne savent pas encore exporter ces documents/);
  const locked = build({ files: [doc('Courrier')], lock: { text: 'Allumez Publipostage+ pour ouvrir ce fichier.' } });
  const one = [doc('Courrier')];
  locked.control.item({ roots: roots(one), label: 'ZIP' }).run();
  assert.equal(locked.offers.length, 1);
  assert.equal(locked.offers[0].text, t('zip.none.locked', { reason: 'Allumez Publipostage+ pour ouvrir ce fichier.' }));
  assert.doesNotMatch(locked.offers[0].text, /ne sait pas encore exporter/, 'une app éteinte ne « ne sait pas » : elle est éteinte');
});

test('rien ne peut entrer : un raccourci dit où aller, sans bouton ; l\'explorateur seul garde l\'avis ; un dossier vide dit qu\'il est vide', () => {
  const link = doc('Lien', { shortcut: true });
  const short = build({ files: [link] });
  short.control.item({ roots: roots([link]), label: 'ZIP' }).run();
  assert.deepEqual([short.offers.length, short.notices], [0, [t('zip.none.shortcuts', { n: 1 })]]);
  const macro = doc('Fiche', { type: 'macro' });
  const alone = build({ files: [macro], offer: false });
  alone.control.item({ roots: roots([macro]), label: 'ZIP' }).run();
  assert.deepEqual(alone.notices, [t('zip.none.apps', { apps: 'Publipostage+', a: 1, n: 1, name: 'Fiche' })], 'sans le contrôleur de GFS, la phrase reste un avis');
  const nothing = build({ files: [] });
  nothing.control.item({ roots: [{ folder: 'Vide' }], label: 'ZIP' }).run();
  assert.deepEqual([nothing.offers.length, nothing.notices], [0, [t('zip.empty')]]);
});

test('lire un document d\'app : l\'app le fabrique (type, identifiant, nom) ; l\'extension du format est posée au nom, sauf s\'il la porte déjà', async () => {
  const files = [doc('Courrier'), doc('Bilan.DOCX', { id: '14' }), doc('Message', { id: '15', type: 'email' })];
  const page = fakeDocument();
  try {
    const { jobs, control, calls } = build({ files, doc: page.doc, exportFile: async args => ({ fichier: new Blob(['PK']), type: args.type === 'email' ? 'eml' : 'docx' }) });
    await jobs.start(control.plan(roots(files)), 'Courriers');
    await settled(jobs);
    assert.deepEqual(calls.map(call => [call.app, call.type, call.id, call.nom]), [['publipostage', 'document', '12', 'Courrier'], ['publipostage', 'document', '14', 'Bilan.DOCX'],
      ['publipostage', 'email', '15', 'Message']]);
    assert.deepEqual(page.saved.names, ['Courriers.zip']);
    assert.deepEqual(await entryNames(page.saved.blob), ['Courrier.docx', 'Bilan.DOCX', 'Message.eml'], 'une seule terminaison, celle du format du type');
  } finally { page.restore(); }
});

test('un nom trop long est coupé à 120 signes, un nom vide n\'est pas envoyé', async () => {
  const files = [doc('N'.repeat(300)), doc('   ', { id: '15' })];
  const page = fakeDocument();
  try {
    const { jobs, control, calls } = build({ files, doc: page.doc });
    await jobs.start(control.plan(roots(files)), 'Courriers');
    await settled(jobs);
    assert.equal(calls[0].nom.length, 120);
    assert.equal(Object.hasOwn(calls[1], 'nom'), false);
  } finally { page.restore(); }
});

test('une panne de l\'app est dite avec sa phrase, sans perdre les autres fichiers', async () => {
  const files = [doc('Courrier'), pdf('Reçu.pdf')];
  const { jobs, control } = build({ files, exportFile: async () => { throw Object.assign(new Error('Ce document a des champs liés à une ligne.'), { code: 'GFS_ECHEC' }); } });
  await jobs.start(control.plan(roots(files)), 'Courriers');
  for (let i = 0; i < 200 && jobs.state.phase === 'reading'; i++) await new Promise(resolve => setTimeout(resolve, 5));
  const state = jobs.state;
  assert.equal(state.phase, 'partial');
  assert.deepEqual(state.failed.map(each => [each.path, each.text]), [['Courrier', 'Ce document a des champs liés à une ligne.']]);
  assert.equal(state.ready, 1, 'le PDF est prêt');
  jobs.cancel();
});

// « Télécharger » d'un seul document d'app (décidé le 11/12 : un fichier = un fichier, comme un PDF) : le document sort seul, sous son nom et l'extension de son format,
// sans ZIP.
test('« Télécharger » d\'un document d\'app : il part seul, sous son nom et l\'extension de son format, sans ZIP', async () => {
  const file = doc('Courrier');
  const page = fakeDocument();
  try {
    const { jobs, control, calls, notices } = build({ files: [file], doc: page.doc });
    const item = control.fileItem(file, false);
    assert.equal(item.label, t('files.download'));
    assert.equal(item.greyed, false);
    item.run();
    await settled(jobs);
    assert.deepEqual(calls.map(call => [call.app, call.type, call.id, call.nom]), [['publipostage', 'document', '12', 'Courrier']]);
    assert.deepEqual(page.saved.names, ['Courrier.docx'], 'le nom du document et l\'extension de son format, pas « .zip »');
    assert.equal(await page.saved.blob.text(), 'PK', 'le document lui-même, pas une archive');
    assert.equal(notices.length, 1, 'une phrase, qui ne parle pas de ZIP');
    assert.match(notices[0], /^« Courrier\.docx » est téléchargé : /);
    assert.doesNotMatch(notices[0], /ZIP/);
    assert.equal(jobs.busy, false);
  } finally { page.restore(); }
});

test('« Télécharger » d\'un document d\'app : une app qui ne sait pas l\'exporter grise l\'article, la phrase nomme l\'app, sans parler de ZIP, avec « Ouvrir le fichier »', () => {
  const macro = doc('Fiche', { type: 'macro' });
  const { control, notices, offers } = build({ files: [macro] });
  const item = control.fileItem(macro, false);
  assert.equal(item.greyed, true, 'grisé, jamais masqué');
  item.run();
  assert.deepEqual(notices, []);
  assert.equal(offers.length, 1);
  assert.equal(offers[0].file, macro);
  assert.equal(offers[0].text, t('zip.one.none.apps', { app: 'Publipostage+', name: 'Fiche' }));
  assert.match(offers[0].text, /Publipostage\+ ne sait pas encore exporter ce document/);
  assert.doesNotMatch(offers[0].text, /ZIP/);
  const locked = build({ files: [doc('Courrier')], lock: { text: 'Allumez Publipostage+ pour ouvrir ce fichier.' } });
  locked.control.fileItem(doc('Courrier'), false).run();
  assert.equal(locked.offers[0].text, t('zip.one.none.locked', { reason: 'Allumez Publipostage+ pour ouvrir ce fichier.' }));
  const choosing = build({ files: [doc('Courrier')] }).control.fileItem(doc('Courrier'), true);
  assert.equal(choosing.greyed, true, 'pendant un choix de fichier pour une app, comme les autres gestes');
});

test('« Télécharger » d\'un document d\'app : une panne de l\'app se dit dans le panneau avec « Réessayer » ; réessayer livre le document', async () => {
  const file = doc('Courrier');
  const page = fakeDocument();
  try {
    let fail = true;
    const { jobs, control } = build({ files: [file], doc: page.doc,
      exportFile: async () => { if (fail) throw Object.assign(new Error('Ce document a des champs liés à une ligne.'), { code: 'GFS_ECHEC' }); return { fichier: new Blob(['PK']), type: 'docx' }; } });
    control.fileItem(file, false).run();
    for (let i = 0; i < 200 && jobs.state?.phase === 'reading'; i++) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(jobs.state.single, true, 'le panneau le sait : il ne parle pas de ZIP');
    assert.equal(jobs.state.phase, 'failed');
    assert.deepEqual(jobs.state.failed.map(each => each.text), ['Ce document a des champs liés à une ligne.']);
    assert.deepEqual(page.saved.names, [], 'rien n\'est livré tant qu\'il n\'est pas prêt');
    assert.equal(control.fileItem(file, false).greyed, true, 'pendant ce temps, un autre téléchargement attend');
    fail = false;
    await jobs.retry();
    assert.deepEqual(page.saved.names, ['Courrier.docx']);
    assert.equal(jobs.busy, false);
  } finally { page.restore(); }
});

// ---------- plusieurs formats par document (23/12 : « les deux » pour un tableau de Board+, le `.json` que l'app rouvre et un PDF) ----------

const board = (name, over = {}) => doc(name, { app: 'board', id: 'k1', type: 'tableau', ...over });
const BOTH = { tableau: ['json', 'pdf'], document: 'docx' };
const made = async args => ({ fichier: new Blob([args.format === 'pdf' ? '%PDF-' : '{}']), type: args.format ?? 'docx' });
const boardRig = (files, over = {}) => build({ files, apps: ['board', 'publipostage'], formats: BOTH, exportFile: made, ...over });

test('un document que son app rend en plusieurs formats donne un élément par format, sous le même nom ; les autres restent à un seul élément', () => {
  const files = [board('Rétro'), doc('Courrier'), pdf('Reçu.pdf')];
  const { control } = boardRig(files);
  const plan = control.plan(roots(files));
  assert.deepEqual(plan.items.map(item => [item.path, item.format]), [['Rétro', 'json'], ['Rétro', 'pdf'], ['Courrier', undefined], ['Reçu.pdf', undefined]]);
  assert.deepEqual(plan.left, { apps: 0, shortcuts: 0 });
});

test('le ZIP d\'un tableau : un fichier par format, le format demandé à l\'app à chaque fois, l\'extension toujours posée (même sur un nom qui la porte déjà)', async () => {
  const files = [board('Rétro'), board('Plan.json', { id: 'k2' }), doc('Courrier')];
  const page = fakeDocument();
  try {
    const { jobs, control, calls } = boardRig(files, { doc: page.doc });
    await jobs.start(control.plan(roots(files)), 'Équipe');
    await settled(jobs);
    assert.deepEqual(calls.map(call => [call.app, call.id, call.format]), [['board', 'k1', 'json'], ['board', 'k1', 'pdf'], ['board', 'k2', 'json'], ['board', 'k2', 'pdf'],
      ['publipostage', '12', undefined]]);
    assert.deepEqual(await entryNames(page.saved.blob), ['Rétro.json', 'Rétro.pdf', 'Plan.json.json', 'Plan.json.pdf', 'Courrier.docx'], 'aucun nom ne se confond avec un autre');
    assert.deepEqual(page.saved.names, ['Équipe.zip']);
  } finally { page.restore(); }
});

test('« Télécharger » d\'un tableau (menu d\'un fichier) : un petit ZIP du nom du tableau avec ses deux fichiers ; un document à un seul format sort seul, comme avant', async () => {
  const tableau = board('Rétro');
  const page = fakeDocument();
  try {
    const { jobs, control, calls } = boardRig([tableau], { doc: page.doc });
    const menu = control.fileItem(tableau, false);
    assert.equal(menu.greyed, false);
    menu.run();
    await settled(jobs);
    assert.deepEqual(page.saved.names, ['Rétro.zip']);
    assert.deepEqual(await entryNames(page.saved.blob), ['Rétro.json', 'Rétro.pdf']);
    assert.deepEqual(calls.map(call => call.format), ['json', 'pdf']);
    const one = doc('Courrier');
    const alone = boardRig([one], { doc: page.doc });
    alone.control.fileItem(one, false).run();
    await settled(alone.jobs);
    assert.equal(page.saved.names.at(-1), 'Courrier.docx', 'un seul format : le fichier tel quel, sans ZIP');
  } finally { page.restore(); }
});

test('un format qui échoue ne fait pas perdre l\'autre : la tâche attend la personne, qui télécharge ce qui est prêt ou réessaie le format manquant', async () => {
  const tableau = board('Rétro');
  const page = fakeDocument();
  let pdfWorks = false;
  try {
    const { jobs, control, calls } = boardRig([tableau], { doc: page.doc, exportFile: async args => {
      if (args.format === 'pdf' && !pdfWorks) throw new Error('Board+ n’a pas pu dessiner le PDF.');
      return made(args);
    } });
    control.fileItem(tableau, false).run();
    await settled({ get busy() { return jobs.state?.phase === 'reading'; } });
    assert.equal(jobs.state.phase, 'partial');
    assert.deepEqual(jobs.state.failed.map(item => item.path), ['Rétro.pdf'], 'le fichier qui manque est nommé avec son extension');
    assert.equal(jobs.state.ready, 1);
    pdfWorks = true;
    await jobs.retry();
    await settled(jobs);
    assert.deepEqual(await entryNames(page.saved.blob), ['Rétro.json', 'Rétro.pdf']);
    assert.deepEqual(calls.map(call => call.format), ['json', 'pdf', 'pdf'], 'seul le PDF est redemandé');
  } finally { page.restore(); }
});
