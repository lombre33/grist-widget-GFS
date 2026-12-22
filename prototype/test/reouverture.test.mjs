// La réouverture que GFS fait de l'app active quand la table de travail change (contrats 4.5, point 3 ; 5.2, point 3, raison `rechargement`). Le cadre est refait : une app qui
// déclare `ouverture.rechargement` rouvre elle-même le document qu'elle avait ; les autres reçoivent ce que GFS avait gardé. Mesuré dans un vrai Grist : labo/run-rechargement.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reopeningFor, acceptsOpening } from '../js/files/import-file.js';
import { validateManifest } from '../js/apps/manifest.js';
import { publipostage } from './helpers.mjs';

const kept = { fichier: { id: '12', type: 'document' }, type: null, dossier: '', raison: 'explorateur' };
const declares = () => ({ ...publipostage(), ouverture: { ...publipostage().ouverture, rechargement: true } });
// Le vrai manifeste de Publipostage+ déclare `rechargement` depuis le 22/12 (test/manifest.test.mjs le garde) : l'app « sans la déclaration » est faite ici.
const silent = () => { const { rechargement, ...ouverture } = publipostage().ouverture; return { ...publipostage(), ouverture }; };

test('une app qui déclare `rechargement` reçoit la raison, sans le fichier du premier clic ; les autres, ce que GFS avait gardé', () => {
  assert.deepEqual(reopeningFor(kept, declares()), { fichier: null, type: null, dossier: '', raison: 'rechargement' });
  assert.deepEqual(reopeningFor(null, declares()), { fichier: null, type: null, dossier: '', raison: 'rechargement' }, 'ouverte par son icône : rien de gardé, elle le sait quand même');
  assert.equal(reopeningFor(kept, silent()), kept, 'sans la déclaration, rien ne change');
  assert.equal(reopeningFor(null, silent()), null);
  assert.equal(reopeningFor(kept, null), kept, 'une app absente ou invalide');
  assert.equal(acceptsOpening({ ouverture: { rechargement: false } }, 'rechargement'), false);
});

test('contrats 2.2 : `ouverture.rechargement` se déclare en vrai ou faux, rien d\'autre', () => {
  assert.deepEqual(validateManifest(declares()).errors, []);
  const bad = { ...publipostage(), ouverture: { rechargement: 'oui' } };
  assert.match(validateManifest(bad).errors.join('|'), /ouverture\.rechargement : true ou false attendu/);
});
