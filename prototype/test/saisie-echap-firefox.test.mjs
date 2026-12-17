// Le texte tapé ne se perd jamais à la sortie d'une fenêtre, sous Firefox (test/saisie-echap-firefox.mjs ; audit du 15/12, défaut n° 1) : « Nouvel annuaire », « Modifier » une fiche et « Nouveau groupe » (Gérer les partages)
// posent la question « Abandonner la saisie ? » à Échap, au bouton de sortie et au changement d'onglet. Un essai à part, court : `node --test test/saisie-echap-firefox.test.mjs`. À 700 × 400, le panneau de référence ; le
// français se joue en clair et l'anglais en sombre. Firefox absent : l'essai est SAUTÉ, et le dit (`labo/installer-firefox.sh`, ou `GFS_FIREFOX`).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { findFirefox, serveSite, startFirefox } from './firefox.mjs';
import { saisieAnnuaireProblems, saisieExplorateurProblems, saisieGroupeProblems, saisieGuideProblems, saisiePlanProblems } from './saisie-echap-firefox.mjs';

const PAGE = '/essai-explorateur.html';
const ANNUAIRE_PAGE = '/essai-annuaire.html';
const GUIDE_PAGE = '/essai-guide.html';
const PLAN_PAGE = '/essai-saisie-fenetres.html';
const RUNS = [{ language: 'fr', mode: 'light' }, { language: 'en', mode: 'dark' }];

const firefox = findFirefox();
const SKIP = firefox ? false : 'Firefox introuvable (labo/installer-firefox.sh, ou GFS_FIREFOX)';
if (!firefox) process.stderr.write('Firefox introuvable : la sortie des fenêtres avec du texte tapé n\'est PAS mesurée sous Firefox (labo/installer-firefox.sh, ou GFS_FIREFOX).\n');

// La page d'essai : les feuilles de style et la carte d'importation de index.html, dans son ordre ; le reste est `script`.
function essayPage(script) {
  const index = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const sheets = index.match(/<link rel="stylesheet"[^>]*>/g) || [];
  const importMap = (index.match(/<script type="importmap">[\s\S]*?<\/script>/) || [''])[0];
  assert.ok(sheets.length >= 3 && importMap, 'index.html : ses feuilles de style et sa carte d\'importation');
  return `<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>essai</title>\n${sheets.join('\n')}\n${importMap}\n</head>\n`
    + `<body><main class="stage" id="stage"></main><script type="module" src="${script}"></script></body></html>`;
}

function report(problems) {
  return `${problems.length} sortie(s) de fenêtre à reprendre :\n${problems.map(({ text }) => `    ${text}`).join('\n')}`;
}

describe('le texte tapé ne se perd pas à la sortie d\'une fenêtre, sous Firefox', () => {
  let site;
  let browser;

  before(async () => {
    if (!firefox) return;
    site = await serveSite(ROOT, { [PAGE]: essayPage('/test/pages/explorateur.js'), [ANNUAIRE_PAGE]: essayPage('/test/pages/annuaire.js'),
      [GUIDE_PAGE]: essayPage('/test/pages/guide.js'), [PLAN_PAGE]: essayPage('/test/pages/saisie-fenetres.js') });
    browser = await startFirefox(firefox);
  });

  after(async () => {
    if (browser) await browser.close();
    if (site) await site.close();
  });

  for (const { language, mode } of RUNS) {
    const label = `${language === 'fr' ? 'français' : 'anglais'}, ${mode === 'dark' ? 'sombre' : 'clair'}`;
    const tag = `${language}, 700 px, ${mode === 'dark' ? 'sombre' : 'clair'}`;

    test(`« Nouvel annuaire », « Modifier » une fiche et les fenêtres du réglage de l'annuaire demandent avant de perdre le texte tapé (${label})`, { skip: SKIP, timeout: 200000 }, async () => {
      const problems = await saisieAnnuaireProblems(browser.page, language, tag, { base: `${site.url}${ANNUAIRE_PAGE}`, width: 700, mode });
      assert.equal(problems.length, 0, report(problems));
    });

    test(`le guide : « Nouveau guide », « Régler le guide » et « Types et champs » demandent avant de perdre le texte tapé (${label})`, { skip: SKIP, timeout: 300000 }, async () => {
      const problems = await saisieGuideProblems(browser.page, language, tag, { base: `${site.url}${GUIDE_PAGE}`, width: 700, mode });
      assert.equal(problems.length, 0, report(problems));
    });

    test(`« Nouveau dossier » et « Partager » demandent avant de perdre le texte tapé (${label})`, { skip: SKIP, timeout: 300000 }, async () => {
      const problems = await saisieExplorateurProblems(browser.page, language, tag, { base: `${site.url}${PAGE}`, width: 700, mode });
      assert.equal(problems.length, 0, report(problems));
    });

    test(`« Nouveau groupe » de l'organigramme, « Nouveau local » et « Un créneau précis » demandent avant de perdre le texte tapé (${label})`, { skip: SKIP, timeout: 200000 }, async () => {
      const problems = await saisiePlanProblems(browser.page, language, tag, { base: `${site.url}${PLAN_PAGE}`, width: 700, mode });
      assert.equal(problems.length, 0, report(problems));
    });

    test(`« Nouveau groupe » (Gérer les partages) demande avant de perdre le texte tapé (${label})`, { skip: SKIP, timeout: 200000 }, async () => {
      const problems = await saisieGroupeProblems(browser.page, language, tag, { base: `${site.url}${PAGE}`, width: 700, mode });
      assert.equal(problems.length, 0, report(problems));
    });
  }
});
