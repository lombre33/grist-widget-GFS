// Ce qui grise « Nouveau dossier » quand rien ne peut s'enregistrer (js/explorer/explorer-write-lock.js) : les quatre raisons de `writeBlock` du contrôleur, dans les
// deux langues, avec les mots que le menu dit déjà (types grisés sans l'accès complet, mention « Lecture seule » du dépôt d'un fichier).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeLockOf } from '../js/explorer/explorer-write-lock.js';
import { createI18n } from '../js/i18n/i18n.js';

for (const lang of ['fr', 'en']) {
  const { t } = createI18n(lang);
  test(`${lang} : tout s'écrit, rien n'est grisé`, () => {
    assert.equal(writeLockOf({ t, fullAccess: true, blocked: null }), null);
  });

  test(`${lang} : sans l'accès complet, la mention et la phrase sont celles des types grisés (le menu se lit d'un bloc)`, () => {
    const lock = writeLockOf({ t, fullAccess: false, blocked: t('mod.needsAccess') });
    assert.deepEqual(lock, { text: t('gfs.needsFullAccess'), hint: t('gfs.needsFullAccessHint'), access: true });
  });

  test(`${lang} : lecture seule, tables d'avant, version plus récente : « Lecture seule » et la phrase du contrôleur, le niveau d'accès n'y est pour rien`, () => {
    for (const key of ['mod.readonly', 'doc.legacy', 'doc.newer']) {
      const lock = writeLockOf({ t, fullAccess: true, blocked: t(key) });
      assert.deepEqual(lock, { text: t(key), hint: t('files.readonlyHint'), access: false }, key);
    }
  });
}
