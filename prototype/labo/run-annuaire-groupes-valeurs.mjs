// Les groupes de valeurs d'un filtre de l'annuaire (module Annuaire ; retour du porteur, 14/12 : « des menus déroulants à n niveaux : une première catégorie qui prend tout
// ce qui est en dessous, un clic pour ouvrir le volet, et en dessous les autres sélectionnables à l'unité »), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle,
// `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier, en clair et en sombre, en français et en anglais. On mesure :
// 1. « Modifier le champ » d'un « Choix multiple » : le bouton « Groupes des valeurs » ouvre la fenêtre des groupes ; les valeurs que les cellules portent y sont (la colonne n'en
//    déclare aucune), grisées avec leur raison tant qu'aucun groupe n'existe ;
// 2. deux groupes, un sous-groupe, des valeurs rangées par la liste avec recherche ; « Enregistrer » (trois fois) n'écrit que la ligne de l'annuaire, la définition dit les groupes ;
// 3. le menu du filtre en barre : les groupes d'abord (repliés), les valeurs sans groupe dessous ; cocher un groupe coche toutes ses valeurs (la liste suit), le nombre de personnes
//    est celui des personnes distinctes ; la flèche ouvre le groupe, une valeur décochée seule rend la case « mixed » ; au clavier, Espace coche le groupe ;
// 4. en panneau, les mêmes groupes ; la lisibilité (4,5:1).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-groupes-valeurs.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-groupes-${lang}-${scheme}`;

const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', manager: 'Responsable', relations: [], columns: ['email'], filterMode: 'bar', look: { style: 'vitrine' },
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true, card: true }, { col: 'Competences', filter: true, card: true }],
};
// Les groupes réglés à l'écran, et ce que chaque groupe contient dans le document d'essai (jeu-annuaire.mjs) : Gestion = Budget, Marchés publics + (Ressources humaines : Recrutement).
const GESTION = ['Budget', 'Marchés publics', 'Recrutement'];

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};

