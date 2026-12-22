// « Regrouper les établissements » (module Annuaire, 22/12, demande du porteur : « les membres du PUI, les CR… à gauche dans le volet et dans l'organigramme »)
// DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris, en clair et en sombre, en français et en anglais.
// Le document : les structures et les personnes du jeu d'essai, la table des groupes de GFS (PUI : cinq personnes, CR : trois, dont une dans les deux). On mesure :
// 1. « Regrouper par » sur le niveau « Pôle » : le champ, la liste avec recherche des groupes, les pastilles, l'aperçu de l'arbre regroupé AVANT que la colonne existe
//    (rien n'est écrit) ;
// 2. « Enregistrer » ouvre la fenêtre d'accord ; « Annuler » n'écrit rien et laisse le réglage ouvert ; « Ajouter la colonne » pose `GFS_GroupBy` et la définition,
//    SANS toucher une règle, un groupe ni une personne ;
// 3. le volet : PUI, CR et « Sans groupe » au-dessus des pôles, les comptes (une personne dans deux groupes comptée une fois) ; l'organigramme dessine les cartes
//    des groupes ; la fiche d'une personne dit ses groupes ;
// 4. sans la colonne (retirée à la main), la hiérarchie s'affiche comme avant et la phrase « Comment l'activer ? » dit pourquoi (jamais une impasse) ;
// 5. éteint (plus aucun groupe choisi), tout redevient comme avant ; la lisibilité (4,5:1), rien dans la console.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-regroupement-ui.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { apply, rowsOf } from './lab-rest.mjs';
import { groupColumns, groupRecord, GROUPS_TABLE } from '../js/sharing/sharing-model.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-regroupement-${lang}-${scheme}`;

const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', manager: 'Responsable', relations: [], columns: ['email'], hierarchy: true,
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }],
  fields: [{ col: 'Contrat', filter: true }],
};
// PUI : cinq personnes ; CR : trois, dont Louis Girard (dans les deux, il doit compter une fois).
const PUI = ['emma.rolland@exemple.fr', 'nathan.roussel@exemple.fr', 'louis.girard@exemple.fr', 'manon.fabre@exemple.fr', 'camille.durand@exemple.fr'];
const CR = ['louis.girard@exemple.fr', 'chloe.fontaine@exemple.fr', 'maxime.colin@exemple.fr'];
const NONE = 'Sans groupe';

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};
const column = ({ id, type, isFormula, formula }) => ({ id, type, ...(isFormula ? { isFormula, formula } : {}) });
const snap = async (run, rest) => JSON.stringify([await rest.rows('Personnes'), await rest.rows('Structures'), await rest.rows(GROUPS_TABLE), await rest.tables(),
  await rest.columns('Structures'), (await rowsOf(run, '_grist_ACLRules')).length]);
const stored = async rest => JSON.parse((await rest.rows('GFS_Directories'))[0].Config);
const personnesColumns = async rest => (await rest.columns('Personnes')).map(each => each.colId ?? each.id ?? each);

// Ce que le document dit, lu à part de GFS : combien de personnes dans chaque groupe d'un pôle, et sans groupe.
async function expectation(run) {
  const people = await rowsOf(run, 'Personnes');
  const structures = await rowsOf(run, 'Structures');
  const inPole = people.filter(person => person.Structure && (structures.find(row => row.id === person.Structure) || {}).Pole);
  const mine = list => inPole.filter(person => list.includes(String(person.Email).toLowerCase())).length;
  const none = inPole.filter(person => ![...PUI, ...CR].includes(String(person.Email).toLowerCase())).length;
  return { total: people.length, pui: mine(PUI), cr: mine(CR), none, aside: people.length - inPole.length };
}

