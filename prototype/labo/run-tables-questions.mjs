// Les fenêtres qui demandent « créer des tables ? » (demande du porteur du 23/12 : « une liste à puces avec le nom de la table et son rôle » ; contrats 6.4 point 51), dans un VRAI serveur
// Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris. Chaque question s'ouvre par son geste, se lit, se déplie, puis « Annuler » n'écrit rien :
//   1. « Nouveau dossier » (la table du rangement) ; 2. un PDF importé (la table des PDF) ; 3. « Index des noms… » ; 4. activer le partage ; 5. le guide de démonstration ;
//   6. une app en arrière-plan, avec toutes les tables que déclare le manifeste de Board+ (la fenêtre seule : le geste est dans run-depot-coulisse.mjs).
//   REPO_DIR="$(realpath ../..)" node run-tables-questions.mjs        LAB_LANG=fr|en, LAB_SCHEME=light|dark
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, importPdf, pdfFile, waitForNames, openRowMenu, contrastProblems, windowFits, shot as pdfShot } from './lab-pdf.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const IN_PANEL = '{"shown":true,"inPanel":true,"overflowing":[]}';
const COLON = lang === 'fr' ? '\u00a0: ' : ': ';
const shot = (frame, name) => pdfShot(frame, `tables-${lang}-${scheme}-${name}`);

// Ce que la personne voit de la question : ses puces, son texte replié, ses boutons.
const seen = frame => frame.evaluate(() => {
  const box = document.querySelector('.mod.ask');
  const body = box.querySelector('.ask-body');
  return { title: box.querySelector('h2').innerText, text: box.innerText, lines: [...box.querySelectorAll('.ask-body > .ask-tables li')].map(li => [li.querySelector('b').textContent, li.textContent]),
    blue: [...box.querySelectorAll('.btn.primary')].map(button => button.innerText.trim()), details: box.querySelectorAll('details.ask-more').length,
    hidden: body.scrollHeight - body.clientHeight };
});

// Une question ouverte : `tables` sont celles qu'elle doit nommer. Elle se lit, se déplie, puis « Annuler » la ferme.
async function readQuestion(run, name, { title, tables, details = true }) {
  const { frame, page, rest } = run;
  await frame.locator('.mod.ask').waitFor({ timeout: 30000 });
  await page.waitForTimeout(300);
  const before = JSON.stringify(await rest.tables());
  const it = await seen(frame);
  say(`   ${name} : ${JSON.stringify(it.lines.map(([, text]) => text))} ; ${it.hidden} px à défiler`);
  check(`${name} : le titre est une phrase, sans nom de table`, it.title === title && !/GFS_|Demo_|Board_/.test(it.title), it.title);
  check(`${name} : une puce par table, son nom en gras puis son rôle`, JSON.stringify(it.lines.map(([table]) => table)) === JSON.stringify(tables)
    && it.lines.every(([table, text]) => text.startsWith(`${table}${COLON}`) && text.length > table.length + 8), it.lines);
  check(`${name} : chaque nom de table n'est écrit qu'une fois`, tables.every(table => (it.text.match(new RegExp(`\\b${table}\\b`, 'g')) || []).length === 1), it.text);
  check(`${name} : un seul bouton bleu`, it.blue.length === 1, it.blue);
  const fits = JSON.stringify(await windowFits(frame));
  check(`${name} : la fenêtre tient dans le panneau et se lit (4,5:1)`, fits === IN_PANEL && (await contrastProblems(frame, '.mod.ask')).length === 0, [fits, await contrastProblems(frame, '.mod.ask')]);
  await shot(frame, name);
  if (details) {
    check(`${name} : le détail est replié`, it.details === 1 && !(await frame.locator('.ask-more p').first().isVisible()), it.details);
    await frame.locator('.ask-more > summary').click();
    await frame.locator('.ask-more p').first().waitFor({ state: 'visible' });
    await page.waitForTimeout(200);
    const at = await frame.evaluate(() => { const [body, more, first] = ['.ask-body', '.ask-more', '.ask-more p'].map(key => document.querySelector(`.mod.ask ${key}`).getBoundingClientRect());
      return { from: Math.round(more.top - body.top), line: Math.round(first.top + 20 - body.bottom) }; });
    check(`${name} : ce qu'on déplie vient à la vue`, at.from >= -1 && at.line <= 0, at);
    check(`${name} : déplié, il se lit et les boutons restent en vue`, JSON.stringify(await windowFits(frame)) === IN_PANEL && (await contrastProblems(frame, '.mod.ask')).length === 0
      && await frame.locator('[data-fk="ask-yes"]').isVisible(), [await windowFits(frame), await contrastProblems(frame, '.mod.ask')]);
    await shot(frame, `${name}-detail`);
  } else check(`${name} : rien à replier`, it.details === 0, it.details);
  await frame.locator('[data-fk="ask-no"]').click();
  await frame.locator('.mod.ask').waitFor({ state: 'detached' });
  await page.waitForTimeout(400);
  check(`${name} : « Annuler » ne crée aucune table`, JSON.stringify(await rest.tables()) === before, await rest.tables());
}

