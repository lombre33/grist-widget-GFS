// La tâche « Télécharger en ZIP » (demande du porteur du 10/12) : les fichiers se lisent un par un, une panne n'en fait pas perdre d'autres (la personne choisit :
// ce qui est prêt, réessayer, annuler), « Annuler » arrête tout, un ZIP trop gros se coupe en parties, et le contrôle (menus) dit pourquoi un article est grisé.
// Du code sans écran ; le navigateur et un vrai Grist (téléchargement, ZIP relu par Python) : labo/run-zip.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Downloads } from '../js/files/downloads.js';
import { DownloadControl } from '../js/explorer/download-control.js';
import { planDownload } from '../js/files/download-plan.js';

const file = (folder, name, weight = 10) => ({ key: `${folder}/${name}`, folder, name, weight, ts: 1_700_000_000 });
const t = (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key);

function rig({ read, files = [], cap } = {}) {
  const delivered = [];
  const notices = [];
  const reads = [];
  const jobs = new Downloads({
    read: async item => { reads.push(item.name); return read ? read(item) : { blob: new Blob([`contenu de ${item.name}`]) }; },
    deliver: (name, blob) => delivered.push({ name, blob }), t, notice: text => notices.push(text), reason: error => `raison : ${error.message}`,
    size: bytes => `${bytes} o`, now: () => new Date(2026, 11, 10, 12, 0, 0),
  });
  return { jobs, delivered, notices, reads, plan: planDownload({ roots: [{ folder: 'D' }], files, can: () => true }) };
}

test('tout se lit, un par un, puis le ZIP part avec le nom du dossier et la phrase dit combien', async () => {
  const files = [file('D', 'a.pdf'), file('D', 'b.pdf'), file('D/Sous', 'c.pdf')];
  const r = rig({ files });
  const states = [];
  r.jobs.onChange(() => states.push(r.jobs.state?.phase));
  assert.equal(await r.jobs.start(r.plan, 'D'), true);
  assert.deepEqual(r.reads, ['a.pdf', 'b.pdf', 'c.pdf']);
  assert.deepEqual(r.delivered.map(item => item.name), ['D.zip']);
  assert.equal(r.jobs.busy, false);
  assert.equal(r.jobs.state, null);
  assert.ok(states.includes('reading') && states.includes('building'));
  assert.match(r.notices[0], /^zip\.done /);
  assert.match(r.notices[0], /"n":3/);
  const bytes = new Uint8Array(await r.delivered[0].blob.arrayBuffer());
  assert.equal(new TextDecoder().decode(bytes).includes('contenu de c.pdf'), true);
});

test('jamais deux fichiers lus à la fois', async () => {
  let running = 0;
  let most = 0;
  const files = [file('D', 'a.pdf'), file('D', 'b.pdf'), file('D', 'c.pdf')];
  const r = rig({ files, read: async item => { running++; most = Math.max(most, running); await new Promise(resolve => setTimeout(resolve, 5)); running--; return { blob: new Blob([item.name]) }; } });
  await r.jobs.start(r.plan, 'D');
  assert.equal(most, 1);
});

test('une autre tâche ne démarre pas pendant qu\'une tourne ; un plan sans fichier ne démarre rien', async () => {
  const files = [file('D', 'a.pdf')];
  let release;
  const r = rig({ files, read: () => new Promise(resolve => { release = () => resolve({ blob: new Blob(['x']) }); }) });
  const first = r.jobs.start(r.plan, 'D');
  assert.equal(r.jobs.busy, true);
  assert.equal(await r.jobs.start(r.plan, 'Autre'), false);
  release();
  await first;
  assert.equal(r.jobs.busy, false);
  assert.equal(await r.jobs.start({ items: [], dirs: [], left: { apps: 0, shortcuts: 0 }, size: 0 }, 'Vide'), false);
});

