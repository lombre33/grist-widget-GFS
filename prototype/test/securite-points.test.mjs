// Les points à régler de la fenêtre « Sécurité » et ce que les réglages font charger (js/apps/security-points.js), sur les lignes que le modèle des bibliothèques
// et le contrôle de sécurité rendent. La fenêtre elle-même se mesure dans un vrai Grist (labo/run-dependances.mjs) et sous Firefox.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dependencyRows } from '../js/apps/dependencies-model.js';
import { securityOf } from '../js/apps/dependencies-security.js';
import { securityPoints, loadedFunctions, onUseCount, categoryOf, certainty, isYours } from '../js/apps/security-points.js';
import { pointText } from '../js/apps/security-overview.js';
import { ageText } from '../js/apps/dependencies-model.js';
import { createI18n } from '../js/i18n/i18n.js';
import { readCatalogue } from '../js/apps/libraries.js';
import { ROOT } from '../outils/bibliotheques.mjs';

const read = path => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const catalogue = readCatalogue(read('bibliotheques/catalogue.json'));
const releve = read('bibliotheques/releve.json');
const ADVISORY = { id: 'GHSA-xxxx-xxxx-xxxx', niveau: 'critical', titre: 'avis d\'essai', url: 'https://github.com/advisories/GHSA-xxxx-xxxx-xxxx',
  touche: '<9.0.0', corrigeEn: '9.0.0', cvss: 9.8 };

// Publipostage+ installé avec « Graphiques » ajouté (ou non) et « Export PDF » ; Grist-BI non installé.
function modules({ chart = true, biInstalled = false } = {}) {
  return { items: [
    { kind: 'app', id: 'publipostage', ok: true, installed: true, manifest: { nom: { fr: 'Publipostage+', en: 'Mail merge+' } },
      natives: [{ group: { id: 'pdf', nom: { fr: 'Export PDF', en: 'PDF export' } }, mode: 'cdn', inApp: false, libraries: [{ id: 'pdfmake', version: '0.2.7' }] }] },
    { kind: 'ext', app: 'publipostage', appInstalled: true, checked: chart, extension: { id: 'graphique', nom: { fr: 'Graphiques', en: 'Charts' } },
      libraries: [{ id: 'echarts', version: '6.1.0' }] },
    { kind: 'app', id: 'bi', ok: true, installed: biInstalled, manifest: { nom: { fr: 'Grist-BI', en: 'Grist-BI' } }, natives: [] },
  ], active: 1, total: 3 };
}

const rule = (etat, codes = []) => ({ etat, motifs: codes.map(code => ({ code, gravite: etat })) });
const report = {
  contrat: 0, controle: '2026-11-25T00:00:00Z', apps: {
    publipostage: { regles: { S2: rule('non-tenue', ['directives-ouvertes']), S3: rule('non-tenue', ['appels-ouverts']), S4: rule('a-noter', ['sans-version']), S7: rule('non-tenue', ['sans-dependabot']) } },
    bi: { regles: { S4: rule('non-tenue', ['source-large']) } },
  },
};
const rowsOf = (mods, survey = releve) => dependencyRows({ catalogue, releve: survey, modules: mods, lang: 'fr' });
const byName = rows => Object.fromEntries(rows.map(row => [row.paquet, row]));

test('ce qu\'un réglage fait d\'une bibliothèque : ajoutée, à l\'usage, désactivée, ou d\'aucune app installée', () => {
  const rows = byName(rowsOf(modules({ chart: true })));
  assert.equal(categoryOf(rows.echarts), 'activated');
  assert.equal(categoryOf(rows.pdfmake), 'onuse');
  assert.equal(categoryOf(rows.marked), 'none');
  assert.equal(categoryOf(byName(rowsOf(modules({ chart: false }))).echarts), 'off');
});

test('les fonctions ajoutées : une par extension, avec son app et son état ; les bibliothèques à l\'usage se comptent à part', () => {
  const rows = rowsOf(modules({ chart: true }));
  const [chart, ...rest] = loadedFunctions(rows);
  assert.equal(rest.length, 0);
  assert.deepEqual([chart.what, chart.appName, chart.rows.map(row => row.paquet), chart.state], ['Graphiques', 'Publipostage+', ['echarts'], 'ok']);
  assert.equal(onUseCount(rows), 1);
  assert.deepEqual(loadedFunctions(rowsOf(modules({ chart: false }))), []);
});

