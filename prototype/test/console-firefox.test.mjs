// La console SQL sous Firefox (test/console-firefox.mjs ; lot 1 du 23/12) : un essai à part, court : `node --test test/console-firefox.test.mjs`. À 700 × 400 ; le français se joue en clair et
// l'anglais en sombre. Firefox absent : l'essai est SAUTÉ, et le dit (`labo/installer-firefox.sh`, ou `GFS_FIREFOX`).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { findFirefox, serveSite, startFirefox } from './firefox.mjs';
import { consoleProblems } from './console-firefox.mjs';

const PAGE = '/essai-console.html';
const RUNS = [{ language: 'fr', mode: 'light', width: 700 }, { language: 'en', mode: 'dark', width: 700 }, { language: 'fr', mode: 'light', width: 360 }];

const firefox = findFirefox();
const SKIP = firefox ? false : 'Firefox introuvable (labo/installer-firefox.sh, ou GFS_FIREFOX)';
if (!firefox) process.stderr.write('Firefox introuvable : la console SQL n\'est PAS mesurée sous Firefox (labo/installer-firefox.sh, ou GFS_FIREFOX).\n');

// La page d'essai : les feuilles de style et la carte d'importation de index.html, dans son ordre ; le reste est `script`.
function essayPage(script) {
  const index = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const sheets = index.match(/<link rel="stylesheet"[^>]*>/g) || [];
  const importMap = (index.match(/<script type="importmap">[\s\S]*?<\/script>/) || [''])[0];
  assert.ok(sheets.length >= 3 && importMap, 'index.html : ses feuilles de style et sa carte d\'importation');
  return `<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>essai</title>\n${sheets.join('\n')}\n${importMap}\n</head>\n`
    + `<body><main class="stage" id="stage"></main><script type="module" src="${script}"></script></body></html>`;
}

describe('la console SQL sous Firefox', () => {
  let site;
  let browser;

  before(async () => {
    if (!firefox) return;
    site = await serveSite(ROOT, { [PAGE]: essayPage('/test/pages/console.js') });
    browser = await startFirefox(firefox);
  });

  after(async () => {
    if (browser) await browser.close();
    if (site) await site.close();
  });

  for (const { language, mode, width } of RUNS) {
    const label = `${language === 'fr' ? 'français' : 'anglais'}, ${mode === 'dark' ? 'sombre' : 'clair'}`;
    test(`la fenêtre tient à ${width} × 400, la requête se tape et se lance au clavier, le tableau défile sous un en-tête fixe, les refus se disent (${label})`, { skip: SKIP, timeout: 120000 }, async () => {
      const tag = `${language}, ${width} px, ${mode === 'dark' ? 'sombre' : 'clair'}`;
      const problems = await consoleProblems(browser.page, language, tag, { base: `${site.url}${PAGE}`, width, mode });
      assert.equal(problems.length, 0, `${problems.length} écart(s) à reprendre :\n${problems.map(({ text }) => `    ${text}`).join('\n')}`);
    });
  }
});
