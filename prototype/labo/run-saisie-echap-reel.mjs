// Le texte tapé ne se perd jamais à la sortie d'une fenêtre (règle absolue du porteur, 03/12 ; audit du 15/12, défaut n° 1), pour les deux fenêtres que grist-static ne peut pas ouvrir :
// « Modifier » une fiche de l'annuaire (GFS ne l'ouvre qu'à un administrateur prouvé : `GET /webhooks`) et « Nouveau groupe » de « Gérer les partages » (qui a besoin du partage de Grist),
// dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier (Échap, puis Entrée), en français et en anglais, en clair et en sombre.
// 1. « Modifier » : une fiche ouverte sans rien changer se quitte par Échap sans question ; avec du texte tapé, Échap pose « Abandonner la saisie ? », le clavier est sur « Continuer la saisie »,
//    Entrée garde la saisie, « Annuler » pose la même question et « Abandonner » ferme sans rien écrire (ni personne, ni table, ni colonne) ;
// 3. « Nouveau > Répertoire… » : rien de tapé, Échap ferme sans question ; un nom tapé (ou un autre modèle choisi) pose la question à Échap et à « Annuler » ; rien n'est écrit.
// 2. « Nouveau groupe » : un formulaire vide se quitte sans question ; un nom tapé (ou une adresse pas encore validée) pose la question à Échap, à « Annuler » (le formulaire seul se ferme, la fenêtre
//    reste), à « Terminé » et au changement d'onglet ; rien n'est écrit dans `GFS_Groups`.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-saisie-echap-reel.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark ; PART=modifier|groupe|repertoire)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, openRowMenu } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { seedFiles } from './seed.mjs';
import { gfsFrame, fits } from './lab-droits.mjs';
import { saisieHelpers } from './lab-saisie.mjs';
import { openLine } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const part = process.env.PART || 'tout';
const { t } = createI18n(lang);
const TAG = `saisie-echap-reel-${lang}-${scheme}`;
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', manager: 'Responsable', relations: [], columns: ['email'], filterMode: 'bar', look: { style: 'vitrine' },
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', card: true }, { col: 'Teletravail' }],
};
const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !/la lecture légère des fichiers est éteinte pour cette session/.test(problem));

// ---- 1. « Modifier » une fiche ----
const snap = async rest => JSON.stringify([await rest.rows('Personnes'), await rest.tables(), await rest.columns('Personnes')]);

async function openEdit(frame, page, who) {
  const side = frame.locator('.an-side');
  if (await side.isVisible().catch(() => false)) { await frame.locator('.an-side [data-fk="side-x"]').click(); await page.waitForTimeout(200); }
  await frame.locator('.an-search input').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type(who);
  await page.waitForTimeout(400);
  await frame.locator('.an-person, .an-vcard', { hasText: who }).first().click();
  await page.waitForTimeout(400);
  await frame.locator('.an-side [data-fk="edit"]').click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
}

