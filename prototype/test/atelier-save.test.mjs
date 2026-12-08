// L'enregistrement de l'atelier PDF (js/atelier/atelier-save.js et atelier-save-jobs.js ; demande du porteur du 08/12) : ce que « Travail temporaire » et « Tout conserver » écrivent,
// sous quel nom, avec quel poids estimé ; les cas où rien ne s'écrit (pas de page, rien de changé, lecture seule) disent pourquoi avec un bouton ; un échec de fabrication n'écrit
// rien ; un nom pris auquel on renonce rend son nom à l'original. Le moteur et les fichiers du document sont joués sur des doublures (ce qui dépend de Grist se mesure dans
// le vrai Grist, labo) ; la fenêtre elle-même (DOM) se mesure dans un vrai navigateur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as plan from '../js/atelier/atelier-plan.js';
import { jobsOf, summaryOf, KEEP } from '../js/atelier/atelier-save-jobs.js';
import { AtelierSave, SAVE_ORIGIN } from '../js/atelier/atelier-save.js';

const t = (key, vars = {}) => {
  if (key === 'at.save.fileBefore') return `${vars.base} (avant).pdf`;
  if (key === 'at.save.fileStep') return `${vars.base} - étape ${vars.n}.pdf`;
  return Object.keys(vars).length ? `${key}${JSON.stringify(vars)}` : key;
};
const KEPT_A = { key: 'gfs-fichiers:f1', id: 'f1', name: 'A.pdf', app: 'gfs-fichiers', weight: 4000 };

// A.pdf (4 pages, du document) : on retire la page 1, on tourne la page 2 ; deux versions d'avant le dernier état n'existent qu'après deux gestes.
function worked({ origin = { kind: 'kept', file: KEPT_A }, name = 'A.pdf' } = {}) {
  const work = plan.newWork();
  const src = plan.addSource(work, { name, pages: 4, size: 4000, w: 300, h: 400, origin });
  const line = plan.addFileLine(work, src);
  plan.commit(work, { key: 'at.step.open', vars: {} });
  plan.removePages(work, line.id, [line.pages[0].uid]);
  plan.commit(work, { key: 'at.step.remove', vars: { n: 1 } });
  plan.rotatePages(work, line.id, [line.pages[1].uid], 90);
  plan.commit(work, { key: 'at.step.rotate', vars: { n: 1 } });
  return { work, src, line };
}

test('« Travail temporaire » n\'écrit que la version finale, sous le nom choisi (avec son « .pdf »)', () => {
  const { work } = worked();
  const jobs = jobsOf(work, { name: 'Contrat', keep: KEEP.temp, t });
  assert.equal(jobs.final.name, 'Contrat.pdf');
  assert.equal(jobs.final.pages.length, 3);
  assert.deepEqual([jobs.rename, jobs.original, jobs.steps], [null, null, []]);
  const summary = summaryOf(work, jobs, t);
  assert.equal(summary.count, 1);
  assert.equal(summary.bytes, 3000, 'trois pages sur quatre d\'un PDF de 4 000 octets');
});

test('« Tout conserver » : l\'original du document qui porte le nom final prend « (avant) », chaque état intermédiaire est une version, le poids ajouté est dit', () => {
  const { work } = worked();
  const jobs = jobsOf(work, { name: 'A.pdf', keep: KEEP.all, t });
  assert.deepEqual(jobs.rename, { file: KEPT_A, name: 'A (avant).pdf' });
  assert.equal(jobs.original, null, 'un original du document n\'est pas écrit une seconde fois');
  assert.deepEqual(jobs.steps.map(step => step.name), ['A - étape 1.pdf']);
  assert.equal(jobs.steps[0].pages.length, 3);
  const summary = summaryOf(work, jobs, t);
  assert.equal(summary.count, 2, 'l\'étape et la version finale s\'ajoutent');
  assert.equal(summary.bytes, 6000);
  assert.deepEqual(summary.rows.map(row => [row.kind, row.here]), [['original', true], ['step', false], ['final', false]], 'l\'original dit son poids sans le compter');
});

