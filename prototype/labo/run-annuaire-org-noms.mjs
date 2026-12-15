// Organigramme : « Noms entiers » et boutons +/− (14/12, retours du porteur : « prévoir que dans l'organigramme les noms entiers puissent s'afficher et des boutons +/− pour
// re/dé plier » ; js/annuaire/annuaire-org-view.js, annuaire-org-look.js) DEPUIS L'ÉCRAN, dans un VRAI serveur Grist, à la vraie souris, à 700 × 400, en clair et en sombre, en
// français et en anglais. Un répertoire de fiches (`kind: items`) dont les intitulés sont des phrases et dont les objectifs sont longs. On mesure :
// 1. sans « Noms entiers » (l'annuaire d'avant : rien ne change) : les noms longs sont coupés à deux lignes pour une structure, à une pour une fiche ;
// 2. avec « Noms entiers » (réglage `look.org.names`) : plus aucun nom n'est coupé (le texte tient dans sa ligne), les cartes ont grandi, rien ne se chevauche ;
// 3. les boutons : « − » sur une branche ouverte, « + N » sur une branche repliée, « Tout replier » / « Tout déplier » en « − » / « + » ; le clic replie et déplie.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-org-noms.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-org-noms-${lang}-${scheme}`;

const OBJECTIFS = ['Accroître le flux de projets issus des laboratoires de recherche publique', 'Former les équipes à la valorisation des résultats', 'Suivre les brevets'];
const TITRES = ['Journée de sensibilisation à la propriété intellectuelle', 'Parcours de formation à la maturation des projets', 'Revue annuelle des brevets déposés par les laboratoires',
  'Atelier', 'Accompagnement des porteurs de projets innovants vers la création d’entreprise', 'Veille'];
const THEMES = ['Valorisation de la recherche publique et du transfert vers les entreprises', 'Formation'];
const ROWS = { Intitule: TITRES, Objectif: [0, 1, 2, 0, 1, 2].map(i => OBJECTIFS[i]), Theme: [0, 0, 1, 1, 0, 1].map(i => THEMES[i]) };
const COLUMNS = [{ id: 'Intitule', type: 'Text' }, { id: 'Objectif', type: 'Choice', widgetOptions: JSON.stringify({ choices: OBJECTIFS }) },
  { id: 'Theme', type: 'Choice', widgetOptions: JSON.stringify({ choices: THEMES }) }];
const config = names => ({ v: 1, kind: 'items', name: 'Intitule', hierarchy: true, levels: [{ label: 'Objectif', path: ['Objectif'] }, { label: 'Thème', path: ['Theme'] }], filterMode: 'bar', fields: [],
  look: { org: { names } } });

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });

async function seed(run) {
  await run.frame.evaluate(async ({ columns, rows, cfg }) => {
    const api = grist.docApi;
    await api.applyUserActions([['AddTable', 'Actions', columns]]);
    await api.applyUserActions([['BulkAddRecord', 'Actions', rows.Intitule.map(() => null), rows]]);
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: api }, consent: async () => true });
    await store.create({ name: 'Actions des pôles', table: 'Actions', config: cfg });
  }, { columns: COLUMNS, rows: ROWS, cfg: config(false) });
}

// Réécrit la définition du répertoire (`names` allumé ou non) : le geste du réglage, sans passer par la fenêtre.
async function setNames(run, on) {
  await run.frame.evaluate(async cfg => {
    const api = grist.docApi;
    const rows = await api.fetchTable('GFS_Directories');
    await api.applyUserActions([['UpdateRecord', 'GFS_Directories', rows.id[0], { Config: JSON.stringify(cfg) }]]);
  }, { ...config(on), v: 1 });
  await run.page.waitForTimeout(800);
}

async function openOrg(run) {
  const { frame, page } = run;
  await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person, .an-vcard, .an-ch, .an-org-canvas .an-oc').first().waitFor({ timeout: 25000 });
  if ((await frame.locator('.an-org-canvas .an-oc').count()) === 0) await frame.locator('[data-fk="v:org"]').click();
  await frame.locator('.an-org-canvas .an-oc').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(600);
}

async function closeAnnuaire(run) {
  const { frame } = run;
  await frame.locator('.mod.an .mod-foot .btn, .mod.an [data-fk="close"]').last().click();
  await frame.locator('.mod.an').waitFor({ state: 'detached' });
}

