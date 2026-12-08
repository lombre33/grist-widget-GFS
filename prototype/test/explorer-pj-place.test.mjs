// Revenir dans « Pièces jointes de Grist » (js/explorer/explorer-pj-place.js ; retour du porteur, 08/12 : la flèche « précédent » ramenait à la racine).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearestPjFolder, arrivePj } from '../js/explorer/explorer-pj-place.js';

const FOLDERS = ['Dossiers', 'Dossiers/Justificatif', 'Dossiers/Photo', 'Agents', 'Agents/CV'];

test('nearestPjFolder : le dossier le plus profond qui existe encore, jusqu\'à la racine de la vue', () => {
  const known = new Set(FOLDERS);
  assert.equal(nearestPjFolder('Dossiers/Justificatif', known), 'Dossiers/Justificatif');
  assert.equal(nearestPjFolder('Dossiers/Ancienne colonne', known), 'Dossiers', 'la colonne a disparu : la table');
  assert.equal(nearestPjFolder('Table disparue/Colonne', known), '');
  assert.equal(nearestPjFolder('', known), '');
  assert.equal(nearestPjFolder(undefined, known), '');
});

// Un faux dossier de pièces jointes : seulement ce que `arrivePj` lui demande, avec le journal de ses appels.
function fakePj({ phase = 'idle', folders = FOLDERS } = {}) {
  const calls = [];
  const pj = {
    calls,
    facts: () => ({ phase }),
    folders: () => folders,
    async enter() { calls.push('enter'); phase = 'ok'; },
    async visit(path) { calls.push(`visit ${path}`); },
  };
  return pj;
}

test('arrivePj : le schéma se lit s\'il ne l\'est pas, puis la table du dossier, une seule', async () => {
  const pjf = fakePj();
  const state = { view: 'pj', path: 'Dossiers/Justificatif' };
  await arrivePj({ pjf, state, changed: () => assert.fail('rien à redessiner : le dossier existe') });
  assert.deepEqual(pjf.calls, ['enter', 'visit Dossiers/Justificatif']);
  assert.equal(state.path, 'Dossiers/Justificatif');
});

test('arrivePj : un schéma déjà lu n\'est pas relu ; la racine de la vue ne lit aucune table', async () => {
  const pjf = fakePj({ phase: 'ok' });
  await arrivePj({ pjf, state: { view: 'pj', path: '' }, changed: () => {} });
  assert.deepEqual(pjf.calls, []);
  await arrivePj({ pjf, state: { view: 'pj', path: 'Agents' }, changed: () => {} });
  assert.deepEqual(pjf.calls, ['visit Agents']);
});

test('arrivePj : une colonne qui n\'existe plus ramène à sa table, et la vue se redessine', async () => {
  const pjf = fakePj({ phase: 'ok' });
  const state = { view: 'pj', path: 'Dossiers/Ancienne colonne' };
  let redrawn = 0;
  await arrivePj({ pjf, state, changed: () => redrawn++ });
  assert.equal(state.path, 'Dossiers');
  assert.equal(redrawn, 1);
  assert.deepEqual(pjf.calls, ['visit Dossiers']);
  const gone = { view: 'pj', path: 'Table disparue/Colonne' };
  await arrivePj({ pjf, state: gone, changed: () => {} });
  assert.equal(gone.path, '', 'plus de table : la racine de la vue');
});

test('arrivePj : la personne qui est partie ailleurs pendant la lecture du schéma ne voit rien changer', async () => {
  const pjf = fakePj();
  const state = { view: 'pj', path: 'Dossiers/Justificatif' };
  const enter = pjf.enter.bind(pjf);
  pjf.enter = async () => { await enter(); state.view = 'folder'; };
  await arrivePj({ pjf, state, changed: () => assert.fail('la vue n\'est plus celle-là') });
  assert.deepEqual(pjf.calls, ['enter']);
});

test('arrivePj : un schéma qui ne se lit pas (accès restreint) laisse le chemin tel quel : la vue le dit, jamais d\'impasse', async () => {
  const calls = [];
  const pjf = { facts: () => ({ phase: 'restricted' }), folders: () => [], async enter() { calls.push('enter'); }, async visit(path) { calls.push(`visit ${path}`); } };
  const state = { view: 'pj', path: 'Dossiers/Justificatif' };
  await arrivePj({ pjf, state, changed: () => {} });
  assert.equal(state.path, 'Dossiers/Justificatif');
  assert.deepEqual(calls.slice(0, 1), ['enter']);
});
