// Le menu « Réglages » de l'explorateur (js/shell/settings-menu.js) et la fenêtre « À propos » (js/shell/about.js). Le 04/11, le porteur a dit « ok pour la capture 1 » : un seul bouton « Réglages » dans l'explorateur,
// qui rassemble la langue, le thème, les dépendances, les autres préférences (où est le bouton « LanguageTool », 12/11), la position de la barre et « À propos » ; la barre flottante ne change pas. La mise en page et la souris sont mesurées sous Firefox
// (test/interfaces-firefox.test.mjs) et dans un vrai Grist (labo/run-langue.mjs, labo/run-theme.mjs) ; ici, ce que le menu contient et ce que chaque ligne fait.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createI18n } from '../js/i18n/i18n.js';
import { settingsItems } from '../js/shell/settings-menu.js';
import { aboutItems, CREDITS } from '../js/shell/about.js';
import { HOST } from '../js/broker/context.js';

// La ligne « Position de la barre » est celle du vrai Dock (js/shell/dock.js) : ici, une doublure que le menu doit laisser telle quelle.
const PLACE = Object.freeze({ label: 'Position de la barre', icon: 'dock-left', submenu: [] });

function build(lang = 'fr', { choice = 'auto', grist = 'fr', shown = false, why = null, indexWhy = null, reopens = true, securityCount = 0 } = {}) {
  const calls = [];
  const { t } = createI18n(lang);
  const items = settingsItems({
    t, language: () => ({ choice, grist }), onLanguage: value => calls.push(['langue', value]), onTheme: () => calls.push(['theme']),
    langtool: () => ({ shown, toggle: () => calls.push(['langtool']) }), reopen: () => ({ on: reopens, toggle: () => calls.push(['reouvrir']) }), place: () => PLACE, onAbout: () => calls.push(['apropos']), onAddresses: () => calls.push(['adresses']), security: () => ({ count: securityCount, open: () => calls.push(['securite']) }),
    manage: () => ({ why, open: () => calls.push(['gerer']), notice: text => calls.push(['avis', text]) }),
    index: () => ({ why: indexWhy, open: () => calls.push(['index']), notice: text => calls.push(['avis-index', text]) }),
  });
  return { items, calls };
}
const rows = items => items.filter(item => item !== '-' && !item.heading);
const said = items => items.map(item => (item === '-' ? '-' : item.heading ? `[${item.heading}]` : item.label));
const advancedOf = items => rows(items)[3];

test('deux groupes titrés (23/12, changement 10 de l\'audit de l\'interface) : « Pour moi », « Pour ce document », puis « À propos » seul en bas ; aucune ligne d\'avant n\'a disparu', () => {
  assert.deepEqual(said(build('fr').items), ['[Pour moi]', 'Langue', 'Thème…', 'Position de la barre', 'Autres préférences',
    '[Pour ce document]', 'Gérer les partages…', 'Index des noms…', 'Sécurité…', 'Adresses à autoriser…', '-', 'À propos…']);
  assert.deepEqual(said(build('en').items), ['[For me]', 'Language', 'Theme…', PLACE.label, 'Other preferences',
    '[For this document]', 'Manage sharing…', 'Name index…', 'Security…', 'Addresses to allow…', '-', 'About…']);
});

test('aucune ligne n\'est grisée ni sans icône : une fonction de GFS n\'est jamais cachée', () => {
  for (const lang of ['fr', 'en']) {
    for (const item of rows(build(lang).items)) {
      assert.ok(!item.greyed, `${lang} : ${item.label} est grisé`);
      assert.ok(item.icon, `${lang} : ${item.label} n'a pas d'icône`);
    }
  }
});

test('la langue : « Comme Grist » avec la langue de Grist, un séparateur, puis les deux langues, chacune dans la sienne', () => {
  const { submenu } = rows(build('fr', { grist: 'en' }).items)[0];
  assert.deepEqual(submenu.map(item => (item === '-' ? '-' : item.label)), ['Comme Grist (English)', '-', 'Français', 'English']);
  const english = rows(build('en', { grist: 'fr' }).items)[0].submenu;
  assert.deepEqual(english.map(item => (item === '-' ? '-' : item.label)), ['Same as Grist (Français)', '-', 'Français', 'English']);
});