test('« Tout conserver » sous un autre nom : l\'original du document n\'est pas touché ; un original de l\'ordinateur est écrit, lui, comme version', () => {
  const kept = worked();
  assert.equal(jobsOf(kept.work, { name: 'B.pdf', keep: KEEP.all, t }).rename, null);
  const blob = new Blob(['%PDF-1.4']);
  const computer = worked({ origin: { kind: 'computer', blob } });
  const jobs = jobsOf(computer.work, { name: 'A.pdf', keep: KEEP.all, t });
  assert.equal(jobs.rename, null);
  assert.equal(jobs.original.name, 'A (avant).pdf');
  assert.equal(jobs.original.blob, blob);
  const summary = summaryOf(computer.work, jobs, t);
  assert.equal(summary.count, 3);
  assert.deepEqual(summary.rows.map(row => row.kind), ['original', 'step', 'final']);
});

test('un document final fait d\'extraits (ligne vierge) n\'a pas d\'original : seules les versions et la version finale s\'écrivent', () => {
  const { work, line } = worked();
  const blank = plan.addBlankLine(work, 'Extrait', { final: true });
  plan.copyPages(work, line.id, [line.pages[1].uid], blank.id, 0);
  plan.commit(work, { key: 'at.step.copy', vars: { n: 1 } });
  const jobs = jobsOf(work, { name: 'Extrait', keep: KEEP.all, t });
  assert.equal(jobs.rename, null);
  assert.equal(jobs.original, null);
  assert.equal(jobs.final.pages.length, 1);
});

// ---------- le flux ----------

function setup({ work, readonly = false, fullAccess = true, block = null, failDeposit = [], skipFinal = false, buildFails = false, answers = [] } = {}) {
  const state = { work, calls: [], notices: [], asked: [], builds: [], saved: [], done: 0, undone: 0, window: null };
  const kept = {
    has: () => true,
    rename: async (file, name) => { state.calls.push(['rename', file.name, name]); return { name }; },
    deposit: async request => {
      state.calls.push(['deposit', request.name, request.app, request.folder, request.batch]);
      if (failDeposit.includes(request.name)) throw new Error('refus de Grist');
      if (skipFinal && !request.batch.choice) return { status: 'skipped', id: null, name: null };
      return { status: 'added', id: request.name, name: request.name };
    },
  };
  const frame = { build: async (specs, meta) => {
    if (buildFails) { const { AtelierError } = await import('../js/atelier/atelier-frame.js'); throw new AtelierError('build'); }
    state.builds.push({ specs, meta });
    return new TextEncoder().encode('%PDF-1.4').buffer;
  } };
  const save = new AtelierSave({ S: () => ({ work: state.work }), frame: async () => frame, done: () => { state.done += 1; }, undo: () => { state.undone += 1; }, t, locale: () => 'fr',
    container: {}, inertTargets: () => [], ask: async opts => { state.asked.push(opts); return answers.length ? answers.shift() : false; }, notice: text => state.notices.push(text), kept,
    files: () => [], readonly: () => readonly, fullAccess: () => fullAccess, writeBlock: () => block, folder: () => 'Projets', producer: () => 'GFS', doc: {},
    askSave: async opts => {
      state.window = opts;
      const outcome = await opts.run(state.request);
      state.outcome = outcome;
      return outcome.ok ? (state.request.copy ? 'copy' : 'saved') : null;
    },
    saveFile: (doc, blob, name) => state.saved.push([name, blob.size]) });
  return { state, save };
}

test('enregistrer en « Travail temporaire » : un PDF fabriqué (nom de la suite dans le PDF), rangé dans le dossier ouvert avec son origine, puis l\'atelier est rendu', async () => {
  const { work } = worked();
  const { state, save } = setup({ work });
  state.request = { name: 'Contrat.pdf', keep: KEEP.temp, copy: false, progress() {} };
  await save.open();
  assert.equal(state.builds.length, 1);
  assert.equal(state.builds[0].meta.producer, 'GFS');
  assert.equal(state.builds[0].meta.title, 'Contrat');
  assert.equal(state.builds[0].specs.length, 3);
  assert.deepEqual(state.calls, [['deposit', 'Contrat.pdf', SAVE_ORIGIN, 'Projets', {}]]);
  assert.equal(state.done, 1);
  assert.match(state.notices.at(-1), /^at\.save\.done/);
});