async function seed(run) {
  await seedAnnuaire(run.frame);
  // Sans les règles d'accès : les poser recharge le widget (Grist relit ses droits), et ce que chacun lit se mesure en REST (run-annuaire-regroupement.mjs).
  const made = await apply(run, [['AddTable', GROUPS_TABLE, groupColumns().map(column)]]);
  check('la table des groupes est posée', made.status === 200, made.text);
  const keys = ['Name', 'People', 'Source', 'SourceEmail', 'SourceGroup'];
  const records = [groupRecord({ name: 'PUI', people: PUI.join(', ') }), groupRecord({ name: 'CR', people: CR.join('\n') })];
  const filled = await apply(run, [['BulkAddRecord', GROUPS_TABLE, [null, null], Object.fromEntries(keys.map(key => [key, records.map(each => each[key])]))]]);
  check('deux groupes : PUI (5 personnes) et CR (3)', filled.status === 200, filled.text);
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

const treeNames = frame => frame.locator('.an-tree-list .an-tn-name').allInnerTexts();
const previewNames = setup => setup.locator('.an-prev-tree li').evaluateAll(items => items.map(item => item.firstChild && item.firstChild.textContent.trim()).filter(Boolean));
const pillOf = (frame, name) => frame.locator('.an-tn', { has: frame.locator('.an-tn-name', { hasText: new RegExp(`^${name}$`) }) }).locator('.an-pill').first();

async function openHierarchy(frame, page) {
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await frame.locator('#toast').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
  await setup.locator('[data-fk="tab:hier"]').click();
  await page.waitForTimeout(600);
  return setup;
}

async function pick(frame, page, name) {
  await frame.locator('[data-fk="pick-search"]').waitFor({ state: 'visible' });
  await page.waitForTimeout(250);
  await frame.locator(`[data-fk="pick-${name}"]`).click();
  await page.waitForTimeout(500);
}

async function playSetup(run, expected) {
  const { page, frame, rest } = run;
  say('--- 1. « Regrouper par » : le champ, la liste, les pastilles, l\'aperçu ---');
  const before = await snap(run, rest);
  const columnsBefore = await personnesColumns(rest);
  const setup = await openHierarchy(frame, page);
  const add = setup.locator('[data-fk="ga:0"]');
  await add.scrollIntoViewIfNeeded();
  check('« Regrouper par » est là sur le niveau « Pôle », dans les 700 × 400, et pas grisé', (await add.count()) === 1 && (await add.getAttribute('aria-disabled')) !== 'true' && await inside(frame, add),
    await setup.locator('.an-lv-gb').first().innerText());
  await shot(frame, '1-champ');
  await add.click();
  const searchBox = frame.locator('[data-fk="pick-search"]');
  await searchBox.waitFor({ state: 'visible' });
  const items = await frame.locator('.wk-list button[data-fk^="pick-"]').allInnerTexts();
  check('la liste avec recherche montre les groupes du document, avec leur nombre', items.length === 2 && items.some(text => text.includes('PUI')) && items.some(text => text.includes('CR')), items);
  await searchBox.fill('pu');
  await page.waitForTimeout(300);
  check('la recherche retient PUI', (await frame.locator('.wk-list button[data-fk="pick-PUI"]').count()) === 1 && (await frame.locator('.wk-list button[data-fk="pick-CR"]').count()) === 0);
  await shot(frame, '1-liste');
  await frame.locator('[data-fk="pick-PUI"]').click();
  await page.waitForTimeout(600);
  await add.click();
  await pick(frame, page, 'CR');
  const chips = await setup.locator('.an-gb-chip .an-gb-name').allInnerTexts();
  check('les deux pastilles : PUI puis CR, dans l\'ordre du choix', JSON.stringify(chips) === JSON.stringify(['PUI', 'CR']), chips);
  await page.waitForTimeout(1500);
  const names = await previewNames(setup);
  check('l\'aperçu montre PUI, CR et « Sans groupe » au-dessus des pôles (avant que la colonne existe)', ['PUI', 'CR', t('an.gb.none')].every(name => names.includes(name)), names);
  await shot(frame, '1-apercu');
  const low = await contrastAudit(frame, '.mod.an-set');
  check('le réglage se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  check('rien n\'est écrit tant qu\'on n\'a pas cliqué sur « Enregistrer »', before === await snap(run, rest) && JSON.stringify(await personnesColumns(rest)) === JSON.stringify(columnsBefore)
    && !(await stored(rest)).levels[0].groupBy);

  say('--- 2. « Enregistrer » : la fenêtre d\'accord ---');
  await setup.locator('[data-fk="set-save"]').click();
  const pose = frame.locator('.an-grp-pose');
  await pose.waitFor({ state: 'visible', timeout: 15000 });
  const text = await pose.innerText();
  check('la fenêtre dit la colonne ajoutée, sa table et ce qui ne change pas', text.includes('GFS_GroupBy') && text.includes('Personnes') && text.includes(t('an.gb.pose.nothing')), text.slice(0, 400));
  await shot(frame, '2-accord');
  check('la fenêtre tient dans les 700 × 400', await inside(frame, pose.locator('[data-fk="gb-pose-ok"]')) && await inside(frame, pose.locator('[data-fk="gb-pose-cancel"]')));
  const lowPose = await contrastAudit(frame, '.an-grp-pose');
  check('la fenêtre d\'accord se lit (4,5:1)', lowPose.failures.length === 0, lowPose.failures.slice(0, 4));
  await pose.locator('[data-fk="gb-code"]').click();
  check('la formule se montre à la demande', (await pose.innerText()).includes('GFS_Groups.lookupOne'));
  await pose.locator('[data-fk="gb-pose-cancel"]').click();
  await pose.waitFor({ state: 'detached', timeout: 5000 });
  await page.waitForTimeout(500);
  check('« Annuler » laisse le réglage ouvert et n\'écrit rien', (await setup.count()) === 1 && before === await snap(run, rest) && !(await stored(rest)).levels[0].groupBy);
  await setup.locator('[data-fk="set-save"]').click();
  await pose.waitFor({ state: 'visible', timeout: 15000 });
  await pose.locator('[data-fk="gb-pose-ok"]').click();
  await setup.waitFor({ state: 'detached', timeout: 20000 });
  await page.waitForTimeout(1500);
  const config = await stored(rest);
  check('la définition garde les groupes du niveau', JSON.stringify(config.levels[0].groupBy) === JSON.stringify(['PUI', 'CR']) && !config.levels[1].groupBy, config.levels);
  const columnsAfter = await personnesColumns(rest);
  check('la colonne d\'aide est la seule chose ajoutée', JSON.stringify(columnsAfter.filter(id => !columnsBefore.includes(id))) === JSON.stringify(['GFS_GroupBy']), columnsAfter);
  const rows = await rowsOf(run, 'Personnes');
  const withGroups = rows.filter(row => (row.GFS_GroupBy || []).includes('PUI') && (row.GFS_GroupBy || []).includes('CR'));
  check('elle porte les groupes de chaque personne : 5 dans PUI, 3 dans CR, Louis dans les deux', rows.filter(row => (row.GFS_GroupBy || []).includes('PUI')).length === 5
    && rows.filter(row => (row.GFS_GroupBy || []).includes('CR')).length === 3 && withGroups.length === 1, rows.map(row => row.GFS_GroupBy));
  const after = JSON.parse(await snap(run, rest));
  const earlier = JSON.parse(before);
  const same = at => JSON.stringify(after[at]) === JSON.stringify(earlier[at]);
  check('ni règle, ni groupe, ni structure, ni table ne bouge (le document n\'a que sa colonne de plus)', [1, 2, 3, 4, 5].every(same), [1, 2, 3, 4, 5].map(same));
  void expected;
}

async function playWindow(run, expected) {
  const { page, frame } = run;
  say('--- 3. le volet, l\'organigramme, la fiche ---');
  await frame.locator('.an-tn').first().waitFor({ timeout: 15000 });
  const names = await treeNames(frame);
  check('le volet montre PUI, CR et « Sans groupe » au-dessus des pôles', [0, 1, 2].every(i => names.includes([ 'PUI', 'CR', t('an.gb.none')][i])) && names.indexOf('PUI') < names.indexOf('CR')
    && names.indexOf('CR') < names.indexOf(t('an.gb.none')), names);
  await shot(frame, '3-volet');
  const count = async name => Number(await pillOf(frame, name).innerText());
  check('les comptes : PUI et CR comme dans le document, « Sans groupe » pour les autres', await count('PUI') === expected.pui && await count('CR') === expected.cr
    && await count(t('an.gb.none')) === expected.none, [await count('PUI'), await count('CR'), await count(t('an.gb.none')), expected]);
  const total = Number(await frame.locator('.an-tn .an-pill').first().innerText());
  check('le total de la racine compte chaque personne une fois (Louis, dans deux groupes, n\'est pas doublé)', total === expected.total, [total, expected.total]);
  await frame.locator('.an-tn', { has: frame.locator('.an-tn-name', { hasText: /^CR$/ }) }).locator('[data-act="tree-toggle"]').click();
  await page.waitForTimeout(400);
  const opened = await treeNames(frame);
  check('déplier CR montre, dessous, les pôles qui ont ses membres (et eux seuls)', opened.includes('Pôle Numérique') && opened.includes('Pôle Vie de campus')
    && opened.indexOf('Pôle Numérique') > opened.indexOf('CR'), opened);
  await frame.locator('[data-act="tree-pick"]:has(.an-tn-name:text-is("CR"))').click();
  await page.waitForTimeout(500);
  const listed = await frame.locator('.an-person').allInnerTexts();
  check('un clic sur CR liste ses trois membres', listed.length === expected.cr && listed.some(text => text.includes('Louis Girard')), listed.length);
  await shot(frame, '3-liste-groupe');
  await frame.locator('[data-fk="v:org"]').click();
  await frame.locator('.an-org-canvas .an-ocw').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(700);
  const titles = await frame.locator('.an-org-canvas .an-oc-title').allInnerTexts();
  check('l\'organigramme dessine les cartes PUI, CR et « Sans groupe »', ['PUI', 'CR', t('an.gb.none')].every(name => titles.includes(name)), titles);
  await shot(frame, '3-organigramme');
  const low = await contrastAudit(frame, '.mod.an');
  check('la fenêtre se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  await frame.locator('[data-fk="v:list"]').click();
  await page.waitForTimeout(300);
  await frame.locator('[data-act="tree-pick"]').first().click();
  await page.waitForTimeout(400);
  await frame.locator('.an-person', { hasText: 'Louis Girard' }).first().click();
  await page.waitForTimeout(500);
  const fiche = await frame.locator('.an-fiche-card').innerText().catch(() => '');
  check('la fiche de Louis Girard dit ses deux groupes', fiche.includes('PUI') && fiche.includes('CR'), fiche.slice(0, 300));
  await shot(frame, '3-fiche');
}

async function playWithout(run) {
  const { page, frame, rest } = run;
  say('--- 4. sans la colonne : la hiérarchie comme avant, et la phrase qui dit pourquoi ---');
  const gone = await apply(run, [['RemoveColumn', 'Personnes', 'GFS_GroupBy']]);
  check('la colonne est retirée à la main', gone.status === 200 && !(await personnesColumns(rest)).includes('GFS_GroupBy'), gone.text);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await openAnnuaire(frame, page);
  const names = await treeNames(frame);
  check('la hiérarchie est celle d\'avant : pas de PUI, pas de CR', !names.includes('PUI') && !names.includes('CR') && names.includes('Pôle Numérique'), names);
  const note = frame.locator('.an-gb-note');
  check('la phrase dit que le regroupement n\'est pas là et nomme ses groupes', (await note.count()) === 1 && (await note.innerText()).includes('PUI') && await inside(frame, note), await note.allInnerTexts());
  await shot(frame, '4-phrase');
  const low = await contrastAudit(frame, '.an-gb-note');
  check('la phrase se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  await note.locator('[data-fk="gb-how"]').click();
  await page.waitForTimeout(500);
  const dialog = await frame.locator('.mod, [role="dialog"], [role="alertdialog"]').last().innerText();
  check('« Comment l\'activer ? » répond (jamais une impasse)', dialog.includes(t('an.gb.howText').slice(0, 30)), dialog.slice(0, 300));
  await shot(frame, '4-comment');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
}

async function playOff(run) {
  const { page, frame, rest } = run;
  say('--- 5. plus aucun groupe choisi : comme avant ---');
  if (!(await frame.locator('[data-fk="configure"]').count())) await openAnnuaire(frame, page);
  const setup = await openHierarchy(frame, page);
  const chip = setup.locator('[data-fk="gx:0:1"]');
  await chip.click();
  await page.waitForTimeout(300);
  await setup.locator('[data-fk="gx:0:0"]').click();
  await page.waitForTimeout(800);
  check('sans pastille, le niveau garde son bouton « Regrouper par »', (await setup.locator('.an-gb-chip').count()) === 0 && (await setup.locator('[data-fk="ga:0"]').count()) === 1);
  const names = await previewNames(setup);
  check('l\'aperçu n\'a plus de groupes', !names.includes('PUI') && !names.includes('CR'), names);
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  const config = await stored(rest);
  check('la clé disparaît de la définition', config.levels.every(level => level.groupBy === undefined), config.levels);
  check('aucune colonne n\'est reposée (rien à faire)', !(await personnesColumns(rest)).includes('GFS_GroupBy'));
  const tree = await treeNames(frame);
  check('le volet est comme avant', !tree.includes('PUI') && !tree.includes('CR') && !tree.includes(t('an.gb.none')), tree);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seed(run);
  const expected = await expectation(run);
  say('      attendu d\'après le document :', JSON.stringify(expected));
  await openAnnuaire(run.frame, run.page);
  const first = await treeNames(run.frame);
  check('au départ, l\'arbre est la hiérarchie seule', !first.includes('PUI') && first.includes('Pôle Numérique'), first);
  await playSetup(run, expected);
  await playWindow(run, expected);
  await playWithout(run);
  await playOff(run);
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