test('les points : les règles non tenues d\'une app installée seulement, l\'ouverture de la page à part, puis les autres ensemble', () => {
  const security = securityOf({ report, modules: modules(), lang: 'fr' });
  const points = securityPoints({ rows: rowsOf(modules()), security });
  assert.deepEqual(points.map(point => point.key), ['net:publipostage', 'rules:publipostage']);
  assert.deepEqual(points[0].rules.map(each => each.id), ['S2', 'S3']);
  assert.deepEqual(points[1].rules.map(each => each.id), ['S7']);
  const withBi = securityOf({ report, modules: modules({ biInstalled: true }), lang: 'fr' });
  assert.ok(securityPoints({ rows: rowsOf(modules({ biInstalled: true })), security: withBi }).some(point => point.key === 'rules:bi'));
});

test('une faille n\'est un point que dans ce que les réglages font charger, et vient en premier', () => {
  const survey = structuredClone(releve);
  survey.paquets.echarts.avis = [ADVISORY];
  const flawed = securityPoints({ rows: rowsOf(modules({ chart: true }), survey), security: securityOf({ report, modules: modules(), lang: 'fr' }) });
  assert.equal(flawed[0].kind, 'flaw');
  assert.equal(flawed[0].row.paquet, 'echarts');
  const off = securityPoints({ rows: rowsOf(modules({ chart: false }), survey), security: null });
  assert.deepEqual(off, []);
});

test('les appels signalés et les écarts de ce que GFS sert sont aussi des points', () => {
  const security = securityOf({ report: { ...report, catalogue: { cdn: { lu: '2026-11-25', entrees: [{ id: 'echarts', etat: 'different' }] }, npm: {} } },
    modules: modules(), lang: 'fr', relay: { relays: {}, alerts: [{ app: 'publipostage', directive: 'connect-src', cible: 'x.test', source: 'app', disposition: 'enforce', times: 3, first: '2026-12-23T08:00:00Z' }] } });
  const points = securityPoints({ rows: rowsOf(modules()), security });
  assert.deepEqual(points.map(point => point.kind), ['catalogue', 'network', 'rules', 'alert']);
  assert.equal(points.at(-1).n, 3);
  assert.deepEqual(points.filter(isYours).map(point => point.kind), ['catalogue'], 'à régler ici : ce que GFS sert (et une faille) ; la page d\'une app se surveille');
  for (const lang of ['fr', 'en']) {
    const { t } = createI18n(lang);
    for (const point of points.filter(each => !isYours(each))) assert.match(pointText(t, point).text, lang === 'fr' ? /^Rien à régler chez vous/ : /^Nothing to change on your side/, `${lang} ${point.kind} : le bandeau dit la même chose que le détail`);
  }
});

test('une faille est à régler ici (couper la fonction qui charge la bibliothèque) : elle reste rouge et compte dans « Réglages »', () => {
  const survey = structuredClone(releve);
  survey.paquets.echarts.avis = [ADVISORY];
  const points = securityPoints({ rows: rowsOf(modules({ chart: true }), survey), security: securityOf({ report, modules: modules(), lang: 'fr' }) });
  assert.deepEqual(points.filter(isYours).map(point => point.kind), ['flaw']);
});

test('l\'âge d\'une date se dit en mots, dans les deux langues', () => {
  const now = new Date('2026-12-23T09:00:00Z');
  const said = (lang, iso) => ageText(createI18n(lang).t, iso, now);
  assert.deepEqual(['2026-12-23', '2026-12-22T23:00:00Z', '2026-12-10', '2027-01-02'].map(iso => said('fr', iso)), ['aujourd’hui', 'hier', 'il y a 13 jours', 'aujourd’hui']);
  assert.deepEqual(['2026-12-23', '2026-12-22', '2026-12-10'].map(iso => said('en', iso)), ['today', 'yesterday', '13 days ago']);
});

test('« rien à régler » ne se dit qu\'avec le contrôle et le relevé ; une app installée non contrôlée se dit', () => {
  const security = securityOf({ report: { ...report, apps: { bi: report.apps.bi } }, modules: modules(), lang: 'fr' });
  assert.deepEqual(certainty({ security, surveyed: '2026-12-10' }), { known: true, unchecked: 1 });
  assert.equal(certainty({ security: null, surveyed: '2026-12-10' }).known, false);
  assert.equal(certainty({ security, surveyed: null }).known, false);
});