test('« Tout conserver » : l\'original est renommé, la version finale prend son nom, puis les versions (un nom pris y prend un numéro sans question)', async () => {
  const { work } = worked();
  const { state, save } = setup({ work });
  state.request = { name: 'A.pdf', keep: KEEP.all, copy: false, progress() {} };
  await save.open();
  assert.deepEqual(state.calls.map(call => call.slice(0, 3)), [['rename', 'A.pdf', 'A (avant).pdf'], ['deposit', 'A.pdf', SAVE_ORIGIN], ['deposit', 'A - étape 1.pdf', SAVE_ORIGIN]]);
  assert.deepEqual(state.calls[2][4], { choice: 'both' });
  assert.equal(state.builds.length, 2, 'la version finale et l\'étape');
  assert.equal(state.done, 1);
  assert.match(state.notices.at(-1), /^at\.save\.doneAll.*"n":2/, 'l\'original et l\'étape sont gardés');
});

test('renoncer au nom pris rend son nom à l\'original et n\'écrit rien d\'autre', async () => {
  const { work } = worked();
  const { state, save } = setup({ work, skipFinal: true });
  state.request = { name: 'A.pdf', keep: KEEP.all, copy: false, progress() {} };
  await save.open();
  assert.deepEqual(state.calls.map(call => call.slice(0, 3)), [['rename', 'A.pdf', 'A (avant).pdf'], ['deposit', 'A.pdf', SAVE_ORIGIN], ['rename', 'A.pdf', 'A.pdf']]);
  assert.equal(state.done, 0, 'rien n\'est enregistré : l\'atelier garde le travail');
  assert.equal(state.outcome.ok, false);
  assert.equal(state.outcome.text, 'at.save.skipped');
});

test('une version finale qui ne part pas rend aussi son nom à l\'original, et dit pourquoi avec de quoi réessayer', async () => {
  const { work } = worked();
  const { state, save } = setup({ work, failDeposit: ['A.pdf'] });
  state.request = { name: 'A.pdf', keep: KEEP.all, copy: false, progress() {} };
  await save.open();
  assert.deepEqual(state.calls.filter(call => call[0] === 'rename').map(call => call[2]), ['A (avant).pdf', 'A.pdf']);
  assert.equal(state.outcome.ok, false);
  assert.equal(state.outcome.retry, true);
  assert.match(state.outcome.text, /^at\.save\.failed.*refus de Grist/);
  assert.equal(state.done, 0);
});

test('une version qui ne part pas ne perd pas le reste : la version finale est écrite, la phrase nomme ce qui manque', async () => {
  const { work } = worked();
  const { state, save } = setup({ work, failDeposit: ['A - étape 1.pdf'] });
  state.request = { name: 'A.pdf', keep: KEEP.all, copy: false, progress() {} };
  await save.open();
  assert.equal(state.done, 1);
  assert.equal(state.notices.some(text => text.startsWith('at.save.versionFailed') && text.includes('A - étape 1.pdf')), true);
});

test('un PDF qui ne se fabrique pas n\'écrit rien (ni renommage, ni dépôt)', async () => {
  const { work } = worked();
  const { state, save } = setup({ work, buildFails: true });
  state.request = { name: 'A.pdf', keep: KEEP.all, copy: false, progress() {} };
  await save.open();
  assert.deepEqual(state.calls, []);
  assert.equal(state.outcome.retry, true);
  assert.equal(state.outcome.text, 'at.save.failed{"reason":"at.save.buildFailed"}');
});

test('télécharger une copie fabrique le document final sans rien écrire dans le document', async () => {
  const { work } = worked();
  const { state, save } = setup({ work });
  state.request = { name: 'Copie', keep: KEEP.temp, copy: true, progress() {} };
  await save.open();
  assert.deepEqual(state.calls, []);
  assert.deepEqual(state.saved, [['Copie.pdf', 8]]);
  assert.equal(state.done, 0, 'le travail reste dans l\'atelier');
});

