// La marque blanche de GFS (décision du porteur, 04/12 : « tout disparaît, sauf la licence, rien n'est mis à la place »), ce que le code de GFS en fait : `marque=0` passe à l'adresse du
// cadre de chaque app, les onze textes qui disent « Grist Factory » sont remplacés sans nom à la place, « À propos » ne garde que la version et la licence. Ce que Grist fait de l'adresse
// du widget et ce que l'écran montre se mesure dans le labo (`labo/run-marque-adresse.mjs`, `run-marque-gfs.mjs`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameUrl } from '../js/broker/frames.js';
import { CATALOGUE } from '../js/apps/catalogue.js';
import { createI18n, STRING_TABLES } from '../js/i18n/i18n.js';
import { WHITE_LABEL_STRINGS } from '../js/i18n/i18n-marque.js';
import { aboutItems, CREDITS } from '../js/shell/about.js';
import { publipostage } from './helpers.mjs';

const BASE = 'https://exemple.github.io/grist-widget-GFS/prototype/index.html?access=full&language=fr&marque=0';
const common = { access: 'full', readonly: false, preferences: { language: 'fr' }, base: BASE, entry: CATALOGUE.find(entry => entry.id === 'publipostage'), manifest: publipostage() };
const BRAND = /Grist Factory|grist-factory/i;

test('l\'adresse du cadre d\'une app porte marque=0 quand GFS l\'a reçu, copie figée comme site vivant ; sans lui, l\'adresse est celle d\'avant', () => {
  for (const live of [false, true]) {
    const on = new URL(frameUrl({ ...common, live, whiteLabel: true }));
    const off = new URL(frameUrl({ ...common, live }));
    assert.equal(on.searchParams.get('marque'), '0', `live ${live}`);
    assert.equal(off.searchParams.has('marque'), false, `live ${live} : sans le paramètre, rien de plus`);
    on.searchParams.delete('marque');
    assert.equal(on.href, off.href, `live ${live} : le reste de l'adresse ne change pas`);
    assert.equal(new URL(frameUrl({ ...common, live, whiteLabel: false })).href, off.href);
  }
});

test('marque=0 vient après les autres paramètres : les mêmes, dans le même ordre, plus un à la fin', () => {
  const keys = url => [...new URL(url).searchParams.keys()];
  const before = keys(frameUrl({ ...common, copies: ['editeur'] }));
  assert.deepEqual(keys(frameUrl({ ...common, copies: ['editeur'], whiteLabel: true })), [...before, 'marque']);
});

test('les textes de la marque blanche : les mêmes clés en français et en anglais, les mêmes variables, aucun ne dit « Grist Factory »', () => {
  assert.deepEqual(Object.keys(WHITE_LABEL_STRINGS.fr).sort(), Object.keys(WHITE_LABEL_STRINGS.en).sort());
  const vars = text => [...new Set([...text.matchAll(/\{(\w+)[|}]/g)].map(m => m[1]))].sort().join(',');
  for (const lang of ['fr', 'en']) {
    for (const [key, text] of Object.entries(WHITE_LABEL_STRINGS[lang])) {
      assert.ok(Object.hasOwn(STRING_TABLES[lang], key), `${lang} ${key} : une clé qui n'existe pas dans les textes de GFS`);
      assert.equal(vars(text), vars(STRING_TABLES[lang][key]), `${lang} ${key} : les mêmes variables`);
      assert.doesNotMatch(text, BRAND, `${lang} ${key}`);
    }
  }
});

test('un texte de GFS qui dit « Grist Factory » a son remplaçant : aucun n\'est oublié (un texte neuf avec le nom échoue ici)', () => {
  for (const lang of ['fr', 'en']) {
    const branded = Object.keys(STRING_TABLES[lang]).filter(key => BRAND.test(STRING_TABLES[lang][key]));
    assert.deepEqual(branded.filter(key => !Object.hasOwn(WHITE_LABEL_STRINGS[lang], key)), [], `${lang} : sans remplaçant`);
    const { t } = createI18n(lang, { whiteLabel: true });
    for (const key of branded) assert.doesNotMatch(t(key, { app: 'Form+', name: 'PDF' }), BRAND, `${lang} ${key}`);
  }
});

test('sans la marque blanche, les textes sont ceux d\'avant (le nom y est) ; avec elle, seuls les onze changent', () => {
  for (const lang of ['fr', 'en']) {
    const before = createI18n(lang).t;
    const after = createI18n(lang, { whiteLabel: true }).t;
    assert.match(before('about.title'), /Grist Factory Suite/);
    assert.match(before('theme.amb.defaut'), /^Grist Factory$/);
    const changed = Object.keys(STRING_TABLES[lang]).filter(key => before(key, { app: 'A', name: 'N' }) !== after(key, { app: 'A', name: 'N' }));
    assert.deepEqual(changed.sort(), Object.keys(WHITE_LABEL_STRINGS[lang]).sort(), lang);
  }
  const fr = createI18n('fr', { whiteLabel: true }).t;
  assert.equal(fr('about.title'), 'À propos');
  assert.equal(fr('theme.amb.defaut'), 'Par défaut');
  assert.equal(fr('ex.lockedApp', { app: 'Form+' }), 'Demande l’app Form+');
  assert.equal(createI18n('en', { whiteLabel: true }).t('ex.lockedExtension', { name: 'PDF' }), 'Needs the PDF extension');
});

test('« À propos » sans la marque : la version et la licence, ni l\'auteur, ni le site, ni phrase d\'introduction', () => {
  for (const lang of ['fr', 'en']) {
    const { t } = createI18n(lang, { whiteLabel: true });
    const items = aboutItems(t, { whiteLabel: true });
    assert.equal(items.length, 2, lang);
    assert.match(items[0], /^Version ?: /, lang);
    assert.equal(items[1], `${lang === 'fr' ? 'Licence : ' : 'License: '}${CREDITS.licence}`);
    assert.doesNotMatch([...items, t('about.title'), t('about.text'), t('set.tip'), t('gfs.title')].join('\n'), BRAND, lang);
    assert.equal(t('about.text'), '', 'pas de phrase : la fenêtre n\'a pas de paragraphe');
  }
  assert.equal(aboutItems(createI18n('fr').t).length, 4, 'sans la marque blanche, les quatre lignes d\'avant');
});
