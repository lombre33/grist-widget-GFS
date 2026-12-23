// Créer un annuaire, un guide ou un répertoire par UN SEUL parcours (23/12, changement 11 de l'audit de l'interface ; js/annuaire/create-window.js, contrats 6.4 point 61), dans un VRAI serveur Grist, à
// 700 × 400, à la vraie souris et au vrai clavier. Le répertoire a son essai (run-repertoire-creer.mjs), le guide aussi (run-guide-assistant.mjs). Ici :
// 1. les trois fenêtres ont la même forme : le nom d'abord (le clavier dessus), un choix, les tables en puces, « Réglage avancé… » à gauche, « Annuler » puis « Créer… » à droite, sans défiler ;
// 2. « Nouvel annuaire » : la table des personnes proposée d'avance et ses colonnes reconnues ; une table dont GFS ne reconnaît pas la colonne du nom la demande (« Créer » grisé, avec la raison) ;
//    « Réglage avancé… » emporte ce qui est choisi, et ne se ferme pas sans demander quand quelque chose a été tapé ;
// 3. « Créer l'annuaire » au clavier (Entrée) : aucune deuxième question, la définition lit les bonnes colonnes, la table de la personne ne change pas ;
// 4. « Une table neuve » : la table des personnes naît avec ses colonnes et sert au deuxième annuaire ; un nom déjà pris est dit et grise « Créer ».
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-creer-court.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { apply, rowsOf } from './lab-rest.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { SHORT, fillShort, openAdvanced, openLine } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `creer-court-${lang}-${scheme}`;
const NAME = lang === 'en' ? 'People of the house' : 'Annuaire de la maison';

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const at = (frame, key) => frame.locator(`${SHORT} [data-fk="${key}"]`);
const off = async (frame, key) => (await at(frame, key).getAttribute('aria-disabled')) === 'true';
const text = frame => frame.locator(SHORT).innerText();
const choose = async (frame, opener, value) => {
  await at(frame, opener).click();
  await frame.locator(`.mod.pk [data-fk="pick-${value}"]`).click();
  await frame.locator('.mod.pk').waitFor({ state: 'detached' });
};

// Ce que la fenêtre montre : le premier champ, les boutons du pied de gauche à droite, le bleu, ce qui dépasse.
const shape = frame => frame.locator(SHORT).evaluate(node => {
  const box = node.getBoundingClientRect();
  const body = node.querySelector('.mod-body');
  const foot = [...node.querySelectorAll(':scope > .mod-foot button')];
  return { focus: document.activeElement?.dataset.fk, w: Math.round(box.width), inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight, scroll: body.scrollHeight - body.clientHeight,
    foot: foot.map(one => one.dataset.fk), left: Math.round(foot[0].getBoundingClientRect().left - box.left), right: Math.round(box.right - foot.at(-1).getBoundingClientRect().right),
    blue: [...node.querySelectorAll('.btn.primary')].map(one => one.dataset.fk), tables: [...node.querySelectorAll('.ask-tables li')].map(one => one.innerText.replace(/\s+/g, ' ').trim()) };
});

async function openFrom(run, entry) {
  const { frame } = run;
  await frame.locator('.ex-nav-row .btn.primary').click();
  await openLine(frame, 'annuaire');
  await frame.getByRole('menuitem', { name: new RegExp(`^${t(entry)}`) }).first().click();
}

async function openAnnuaire(run) {
  const { frame } = run;
  await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-state .btn.primary').click();
  await frame.locator(SHORT).waitFor({ state: 'visible' });
  await run.page.waitForTimeout(250);
}

const sameShape = (seen, tables) => seen.focus === 'wz-name' && seen.inside && seen.scroll <= 1 && seen.foot.join() === 'wz-advanced,wz-cancel,wz-create' && seen.left < 24 && seen.right < 24
  && seen.blue.join() === 'wz-create' && seen.tables.length === tables;