test('rien à enregistrer : pas de document final, plus de page, rien de changé : chaque cas le dit, avec son bouton', async () => {
  const none = setup({ work: plan.newWork() });
  await none.save.open();
  assert.deepEqual(none.state.notices, ['at.final.none']);

  const { work, line } = worked();
  plan.removePages(work, line.id, line.pages.map(page => page.uid));
  const empty = setup({ work, answers: [true] });
  await empty.save.open();
  assert.equal(empty.state.asked[0].title, 'at.zero.title');
  assert.equal(empty.state.asked[0].confirmLabel, 'at.zero.undo');
  assert.equal(empty.state.undone, 1, 'le bouton annule le dernier geste');

  const plain = plan.newWork();
  plan.addFileLine(plain, plan.addSource(plain, { name: 'A.pdf', pages: 2, size: 10, w: 1, h: 1, origin: { kind: 'computer' } }));
  plan.commit(plain, { key: 'at.step.open', vars: {} });
  const same = setup({ work: plain });
  await same.save.open();
  assert.equal(same.state.asked[0].title, 'at.unchanged.title');
  assert.equal(same.state.asked[0].cancelLabel, undefined, 'un compte rendu : un seul bouton');
});

test('un document qui ne s\'écrit pas : la phrase dit pourquoi et le bouton télécharge une copie ; rien n\'est écrit', async () => {
  const { work } = worked();
  const { state, save } = setup({ work, readonly: true, answers: [true] });
  await save.open();
  assert.equal(state.asked[0].title, 'at.readonly.title');
  assert.match(state.asked[0].message, /^at\.readonly\.text at\.readonly\.keep$/);
  assert.equal(state.asked[0].confirmLabel, 'at.save.download');
  assert.deepEqual(state.calls, []);
  assert.deepEqual(state.saved.map(one => one[0]), ['A.pdf']);
  const denied = setup({ work, fullAccess: false });
  await denied.save.open();
  assert.match(denied.state.asked[0].message, /^gfs\.needsFullAccess/);
});

test('la fenêtre sait quels noms sont pris, sauf celui de l\'original que « Tout conserver » libère', async () => {
  const { work } = worked();
  const { state, save } = setup({ work });
  state.request = { name: 'A.pdf', keep: KEEP.temp, copy: false, progress() {} };
  const files = [KEPT_A, { key: 'gfs-fichiers:f2', id: 'f2', name: 'Autre.pdf' }];
  const withFiles = new AtelierSave({ ...{ S: () => ({ work }), frame: async () => null, done() {}, undo() {}, t, locale: () => 'fr', container: {}, inertTargets: () => [], ask: async () => false,
    notice() {}, kept: { has: () => true }, files: () => files, readonly: () => false, fullAccess: () => true, writeBlock: () => null, folder: () => '', producer: () => '', doc: {} },
    askSave: async opts => { state.window = opts; return null; } });
  await withFiles.open();
  assert.equal(state.window.taken('A.pdf', KEEP.temp), true);
  assert.equal(state.window.taken('autre', KEEP.temp), true, 'sans « .pdf » et sans la casse');
  assert.equal(state.window.taken('A.pdf', KEEP.all), false, 'l\'original prend « (avant) » : son nom se libère');
  assert.equal(state.window.taken('Neuf', KEEP.temp), false);
  assert.equal(state.window.summary('A.pdf', KEEP.all).count, 2);
});

test('« Tout conserver » d\'un PDF pris dans une colonne « Pièces jointes » : l\'original reste dans sa cellule (jamais copié, jamais renommé), les étapes et la finale s\'écrivent', () => {
  const origin = { kind: 'attachment', table: 'Dossiers', column: 'Piece', row: 1, attachment: 7 };
  const { work } = worked({ origin });
  const jobs = jobsOf(work, { name: 'A.pdf', keep: KEEP.all, t });
  assert.deepEqual([jobs.rename, jobs.original], [null, null]);
  assert.deepEqual(jobs.steps.map(step => step.name), ['A - étape 1.pdf']);
  const summary = summaryOf(work, jobs, t);
  assert.deepEqual(summary.rows.map(row => [row.kind, row.here]), [['original', true], ['step', false], ['final', false]], 'l\'original dit son poids sans le compter');
  assert.equal(summary.count, 2);
});
