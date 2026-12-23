// « Pourquoi l'arbre est vide » et « les exemples jusqu'à la quatrième table » (module Annuaire, retour du porteur du 22/12 : l'aperçu de la hiérarchie n'affichait que le nom
// de l'annuaire sans dire quel lien manquait, et le choix d'une colonne « Poste › Structure › Établissement » n'avait aucun exemple), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist
// (l'image officielle, `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris, en clair et en sombre, en français et en anglais.
// Le document : le jeu d'essai de l'annuaire, plus une table d'établissements (qui visent une table de sites) que toutes les structures nomment. On mesure :
// 1. l'aperçu de « Hiérarchie » dit, sous « Aperçu », combien de personnes ne sont rangées sous aucun niveau et quel lien est vide (une personne sans structure) ;
// 2. quand plus personne n'a de structure, il le dit pour tout le monde, et l'arbre ne montre que le nom de l'annuaire ;
// 3. en suivant « Structure › Etab » dans le choix d'une colonne, la colonne « Site » (la quatrième table) montre son exemple, lu à la demande ;
// 4. la lisibilité (4,5:1), tout dans les 700 × 400, rien dans la console, et rien d'écrit dans le document (aucune table, colonne ni personne ne change).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-hierarchie-lien.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { apply } from './lab-rest.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-hierarchie-lien-${lang}-${scheme}`;
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', manager: 'Responsable', relations: [], columns: ['email'], hierarchy: true,
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }],
  fields: [{ col: 'Contrat', filter: true }],
};

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};
const snap = async rest => JSON.stringify([await rest.rows('Personnes'), await rest.rows('Structures'), await rest.rows('Etablissements'), await rest.rows('Sites'), await rest.tables(),
  await rest.columns('Personnes'), await rest.columns('Structures')]);