async function playShapes(run) {
  const { page, frame } = run;
  say('--- 1. trois fenêtres, une seule forme ---');
  const widths = [];
  const look = async (name, tables) => {
    await frame.locator(SHORT).waitFor({ state: 'visible' });
    await page.waitForTimeout(300);
    const seen = await shape(frame);
    widths.push(seen.w);
    check(`${name} : le clavier sur le nom, « Réglage avancé… » à gauche, « Annuler » et le seul bouton bleu à droite, sans défiler`, sameShape(seen, tables), seen);
    const low = await contrastAudit(frame, SHORT);
    check(`${name} se lit (4,5:1)`, low.failures.length === 0, low.failures.slice(0, 4));
    await shot(frame, `1-${name}`);
    await page.keyboard.press('Escape');
    await frame.locator(SHORT).waitFor({ state: 'detached' });
    check(`${name} : rien de changé, Échap ferme sans question`, (await frame.locator('.mod.ask').count()) === 0);
  };
  await openAnnuaire(run);
  await look('annuaire', 1);
  await frame.locator('.ex-rail .tb').first().click();
  await openFrom(run, 'rp.menu');
  await look('repertoire', 2);
  await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-guide"]') }).click();
  await frame.locator('.mod.gd .btn.primary').first().click();
  await look('guide', 2);
  await page.keyboard.press('Escape');
  await frame.locator('.mod.gd').waitFor({ state: 'detached' });
  check('les trois ont la même largeur', new Set(widths).size === 1, widths);
  check('rien n\'est écrit', !(await run.rest.tables()).some(name => /^(GFS_Dir|GFS_Gui|Directory_|Guide_)/.test(name)), await run.rest.tables());
}

async function playChoice(run) {
  const { page, frame } = run;
  say('--- 2. la table des personnes ---');
  await openAnnuaire(run);
  check('« Personnes » est proposée d\'avance, avec ses colonnes ; « Créer » est prêt', (await at(frame, 'wz-table').innerText()).includes('Personnes') && (await text(frame)).includes('Prenom, Nom, Courriel')
    && !(await off(frame, 'wz-create')), await text(frame));
  await choose(frame, 'wz-table', 'Effectif');
  check('une table dont GFS ne reconnaît pas le nom : la colonne se demande, « Créer » est grisé avec la raison', (await at(frame, 'wz-column').count()) === 1 && await off(frame, 'wz-create')
    && (await text(frame)).includes(t('an.set.errColumn')), await text(frame));
  await shot(frame, '2-colonne-a-choisir');
  await choose(frame, 'wz-column', 'Qui');
  check('la colonne choisie, « Créer » est prêt', !(await off(frame, 'wz-create')) && (await at(frame, 'wz-column').innerText()).includes('Qui'));
  await fillShort(frame, NAME);
  const setup = await openAdvanced(frame);
  check('« Réglage avancé… » : le réglage complet, avec le nom, la table et la colonne déjà choisis', (await setup.locator('[data-fk="set-name"]').inputValue()) === NAME
    && (await setup.locator('[data-fk="pt"]').innerText()).includes('Effectif') && (await setup.locator('[data-fk="pc:name"]').innerText()).includes('Qui'), await setup.innerText());
  await shot(frame, '2-avance');
  await page.keyboard.press('Escape');
  const sure = frame.locator('.mod.ask');
  await sure.waitFor({ state: 'visible' });
  check('le réglage complet ne se ferme pas sans demander : un nom a été tapé dans la fenêtre courte', (await setup.count()) === 1);
  await sure.locator('[data-fk="ask-yes"]').click();
  await setup.waitFor({ state: 'detached' });
  check('abandonner n\'écrit rien', !(await run.rest.tables()).includes('GFS_Directories'));
}

