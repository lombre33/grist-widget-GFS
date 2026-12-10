// Ce que dit l'atelier PDF pendant qu'un PDF se lit (retour du porteur du 10/12 : en ouvrant l'atelier depuis un document, on voyait en fond l'accueil « Aucun PDF dans
// l'atelier » et ses boutons) : `Sources` dit « Ouverture de X… » dès qu'une lecture commence et le retire quand elle finit, réussie ou non (js/atelier/atelier-sources.js,
// option `reading`). Ce que la fenêtre en montre se mesure dans un vrai Grist (labo/run-atelier-fond.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AtelierError } from '../js/atelier/atelier-frame.js';
import { Sources } from '../js/atelier/atelier-sources.js';
import * as plan from '../js/atelier/atelier-plan.js';
import { FR } from './kept-setup.mjs';

function sourcesFor({ open = async () => ({ pages: 2, w: 595.28, h: 841.89 }), load = async file => new Blob([file.id]), images = async () => new ArrayBuffer(8) } = {}) {
  const work = plan.newWork();
  const log = { said: [], asked: 0, during: [] };
  const sources = new Sources({ work: () => work, frame: async () => ({ open, images }), t: FR.t, notice: () => {}, onRead: () => {},
    ask: async () => { log.asked++; return false; }, files: () => [], locale: () => 'fr', kept: { has: () => true, load },
    reading: text => log.said.push(text) });
  return { work, sources, log };
}
const pdf = id => ({ key: `gfs-fichiers:${id}`, id, name: `${id}.pdf` });

test('un PDF qui se lit est dit (« Ouverture de A.pdf… ») pendant le téléchargement, puis la phrase part', async () => {
  const seen = [];
  const { sources, log } = sourcesFor({ load: async file => { seen.push([...log.said]); return new Blob([file.id]); } });
  const got = await sources.fromDocument(pdf('A'));
  assert.equal(got.name, 'A.pdf');
  assert.deepEqual(seen, [['Ouverture de A.pdf…']], 'la phrase est dite avant que le fichier arrive');
  assert.deepEqual(log.said, ['Ouverture de A.pdf…', null]);
});

test('la phrase part aussi quand la lecture échoue ou que le fichier ne vient pas', async () => {
  const refused = sourcesFor({ open: async () => { throw new AtelierError('password', ''); } });
  assert.equal(await refused.sources.fromDocument(pdf('B'), true), null);
  assert.deepEqual(refused.log.said, ['Ouverture de B.pdf…', null]);
  const missing = sourcesFor({ load: async () => null });
  assert.equal(await missing.sources.fromDocument(pdf('C')), null);
  assert.deepEqual(missing.log.said, ['Ouverture de C.pdf…', null]);
  const broken = sourcesFor({ load: async () => { throw new Error('réseau'); } });
  await assert.rejects(broken.sources.fromDocument(pdf('D')));
  assert.deepEqual(broken.log.said, ['Ouverture de D.pdf…', null], 'même une erreur ne laisse pas l\'atelier à « Ouverture »');
});

test('plusieurs PDF : chacun est dit à son tour ; un PDF de l\'ordinateur et des images aussi', async () => {
  const many = sourcesFor();
  await many.sources.fromMany([{ pdf: pdf('A') }, { pdf: pdf('B') }]);
  assert.deepEqual(many.log.said, ['Ouverture de A.pdf…', null, 'Ouverture de B.pdf…', null]);
  const computer = sourcesFor();
  await computer.sources.fromComputer(Object.assign(new Blob(['%PDF-1.4 x']), { name: 'Mien.pdf' }));
  assert.deepEqual(computer.log.said, ['Ouverture de Mien.pdf…', null]);
  const pictures = sourcesFor({ images: async () => new TextEncoder().encode('%PDF-1.4 x').buffer });
  await pictures.sources.fromImages([Object.assign(new Blob([new Uint8Array([255, 216, 255])]), { name: 'a.jpg' }), Object.assign(new Blob([new Uint8Array([255, 216, 255])]), { name: 'b.jpg' })]);
  assert.deepEqual(pictures.log.said, ['Lecture de 2 images…', null]);
});

test('sans la fonction `reading` (les essais de Sources seul), rien ne casse', async () => {
  const work = plan.newWork();
  const sources = new Sources({ work: () => work, frame: async () => ({ open: async () => ({ pages: 1, w: 1, h: 1 }) }), t: FR.t, notice: () => {}, onRead: () => {},
    ask: async () => false, files: () => [], locale: () => 'fr', kept: { has: () => true, load: async () => new Blob(['x']) } });
  assert.equal((await sources.fromDocument(pdf('A'))).pages, 1);
});