const newMenu = async (frame, label) => {
  await frame.locator('header').getByRole('button', { name: t('ex.new') }).click();
  await frame.getByRole('menuitem', { name: new RegExp(`^${label}`) }).click();
};

async function playFolder(run) {
  say('--- 1. « Nouveau dossier » ---');
  await newMenu(run.frame, t('ex.newFolder'));
  await run.frame.locator('#nw-input').fill('Contrats');
  await run.page.keyboard.press('Enter');
  await readQuestion(run, '1-rangement', { title: t('table.title'), tables: ['GFS_Filing'] });
  await run.page.keyboard.press('Escape');
}

async function playFiles(run) {
  const { page, frame } = run;
  say('--- 2. un PDF importé ---');
  await importPdf(page, frame, pdfFile('Facture.pdf', 'facture').file);
  await readQuestion(run, '2-pdf', { title: t('files.table.title'), tables: ['GFS_Files'] });
  await importPdf(page, frame, pdfFile('Facture.pdf', 'facture').file);
  await frame.locator('[data-fk="ask-yes"]').click();
  await waitForNames(frame, ['Facture.pdf']);
}

async function playIndex(run) {
  const { frame, page } = run;
  say('--- 3. « Index des noms… » ---');
  await frame.locator('.ex-rail [data-fk="settings"], .ex-rail button').last().click();
  await frame.locator('.menu-item', { hasText: t('set.index') }).click();
  await readQuestion(run, '3-index', { title: t('rights.ask.index.title'), tables: ['GFS_Files'] });
  await page.keyboard.press('Escape');
}

async function playSharing(run) {
  const { frame } = run;
  say('--- 4. activer le partage ---');
  await openRowMenu(frame, 'Facture.pdf');
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('share.menu')}`) }).click();
  await frame.locator('[data-fk="share-activate"]').click();
  await frame.locator('.mod.ask').waitFor();
  const created = await frame.evaluate(() => [...document.querySelectorAll('.ask-body > .ask-tables b')].map(node => node.textContent));
  check('le partage nomme la table des partages, celle des groupes et celle des espaces, toutes à GFS', ['GFS_Shares', 'GFS_Groups', 'GFS_Spaces'].every(name => created.includes(name))
    && created.every(name => name.startsWith('GFS_')), created);
  await readQuestion(run, '4-partage', { title: t('rights.ask.sharing.title'), tables: created });
  await frame.locator('[data-fk="share-close"]').click();
}

async function playGuide(run) {
  const { frame, page } = run;
  say('--- 5. le guide de démonstration ---');
  await newMenu(frame, t('ex.templates'));
  const gallery = frame.locator('.mod.tp');
  await gallery.locator('.tp-chip', { hasText: 'Guide' }).click();
  await gallery.locator('.tp-card', { hasText: t('gd.demo.name') }).click();
  await gallery.locator('[data-act="create"]').click();
  await readQuestion(run, '5-guide', { title: t('gd.demo.askTitle'), tables: ['Demo_Services', 'Demo_People', 'Demo_Procedures', 'GFS_Directories', 'GFS_Guides'], details: false });
  await page.waitForTimeout(500);
}

async function playApp(run) {
  const { frame } = run;
  say('--- 6. une app en arrière-plan ---');
  const manifest = JSON.parse(readFileSync(join(process.env.REPO_DIR, 'prototype/manifestes/board.json'), 'utf8'));
  const { roles } = manifest.tables;
  await frame.evaluate(async ({ named, code }) => {
    const [{ tablesQuestion }, { ask }, { createI18n: make }] = await Promise.all(['/prototype/js/broker/quiet-tables-window.js', '/prototype/js/ui/ask-window.js',
      '/prototype/js/i18n/i18n.js'].map(path => import(path)));
    void ask({ ...tablesQuestion({ t: make(code).t, app: 'Board+', name: 'Plan de service', tables: Object.keys(named), kind: 'fab', caller: 'Publipostage+', role: name => named[name][code] }),
      container: document.getElementById('stage'), inertTargets: () => [] });
  }, { named: roles, code: lang });
  await readQuestion(run, '6-app', { title: t('fab.tables.title'), tables: Object.keys(roles), details: false });
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  for (const play of [playFolder, playFiles, playIndex, playSharing, playGuide, playApp]) await play(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  say('ÉCHEC de l\'essai :', String(error && error.message).slice(0, 500));
  for (const page of browser.contexts().flatMap(context => context.pages())) await page.screenshot({ path: join('shots', `tables-${lang}-${scheme}-erreur.png`) }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
}
