// « Jamais d'impasse » (04/12, docs/impasses.md) : la fenêtre qui renvoie la personne vers le geste (js/ui/redirect.js). La fenêtre elle-même (js/ui/ask-window.js)
// se mesure à la vraie souris dans un vrai Grist (labo/run-impasses-gfs.mjs) ; ici, ce que la fenêtre reçoit et ce que le geste fait.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redirect } from '../js/ui/redirect.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');

function bench(answer, over = {}) {
  const seen = []; const calls = [];
  const options = { ask: async opts => { seen.push(opts); return answer; }, t, title: 'Titre', message: 'La phrase', label: 'Faire le geste', go: async () => { calls.push('go'); }, ...over };
  return { seen, calls, run: () => redirect(options) };
}

test('la personne confirme : la fenêtre porte la phrase, « Annuler » et le bouton du geste ; le geste est fait ; rend vrai', async () => {
  const b = bench(true, { note: 'Une précision' });
  assert.equal(await b.run(), true);
  assert.deepEqual(b.calls, ['go']);
  assert.deepEqual(b.seen, [{ title: 'Titre', message: 'La phrase', note: 'Une précision', confirmLabel: 'Faire le geste', cancelLabel: t('imp.cancel') }]);
});

test('la personne annule : rien n\'est fait, rend faux', async () => {
  const b = bench(false);
  assert.equal(await b.run(), false);
  assert.deepEqual(b.calls, []);
});

test('le geste est impossible (document en lecture, copie) : la fenêtre dit pourquoi avec un seul bouton « Fermer » ; le geste n\'est jamais fait', async () => {
  const b = bench(true, { blocked: 'Ce document est en lecture' });
  assert.equal(await b.run(), false);
  assert.deepEqual(b.calls, []);
  assert.equal(b.seen.length, 1);
  assert.deepEqual([b.seen[0].note, b.seen[0].confirmLabel, b.seen[0].cancelLabel], ['Ce document est en lecture', t('imp.close'), undefined]);
});

test('une erreur du geste n\'est pas avalée', async () => {
  const b = bench(true, { go: async () => { throw new Error('refusé'); } });
  await assert.rejects(b.run(), /refusé/);
});

test('les mots communs existent en français et en anglais, sans tutoiement', () => {
  for (const lang of ['fr', 'en']) {
    const { t: tl } = createI18n(lang);
    for (const key of ['imp.cancel', 'imp.close', 'imp.open.title', 'imp.open.label', 'imp.share.activate', 'imp.space.create', 'imp.group.create', 'imp.place.add'])
      assert.notEqual(tl(key), key, `${key} (${lang})`);
  }
});