async function seed(run) {
  await seedAnnuaire(run.frame);
  // Les établissements (un site chacun) : toutes les structures en nomment un ; « Site » est la quatrième table depuis la personne (Personne › Structure › Etab › Site)
  await run.frame.evaluate(async config => {
    const api = grist.docApi;
    await api.applyUserActions([
      ['AddTable', 'Sites', [{ id: 'Nom', type: 'Text' }]],
      ['AddTable', 'Etablissements', [{ id: 'Acronyme', type: 'Text' }, { id: 'Site', type: 'Ref:Sites' }]],
    ]);
    await api.applyUserActions([['BulkAddRecord', 'Sites', [null], { Nom: ['Campus Nord'] }], ['BulkAddRecord', 'Etablissements', [null], { Acronyme: ['UB'], Site: [1] }],
      ['AddColumn', 'Structures', 'Etab', { type: 'Ref:Etablissements' }]]);
    const meta = await api.fetchTable('_grist_Tables_column');
    const tables = await api.fetchTable('_grist_Tables');
    const tableRow = name => tables.id[tables.tableId.indexOf(name)];
    const colRow = (table, col) => meta.id.find((id, i) => meta.parentId[i] === tableRow(table) && meta.colId[i] === col);
    await api.applyUserActions([['UpdateRecord', '_grist_Tables_column', colRow('Structures', 'Etab'), { visibleCol: colRow('Etablissements', 'Acronyme') }],
      ['UpdateRecord', '_grist_Tables_column', colRow('Etablissements', 'Site'), { visibleCol: colRow('Sites', 'Nom') }]]);
    const structures = await api.fetchTable('Structures');
    await api.applyUserActions([['BulkUpdateRecord', 'Structures', structures.id, { Etab: structures.id.map(() => 1) }]]);
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: api }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
}

async function openHierarchy(frame, page) {
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await frame.locator('#toast').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
  await setup.locator('[data-fk="tab:hier"]').click();
  await setup.locator('.an-prev').first().waitFor({ state: 'attached', timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  return setup;
}
const leave = async (frame, setup, page) => {
  await setup.locator('[data-fk="set-cancel"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(400);
};

async function playGaps(run, people) {
  const { page, frame } = run;
  say('--- 1. une personne sans structure : l\'aperçu le dit ---');
  const setup = await openHierarchy(frame, page);
  const note = setup.locator('[data-fk="prev-gaps"]');
  check('l\'aperçu a sa phrase sous le titre « Aperçu »', (await note.count()) === 1);
  const lines = await note.locator('p').allInnerTexts();
  check('elle dit combien de personnes ne sont rangées nulle part', lines[0] === t('an.hier.gap.head', { n: 1, total: people }), lines);
  check('et quel lien est vide (« Structure »), avec le nombre de personnes', lines[1] === t('an.hier.gap.link', { path: 'Structure', n: 1 }), lines);
  check('elle est dans les 700 × 400', await inside(frame, note));
  await shot(frame, '1-un-lien-vide');
  const low = await contrastAudit(frame, '.mod.an-set');
  check('la phrase se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  await leave(frame, setup, page);
}

async function playAll(run, people, original) {
  const { page, frame, rest } = run;
  say('--- 2. plus personne n\'a de structure : l\'aperçu le dit pour tous ---');
  const done = await apply(run, [['BulkUpdateRecord', 'Personnes', original.ids, { Structure: original.ids.map(() => 0) }]]);
  check('les structures des personnes sont vidées (dans le document d\'essai)', done.status === 200, done.text);
  const setup = await openHierarchy(frame, page);
  const lines = await setup.locator('[data-fk="prev-gaps"] p').allInnerTexts();
  check('la phrase dit « toutes les personnes »', lines[0] === t('an.hier.gap.head', { n: people, total: people }), lines);
  check('le lien « Structure » est vide pour toutes', lines[1] === t('an.hier.gap.link', { path: 'Structure', n: people }), lines);
  const tree = await setup.locator('.an-prev-tree li').allInnerTexts();
  check('l\'arbre n\'a que le nom de l\'annuaire (c\'était le silence d\'avant)', tree.length === 1, tree);
  await shot(frame, '2-aucune-structure');
  await leave(frame, setup, page);
  await apply(run, [['BulkUpdateRecord', 'Personnes', original.ids, { Structure: original.structure }]]);
  const after = await openHierarchy(frame, page);
  const back = await after.locator('[data-fk="prev-gaps"] p').allInnerTexts();
  check('les structures rendues, la phrase revient à une personne', back[0] === t('an.hier.gap.head', { n: 1, total: people }), back);
  await leave(frame, after, page);
}

async function playSamples(run) {
  const { page, frame } = run;
  say('--- 3. les exemples jusqu\'à la quatrième table ---');
  const setup = await openHierarchy(frame, page);
  await setup.locator('[data-fk="lp:0"]').click();
  await frame.locator('.mod.pk').waitFor({ state: 'visible' });
  await page.waitForTimeout(800);
  await frame.locator('[data-fk="pick-alt-use:Structure"]').click();
  await page.waitForTimeout(400);
  await frame.locator('[data-fk="pick-alt-use:Etab"]').click();
  await page.waitForTimeout(400);
  check('le fil dit « Structure › Etab »', (await frame.locator('.wk-crumb').allInnerTexts()).join('|') === ['Personnes', 'Structure', 'Etab'].join('|'), await frame.locator('.wk-crumb').allInnerTexts());
  const site = frame.locator('[data-fk="pick-use:Site"]');
  await site.waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForFunction(() => document.querySelector('.mod.pk') || true);
  let sample = '';
  for (let i = 0; i < 30 && !sample; i++) { sample = await site.locator('.wk-sample').first().innerText().catch(() => ''); if (!sample) await page.waitForTimeout(300); }
  check('la colonne « Site » (quatrième table) montre son exemple, lu à la demande', sample === 'Campus Nord', sample);
  const acronym = await frame.locator('[data-fk="pick-use:Acronyme"] .wk-sample').first().innerText().catch(() => '');
  check('« Acronyme » (troisième table) montre le sien', acronym === 'UB', acronym);
  await shot(frame, '3-exemple-quatrieme-table');
  const low = await contrastAudit(frame, '.mod.pk');
  check('le choix de colonne se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await leave(frame, setup, page);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seed(run);
  await run.frame.locator('.ex-rail button', { has: run.frame.locator('use[href="#i-annuaire"]') }).click();
  await run.frame.locator('.mod.an').waitFor({ state: 'visible' });
  await run.frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  const people = await run.frame.locator('.an-person').count();
  const rows = await run.rest.rows('Personnes');
  const original = { ids: rows.map(row => row.id), structure: rows.map(row => row.Structure) };
  const before = await snap(run.rest);
  check('le jeu d\'essai : une personne seulement n\'a pas de structure', original.structure.filter(value => !value).length === 1 && rows.length === people, [original.structure, people]);
  await playGaps(run, rows.length);
  await playSamples(run);
  await playAll(run, rows.length, original);
  const after = await snap(run.rest);
  check('rien n\'a été écrit dans le document par les réglages (hors les structures vidées puis rendues par l\'essai)', after === before);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !/la lecture légère des fichiers est éteinte pour cette session/.test(problem));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  say('ÉCHEC de l\'essai :', String(error && error.message).slice(0, 400));
  for (const page of browser.contexts().flatMap(context => context.pages())) await page.screenshot({ path: join(SHOTS, `${TAG}-erreur.png`) }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
}