// Les titres : combien sont coupés (le texte dépasse sa boîte) et le nombre de lignes du plus long ; la hauteur d'une carte ; deux cartes qui se chevauchent.
const measure = frame => frame.evaluate(() => {
  const titles = [...document.querySelectorAll('.an-org-canvas .an-oc-title')];
  const cut = node => node.scrollHeight - node.clientHeight > 1;
  const struct = titles.filter(node => !node.closest('.is-person'));
  const crew = titles.filter(node => node.closest('.is-person'));
  const boxes = [...document.querySelectorAll('.an-org-canvas .an-ocw')].map(node => node.getBoundingClientRect());
  let overlap = 0;
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => { if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlap += 1; }));
  const card = document.querySelector('.an-org-canvas .an-ocw:not(.is-person)');
  return { structCut: struct.filter(cut).length, crewCut: crew.filter(cut).length, structs: struct.length, crew: crew.length, cardH: card ? card.getBoundingClientRect().height : 0, overlap,
    tl: getComputedStyle(document.querySelector('.an-org-canvas')).getPropertyValue('--tl'), pl: getComputedStyle(document.querySelector('.an-org-canvas')).getPropertyValue('--pl') };
});

async function showPeople(frame, page) {
  if ((await frame.locator('.an-org-canvas .an-ocw.is-person').count()) === 0) { await frame.locator('[data-fk="org-people"]').click(); await page.waitForTimeout(700); }
}

async function playNames(run) {
  const { page, frame } = run;
  say('--- 1. sans « Noms entiers » : l\'annuaire d\'avant ne change pas ---');
  await openOrg(run);
  await showPeople(frame, page);
  const before = await measure(frame);
  say(before);
  check('sans le réglage : les noms longs sont coupés (structures à deux lignes, fiches à une)', before.structCut > 0 && before.crewCut > 0 && before.tl.trim() === '2' && before.pl.trim() === '1', before);
  await shot(frame, '1-coupes');
  await closeAnnuaire(run);
  say('--- 2. avec « Noms entiers » ---');
  await setNames(run, true);
  await openOrg(run);
  await showPeople(frame, page);
  const after = await measure(frame);
  say(after);
  check('avec le réglage : plus aucun nom coupé, ni structure ni fiche', after.structCut === 0 && after.crewCut === 0 && after.structs >= 6 && after.crew >= 6, after);
  check('les cartes ont grandi (hauteur) et rien ne se chevauche', after.cardH > before.cardH && after.overlap === 0, [before.cardH, after.cardH, after.overlap]);
  await shot(frame, '2-entiers');
  const low = await contrastAudit(frame, '.an-org');
  check('l\'organigramme se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  await frame.locator('[data-fk="org-fit"]').click();
  await page.waitForTimeout(300);
  await shot(frame, '2-ajuste');
}

async function playFold(run) {
  const { page, frame } = run;
  say('--- 3. les boutons +/− ---');
  const folds = frame.locator('.an-org-canvas .an-fold');
  const open = await folds.count();
  check('chaque branche ouverte porte un « − » (aucune flèche)', open > 0 && (await frame.locator('.an-org-canvas .an-fold[aria-expanded="true"] use[href="#i-minus"]').count()) === open
    && (await frame.locator('.an-org-canvas .an-fold use[href="#i-chev-up"], .an-org-canvas .an-fold use[href="#i-chev-left"]').count()) === 0, open);
  const all = frame.locator('[data-fk="org-all"]');
  check('« Tout replier » est un « − »', (await all.locator('use[href="#i-minus"]').count()) === 1 && (await all.getAttribute('title')) === t('an.org.foldAll'));
  await all.click();
  await page.waitForTimeout(400);
  const closed = frame.locator('.an-org-canvas .an-fold[aria-expanded="false"]');
  check('tout replié : le bouton redit « + », chaque branche repliée dit « + N »', (await all.locator('use[href="#i-plus"]').count()) === 1 && (await closed.count()) > 0
    && /^\+\d+$/.test((await closed.first().innerText()).trim()), await closed.allInnerTexts());
  await shot(frame, '3-replie');
  await closed.first().click();
  await page.waitForTimeout(400);
  check('un clic sur « + N » déplie la branche : elle porte de nouveau un « − »', (await frame.locator('.an-org-canvas .an-fold[aria-expanded="true"] use[href="#i-minus"]').count()) >= 1);
  await all.click();
  await page.waitForTimeout(400);
  check('« Tout déplier » rouvre tout', (await frame.locator('.an-org-canvas .an-fold[aria-expanded="false"]').count()) === 0);
  const low = await contrastAudit(frame, '.an-org-bar, .an-org-canvas');
  check('les boutons se lisent (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seed(run);
  await run.page.waitForTimeout(2500); // le premier montage du widget lit la liste des tables d'avant la pose
  await playNames(run);
  await playFold(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !/la lecture légère des fichiers est éteinte pour cette session/.test(problem));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  say('ÉCHEC de l\'essai :', String(error && error.message).slice(0, 600));
  for (const page of browser.contexts().flatMap(context => context.pages())) await page.screenshot({ path: join(SHOTS, `${TAG}-erreur.png`) }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
}
