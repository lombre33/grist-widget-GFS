// Le texte tapé ne se perd jamais à la sortie d'une fenêtre (règle absolue du porteur, 03/12 ; audit du 15/12, défaut n° 1 : Échap fermait « Nouvel annuaire » et « Modifier » une fiche sans rien demander),
// dans un VRAI Grist (grist-static), à 700 × 400, à la vraie souris et au vrai clavier, en français et en anglais, en clair et en sombre (LAB_LANG=fr|en, LAB_SCHEME=light|dark). La garde est celle de
// js/ui/leave-guard.js ; ici elle se joue sur les vraies fenêtres, sur un vrai document :
// 1. « Nouvel annuaire » : sans rien taper, Échap ferme sans question ; avec du texte, Échap pose « Abandonner la saisie ? », le clavier est sur « Continuer la saisie », Entrée garde la saisie (le texte est là,
//    le clavier est revenu dans le champ), Échap dans la question ne perd rien, « Annuler » pose la même question et « Abandonner » ferme sans rien écrire dans le document ;
// « Modifier » une fiche (GFS n'ouvre le formulaire qu'à un administrateur prouvé : `GET /webhooks`, que grist-static n'a pas) et « Nouveau groupe » (Gérer les partages, qui a besoin du partage de Grist)
// se mesurent, sur les vraies fenêtres, sous Firefox (test/saisie-echap-firefox.test.mjs).
//   REPO_DIR="$(realpath ../..)" node lab-server.mjs &   puis   REPO_DIR="$(realpath ../..)" node run-saisie-echap.mjs
import { startLab } from './lab-setup.mjs';
import { check } from './lab-common.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { closeModules } from './lab-gestes.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const lab = await startLab({ lang, colorScheme: scheme });
const { page } = lab;
const problems = [];
page.on('console', m => { if ((m.type() === 'warning' || m.type() === 'error') && /^GFS|Refused|CSP|Content Security/.test(m.text())) problems.push(m.text()); });
page.on('pageerror', error => problems.push(error.message));
await lab.fitPanel(undefined, 700, 400);
const frame = lab.frame;
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await closeModules(page, frame);
await seedAnnuaire(frame);
await page.waitForTimeout(500);
await lab.forgetActions();

const ask = frame.locator('.mod.ask');
const focusKey = () => frame.evaluate(() => (document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk || null : null));
const settle = () => page.waitForTimeout(250);
const gone = async locator => { await locator.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {}); return (await locator.count()) === 0; };

// Le parcours commun : on tape, Échap pose la question, le clavier est sur « Continuer la saisie », Entrée garde tout, Échap dans la question ne perd rien, le bouton de sortie pose la même question,
// « Abandonner » ferme la fenêtre. `field` : le champ où l'on tape (il a le clavier à l'ouverture) ; `exit` : le bouton de sortie.
async function leaveWithText(name, win, field, exit) {
  check(`${name} : le clavier est dans « ${field} » à l'ouverture`, (await focusKey()) === field, await focusKey());
  await page.keyboard.type('Essai');
  await settle();
  const typed = await frame.locator(`[data-fk="${field}"]`).inputValue();
  check(`${name} : le texte tapé est dans le champ`, typed.includes('Essai'), typed);
  await page.keyboard.press('Escape');
  await ask.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  check(`${name} : Échap sur du texte tapé pose la question, la fenêtre reste`, (await ask.count()) === 1 && (await win.count()) === 1 && (await ask.locator('h2').innerText()) === t('leave.title'));
  check(`${name} : le clavier est sur « ${t('leave.no')} » (un Entrée distrait ne perd rien)`, (await focusKey()) === 'ask-no' && (await frame.evaluate(() => document.activeElement.textContent.trim())) === t('leave.no'));
  await page.keyboard.press('Enter');
  check(`${name} : Entrée garde la saisie : la question part, le texte est là, le clavier est revenu dans le champ`,
    await gone(ask) && (await win.count()) === 1 && (await frame.locator(`[data-fk="${field}"]`).inputValue()) === typed && (await focusKey()) === field, await focusKey());
  await page.keyboard.press('Escape');
  await ask.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  await page.keyboard.press('Escape');
  check(`${name} : Échap dans la question ne perd rien`, await gone(ask) && (await win.count()) === 1 && (await frame.locator(`[data-fk="${field}"]`).inputValue()) === typed);
  await frame.locator(`[data-fk="${exit}"]`).click();
  await ask.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  check(`${name} : « Annuler » pose la même question`, (await ask.count()) === 1 && (await win.count()) === 1);
  await frame.locator('[data-fk="ask-yes"]').click();
  check(`${name} : « Abandonner » ferme la fenêtre`, await gone(win));
}

// 1. « Nouvel annuaire ».
const openSetup = async () => {
  await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await settle();
  await frame.locator('.an-state .btn.primary').click();
  await frame.locator('.mod.an-set').waitFor({ state: 'visible' });
  await settle();
};
const setup = frame.locator('.mod.an-set');
await openSetup();
await page.keyboard.press('Escape');
check('« Nouvel annuaire » sans rien taper : Échap ferme sans question', await gone(setup) && (await ask.count()) === 0);
await settle();
// l'annuaire reste ouvert dessous (vide) : le bouton « Nouvel annuaire » rouvre le réglage
await frame.locator('.mod.an .an-state .btn.primary').click();
await setup.waitFor({ state: 'visible' });
await settle();
await leaveWithText('« Nouvel annuaire »', setup, 'set-name', 'set-cancel');
await settle();
const tables = await frame.evaluate(() => grist.docApi.listTables());
check('abandonner n\'écrit rien : aucune table des annuaires', !tables.includes('GFS_Directories'), tables);
await page.keyboard.press('Escape').catch(() => {});
await settle();
await closeModules(page, frame);

const actions = await lab.actions();
check('abandonner n\'écrit rien dans le document', actions.length === 0, actions);
check('aucun avertissement ni erreur de GFS ou de politique de sécurité', problems.length === 0, problems);
await lab.browser.close();
