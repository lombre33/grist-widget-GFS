// « Jamais d'impasse » dans GFS (décision du porteur du 04/12 : « Toutes, d'affilée » ; docs/impasses.md, « À régler dans GFS ») dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh` :
// la personne d'essai est propriétaire du document), à 700 × 400, à la vraie souris et au vrai clavier. Les phrases qui renvoyaient la personne ailleurs sans bouton portent maintenant leur geste.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-impasses-gfs.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark, ONLY=1,2 : seulement ces documents)
//   Document 1 (le partage n'est pas activé, aucun annuaire) :
//     1. La liste vide de l'explorateur : le bouton « Nouveau » à côté de « Aucun fichier » ouvre le menu « Nouveau ».
//     2. Dupliquer, corbeille : « Ouvrez {app} » porte « Ouvrir le fichier » ; « Annuler » ne fait rien.
//     3. « Lier dans un espace… » sans partage : « Activer le partage… » (la page se recharge, « Gérer les partages » s'ouvre sur les espaces) ; sans espace : « Créer un espace… », puis l'assistant reprend.
//     4. « Depuis l'organigramme… » sans annuaire : « Créer un annuaire… », puis le choix du niveau du groupe.
//   Document 2 (un annuaire, aucun guide, aucun plan) :
//     5. La fiche d'une personne, « Démarches » sans guide : « Créer un guide… » (l'annuaire est choisi d'avance), le guide s'ouvre sur la personne.
//     6. Le réglage de l'annuaire, « Les personnes d'un groupe » : sans partage « Activer le partage… », sans groupe « Créer un groupe… ».
//     7. Le plan des bâtiments sans lieu : « Ajouter un lieu… » ; le tracé d'un lieu sans local : « Nouveau local… » à côté de la phrase.
//     8. Un raccourci vers un fichier reçu pas encore accepté : « Répondre à l'arrivée… ».
//   Document 4 (un annuaire sans niveau d'organigramme, carte « Oui, les trois » du 04/12) : « Régler l'organigramme… » ouvre le réglage de l'annuaire sur « Hiérarchie ».
//     9. La vue « Organigramme » : « Structures » est grisé, un clic propose le réglage ; les niveaux posés, la vue par structures s'ouvre.
//     10. Le bouton « Groupe » : même question ; les niveaux posés, la création du groupe reprend (ici, la question du partage).
//     11. Le réglage de l'annuaire, « Qui modifie les fiches » : la phrase porte le bouton, qui passe à l'onglet « Hiérarchie ».
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { seedFiles, seedForms } from './seed.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { PAGE_PORT, openGfs, importSamples, openRowMenu, pressGreyed, rowOf } from './lab-pdf.mjs';
import { gfsFrame, fits } from './lab-droits.mjs';
import { rowsOf, apply } from './lab-rest.mjs';
import { openLine } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const only = (process.env.ONLY || '1,2,3,4').split(',').map(Number);
const { t } = createI18n(lang);
const TAG = `impasses-gfs-${lang}-${scheme}`;
const NAME = 'Annuaire de l’établissement';
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', lead: 'Chef', manager: 'Responsable', relations: [], columns: ['email'],
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true }], edit: { self: true },
};

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !/la lecture légère des fichiers est éteinte pour cette session/.test(problem));
const ask = frame => frame.locator('.mod.ask');
const menuItem = (frame, label) => frame.getByRole('menuitem', { name: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\…]/g, '\\$&')}`) });
const inPage = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};
const toastOf = async frame => (await frame.locator('#toast').innerText().catch(() => '')).trim();

// La fenêtre « question » d'un bouton « jamais d'impasse » : son titre, sa phrase, son bouton (le geste) et « Annuler », dans la page de 700 × 400, lisibles (le contraste de la charte).
async function checkAsk(frame, { title, message, label, name }) {
  const win = ask(frame);
  await win.waitFor({ state: 'visible' });
  await frame.page().waitForTimeout(250);
  const text = (await win.innerText()).replace(/\s+/g, ' ');
  check(`${name} : la fenêtre a son titre « ${title} »`, text.includes(title), text);
  check(`${name} : elle dit la phrase de toujours`, text.includes(message.replace(/\s+/g, ' ')), text);
  const yes = win.locator('[data-fk="ask-yes"]');
  const no = win.locator('[data-fk="ask-no"]');
  check(`${name} : le bouton est « ${label} », actif ; « ${t('imp.cancel')} » l'accompagne`, (await yes.innerText()).trim() === label && (await yes.getAttribute('aria-disabled')) !== 'true'
    && (await no.innerText()).trim() === t('imp.cancel'), [await yes.innerText(), await no.innerText()]);
  check(`${name} : la fenêtre tient dans la page, lisible (4,5:1)`, await fits(frame, '.mod.ask'));
  return win;
}

// Un geste qui fait recharger la page à Grist : le cadre de GFS se détache, un autre se rouvre (la fenêtre que GFS rouvre reste ouverte).
async function reloaded(page, old, selector) {
  for (let i = 0; i < 240 && !old.isDetached(); i++) await page.waitForTimeout(250);
  const next = await gfsFrame(page, { keep: true });
  if (selector) await next.locator(selector).waitFor({ state: 'visible', timeout: 40000 });
  return next;
}