test('un fichier qui ne se lit pas : les autres sont gardés, la tâche attend la personne et dit lequel', async () => {
  const files = [file('D', 'a.pdf'), file('D', 'bad.pdf'), file('D', 'c.pdf')];
  const r = rig({ files, read: async item => { if (item.name === 'bad.pdf') throw new Error('403'); return { blob: new Blob(['ok']) }; } });
  await r.jobs.start(r.plan, 'D');
  assert.equal(r.delivered.length, 0, 'rien ne part sans l\'accord de la personne');
  assert.equal(r.jobs.busy, true);
  const state = r.jobs.state;
  assert.equal(state.phase, 'partial');
  assert.deepEqual([state.total, state.done, state.ready], [3, 3, 2]);
  assert.deepEqual(state.failed, [{ path: 'D/bad.pdf', text: 'raison : 403' }]);
});

test('« Télécharger ce qui est prêt » fait le ZIP des fichiers lus et dit combien manquent', async () => {
  const files = [file('D', 'a.pdf'), file('D', 'bad.pdf')];
  const r = rig({ files, read: async item => { if (item.name === 'bad.pdf') throw new Error('x'); return { blob: new Blob(['ok']) }; } });
  await r.jobs.start(r.plan, 'D');
  await r.jobs.deliverReady();
  assert.deepEqual(r.delivered.map(item => item.name), ['D.zip']);
  assert.match(r.notices[0], /zip\.missing/);
  assert.equal(r.jobs.busy, false);
  const text = new TextDecoder().decode(new Uint8Array(await r.delivered[0].blob.arrayBuffer()));
  assert.ok(text.includes('D/a.pdf') && !text.includes('D/bad.pdf'));
});

test('« Réessayer » ne relit que ce qui a échoué ; une fois tout lu, le ZIP part complet', async () => {
  const files = [file('D', 'a.pdf'), file('D', 'flaky.pdf')];
  let flaky = 0;
  const r = rig({ files, read: async item => { if (item.name === 'flaky.pdf' && flaky++ === 0) throw new Error('503'); return { blob: new Blob(['ok']) }; } });
  await r.jobs.start(r.plan, 'D');
  assert.equal(r.jobs.state.phase, 'partial');
  await r.jobs.retry();
  assert.deepEqual(r.reads, ['a.pdf', 'flaky.pdf', 'flaky.pdf'], 'a.pdf n\'est pas relu');
  assert.deepEqual(r.delivered.map(item => item.name), ['D.zip']);
  assert.ok(!/zip\.missing/.test(r.notices[0]));
  assert.equal(r.jobs.busy, false);
});

test('rien de lu : la tâche dit l\'échec (phase « failed »), « Télécharger ce qui est prêt » ne fait rien, « Annuler » ferme', async () => {
  const files = [file('D', 'a.pdf')];
  const r = rig({ files, read: async () => { throw new Error('boum'); } });
  await r.jobs.start(r.plan, 'D');
  assert.equal(r.jobs.state.phase, 'failed');
  await r.jobs.deliverReady();
  assert.equal(r.delivered.length, 0);
  r.jobs.dismiss();
  assert.equal(r.jobs.busy, false);
  assert.equal(r.jobs.state, null);
});

test('« Annuler » en route : plus rien n\'est lu, rien ne part, la réponse tardive est ignorée', async () => {
  const files = [file('D', 'a.pdf'), file('D', 'b.pdf'), file('D', 'c.pdf')];
  let release;
  let held = false;
  const r = rig({ files, read: item => {
    if (item.name !== 'a.pdf' || held) return { blob: new Blob(['y']) };
    held = true; // seule la première lecture de a.pdf attend
    return new Promise(resolve => { release = () => resolve({ blob: new Blob(['x']) }); });
  } });
  const running = r.jobs.start(r.plan, 'D');
  r.jobs.cancel();
  assert.equal(r.jobs.busy, false);
  release();
  await running;
  assert.deepEqual(r.reads, ['a.pdf'], 'b.pdf et c.pdf ne sont pas lus');
  assert.equal(r.delivered.length, 0);
  assert.equal(r.notices.at(-1), 'zip.cancelled');
  // une nouvelle tâche part sans être gênée par l'ancienne
  const again = await r.jobs.start(r.plan, 'D');
  assert.equal(again, true);
  assert.equal(r.delivered.length, 1);
});