test('la coche suit le choix : « Comme Grist », le français ou l\'anglais, jamais deux à la fois', () => {
  for (const [choice, wanted] of [['auto', 0], ['fr', 2], ['en', 3]]) {
    const { submenu } = rows(build('fr', { choice }).items)[0];
    assert.deepEqual(submenu.map(item => item !== '-' && item.check), submenu.map((item, index) => item !== '-' && index === wanted), `choix ${choice}`);
  }
});

test('« Bouton LanguageTool » n\'est pas au niveau des autres réglages (le porteur, 12/11) : il est dans « Autres préférences », et la ligne du menu ne le montre pas', () => {
  for (const lang of ['fr', 'en']) {
    const { items } = build(lang);
    const names = rows(items).map(item => item.label);
    assert.ok(!names.some(name => /LanguageTool/.test(name)), `${lang} : une ligne du menu nomme LanguageTool`);
    const advanced = advancedOf(items);
    assert.ok(Array.isArray(advanced.submenu), `${lang} : « Autres préférences » n'ouvre pas de sous-menu`);
    assert.deepEqual(advanced.submenu.map(entry => (entry === '-' ? '-' : entry.label)), lang === 'fr' ? ['Bouton LanguageTool', 'Rouvrir au rechargement'] : ['LanguageTool button', 'Reopen after a reload']);
  }
});

test('« Bouton LanguageTool » est un interrupteur à lui seul (case à cocher), non un choix parmi d\'autres comme les langues', () => {
  const { items } = build('fr');
  assert.equal(advancedOf(items).submenu[0].toggle, true);
  assert.equal(advancedOf(items).submenu[1].toggle, true, '« Rouvrir au rechargement » aussi');
  assert.equal(advancedOf(items).toggle, undefined);
  assert.equal(rows(items)[0].submenu.some(entry => entry !== '-' && entry.toggle), false);
});

test('chaque ligne fait ce qu\'elle dit : choisir une langue, ouvrir le thème, ouvrir « Sécurité… », ouvrir « Adresses à autoriser… », mettre le bouton LanguageTool dans la barre, couper ou rallumer la reprise après un rechargement, ouvrir « À propos »', () => {
  const { items, calls } = build('fr');
  const [language, theme, , advanced, , , dependencies, addresses, about] = rows(items);
  const [auto, , fr, en] = language.submenu;
  auto.run();
  fr.run();
  en.run();
  theme.run();
  dependencies.run();
  addresses.run();
  advanced.submenu[0].run();
  advanced.submenu[1].run();
  about.run();
  assert.deepEqual(calls, [['langue', 'auto'], ['langue', 'fr'], ['langue', 'en'], ['theme'], ['securite'], ['adresses'], ['langtool'], ['reouvrir'], ['apropos']]);
});

test('la ligne de la barre est celle que le contrôleur donne, sans changement : le menu ne connaît pas la barre', () => {
  assert.equal(rows(build('fr').items)[2], PLACE);
});

test('« Bouton LanguageTool » : cochée quand le bouton est dans la barre, décochée sinon, et l\'infobulle dit ce que la ligne fait (le bouton coupe ou rallume LanguageTool dans l\'app)', () => {
  for (const shown of [false, true]) {
    const row = advancedOf(build('fr', { shown }).items).submenu[0];
    assert.equal(row.check, shown);
    assert.equal(row.icon, 'spell');
    assert.match(row.title, /bouton de la barre coupe ou rallume LanguageTool dans l’app ouverte/);
  }
  assert.match(advancedOf(build('en').items).submenu[0].title, /button in the bar turns LanguageTool off or back on in the open app/);
});

test('« Rouvrir au rechargement » (demande du porteur, 26/11) : cochée quand la reprise est allumée, décochée sinon, et l\'infobulle dit ce que GFS rouvre, dans les deux langues', () => {
  for (const reopens of [true, false]) {
    const row = advancedOf(build('fr', { reopens }).items).submenu[1];
    assert.equal(row.check, reopens);
    assert.equal(row.icon, 'refresh');
    assert.match(row.title, /rouvre le fichier ou l’endroit de l’explorateur où vous étiez/);
  }
  assert.match(advancedOf(build('en').items).submenu[1].title, /reopens the file or the explorer place where you were/);
});

