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

// Le contrôleur en doublure : `lock` éteint l'app, `exportFile` est ce que fait son cadre caché, `calls` garde ce qu'on lui a demandé.
function build({ files, lock = null, apps = ['publipostage'], exportFile = async () => ({ fichier: new Blob(['PK']), type: 'docx' }), doc: page = null }) {
  const calls = [];
  const c = {
    t, locale: 'fr', doc: page, notice: () => {}, explorer: { files, folders: [], state: { view: 'folder' } }, pjFolder: null,
    kept: { has: file => file.app === 'gfs.files', fetch: async () => ({ blob: new Blob(['%PDF-']) }) },
    appById: id => (apps.includes(id) ? { manifest: { id, actions: { exporter: FORMATS } } } : null), lockOf: () => lock,
    fabrication: { exportFile: async args => { calls.push(args); return exportFile(args); } },
  };
  return { ...buildDownloads(c), calls };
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
  assert.equal(build({ files: [macro] }).control.why(roots([macro]), false), t('zip.none'));
  assert.match(t('zip.none'), /documents des apps qui savent les exporter/);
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