test('un lot trop gros pour un ZIP se coupe en parties numérotées', async () => {
  // deux fichiers de 1,5 Gio chacun (déclarés : le poids vient de la liste, pas des octets lus)
  const files = [file('D', 'a.pdf', 1.5 * 1024 ** 3), file('D', 'b.pdf', 1.5 * 1024 ** 3)];
  const r = rig({ files });
  await r.jobs.start(r.plan, 'D');
  assert.deepEqual(r.delivered.map(item => item.name), ['zip.partName {"name":"D","k":1,"n":2}', 'zip.partName {"name":"D","k":2,"n":2}']);
  assert.match(r.notices[0], /zip\.doneParts/);
});

test('un ZIP qui ne se fait pas : la tâche garde ce qui est lu et propose de recommencer', async () => {
  const files = [file('D', 'a.pdf')];
  const r = rig({ files, read: async () => ({ blob: { size: 1, stream() { throw new Error('mémoire'); } } }) });
  await r.jobs.start(r.plan, 'D');
  assert.equal(r.jobs.state.phase, 'buildFailed');
  assert.match(r.jobs.state.error, /mémoire/);
  assert.equal(r.delivered.length, 0);
  await r.jobs.rebuild();
  assert.equal(r.jobs.state.phase, 'buildFailed', 'même panne : toujours là, jamais perdue');
  r.jobs.cancel();
  assert.equal(r.jobs.busy, false);
});

test('un dossier vide garde son entrée dans le ZIP', async () => {
  const r = rig({ files: [] });
  const plan = planDownload({ roots: [{ folder: 'D' }], files: [file('D', 'a.pdf')], spare: ['D/Vide'], can: () => true });
  await r.jobs.start(plan, 'D');
  const text = new TextDecoder().decode(new Uint8Array(await r.delivered[0].blob.arrayBuffer()));
  assert.ok(text.includes('D/Vide/'));
});

test('le contrôle : le nom du ZIP, la raison d\'un article grisé, le départ', async () => {
  const kept = file('D', 'a.pdf');
  const app = { ...file('D', 'Contrat.docx'), app: 'publipostage' };
  const link = { ...file('D', 'Lien.pdf'), shortcut: true };
  const r = rig();
  const noticed = [];
  const control = new DownloadControl({ jobs: r.jobs, files: () => [kept, app, link], folders: () => ['D', 'Vide'], can: f => f === kept, t, notice: text => noticed.push(text),
    now: () => new Date(2026, 11, 3) });
  assert.equal(control.name([{ folder: 'Comptes/2026' }]), '2026');
  assert.equal(control.name([{ folder: 'A' }, { folder: 'B' }]), 'zip.chosenName {"date":"2026-12-03"}');
  assert.equal(control.why([{ folder: 'D' }], false), null);
  assert.equal(control.why([{ folder: 'D' }], true), 'ex.choose.newOff', 'pendant un choix de fichier pour une app');
  assert.equal(control.why([{ file: app }, { file: link }], false), 'zip.none', 'rien ne peut entrer : la raison le dit');
  assert.equal(control.why([{ folder: 'Vide' }], false), 'zip.empty');
  const item = control.folderItem('D', false);
  assert.deepEqual([item.label, item.greyed, item.icon], ['zip.menu.folder', false, 'download']);
  const grey = control.item({ roots: [{ file: app }], label: 'x' });
  assert.equal(grey.greyed, true);
  grey.run();
  assert.deepEqual(noticed, ['zip.none'], 'un clic sur un article grisé dit pourquoi, sans rien lancer');
  assert.equal(r.reads.length, 0);
  await control.start([{ folder: 'D' }]);
  assert.deepEqual(r.reads, ['a.pdf']);
  assert.deepEqual(r.delivered.map(entry => entry.name), ['D.zip']);
});

test('le contrôle : pendant une tâche, les articles sont grisés (« une à la fois »)', async () => {
  const kept = file('D', 'a.pdf');
  let release;
  const r = rig({ read: () => new Promise(resolve => { release = () => resolve({ blob: new Blob(['x']) }); }) });
  const control = new DownloadControl({ jobs: r.jobs, files: () => [kept], folders: () => [], can: () => true, t, notice() {}, now: () => new Date() });
  const running = control.start([{ folder: 'D' }]);
  assert.equal(control.why([{ folder: 'D' }], false), 'zip.busy');
  assert.equal(await control.start([{ folder: 'D' }]), false);
  release();
  await running;
  assert.equal(control.why([{ folder: 'D' }], false), null);
});