async function playCreate(run) {
  const { page, frame } = run;
  say('--- 3. créer au clavier, avec la table du document ---');
  const before = JSON.stringify(await rowsOf(run, 'Personnes'));
  await frame.locator('.an-state .btn.primary').click();
  await frame.locator(SHORT).waitFor({ state: 'visible' });
  await fillShort(frame, NAME);
  await page.keyboard.press('Enter');
  await frame.locator(SHORT).waitFor({ state: 'detached', timeout: 20000 });
  check('Entrée crée l\'annuaire, sans deuxième question', (await frame.locator('.mod.ask').count()) === 0);
  await frame.locator('.mod.an .an-person').first().waitFor({ timeout: 20000 });
  const names = await frame.locator('.mod.an .an-pe-name').allInnerTexts();
  check('l\'annuaire s\'ouvre avec les deux personnes', names.length === 2 && names.some(name => name.includes('Durand')), names);
  const [row] = (await rowsOf(run, 'GFS_Directories')) || [];
  const config = row ? JSON.parse(row.Config) : {};
  check('la définition lit les colonnes reconnues', row && row.Name === NAME && row.Table === 'Personnes' && [config.name, config.first, config.email, config.phone].join() === 'Nom,Prenom,Courriel,Telephone', row);
  check('la table des personnes n\'a pas changé', JSON.stringify(await rowsOf(run, 'Personnes')) === before);
  await shot(frame, '3-ouvert');
}

async function playFresh(run) {
  const { page, frame } = run;
  say('--- 4. un deuxième annuaire, sur une table neuve ---');
  await frame.locator('.mod.an [data-fk="switch"]').click(); // le nom de l'annuaire, dans la barre : les annuaires du document, et « Nouvel annuaire »
  await frame.locator('.mod.pk .wk-item', { hasText: t('an.new') }).first().click();
  await frame.locator(SHORT).waitFor({ state: 'visible' });
  await page.waitForTimeout(250);
  await fillShort(frame, NAME);
  check('un nom déjà pris est dit et grise « Créer »', await off(frame, 'wz-create') && (await text(frame)).includes(t('an.set.errTaken')), await text(frame));
  await choose(frame, 'wz-table', 'new:');
  await fillShort(frame, 'B');
  const seen = await shape(frame);
  check('« Une table neuve » : une seule table s\'ajoute, celle de GFS existe déjà', seen.tables.length === 1 && /^Directory_People/.test(seen.tables[0]) && !(await off(frame, 'wz-create')), seen.tables);
  await shot(frame, '4-table-neuve');
  await at(frame, 'wz-create').click();
  await frame.locator(SHORT).waitFor({ state: 'detached', timeout: 20000 });
  await page.waitForTimeout(600);
  const rows = (await rowsOf(run, 'GFS_Directories')) || [];
  const config = JSON.parse(rows.at(-1).Config);
  check('la table naît avec ses colonnes et l\'annuaire la lit', (await run.rest.tables()).includes('Directory_People') && rows.length === 2 && rows.at(-1).Table === 'Directory_People' && config.name === 'Name' && config.email === 'Email',
    rows.at(-1));
  await shot(frame, '4-ouvert-vide');
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  const column = id => ({ id, type: 'Text' });
  await apply(run, [['AddTable', 'Personnes', ['Nom', 'Prenom', 'Courriel', 'Telephone'].map(column)], ['AddTable', 'Effectif', ['Qui', 'Service'].map(column)],
    ['BulkAddRecord', 'Personnes', [null, null], { Nom: ['Durand', 'Marin'], Prenom: ['Camille', 'Léo'], Courriel: ['camille.durand@exemple.fr', 'leo.marin@exemple.fr'], Telephone: ['', ''] }]]);
  await run.page.waitForTimeout(3500); // la lecture partagée du démarrage (3 s, broker/startup-reads.js) ne doit pas masquer les tables créées ici
  await playShapes(run);
  await playChoice(run);
  await playCreate(run);
  await playFresh(run);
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