// Le réglage « Lieux » de l'annuaire par l'écran : la table des lieux (créée, vide), la colonne du bureau (créée), enregistrer.
async function planSettings(frame, page) {
  await frame.locator('[data-fk="configure"]').click();
  await frame.locator('.mod.an-set').waitFor({ state: 'visible' });
  await frame.locator('[data-fk="tab:plan"]').click();
  await frame.locator('[data-fk="pl:table"]').click();
  await frame.locator('.mod.pk').waitFor({ state: 'visible' });
  await frame.locator('[data-fk="pick-new:"]').click();
  await frame.locator('[data-fk="nt-name"]').waitFor({ state: 'visible' });
  await frame.locator('[data-fk="nt-ok"]').click();
  await frame.locator('.mod.an-nl').waitFor({ state: 'detached', timeout: 30000 });
  await frame.locator('[data-fk="pl:office"]').click();
  await frame.locator('.mod.pk').waitFor({ state: 'visible' });
  await frame.locator('[data-fk="pick-new:"]').click();
  await frame.locator('[data-fk="nc-name"]').waitFor({ state: 'visible' });
  await frame.locator('[data-fk="nc-ok"]').click();
  await frame.locator('.mod.an-nc').waitFor({ state: 'detached', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);
  await frame.locator('[data-fk="set-save"]').click();
  await frame.locator('.mod.an-set').waitFor({ state: 'detached', timeout: 30000 });
}

// Un niveau d'organigramme posé par l'écran, dans le réglage ouvert sur « Hiérarchie » : son nom, puis sa colonne (Structure › Pole).
async function addLevel(frame, page, setup, label) {
  if ((await setup.locator('[data-fk="hier-toggle"]').getAttribute('aria-checked')) === 'false') await setup.locator('[data-fk="hier-toggle"]').click();
  await setup.locator('[data-fk="level-add"]').click();
  await frame.locator('[data-fk="nl-name"]').waitFor({ state: 'visible' });
  await page.keyboard.type(label);
  await frame.locator('[data-fk="nl-ok"]').click();
  await frame.locator('.mod.pk').waitFor({ state: 'visible' });
  await page.waitForTimeout(700);
  await frame.locator('[data-fk="pick-alt-use:Structure"]').click();
  await page.waitForTimeout(400);
  await frame.locator('[data-fk="pick-use:Pole"], .wk-item', { hasText: 'Pole' }).first().click();
  await page.waitForTimeout(300);
}

// L'annuaire de la page, ouvert par le bouton de l'explorateur.
async function openDirectory(frame, page) {
  await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(500);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });

  // =========================================================================================================================
  if (only.includes(1)) {
    say('=== Document 1 : le partage n\'est pas activé, aucun annuaire ===');
    const run = await openGfs(context, { lang });
    const { page } = run;
    let { frame } = run;
    check(`GFS est à 700 × 400 dans le vrai Grist (${lang}, ${scheme})`, Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);

    // ----- 1. La liste vide : « Nouveau » à côté de la phrase.
    say('--- 1. la liste vide de l\'explorateur : le bouton « Nouveau » ---');
    const empty = frame.locator('.empty');
    await empty.waitFor({ state: 'visible' });
    check('la liste est vide : « Aucun fichier. Créez-en un avec « Nouveau » »', (await empty.innerText()).includes(t('ex.emptyAll')), await empty.innerText());
    const button = empty.locator('[data-fk="empty-new"]');
    check('un bouton « Nouveau » est à côté de la phrase, actif, dans la page', (await button.count()) === 1 && (await button.innerText()).trim() === t('ex.new')
      && (await button.getAttribute('aria-disabled')) !== 'true', await button.count());
    await shot(frame, '1-liste-vide');
    await button.click();
    await frame.locator('.menu').waitFor({ state: 'visible' });
    const labels = await frame.locator('.menu [role="menuitem"]').allInnerTexts();
    check('le clic ouvre le menu « Nouveau » (le même que celui de la barre : un guide, un annuaire, un dossier…)', labels.length >= 3 && labels.some(label => label.includes(t('ex.newFolder'))), labels);
    await shot(frame, '1-menu-nouveau');
    await page.keyboard.press('Escape');
    await frame.locator('.menu').waitFor({ state: 'detached' });

    // ----- 2. Dupliquer, corbeille : « Ouvrir le fichier ».
    say('--- 2. un fichier que seule son app sait dupliquer ou mettre à la corbeille ---');
    await seedForms(frame);
    await seedFiles(frame);
    await page.reload();
    frame = await gfsFrame(page);
    await frame.locator('.ls-row').first().waitFor({ timeout: 40000 });
    await frame.locator('.ls-row:not(.folder) .nm .t').first().waitFor();
    const rows = await frame.locator('.ls-row:not(.folder) .nm .t').allInnerTexts();
    check('les fichiers de l\'app Form+ et des modèles sont dans la liste', rows.includes('Demande de matériel') && rows.includes('Contrat de prestation'), rows);
    for (const [gesture, entry, key] of [['Mettre à la corbeille', t('trash.move'), 'trash'], ['Dupliquer', t('ex.duplicate'), 'copy']]) {
      await openRowMenu(frame, 'Demande de matériel');
      if (key === 'copy') await openLine(frame, 'more');
      const item = menuItem(frame, entry);
      check(`« ${gesture} » d'un fichier de Form+ est grisé, jamais masqué`, (await item.count()) === 1 && (await item.getAttribute('aria-disabled')) === 'true');
      await item.scrollIntoViewIfNeeded(); // le menu défile dans la page de 400 de haut : la vraie souris appuie sur ce qui se voit
      await pressGreyed(page, item);
      await page.waitForTimeout(600);
      const app = 'Form+';
      const win = await checkAsk(frame, { title: t('imp.open.title'), message: t(key === 'copy' ? 'copy.openApp' : 'trash.openApp', { app }), label: t('imp.open.label'), name: gesture });
      if (key === 'copy') await shot(frame, '2-ouvrir-le-fichier');
      await win.locator('[data-fk="ask-no"]').click();
      await win.waitFor({ state: 'detached' });
      check(`« Annuler » ne fait rien : la liste est la même, aucune app ouverte`, (await frame.locator('.ls-row:not(.folder) .nm .t').allInnerTexts()).join('|') === rows.join('|')
        && (await frame.locator('.mod').count()) === 0);
    }
    // Le geste : « Ouvrir le fichier » ouvre le fichier dans son app.
    await openRowMenu(frame, 'Demande de matériel');
    await openLine(frame, 'more');
    await menuItem(frame, t('ex.duplicate')).scrollIntoViewIfNeeded();
    await pressGreyed(page, menuItem(frame, t('ex.duplicate')));
    await ask(frame).waitFor({ state: 'visible' });
    await ask(frame).locator('[data-fk="ask-yes"]').click();
    await page.waitForTimeout(1500);
    const opened = await frame.evaluate(() => ({ title: document.title, frames: [...document.querySelectorAll('iframe')].map(f => f.src.slice(0, 80)) }));
    const apps = frame.locator('.mod');
    check('« Ouvrir le fichier » ouvre la fenêtre des apps sur Form+ (pas encore installée) : la personne l\'installe, le geste continue', (await apps.count()) === 1
      && (await apps.innerText()).includes('Form+') && (await frame.locator('.mod [data-act="install"][data-id="form"]').count()) > 0, (await apps.innerText()).slice(0, 200));
    await shot(frame, '2-fichier-ouvert');
    await page.keyboard.press('Escape');
    await frame.locator('.mod').waitFor({ state: 'detached' });

    // ----- 3. « Lier dans un espace… » : sans partage, puis sans espace.
    say('--- 3. « Lier dans un espace… » sans partage activé, puis sans espace ---');
    const linkItem = async () => {
      await openRowMenu(frame, 'Contrat de prestation');
      await openLine(frame, 'more');
      const entry = menuItem(frame, t('slink.menu'));
      await entry.scrollIntoViewIfNeeded();
      return entry;
    };
    let entry = await linkItem();
    check('« Lier dans un espace… » est grisé, jamais masqué', (await entry.count()) === 1 && (await entry.getAttribute('aria-disabled')) === 'true');
    await pressGreyed(page, entry);
    let win = await checkAsk(frame, { title: t('imp.share.title'), message: t('slink.why.off'), label: t('imp.share.activate'), name: 'sans partage' });
    await shot(frame, '3-sans-partage');
    await win.locator('[data-fk="ask-no"]').click();
    await win.waitFor({ state: 'detached' });
    check('« Annuler » ne fait rien : le partage n\'est pas activé, aucune table de partage', !(await run.rest.tables()).some(name => /^GFS_(Shares|Spaces)$/.test(name)), await run.rest.tables());
    entry = await linkItem();
    await pressGreyed(page, entry);
    await checkAsk(frame, { title: t('imp.share.title'), message: t('slink.why.off'), label: t('imp.share.activate'), name: 'sans partage (2)' });
    await ask(frame).locator('[data-fk="ask-yes"]').click();
    const question = ask(frame);
    await question.waitFor({ state: 'visible' });
    await page.waitForTimeout(250);
    check('la question d\'activation est celle de « Partager… » : elle dit ce que GFS ajoute', (await question.innerText()).length > 80 && await fits(frame, '.mod.ask'), (await question.innerText()).slice(0, 160));
    await shot(frame, '3-question-activation');
    const old = frame;
    await Promise.all([reloaded(page, old, '.mod.mg').then(next => { frame = next; }), question.locator('[data-fk="ask-yes"]').click()]);
    await page.waitForTimeout(500);
    check('la page s\'est rechargée : « Gérer les partages » s\'ouvre d\'elle-même sur l\'onglet des espaces', (await frame.locator('.mod.mg').count()) === 1
      && (await frame.locator('[data-fk="manage-tab-spaces"]').getAttribute('aria-selected')) === 'true', await frame.locator('.mod.mg').count());
    await shot(frame, '3-espaces-apres-activation');
    check('la table GFS_Spaces est née', (await run.rest.tables()).includes('GFS_Spaces'), await run.rest.tables());
    await frame.locator('[data-fk="manage-close"]').click();
    await frame.locator('.mod.mg').waitFor({ state: 'detached' });
    run.frame = frame;

    // Aucun espace : « Créer un espace… », puis l'assistant reprend là où il était.
    entry = await linkItem();
    check('« Lier dans un espace… » est toujours grisé (aucun espace)', (await entry.getAttribute('aria-disabled')) === 'true');
    await pressGreyed(page, entry);
    win = await checkAsk(frame, { title: t('imp.space.title'), message: t('slink.why.noSpace'), label: t('imp.space.create'), name: 'sans espace' });
    await shot(frame, '3-sans-espace');
    await win.locator('[data-fk="ask-yes"]').click();
    await frame.locator('.mod.mg').waitFor({ state: 'visible' });
    await page.waitForTimeout(400);
    check('« Gérer les partages » s\'ouvre sur l\'onglet des espaces', (await frame.locator('[data-fk="manage-tab-spaces"]').getAttribute('aria-selected')) === 'true');
    await frame.locator('[data-fk="manage-space-new"]').click();
    await frame.locator('[data-fk="name-input"]').fill('Achats');
    await frame.locator('[data-fk="name-ok"]').click();
    await frame.locator('.mod.mg .rr[data-space]').filter({ hasText: 'Achats' }).waitFor({ timeout: 15000 });
    await frame.locator('[data-fk="manage-close"]').click();
    await frame.locator('.mod.pk').waitFor({ state: 'visible', timeout: 20000 });
    check('l\'espace est créé, la fenêtre se ferme et l\'assistant « Lier dans un espace » reprend : la liste propose « Achats »',
      (await frame.locator('.mod.pk').innerText()).includes('Achats') && (await rowsOf(run, 'GFS_Spaces')).some(row => row.Name === 'Achats'), await frame.locator('.mod.pk').innerText());
    await shot(frame, '3-assistant-reprend');
    await page.keyboard.press('Escape');
    await frame.locator('.mod.pk').waitFor({ state: 'detached' });
    check('Échap abandonne le lien : rien n\'est lié', !((await rowsOf(run, 'GFS_Placement')) || []).some(row => row.Link));

    // ----- 4. « Depuis l'organigramme… » sans annuaire : « Créer un annuaire… ».
    say('--- 4. les groupes depuis l\'organigramme, sans annuaire ---');
    await apply(run, [['AddColumn', 'Clients', 'Email', { type: 'Text' }], ['UpdateRecord', 'Clients', 1, { Email: 'dupont@exemple.fr' }]]);
    await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-share"], use[href="#i-user"]') }).first().waitFor({ timeout: 5000 }).catch(() => {});
    await openRowMenu(frame, 'Contrat de prestation');
    await menuItem(frame, t('share.menu')).click();
    await frame.locator('.mod.sh .rt-content').waitFor();
    await frame.locator('[data-fk="share-manage"]').click();
    await frame.locator('.mod.mg .rt-content').waitFor();
    await frame.locator('[data-fk="manage-tab-groups"]').click();
    await frame.locator('[data-fk="manage-group-org"]').click();
    win = await checkAsk(frame, { title: t('imp.dir.title'), message: t('an.grp.noAnnuaire'), label: t('imp.dir.create'), name: 'sans annuaire' });
    await shot(frame, '4-sans-annuaire');
    await win.locator('[data-fk="ask-no"]').click();
    await win.waitFor({ state: 'detached' });
    check('« Annuler » ne fait rien : la fenêtre des groupes est toujours là, aucun annuaire', (await frame.locator('.mod.mg').count()) === 1 && !(await run.rest.tables()).includes('GFS_Directories'));
    await frame.locator('[data-fk="manage-group-org"]').click();
    await ask(frame).waitFor({ state: 'visible' });
    await ask(frame).locator('[data-fk="ask-yes"]').click();
    const setup = frame.locator('.mod.an-set:not(.an-pk)');
    await setup.waitFor({ state: 'visible' });
    await page.waitForTimeout(300);
    check('« Nouvel annuaire » s\'ouvre dans la page', await fits(frame, '.mod.an-set'));
    await shot(frame, '4-nouvel-annuaire');
    const pickRow = async text => { await frame.locator(`[data-fk="pick-use:${text}"], .wk-item`, { hasText: text }).first().click(); await page.waitForTimeout(150); };
    await setup.locator('[data-fk="set-name"]').click();
    await page.keyboard.type(NAME);
    await setup.locator('[data-fk="pt"]').click();
    await pickRow('Clients');
    await setup.locator('[data-fk="pc:name"]').click();
    await pickRow('Nom');
    await setup.locator('[data-fk="pc:email"]').click();
    await pickRow('Email');
    await setup.locator('[data-fk="set-save"]').click();
    await ask(frame).waitFor({ state: 'visible' });
    await ask(frame).locator('[data-fk="ask-yes"]').click();
    // Le groupe reprend là où il était (« Depuis l'organigramme… ») : l'annuaire n'a pas de niveau, une fenêtre le dit et porte « Régler l'organigramme… » (plus une phrase qui s'efface) ; « Annuler » la ferme.
    await ask(frame).waitFor({ state: 'visible', timeout: 20000 });
    const levels = (await ask(frame).innerText()).replace(/\s+/g, ' ');
    check('l\'annuaire sans niveau : une fenêtre le dit, avec « Régler l\'organigramme… » et « Annuler » (jamais une impasse)', levels.includes(t('imp.levels.title')) && levels.includes(t('imp.levels.set')) && levels.includes(t('rights.ask.cancel')), levels);
    await ask(frame).locator('[data-fk="ask-no"]').click();
    await ask(frame).waitFor({ state: 'detached' });
    const created = (await rowsOf(run, 'GFS_Directories')) || [];
    check('l\'annuaire est créé (une ligne dans GFS_Directories), la fenêtre « Nouvel annuaire » est fermée', created.length === 1 && (await frame.locator('.mod.an-set').count()) === 0, created.length);
    check('la personne est revenue à « Gérer les partages », onglet des groupes (rien d\'écrit de plus)', (await frame.locator('.mod.mg').count()) === 1
      && (await frame.locator('[data-fk="manage-tab-groups"]').getAttribute('aria-selected')) === 'true' && !((await rowsOf(run, 'GFS_Groups')) || []).length);
    await shot(frame, '4-apres-creation');
    await frame.locator('[data-fk="manage-close"]').click();
    await frame.locator('.mod.mg').waitFor({ state: 'detached' });
    if (await frame.locator('.mod.sh').count()) { await frame.locator('[data-fk="share-close"]').click(); await frame.locator('.mod.sh').waitFor({ state: 'detached' }); }
    check('aucune erreur ni avertissement dans la console de GFS, ni violation de politique', unexpected(run).length === 0, unexpected(run));
  }

  // =========================================================================================================================
  if (only.includes(2)) {
    say('=== Document 2 : un annuaire, aucun guide, aucun plan, le partage pas activé ===');
    const run = await openGfs(context, { lang });
    const { page } = run;
    let { frame } = run;
    await seedAnnuaire(frame);
    await frame.evaluate(async config => {
      const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
      await new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true }).create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
    }, CONFIG);
    await page.reload();
    frame = await gfsFrame(page);
    const openAnnuaire = async () => {
      await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
      await frame.locator('.mod.an').waitFor({ state: 'visible' });
      await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
      await page.waitForTimeout(500);
    };
    const tablesOf = async () => run.rest.tables();

    // ----- 5. La fiche d'une personne : « Démarches » sans guide.
    say('--- 5. la fiche d\'une personne, « Démarches » sans guide : « Créer un guide… » ---');
    await openAnnuaire();
    await frame.locator('.an-person', { hasText: 'Sarah Benoit' }).click();
    const see = frame.locator('[data-fk="guide-open"]');
    await see.waitFor({ state: 'visible' });
    check('« Voir les démarches » est grisé (le document n\'a pas de guide), jamais masqué, avec sa raison', (await see.getAttribute('aria-disabled')) === 'true'
      && (await see.getAttribute('title')) === t('an.guide.none'), await see.getAttribute('title'));
    await see.scrollIntoViewIfNeeded();
    await pressGreyed(page, see);
    let win = await checkAsk(frame, { title: t('imp.guide.title'), message: t('gd.person.noGuide'), label: t('imp.guide.create'), name: 'sans guide' });
    await shot(frame, '5-sans-guide');
    await win.locator('[data-fk="ask-no"]').click();
    await win.waitFor({ state: 'detached' });
    check('« Annuler » ne fait rien : la fiche reste, aucun guide', (await frame.locator('.mod.an').count()) === 1 && !(await tablesOf()).includes('GFS_Guides'));
    await pressGreyed(page, see);
    await ask(frame).waitFor({ state: 'visible' });
    await ask(frame).locator('[data-fk="ask-yes"]').click();
    const wizard = frame.locator('.mod.gd-wiz');
    await wizard.waitFor({ state: 'visible' });
    await page.waitForTimeout(300);
    check('l\'assistant « Nouveau guide » s\'ouvre dans la page, l\'annuaire de la fiche est choisi', (await wizard.innerText()).includes('Annuaire de l’établissement') && await fits(frame, '.mod.gd-wiz'));
    await shot(frame, '5-assistant');
    await wizard.locator('[data-fk="wz-name"]').press('Enter');
    await frame.locator('.mod.gd').waitFor({ state: 'visible', timeout: 40000 });
    await frame.locator('.mod.gd .mod-body').waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForTimeout(2500);
    say(`    le guide s'ouvre : ${(await frame.locator('.mod.gd').innerText()).replace(/\s+/g, ' ').slice(0, 260)}`);
    check('le guide est créé et s\'ouvre ; la fenêtre de l\'annuaire s\'est fermée', (await tablesOf()).includes('GFS_Guides') && (await frame.locator('.mod.an').count()) === 0, await tablesOf());
    await shot(frame, '5-guide-ouvert');
    await page.keyboard.press('Escape');
    await frame.locator('.mod').waitFor({ state: 'detached' });

    // ----- 6. « Les personnes d'un groupe » : sans partage, puis sans groupe.
    say('--- 6. le réglage de l\'annuaire, « Les personnes d\'un groupe » : sans partage, puis sans groupe ---');
    const openGroupChoice = async () => {
      await openAnnuaire();
      await frame.locator('[data-fk="configure"]').click();
      await frame.locator('.mod.an-set').waitFor({ state: 'visible' });
      await frame.locator('[data-fk="tab:options"]').click();
      const choice = frame.locator('[data-fk="oe:group"]');
      await choice.scrollIntoViewIfNeeded();
      return choice;
    };
    let choice = await openGroupChoice();
    check('« Les personnes d\'un groupe » est ouvert au propriétaire', (await choice.getAttribute('aria-disabled')) !== 'true');
    await choice.click();
    win = await checkAsk(frame, { title: t('imp.share.title'), message: t('an.opt.reGroupOff'), label: t('imp.share.activate'), name: 'groupe sans partage' });
    check('la fenêtre prévient que la page peut se recharger et que le réglage non enregistré serait perdu', (await win.innerText()).includes(t('imp.group.reload')), await win.innerText());
    await shot(frame, '6-groupe-sans-partage');
    await win.locator('[data-fk="ask-no"]').click();
    await win.waitFor({ state: 'detached' });
    check('« Annuler » ne fait rien : le réglage reste ouvert, le partage n\'est pas activé', (await frame.locator('.mod.an-set').count()) === 1 && !(await tablesOf()).includes('GFS_Spaces'));
    await choice.click();
    await ask(frame).waitFor({ state: 'visible' });
    await ask(frame).locator('[data-fk="ask-yes"]').click();
    const activation = ask(frame);
    await activation.waitFor({ state: 'visible' });
    const gone = frame;
    await Promise.all([reloaded(page, gone, '.mod.mg').then(next => { frame = next; }), activation.locator('[data-fk="ask-yes"]').click()]);
    await page.waitForTimeout(500);
    check('la page s\'est rechargée : « Gérer les partages » s\'ouvre d\'elle-même sur l\'onglet des groupes', (await frame.locator('[data-fk="manage-tab-groups"]').getAttribute('aria-selected')) === 'true');
    await frame.locator('[data-fk="manage-close"]').click();
    await frame.locator('.mod.mg').waitFor({ state: 'detached' });
    choice = await openGroupChoice();
    await choice.click();
    win = await checkAsk(frame, { title: t('imp.group.title'), message: t('an.opt.reGroupNone'), label: t('imp.group.create'), name: 'groupe sans groupe' });
    await shot(frame, '6-sans-groupe');
    await win.locator('[data-fk="ask-no"]').click();
    await win.waitFor({ state: 'detached' });
    check('« Annuler » ne fait rien : le réglage reste ouvert, aucun groupe', (await frame.locator('.mod.an-set').count()) === 1 && !((await rowsOf(run, 'GFS_Groups')) || []).length);
    await choice.click();
    await ask(frame).waitFor({ state: 'visible' });
    await ask(frame).locator('[data-fk="ask-yes"]').click();
    await page.waitForTimeout(1500);
    const windows = await frame.locator('.mod').evaluateAll(nodes => nodes.map(node => `${node.className} : ${node.innerText.replace(/\s+/g, ' ').slice(0, 130)}`));
    say(`    fenêtres après « Créer un groupe… » : ${JSON.stringify(windows)}`);
    await shot(frame, '6-creer-un-groupe');
    await page.keyboard.press('Escape');
    await frame.locator('.mod').first().waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    for (let i = 0; i < 4 && (await frame.locator('.mod').count()); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }

    // ----- 7. Le plan des bâtiments sans lieu : « Ajouter un lieu… ».
    say('--- 7. le plan des bâtiments sans lieu : « Ajouter un lieu… » ---');
    await openAnnuaire();
    await planSettings(frame, page);
    await frame.locator('[data-fk="v:plan"]').click();
    await frame.locator('.an-plan').waitFor({ state: 'visible' });
    const addPlace = frame.locator('[data-fk="plan-places-add"]');
    await addPlace.waitFor({ state: 'visible' });
    check('le plan dit « aucun lieu » et porte « Ajouter un lieu… », bouton actif, dans la page', (await frame.locator('.an-pl-none').innerText()).includes('Directory_Places')
      && (await addPlace.innerText()).trim() === t('imp.place.add') && (await addPlace.getAttribute('aria-disabled')) !== 'true', await frame.locator('.an-pl-none').innerText());
    await shot(frame, '7-plan-sans-lieu');
    await addPlace.click();
    win = await checkAsk(frame, { title: t('imp.place.title'), message: t('imp.place.noAnnuaire', { table: 'Directory_Places' }), label: t('imp.place.create'), name: 'sans annuaire des lieux' });
    await shot(frame, '7-sans-annuaire-des-lieux');
    await win.locator('[data-fk="ask-no"]').click();
    await win.waitFor({ state: 'detached' });
    check('« Annuler » ne fait rien : le plan reste, un seul annuaire', (await frame.locator('.an-plan').count()) === 1 && ((await rowsOf(run, 'GFS_Directories')) || []).length === 1);
    await addPlace.click();
    await page.waitForTimeout(1000);
    await ask(frame).waitFor({ state: 'visible' });
    await ask(frame).locator('[data-fk="ask-yes"]').click();
    const setupPlaces = frame.locator('.mod.an-set:not(.an-pk)');
    await setupPlaces.waitFor({ state: 'visible' });
    await page.waitForTimeout(300);
    const pickIn = async text => { await frame.locator(`[data-fk="pick-use:${text}"], .wk-item`, { hasText: text }).first().click(); await page.waitForTimeout(150); };
    await setupPlaces.locator('[data-fk="set-name"]').click();
    await page.keyboard.type('Lieux');
    await setupPlaces.locator('[data-fk="pt"]').click();
    await pickIn('Directory_Places');
    await setupPlaces.locator('[data-fk="pc:name"]').click();
    await pickIn('Name');
    await shot(frame, '7-nouvel-annuaire-des-lieux');
    await setupPlaces.locator('[data-fk="set-save"]').click();
    for (let i = 0; i < 80 && !(await frame.locator('.mod.an-edit').count()); i++) {
      if (await ask(frame).count()) await ask(frame).locator('[data-fk="ask-yes"]').click();
      await page.waitForTimeout(250);
    }
    if (!(await frame.locator('.mod.an-edit').count())) {
      say(`    DEBUG après « Créer l'annuaire » : fenêtres ${JSON.stringify(await frame.locator('.mod').evaluateAll(nodes => nodes.map(node => `${node.className} : ${node.innerText.replace(/\s+/g, ' ').slice(0, 200)}`)))} toast=${await toastOf(frame)}`);
      await shot(frame, '6-debug-creer');
    }
    await frame.locator('.mod.an-edit').waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(500);
    check('l\'annuaire des lieux est créé et « Ajouter des lieux » s\'ouvre (la table des lieux est celle de l\'annuaire)', ((await rowsOf(run, 'GFS_Directories')) || []).length === 2
      && await inPage(frame, frame.locator('.mod.an-edit')), ((await rowsOf(run, 'GFS_Directories')) || []).length);
    say(`    fenêtre : ${(await frame.locator('.mod.an-edit .mod-head').innerText()).replace(/\s+/g, ' ')}`);
    await shot(frame, '7-ajouter-des-lieux');
    await frame.locator('.mod.an-edit [data-fk="ed-cancel"]').click();
    await frame.locator('.mod.an-edit').waitFor({ state: 'detached' });
    await page.keyboard.press('Escape');
    await frame.locator('.mod.an').waitFor({ state: 'detached' });
    check('aucune erreur ni avertissement dans la console de GFS, ni violation de politique', unexpected(run).length === 0, unexpected(run));
  }

  // =========================================================================================================================
  if (only.includes(3)) {
    say('=== Document 3 : un annuaire avec un plan, un étage et son image, aucun local ===');
    const run = await openGfs(context, { lang });
    const { page } = run;
    let { frame } = run;
    await seedAnnuaire(frame);
    await frame.evaluate(async config => {
      const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
      await new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true }).create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
    }, CONFIG);
    await page.reload();
    frame = await gfsFrame(page);
    const openAnnuaire = async () => {
      await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
      await frame.locator('.mod.an').waitFor({ state: 'visible' });
      await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
      await page.waitForTimeout(500);
    };
    await openAnnuaire();
    await planSettings(frame, page);
    await page.keyboard.press('Escape');
    await frame.locator('.mod.an').waitFor({ state: 'detached' });
    // ----- 8. Le tracé des locaux d'un lieu qui n'en a pas : « Nouveau local… » à côté de la phrase.
    say('--- 8. le tracé des locaux d\'un étage sans local : « Nouveau local… » ---');
    const picture = await page.evaluate(async docId => {
      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 500;
      const context = canvas.getContext('2d');
      context.fillStyle = '#f4efe3';
      context.fillRect(0, 0, 800, 500);
      context.strokeStyle = '#33415c';
      context.lineWidth = 4;
      context.strokeRect(30, 30, 300, 200);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      const form = new FormData();
      form.append('upload', blob, 'etage.png');
      const response = await fetch(`/api/docs/${docId}/attachments`, { method: 'POST', body: form, headers: { 'X-Requested-With': 'XMLHttpRequest' } });
      return (await response.json())[0];
    }, run.docId);
    const seeded = await apply(run, [['BulkAddRecord', 'Directory_Places', [null, null, null], { Name: ['Siège', 'Bâtiment A', 'Étage 1'], Kind: ['Site', 'Building', 'Floor'], Parent: [0, 1, 2] }],
      ['UpdateRecord', 'Directory_Places', 3, { Plan: ['L', picture] }]]);
    check('un étage avec son plan et sans local est posé', seeded.status === 200 && Number.isInteger(picture), seeded.text);
    await page.reload();
    frame = await gfsFrame(page);
    await openAnnuaire();
    await frame.locator('[data-fk="v:plan"]').click();
    await frame.locator('.an-plan').waitFor({ state: 'visible' });
    const top = frame.locator('[data-fk="plan-at:0"]');
    if ((await top.getAttribute('aria-disabled')) !== 'true') await top.click();
    for (const name of ['Siège', 'Bâtiment A', 'Étage 1']) { await frame.locator('.an-pl-tile', { hasText: name }).first().click(); await page.waitForTimeout(200); }
    await frame.locator('[data-fk="plan-trace"]').click();
    await frame.locator('.mod.an-trace').waitFor({ state: 'visible', timeout: 25000 });
    await page.waitForTimeout(600);
    const newLocal = frame.locator('[data-fk="trace-new-empty"]');
    check('la fenêtre de tracé dit « aucun local » et porte « Nouveau local… » à côté de la phrase, actif, dans la page', (await newLocal.count()) === 1
      && (await newLocal.innerText()).trim() === t('an.tr.new') && (await newLocal.getAttribute('aria-disabled')) !== 'true' && await fits(frame, '.mod.an-trace'),
    await frame.locator('.an-tr-list').innerText());
    check('la phrase est celle de toujours', (await frame.locator('.an-tr-list').innerText()).includes(t('an.tr.noRooms')), await frame.locator('.an-tr-list').innerText());
    await shot(frame, '8-trace-sans-local');
    await newLocal.click();
    await frame.locator('.mod.an-tr-new').waitFor({ state: 'visible' });
    check('« Nouveau local… » ouvre la fenêtre du nouveau local, dans la page', await fits(frame, '.mod.an-tr-new'));
    await shot(frame, '8-nouveau-local');
    await page.keyboard.press('Escape');
    await frame.locator('.mod.an-tr-new').waitFor({ state: 'detached' });
    await page.keyboard.press('Escape');
    await frame.locator('.mod.an-trace').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    await page.keyboard.press('Escape');
    await frame.locator('.mod').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});

    check('aucune erreur ni avertissement dans la console de GFS, ni violation de politique', unexpected(run).length === 0, unexpected(run));
  }

  // =========================================================================================================================
  if (only.includes(4)) {
    say('=== Document 4 : un annuaire sans niveau d\'organigramme ===');
    const run = await openGfs(context, { lang });
    const { page } = run;
    let { frame } = run;
    await seedAnnuaire(frame);
    await frame.evaluate(async config => {
      const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
      await new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true }).create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
    }, { ...CONFIG, levels: [] });
    await page.reload();
    frame = await gfsFrame(page);
    await openDirectory(frame, page);
    let setup = frame.locator('.mod.an-set');
    const hierTab = () => frame.locator('[data-fk="tab:hier"]').getAttribute('aria-selected');

    // ----- 11. Le réglage de l'annuaire : « Qui modifie les fiches » sans niveau.
    say('--- 11. le réglage, « Qui modifie les fiches » sans niveau : « Régler l\'organigramme… » ---');
    await frame.locator('[data-fk="configure"]').click();
    await setup.waitFor({ state: 'visible' });
    await frame.locator('[data-fk="tab:options"]').click();
    const levels = setup.locator('[data-fk="oe:levels"]');
    await levels.scrollIntoViewIfNeeded();
    check('la phrase « réglez d\'abord la hiérarchie » porte « Régler l\'organigramme… », actif, dans la page', (await levels.count()) === 1
      && (await levels.innerText()).trim() === t('imp.levels.set') && (await levels.getAttribute('aria-disabled')) !== 'true' && await inPage(frame, levels), await levels.count());
    check('la phrase est celle de toujours', (await setup.innerText()).includes(t('an.opt.reNoLevels')), '');
    check('la fenêtre du réglage tient dans la page, lisible (4,5:1)', await fits(frame, '.mod.an-set'));
    await shot(frame, '11-reglage-sans-niveau');
    await levels.click();
    await frame.locator('[data-fk="tab:hier"]').waitFor({ state: 'visible' });
    check('le clic passe à l\'onglet « Hiérarchie », la fenêtre reste ouverte', (await hierTab()) === 'true', await hierTab());
    await shot(frame, '11-onglet-hierarchie');
    await frame.locator('[data-fk="set-cancel"]').click();
    await setup.waitFor({ state: 'detached' });

    // ----- 10. Le bouton « Groupe » : la question, puis le groupe reprend une fois les niveaux posés.
    say('--- 10. « Groupe » sur un annuaire sans niveau : « Régler l\'organigramme… », puis le groupe reprend ---');
    const group = frame.locator('[data-fk="group"]');
    check('« Groupe » est grisé (jamais masqué) et dit pourquoi au survol', (await group.getAttribute('aria-disabled')) === 'true' && (await group.getAttribute('title')) === t('an.grp.noLevels'),
      [await group.getAttribute('aria-disabled'), await group.getAttribute('title')]);
    await pressGreyed(page, group);
    await checkAsk(frame, { title: t('imp.levels.title'), message: t('an.grp.noLevels'), label: t('imp.levels.set'), name: 'groupe sans niveau' });
    await shot(frame, '10-groupe-sans-niveau');
    await ask(frame).locator('[data-fk="ask-no"]').click();
    await ask(frame).waitFor({ state: 'detached' });
    check('« Annuler » ne fait rien : aucun réglage ne s\'ouvre', (await setup.count()) === 0);
    await pressGreyed(page, group);
    await ask(frame).waitFor({ state: 'visible' });
    await ask(frame).locator('[data-fk="ask-yes"]').click();
    await setup.waitFor({ state: 'visible' });
    check('« Régler l\'organigramme… » ouvre le réglage de l\'annuaire sur « Hiérarchie »', (await hierTab()) === 'true', await hierTab());
    await addLevel(frame, page, setup, 'Pôle');
    check('le niveau est posé (nom et colonne)', (await setup.locator('.an-lv-name').evaluateAll(nodes => nodes.map(node => node.value))).join('|') === 'Pôle',
      await setup.locator('.an-lv-name').evaluateAll(nodes => nodes.map(node => node.value)));
    await shot(frame, '10-niveau-pose');
    await setup.locator('[data-fk="set-save"]').click();
    await setup.waitFor({ state: 'detached', timeout: 30000 });
    await ask(frame).waitFor({ state: 'visible', timeout: 20000 });
    const resumed = (await ask(frame).innerText()).replace(/\s+/g, ' ');
    check('le niveau enregistré, la création du groupe reprend (ici : le partage n\'est pas activé)', resumed.includes(t('an.grp.off.title')), resumed);
    await shot(frame, '10-groupe-reprend');
    await ask(frame).locator('[data-fk="ask-no"]').click();
    await ask(frame).waitFor({ state: 'detached' });
    await page.keyboard.press('Escape');
    await frame.locator('.mod.an').waitFor({ state: 'detached' });

    // ----- 9. La vue « Organigramme » : « Structures » grisé, un clic propose le réglage.
    say('--- 9. la vue Organigramme sans niveau : « Régler l\'organigramme… » ---');
    const [directory] = (await rowsOf(run, 'GFS_Directories')) || [];
    const reset = await apply(run, [['UpdateRecord', 'GFS_Directories', directory.id, { Config: JSON.stringify({ ...CONFIG, levels: [] }) }]]);
    check('l\'annuaire est remis sans niveau', reset.status === 200, reset.text);
    await page.reload();
    frame = await gfsFrame(page);
    setup = frame.locator('.mod.an-set');
    await openDirectory(frame, page);
    await frame.locator('[data-fk="v:org"]').click();
    await frame.locator('.an-org').waitFor({ state: 'visible' });
    const structures = frame.locator('[data-fk="om:structures"]');
    check('« Structures » est grisé (jamais masqué) et dit pourquoi', (await structures.getAttribute('aria-disabled')) === 'true' && (await structures.getAttribute('title')) === t('an.org.noLevels'),
      [await structures.getAttribute('aria-disabled'), await structures.getAttribute('title')]);
    await pressGreyed(page, structures);
    await checkAsk(frame, { title: t('imp.levels.title'), message: t('an.org.noLevels'), label: t('imp.levels.set'), name: 'organigramme sans niveau' });
    await shot(frame, '9-organigramme-sans-niveau');
    await ask(frame).locator('[data-fk="ask-no"]').click();
    await ask(frame).waitFor({ state: 'detached' });
    check('« Annuler » ne fait rien : aucun réglage ne s\'ouvre', (await setup.count()) === 0);
    await pressGreyed(page, structures);
    await ask(frame).waitFor({ state: 'visible' });
    await ask(frame).locator('[data-fk="ask-yes"]').click();
    await setup.waitFor({ state: 'visible' });
    check('« Régler l\'organigramme… » ouvre le réglage de l\'annuaire sur « Hiérarchie »', (await hierTab()) === 'true', await hierTab());
    await addLevel(frame, page, setup, 'Pôle');
    await setup.locator('[data-fk="set-save"]').click();
    await setup.waitFor({ state: 'detached', timeout: 30000 });
    for (let i = 0; i < 80 && (await structures.getAttribute('aria-disabled')) === 'true'; i++) await page.waitForTimeout(250); // l'annuaire se relit après l'enregistrement
    await frame.locator('.an-org [data-fk^="oc:"]').first().waitFor({ state: 'visible', timeout: 20000 });
    check('le niveau enregistré, la vue par structures s\'ouvre (« Structures » n\'est plus grisé)', (await structures.getAttribute('aria-disabled')) !== 'true'
      && (await frame.locator('.an-org [data-fk^="oc:"]').count()) > 0, await structures.getAttribute('aria-disabled'));
    await shot(frame, '9-organigramme-structures');
    await page.keyboard.press('Escape');
    await frame.locator('.mod.an').waitFor({ state: 'detached' });
    check('aucune erreur ni avertissement dans la console de GFS, ni violation de politique', unexpected(run).length === 0, unexpected(run));
  }
} finally {
  await browser.close();
  pages.close();
}