async function playModifier(context) {
  say('--- 1. « Modifier » une fiche (vrai Grist, administrateur prouvé) ---');
  const run = await openGfs(context, { lang });
  const { page, frame, rest } = run;
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seedAnnuaire(frame);
  await frame.evaluate(async config => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
  await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(500);
  const { ask, settle, gone, asked, valueOf, keepOnEscape, focusKey } = saisieHelpers(page, frame, t);
  const win = frame.locator('.mod.an-edit');
  const before = await snap(rest);

  await openEdit(frame, page, 'Camille Durand');
  check('« Modifier » est ouvert : le formulaire, le bouton « Annuler »', (await win.count()) === 1 && await frame.locator('[data-fk="ed-cancel"]').isVisible());
  await page.keyboard.press('Escape');
  check('rien de tapé : Échap ferme sans question', await gone(win) && (await ask.count()) === 0);
  await settle();

  await openEdit(frame, page, 'Camille Durand');
  await frame.locator('[data-fk="ef:name"]').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Essai');
  await settle();
  check('le texte tapé est dans le champ', (await valueOf('ef:name')).endsWith(' Essai'), await valueOf('ef:name'));
  check('la fenêtre tient dans la page', await fits(frame, '.mod.an-edit'));
  await keepOnEscape('« Modifier »', win, 'ef:name');
  await shot(frame, 'modifier');
  await frame.locator('[data-fk="ed-cancel"]').click();
  await asked();
  check('« Annuler » pose la même question', (await ask.count()) === 1 && (await win.count()) === 1);
  await frame.locator('[data-fk="ask-no"]').click();
  // le clavier revient là où il était : sur le bouton « Annuler » qu'on venait de cliquer (pas perdu hors de la fenêtre)
  check('« Continuer la saisie » (à la souris) garde le texte et le clavier reste dans la fenêtre', await gone(ask) && (await valueOf('ef:name')).endsWith(' Essai')
    && await frame.evaluate(() => Boolean(document.activeElement.closest('.mod.an-edit'))), await focusKey());
  await page.keyboard.press('Escape');
  await asked();
  await frame.locator('[data-fk="ask-yes"]').click();
  check('« Abandonner » ferme la fenêtre', await gone(win));
  await page.waitForTimeout(800);
  check('rien n\'est écrit dans Grist : ni personne, ni table, ni colonne', (await snap(rest)) === before);
  const bad = unexpected(run);
  check('aucune erreur ni avertissement de GFS dans la console', bad.length === 0, bad);
  await page.close();
}

// ---- 2. « Nouveau groupe » (Gérer les partages) ----
async function waitReload(page, old) {
  for (let i = 0; i < 240 && !old.isDetached(); i++) await page.waitForTimeout(250);
  return gfsFrame(page, { keep: true });
}
// « Gérer les partages… » se rouvre depuis « Partager… » du menu du fichier (fermer la fenêtre ferme aussi « Partager »).
async function openManage(frame, t) {
  if (!(await frame.locator('.mod.sh').count())) {
    await openRowMenu(frame, 'Contrat de prestation');
    await frame.getByRole('menuitem', { name: new RegExp(`^${t('share.menu')}`) }).click();
    await frame.locator('.mod.sh .rt-content').waitFor();
  }
  await frame.locator('[data-fk="share-manage"]').click();
  await frame.locator('.mod.mg .rt-content').waitFor();
}

async function playGroupe(context) {
  say('--- 2. « Nouveau groupe » (vrai Grist, partage activé) ---');
  const run = await openGfs(context, { lang });
  const { page, rest } = run;
  let { frame } = run;
  await seedFiles(frame);
  await page.reload();
  frame = await gfsFrame(page);
  await frame.locator('.ls-row').first().waitFor();
  await openManage(frame, t);
  await frame.locator('[data-fk="manage-activate"]').click();
  await frame.locator('.mod.ask').waitFor();
  await Promise.all([waitReload(page, frame).then(next => { frame = next; }), frame.locator('[data-fk="ask-yes"]').click()]);
  await frame.locator('.mod.mg .rt-content').waitFor({ timeout: 40000 });
  check('le partage est activé : « Gérer les partages » se rouvre sur l\'onglet Groupes', await frame.locator('[data-fk="manage-group-new"]').isVisible());

  const { ask, settle, gone, asked, valueOf, keepOnEscape, focusKey } = saisieHelpers(page, frame, t);
  const win = frame.locator('.mod.mg');
  const form = frame.locator('[data-fk="manage-group-name"]');
  const openForm = async () => {
    await frame.locator('[data-fk="manage-tab-groups"]').click();
    await frame.locator('[data-fk="manage-group-new"]').click();
    await form.waitFor({ state: 'visible' });
    await settle();
  };
  const groups = async () => (await rest.rows('GFS_Groups')).length;
  check('aucun groupe au départ', (await groups()) === 0);

  await openForm();
  check('la fenêtre et son formulaire tiennent dans la page', await fits(frame, '.mod.mg'));
  await page.keyboard.press('Escape');
  check('formulaire vide : Échap ferme sans question', await gone(win) && (await ask.count()) === 0);
  await openManage(frame, t);

  await openForm();
  await form.click();
  await page.keyboard.type('Achats');
  await settle();
  await keepOnEscape('« Nouveau groupe »', win, 'manage-group-name');
  await shot(frame, 'groupe');
  await frame.locator('[data-fk="manage-group-cancel"]').click();
  await asked();
  check('« Annuler » pose la même question', (await ask.count()) === 1 && (await win.count()) === 1);
  await frame.locator('[data-fk="ask-yes"]').click();
  check('« Abandonner » ferme le formulaire seul : la fenêtre reste, sur la liste des groupes', await gone(form) && (await win.count()) === 1 && (await frame.locator('[data-fk="manage-group-new"]').isVisible()));

  await frame.locator('[data-fk="manage-group-new"]').click();
  await form.waitFor({ state: 'visible' });
  await form.click();
  await page.keyboard.type('Achats');
  await frame.locator('[data-fk="manage-tab-cats"]').click();
  await asked();
  check('changer d\'onglet pose la question, le formulaire reste', (await ask.count()) === 1 && (await form.count()) === 1 && (await ask.locator('h2').innerText()) === t('leave.title'));
  await page.keyboard.press('Enter');
  // le clavier revient sur l'onglet qu'on venait de choisir (là où il était), dans la fenêtre
  check('Entrée (« Continuer la saisie ») garde le formulaire et le nom, le clavier reste dans la fenêtre', await gone(ask) && (await valueOf('manage-group-name')) === 'Achats'
    && await frame.evaluate(() => Boolean(document.activeElement.closest('.mod.mg'))), await focusKey());
  await frame.locator('[data-fk="manage-tab-cats"]').click();
  await asked();
  await frame.locator('[data-fk="ask-yes"]').click();
  check('« Abandonner » change d\'onglet', await gone(ask) && (await frame.locator('.mod.mg [role="tab"][aria-selected="true"]').innerText()).trim() === t('manage.tab.cats'));

  await openForm();
  await frame.locator('[data-fk="manage-group-people"]').click();
  await page.keyboard.type('dupont@example.com');
  await settle();
  await page.keyboard.press('Escape');
  await asked();
  check('une adresse tapée et pas encore validée compte aussi : Échap pose la question', (await ask.count()) === 1 && (await win.count()) === 1);
  await page.keyboard.press('Enter');
  check('Entrée garde l\'adresse tapée', await gone(ask) && (await frame.locator('[data-fk="manage-group-people"]').inputValue()) === 'dupont@example.com');
  await form.click();
  await page.keyboard.type('Achats');
  await frame.locator('[data-fk="manage-close"]').click();
  await asked();
  check('« Terminé » pose la question, la fenêtre reste', (await ask.count()) === 1 && (await win.count()) === 1);
  await frame.locator('[data-fk="ask-yes"]').click();
  check('« Abandonner » ferme « Gérer les partages »', await gone(win));
  await settle();
  check('rien n\'est écrit : aucun groupe', (await groups()) === 0);
  const bad = unexpected(run);
  check('aucune erreur ni avertissement de GFS dans la console', bad.length === 0, bad);
  await page.close();
}

// ---- 3. « Nouveau > Répertoire… » ----
async function playRepertoire(context) {
  say('--- 3. « Nouveau > Répertoire… » (vrai Grist) ---');
  const run = await openGfs(context, { lang });
  const { page, frame, rest } = run;
  const { ask, settle, gone, asked, keepOnEscape, valueOf } = saisieHelpers(page, frame, t);
  const win = frame.locator('.mod.rp-wiz');
  const open = async () => {
    await frame.locator('header .btn.primary').click();
    await openLine(frame, 'annuaire');
    await frame.getByRole('menuitem', { name: new RegExp(`^${t('rp.menu')}`) }).first().click();
    await win.waitFor({ state: 'visible' });
    await settle();
  };
  const before = JSON.stringify(await rest.tables());
  await open();
  check('la fenêtre tient dans la page', await fits(frame, '.mod.rp-wiz'));
  await page.keyboard.press('Escape');
  check('rien de tapé : Échap ferme sans question', await gone(win) && (await ask.count()) === 0);
  await settle();

  await open();
  await frame.locator('[data-fk="wz-name"]').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Essai');
  await settle();
  check('le nom est tapé', (await valueOf('wz-name')) === 'Essai', await valueOf('wz-name'));
  await keepOnEscape('« Répertoire »', win, 'wz-name');
  await shot(frame, 'repertoire');
  await win.locator('[data-fk="wz-cancel"]').click();
  await asked();
  check('« Annuler » pose la même question', (await ask.count()) === 1 && (await win.count()) === 1);
  await frame.locator('[data-fk="ask-yes"]').click();
  check('« Abandonner » ferme la fenêtre', await gone(win));
  await settle();

  await open();
  await win.locator('[data-fk="wz-model"]').click();
  await frame.locator('[data-fk="pick-actions"]').click();
  await frame.locator('.mod.pk').waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  await asked();
  check('un autre modèle choisi compte aussi : Échap pose la question', (await ask.count()) === 1 && (await win.count()) === 1);
  await page.keyboard.press('Enter');
  check('Entrée (« Continuer la saisie ») garde la fenêtre', await gone(ask) && (await win.count()) === 1);
  await win.locator('[data-fk="wz-cancel"]').click();
  await asked();
  await frame.locator('[data-fk="ask-yes"]').click();
  check('« Abandonner » ferme la fenêtre', await gone(win));
  await settle();
  check('rien n\'est écrit : aucune table de plus', JSON.stringify(await rest.tables()) === before, await rest.tables());
  const bad = unexpected(run);
  check('aucune erreur ni avertissement de GFS dans la console', bad.length === 0, bad);
  await page.close();
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  if (part === 'tout' || part === 'modifier') await playModifier(context);
  if (part === 'tout' || part === 'groupe') await playGroupe(context);
  if (part === 'tout' || part === 'repertoire') await playRepertoire(context);
} catch (error) {
  say('ÉCHEC de l\'essai :', String(error && error.message).slice(0, 400));
  for (const page of browser.contexts().flatMap(context => context.pages())) await page.screenshot({ path: join(SHOTS, `${TAG}-erreur.png`) }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
}
