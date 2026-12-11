// Le travail de chaque fichier de la liste d'import (js/explorer/import-work.js) : un PDF part par `KeptFiles.receive` (qui dit la fenêtre du nom pris et la part envoyée), un fichier d'app par
// l'import en coulisse (qui dit ses étapes) ; chacun dit à la liste où il en est. Des doublures du contrôleur : ce que la liste en montre est au labo (labo/run-import-avancement.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importWork, keptSteps } from '../js/explorer/import-work.js';
import { FILES_APP } from '../js/files/gfs-files.js';

const recorder = () => { const told = []; return { told, report: update => told.push(update) }; };

test('les étapes d\'un PDF : la fenêtre du nom pris se dit à l\'ouverture seulement, l\'envoi en pourcentage arrondi, « enregistrement du fichier » quand tout est parti', () => {
  const { told, report } = recorder();
  const steps = keptSteps(report);
  steps.asking(true);
  steps.asking(false);
  steps.progress(0.426);
  steps.progress(0.999);
  steps.progress(1);
  assert.deepEqual(told, [
    { key: 'ex.imp.step.asking' },
    { key: 'ex.imp.step.uploading', vars: { percent: 43 }, percent: 43 },
    { key: 'ex.imp.step.uploading', vars: { percent: 100 }, percent: 100 },
    { key: 'ex.imp.step.savingFile' },
  ]);
});

test('un PDF : GFS le garde (`receive`), l\'envoi qui part dit « 0 % », les étapes passent, la liste de fichiers est relue', async () => {
  const calls = [];
  const c = { t: key => key, refreshFiles: async () => { calls.push('relue'); },
    kept: { receive: async (entry, file, folder, batch, onUpload, on) => { calls.push(['receive', folder]); onUpload(); on.progress(0.5); return { state: 'done', how: 'added', name: 'a.pdf', sent: true }; } },
    openings: { quiet: { run: async () => assert.fail('un PDF ne passe pas par une app') } } };
  const { told, report } = recorder();
  const done = await importWork(c)({ entry: { app: FILES_APP }, file: { name: 'a.pdf' }, folder: 'Archives' }, {}, report);
  assert.equal(done.state, 'done');
  assert.deepEqual(told.map(update => [update.key, update.percent]), [['ex.imp.step.uploading', 0], ['ex.imp.step.uploading', 50]]);
  assert.deepEqual(calls, [['receive', 'Archives'], 'relue']);
});

test('un fichier d\'app : l\'import en coulisse reçoit `report` ; un échec avant tout envoi ne relit pas la liste', async () => {
  const calls = [];
  const c = { t: key => key, refreshFiles: async () => { calls.push('relue'); },
    kept: { receive: async () => assert.fail('pas un PDF') },
    openings: { quiet: { run: async (entry, file, folder, report) => { report({ key: 'ex.imp.step.reading', vars: { app: 'Publipostage+' } }); return { state: 'failed', text: 'refusé' }; } } } };
  const { told, report } = recorder();
  const done = await importWork(c)({ entry: { app: 'publipostage' }, file: { name: 'a.docx' }, folder: '' }, {}, report);
  assert.equal(done.state, 'failed');
  assert.deepEqual(told, [{ key: 'ex.imp.step.reading', vars: { app: 'Publipostage+' } }]);
  assert.deepEqual(calls, [], 'rien n\'est parti : rien à relire');
});