test('les lignes à fenêtre ou à sous-menu disent pourquoi à l\'infobulle : la langue et le thème valent pour la suite et ses apps', () => {
  const [language, theme] = rows(build('fr').items);
  assert.equal(language.title, 'Langue de Grist Factory Suite et de ses apps');
  assert.equal(theme.title, 'Thème de Grist Factory Suite et de ses apps');
});

test('« À propos » : la version, l\'auteur, le site et la licence, dans les deux langues', () => {
  const fr = aboutItems(createI18n('fr').t);
  assert.deepEqual(fr, [`Version : ${HOST.version}`, 'Auteur : Grist Factory', 'Site : grist-factory.fr', 'Licence : GNU GPL v3.0']);
  const en = aboutItems(createI18n('en').t);
  assert.deepEqual(en, [`Version: ${HOST.version}`, 'Author: Grist Factory', 'Site: grist-factory.fr', 'License: GNU GPL v3.0']);
});

test('« À propos » dit la version que GFS donne déjà aux apps, et nomme l\'éditeur de la charte, jamais un compte personnel', () => {
  assert.match(HOST.version, /^\d+\.\d+\.\d+/);
  assert.deepEqual({ ...CREDITS }, { auteur: 'Grist Factory', site: 'grist-factory.fr', licence: 'GNU GPL v3.0' });
  for (const lang of ['fr', 'en']) {
    const { t } = createI18n(lang);
    const text = [...aboutItems(t), t('about.title'), t('about.text'), t('set.about')].join('\n');
    assert.doesNotMatch(text, /lombre33|github/i, lang);
  }
});

test('« Gérer les partages… » : un clic l\'ouvre ; sans l\'accès complet il est grisé, dit pourquoi dans l\'infobulle, et son clic dit pourquoi au lieu d\'ouvrir (grisé, jamais caché)', () => {
  const open = build('fr');
  const line = open.items.find(item => item.label === 'Gérer les partages…');
  assert.equal(line.icon, 'users');
  assert.ok(!line.greyed);
  line.run();
  assert.deepEqual(open.calls, [['gerer']]);
  const why = 'Il faut l\'accès complet au document.';
  const shut = build('fr', { why });
  const grey = shut.items.find(item => item.label === 'Gérer les partages…');
  assert.deepEqual([grey.greyed, grey.title], [true, why]);
  grey.run();
  assert.deepEqual(shut.calls, [['avis', why]]);
});

test('« Sécurité… » : jamais grisée, avec son bouclier et une infobulle qui dit ce qu\'elle montre, dans les deux langues ; le nombre à régler au bout de la ligne', () => {
  for (const [lang, label, tip] of [['fr', 'Sécurité…', /failles.*règles de sécurité.*bibliothèques/], ['en', 'Security…', /flaws.*security rules.*libraries/]]) {
    const line = build(lang).items.find(item => item.label === label);
    assert.equal(line.icon, 'shield');
    assert.ok(!line.greyed);
    assert.match(line.title, tip);
    assert.equal(line.badge, null, 'sans point à régler, pas de nombre');
  }
  const counted = build('fr', { securityCount: 2 }).items.find(item => item.label === 'Sécurité…');
  assert.deepEqual(counted.badge, { count: 2, label: '2 points à régler' });
});

test('« Index des noms… » : un clic le lance ; sans l\'accès complet il est grisé, dit pourquoi, et son clic dit pourquoi au lieu d\'ouvrir (grisé, jamais caché)', () => {
  const open = build('fr');
  const line = open.items.find(item => item.label === 'Index des noms…');
  assert.equal(line.icon, 'table');
  assert.ok(!line.greyed);
  assert.match(line.title, /table-résumé des noms/);
  line.run();
  assert.deepEqual(open.calls, [['index']]);
  const why = 'Le partage demande l’accès complet au document.';
  const shut = build('fr', { indexWhy: why });
  const grey = shut.items.find(item => item.label === 'Index des noms…');
  assert.deepEqual([grey.greyed, grey.title], [true, why]);
  grey.run();
  assert.deepEqual(shut.calls, [['avis-index', why]]);
  assert.match(build('en').items.find(item => item.label === 'Name index…').title, /summary table of names/);
});
