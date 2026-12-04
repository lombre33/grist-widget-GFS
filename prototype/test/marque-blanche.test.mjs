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

test('sans la marque blanche, les textes disent le nom du kit ; avec elle, les onze remplacés et tous les « {nom.…} » changent, rien d\'autre', () => {
  for (const lang of ['fr', 'en']) {
    const before = createI18n(lang).t;
    const after = createI18n(lang, { whiteLabel: true }).t;
    assert.match(before('about.title'), /Grist Factory Suite/);
    assert.match(before('theme.amb.defaut'), /^Grist Factory$/);
    const vars = { app: 'A', name: 'N' };
    const changed = Object.keys(STRING_TABLES[lang]).filter(key => before(key, vars) !== after(key, vars));
    const named = Object.keys(STRING_TABLES[lang]).filter(key => /\{nom\./.test(STRING_TABLES[lang][key]));
    assert.deepEqual(changed.sort(), [...new Set([...named, ...Object.keys(WHITE_LABEL_STRINGS[lang])])].sort(), lang);
  }
  const fr = createI18n('fr', { whiteLabel: true }).t;
  assert.equal(fr('about.title'), 'À propos');
  assert.equal(fr('theme.amb.defaut'), 'Par défaut');
  assert.equal(fr('ex.lockedApp', { app: 'Form+' }), 'Demande l’app Form+');
  assert.equal(createI18n('en', { whiteLabel: true }).t('ex.lockedExtension', { name: 'PDF' }), 'Needs the PDF extension');
});

// Le nom de la suite n'est écrit qu'une fois, dans le kit (kit/js/noms.js) : aucun texte de GFS ne le porte en dur (un texte neuf qui dit « GFS » échoue ici), sauf un identifiant
// (`GFS_Files`, `GFS_` : des tables que GFS pose dans les documents, pas un nom lu).
const LITERAL = /\bGFS\b(?![_\w])|Grist Factory/;
const STILL_NAMED = /\bGFS\b(?![_\w])|Grist Factory/;

test('aucun texte de GFS n\'écrit son nom en dur : tout passe par {nom.gfs}, {nom.suite}, {nom.marque}, {nom.site}', () => {
  for (const lang of ['fr', 'en']) {
    const hard = Object.keys(STRING_TABLES[lang]).filter(key => LITERAL.test(STRING_TABLES[lang][key]));
    assert.deepEqual(hard, [], `${lang} : ces textes écrivent le nom en dur`);
  }
});

test('marque=0 : AUCUN des textes de GFS (toutes les clés, les deux langues) ne dit « GFS » ni « Grist Factory », ni ne laisse un nom non mis, ni ne rate une élision', () => {
  const vars = { app: 'Form+', name: 'Doc', n: 2, table: 'T', tables: 'T', value: 'v', reason: 'r', extension: 'E', title: 'T', count: 3 };
  for (const lang of ['fr', 'en']) {
    const { t } = createI18n(lang, { whiteLabel: true });
    for (const key of Object.keys(STRING_TABLES[lang])) {
      const text = t(key, vars);
      assert.doesNotMatch(text, STILL_NAMED, `${lang} ${key} : ${text.slice(0, 120)}`);
      assert.doesNotMatch(text, /\{nom\./, `${lang} ${key} : un nom n'est pas mis`);
      assert.doesNotMatch(text, /\b[Dd]e Explorateur|\b[Qq]ue Explorateur|\b[Ll]orsque Explorateur/, `${lang} ${key} : élision`);
    }
  }
});

test('renommer la suite : changer les noms (un seul endroit) change tous les textes de GFS, sans toucher un identifiant', () => {
  const names = { marque: 'Zorg Co', suite: 'Zorg Suite', gfs: 'Zorg', site: 'zorg.example' };
  for (const lang of ['fr', 'en']) {
    const { t } = createI18n(lang, { names });
    const vars = { app: 'Form+', name: 'Doc', n: 2, table: 'T', tables: 'T', value: 'v', reason: 'r', extension: 'E', title: 'T', count: 3 };
    for (const key of Object.keys(STRING_TABLES[lang])) {
      assert.doesNotMatch(t(key, vars), STILL_NAMED, `${lang} ${key}`);
    }
  }
  assert.match(createI18n('fr', { names }).t('about.title'), /Zorg Suite/);
  assert.match(createI18n('fr', { names }).t('files.added', { name: 'x' }), /Zorg/);
  assert.match(Object.values(STRING_TABLES.fr).join('\n'), /GFS_/, 'les identifiants GFS_ des tables restent écrits en toutes lettres');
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