async function seed(run) {
  await seedAnnuaire(run.frame);
  await run.frame.evaluate(async config => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
}

async function openAnnuaire(frame, page) {
  await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(500);
}

const countOf = async frame => Number((await frame.locator('.an-crumb .an-count').innerText()).match(/\d+/)[0]);

// Ce que le serveur retient : la ligne de l'annuaire et les personnes (pour dire que « Enregistrer » ne réécrit que la définition).
const snap = async rest => ({ annuaires: await rest.rows('GFS_Directories'), people: await rest.rows('Personnes'), tables: await rest.tables() });

// 1 et 2. Régler les groupes depuis « Modifier le champ ».
async function playSetup(run) {
  const { page, frame, rest } = run;
  say('--- 1. la fenêtre des groupes, depuis « Modifier le champ » ---');
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await setup.locator('[data-fk="tab:fields"]').click();
  await page.waitForTimeout(300);
  const before = await snap(rest);
  await setup.locator('[data-fk="fe:1"]').click();
  const field = frame.locator('.mod.an-fw');
  await field.waitFor({ state: 'visible' });
  await page.waitForTimeout(800);
  const open = field.locator('[data-fk="fw-groups"]');
  check('« Groupes des valeurs » est dans « Modifier le champ », ouvert pour un Choix multiple', (await open.count()) === 1 && (await open.getAttribute('aria-disabled')) === null
    && (await open.innerText()).includes(t('an.fld.win.groupsNone').split(' — ')[0]), await open.innerText());
  await open.click();
  const win = frame.locator('.mod.an-vg');
  await win.waitFor({ state: 'visible' });
  check('la fenêtre des groupes tient dans la page de 700 × 400', await inside(frame, win), await win.boundingBox());
  const values = await win.locator('.an-vg-vt').allInnerTexts();
  check('les huit valeurs que les cellules portent y sont (la colonne n’en déclare aucune)', values.length === 8 && ['Budget', 'Marchés publics', 'Recrutement', 'Pilotage'].every(value => values.includes(value)), values);
  const pick = win.locator('[data-act="vg-pick"]').first();
  check('sans groupe, le choix du groupe d’une valeur est grisé, avec sa raison', (await pick.getAttribute('aria-disabled')) === 'true' && (await pick.getAttribute('title')) === t('an.vg.needGroup'));
  await shot(frame, '1-groupes-vides');
  say('--- 2. deux groupes, un sous-groupe, des valeurs rangées ---');
  await win.locator('[data-fk="vg-add"]').click();
  await page.keyboard.type('Gestion');
  await win.locator('[data-fk="vg-add"]').click();
  await page.keyboard.type('Numérique');
  await win.locator('[data-act="vg-child"]').first().click();
  await page.keyboard.type('Ressources humaines');
  const rows = await win.locator('.an-vg-name').evaluateAll(list => list.map(node => [node.value, node.closest('.an-vg-row').dataset.depth]));
  check('trois groupes : Gestion (niveau 1), Ressources humaines (niveau 2, dessous), Numérique (niveau 1)', JSON.stringify(rows) === JSON.stringify([['Gestion', '1'], ['Ressources humaines', '2'], ['Numérique', '1']]), rows);
  const assign = async (value, group) => {
    await win.locator(`[data-act="vg-pick"][data-value="${value}"]`).click();
    const pickWin = frame.locator('.mod.pk');
    await pickWin.waitFor({ state: 'visible' });
    await pickWin.locator('.wk-item', { hasText: group }).first().click();
    await pickWin.waitFor({ state: 'detached' });
  };
  for (const [value, group] of [['Budget', 'Gestion'], ['Marchés publics', 'Gestion'], ['Recrutement', 'Gestion › Ressources humaines'], ['Données', 'Numérique'], ['Développement', 'Numérique']]) await assign(value, group);
  const shown = await win.locator('[data-act="vg-pick"][data-value="Recrutement"]').innerText();
  check('une valeur dit son groupe en entier (« Gestion › Ressources humaines »)', shown.includes('Gestion › Ressources humaines'), shown);
  await shot(frame, '2-groupes-reglés');
  const low = await contrastAudit(frame, '.mod.an-vg');
  check('la fenêtre des groupes se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 3));
  await win.locator('[data-fk="vg-ok"]').click();
  await win.waitFor({ state: 'detached' });
  check('le bouton du champ compte les groupes', (await open.innerText()).includes('3'), await open.innerText());
  await field.locator('[data-fk="fw-ok"]').click();
  await field.waitFor({ state: 'detached', timeout: 15000 });
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  const after = await snap(rest);
  const config = JSON.parse(after.annuaires[0].Config);
  const groups = config.fields[1].groups;
  check('« Enregistrer » ne réécrit que la ligne de l’annuaire : ni personne, ni table, ni colonne', JSON.stringify(after.people) === JSON.stringify(before.people)
    && JSON.stringify(after.tables) === JSON.stringify(before.tables) && JSON.stringify(after.annuaires) !== JSON.stringify(before.annuaires));
  check('la définition dit les groupes : Gestion (Budget, Marchés publics) avec Ressources humaines (Recrutement), Numérique (Données, Développement)', JSON.stringify(groups) === JSON.stringify([
    { name: 'Gestion', values: ['Budget', 'Marchés publics'], groups: [{ name: 'Ressources humaines', values: ['Recrutement'], groups: [] }] },
    { name: 'Numérique', values: ['Données', 'Développement'], groups: [] }]) && !('groups' in config.fields[0]), groups);
}

// 3. Le menu d'un filtre en barre.
async function playMenu(run) {
  const { page, frame } = run;
  say('--- 3. le menu du filtre en barre : groupes, case, flèche, clavier ---');
  const total = await countOf(frame);
  await frame.locator('[data-fk="fb:Competences"]').click();
  const panel = frame.locator('.an-fpanel');
  await panel.waitFor({ state: 'visible' });
  const groups = panel.locator('.an-gv');
  const names = await groups.locator('.an-fv-t').allInnerTexts();
  check('le menu montre les deux groupes (repliés) puis les trois valeurs qu’aucun groupe ne range', JSON.stringify(names) === JSON.stringify(['Gestion', 'Numérique'])
    && (await groups.locator('.an-gv-x[aria-expanded="false"]').count()) === 2 && (await panel.locator('.an-fv:not(.an-gv-b)').count()) === 3, names);
  const loose = await panel.locator('.an-fv:not(.an-gv-b) .an-fv-t').allInnerTexts();
  check('les valeurs sans groupe : Pilotage, Équipements, Accueil, Recrutement n’y est pas', ['Pilotage', 'Équipements', 'Accueil'].every(value => loose.includes(value)) && !loose.includes('Recrutement'), loose);
  const gestion = panel.locator('.an-gv-b').first();
  check('le nombre d’un groupe est celui des personnes distinctes (7 pour Gestion)', (await gestion.locator('.an-fv-n').innerText()) === '7', await gestion.locator('.an-fv-n').innerText());
  await shot(frame, '3-menu-groupes');
  await gestion.click();
  await page.waitForTimeout(400);
  check('cocher le groupe coche tout ce qui est dessous : la liste passe à 7 personnes, la case est cochée, le groupe s’ouvre', (await countOf(frame)) === 7
    && (await panel.locator('.an-gv-b').first().getAttribute('aria-checked')) === 'true' && (await panel.locator('.an-gv-x').first().getAttribute('aria-expanded')) === 'true', await countOf(frame));
  const inner = await panel.locator('.an-fv[data-depth]:not(.an-gv-b)').evaluateAll(list => list.filter(node => node.getAttribute('aria-checked') === 'true').map(node => node.dataset.value));
  check('ses trois valeurs sont cochées (dont celle du sous-groupe)', GESTION.every(value => inner.includes(value)), inner);
  await shot(frame, '3-groupe-coche');
  await panel.locator('.an-fv[data-value="Budget"]').click();
  await page.waitForTimeout(300);
  check('décocher une valeur seule rend la case du groupe « mixed » ; la liste suit (Recrutement et Marchés publics restent)', (await panel.locator('.an-gv-b').first().getAttribute('aria-checked')) === 'mixed'
    && (await countOf(frame)) > 0 && (await countOf(frame)) < 7, await countOf(frame));
  await panel.locator('.an-gv-x').first().click();
  check('la flèche replie le groupe : ses valeurs disparaissent, la case reste « mixed »', (await panel.locator('.an-fv[data-depth]:not(.an-gv-b)').count()) === 0
    && (await panel.locator('.an-gv-b').first().getAttribute('aria-checked')) === 'mixed');
  await panel.locator('.an-gv-b').first().click();
  await page.waitForTimeout(300);
  check('un clic sur la case « mixed » complète le groupe : tout est coché', (await panel.locator('.an-gv-b').first().getAttribute('aria-checked')) === 'true' && (await countOf(frame)) === 7);
  await panel.locator('.an-gv-b').first().click();
  await page.waitForTimeout(300);
  check('recliquer décoche tout : la liste retrouve toutes les personnes', (await panel.locator('.an-gv-b').first().getAttribute('aria-checked')) === 'false' && (await countOf(frame)) === total, await countOf(frame));
  await panel.locator('.an-gv-b').nth(1).focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  check('au clavier, Espace sur la case du groupe « Numérique » le coche (la liste suit) et le clavier y reste', (await panel.locator('.an-gv-b').nth(1).getAttribute('aria-checked')) === 'true'
    && (await countOf(frame)) > 0 && (await countOf(frame)) < total && (await frame.evaluate(() => document.activeElement.classList.contains('an-gv-b'))), await countOf(frame));
  const low = await contrastAudit(frame, '.an-fpanel');
  check('le menu à groupes se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  check('le menu tient dans la page de 700 × 400', await inside(frame, panel), await panel.boundingBox());
  await shot(frame, '3-menu-clavier');
  await page.keyboard.press('Escape');
  await frame.locator('[data-fk="filters-reset"], [data-fk="fp-reset"]').first().click();
  await page.waitForTimeout(300);
  check('« Réinitialiser » rend toutes les personnes', (await countOf(frame)) === total);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seed(run);
  await openAnnuaire(run.frame, run.page);
  await playSetup(run);
  await playMenu(run);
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
