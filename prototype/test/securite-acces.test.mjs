// L'onglet « Accès » de la fenêtre « Sécurité », sa partie sans écran : ce que js/apps/security-access.js tire des permissions des vrais manifestes de GFS, celles que le courtier applique
// (js/broker/filter.js). La fenêtre elle-même se mesure sous Firefox (test/securite-fenetre-firefox.mjs) et dans un vrai Grist (labo/run-dependances.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { appsAccessOf, extrasOf, tableAccess } from '../js/apps/security-access.js';
import { makePolicy } from '../js/broker/filter.js';

const IDS = ['publipostage', 'form', 'automation', 'bi', 'calendrier'];
const manifests = Object.fromEntries(IDS.map(id => [id, JSON.parse(readFileSync(join(ROOT, `manifestes/${id}.json`), 'utf8'))]));
const keys = id => extrasOf(manifests[id]).map(extra => extra.key);
const modules = installed => ({ items: IDS.map(id => ({ kind: 'app', id, ok: true, installed: installed.includes(id), manifest: manifests[id] })) });

test('chaque carte dit ce que le courtier laisse faire à l\'app : la même liste que sa politique', () => {
  for (const id of IDS) {
    const policy = makePolicy(manifests[id]);
    const has = key => keys(id).includes(key);
    assert.equal(has('formulas'), policy.formules, `${id} : formules`);
    assert.equal(has('identity'), policy.identite, `${id} : identité`);
    assert.equal(has('files'), Boolean(policy.jeton), `${id} : jeton`);
    assert.equal(has('forms'), policy.partage || policy.lienPublic.length > 0, `${id} : formulaires`);
    assert.equal(has('players'), policy.lecteurs.length > 0, `${id} : vidéos`);
  }
});

test('les apps d\'aujourd\'hui : ce que la fenêtre en dit', () => {
  assert.deepEqual(keys('publipostage'), ['formulas', 'identity', 'files', 'tables', 'players']);
  assert.deepEqual(keys('form'), ['forms', 'formulas', 'files', 'tables']);
  assert.deepEqual(keys('automation'), ['formulas']);
  assert.deepEqual(keys('bi'), ['formulas', 'files', 'tables']);
  assert.deepEqual(keys('calendrier'), ['identity', 'network']);
  assert.deepEqual(extrasOf(manifests.calendrier).find(extra => extra.key === 'network').hosts, ['*.icloud.com']);
  assert.deepEqual(extrasOf(manifests.form).find(extra => extra.key === 'forms'), { key: 'forms', public: true });
  assert.deepEqual(extrasOf(manifests.publipostage).find(extra => extra.key === 'files'), { key: 'files', write: false });
});

test('le bandeau : toutes les apps, seulement certaines (nommées) ou aucune ; GFS ferme la liste', () => {
  const all = appsAccessOf({ modules: modules(['publipostage', 'form']), lang: 'fr' });
  assert.deepEqual(all.banner, { kind: 'all' });
  assert.deepEqual(all.cards.map(card => card.id), ['publipostage', 'form', 'gfs']);
  assert.deepEqual(all.cards.map(card => card.name), ['Publipostage+', 'Form+', null]);
  const limited = { items: [...modules(['publipostage']).items, { kind: 'app', id: 'x', ok: true, installed: true, manifest: { nom: { fr: 'X', en: 'X' }, permissions: { acces: 'full', lit: ['X_*'], ecrit: ['X_*'] } } }] };
  assert.deepEqual(appsAccessOf({ modules: limited, lang: 'fr' }).banner, { kind: 'some', names: ['Publipostage+'] });
  assert.deepEqual(appsAccessOf({ modules: modules([]), lang: 'fr' }).banner, { kind: 'none' });
  assert.equal(tableAccess({ acces: 'full', lit: ['*'], ecrit: ['*'] }), 'all');
  assert.equal(tableAccess({ acces: 'read table', lit: ['*'], ecrit: ['*'] }), 'some');
});

test('publier un formulaire comprend sa section ; une section seule se dit à part ; un jeton qui écrit se dit', () => {
  assert.deepEqual(extrasOf({ permissions: { structure: true, partage: true } }).map(extra => extra.key), ['forms']);
  assert.deepEqual(extrasOf({ permissions: { structure: true } }).map(extra => extra.key), ['sections']);
  assert.deepEqual(extrasOf({ permissions: { jeton: { lectureSeule: false } } }), [{ key: 'files', write: true }]);
  assert.deepEqual(extrasOf({}), []);
});
