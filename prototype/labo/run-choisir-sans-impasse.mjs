// « Jamais d'impasse » dans la fenêtre « Choisir une personne dans l'annuaire » (retour du porteur du 04/12, capture de Calendrier+ : « Aucun annuaire à lire dans ce document… » et
// « Cet annuaire n'a encore aucune personne », sans aucun bouton), dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh` : la personne d'essai est propriétaire du document,
// ce que demande « Ajouter des personnes »), à 700 × 400, à la vraie souris, avec le vrai client du kit (`GfsLink.choosePerson`). La sonde ZR (labo/sondes/zr-reference/) demande la personne.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-choisir-sans-impasse.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark, KIT_DIR=<le kit>)
//   1. Un document sans annuaire : la fenêtre dit « Aucun annuaire à lire » ET propose « Créer un annuaire… » ; « Annuler » rend null, rien n'est écrit.
//   2. « Créer un annuaire… » : la fenêtre de choix se ferme, « Nouvel annuaire » s'ouvre ; « Annuler » ramène au choix, avec le même bouton.
//   3. « Créer un annuaire… » puis le réglage et l'accord de la table : la fenêtre de choix revient d'elle-même avec les trois personnes ; une personne choisie est rendue à l'app.
//   4. Un annuaire sans personne (les lignes retirées) : « Cet annuaire n'a encore aucune personne » ET « Ajouter des personnes… » ; « Annuler » de l'ajout ramène au choix.
//   5. « Ajouter des personnes… » puis une fiche et l'écriture : la fenêtre de choix revient avec la personne ajoutée, qui s'écrit dans la table ; elle est rendue à l'app.
//   6. La personne n'administre pas (la fenêtre est construite à la main, avec la raison que le contrôle donne) : le bouton est grisé, un clic dit pourquoi, rien ne s'ouvre.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, probeDeclares, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, settle, closeModules } from './lab-pdf.mjs';
import { apply, rowsOf } from './lab-rest.mjs';

const KIT = process.env.KIT_DIR || join(process.env.REPO_DIR, 'prototype/kit');
if (!existsSync(join(KIT, 'js/gfs-link.js'))) {
  say(`le kit n'est pas là (${KIT}) : KIT_DIR=<dossier du dépôt grist-factory-kit>`);
  process.exit(1);
}
const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const run = `choisir-sans-impasse-${lang}-${scheme}`;
const NAME = 'Annuaire de l’établissement';
const ORIGIN = `http://127.0.0.1:${PAGE_PORT}`;
const PROBE_URL = `${ORIGIN}/prototype/labo/sondes/zr-reference/`;

const probeFrame = page => page.frames().find(frame => frame.url().startsWith(PROBE_URL) && !frame.isDetached());
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  // La sonde importe le kit sous `/kit/` : le labo le sert depuis le sous-module de GFS.
  await context.route(`${ORIGIN}/kit/**`, async route => {
    const path = new URL(route.request().url()).pathname.replace(/^\/kit\//, '');
    try { await route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'cache-control': 'no-store' }, body: await readFile(join(KIT, path)) }); } catch { await route.fulfill({ status: 404, body: 'not found' }); }
  });
  const gfs = await openGfs(context, { lang, probes: ['zr'], patches: [probeDeclares('sonde-zr', { permanente: true })] });
  const { page, frame, rest } = gfs;
  check(`GFS est à 700 × 400 dans le vrai Grist (${lang}, ${scheme})`, Math.abs(gfs.box.width - 700) <= 1 && Math.abs(gfs.box.height - 400) <= 1, gfs.box);

  const shot = async name => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${run}-${name}.png`) });
  const until = async (probe, timeout = 15000) => {
    const end = Date.now() + timeout;
    let value;
    while (Date.now() < end) { value = await probe().catch(() => false); if (value) return value; await page.waitForTimeout(150); }
    return value;
  };
  const pick = frame.locator('.mod.an-pk');
  const setup = frame.locator('.mod.an-set:not(.an-pk)');
  const inside = async locator => {
    const box = await locator.boundingBox();
    const panel = await (await frame.frameElement()).boundingBox();
    return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
  };
  const pickRow = async text => {
    const exact = frame.locator(`[data-fk="pick-use:${text}"]`);
    await ((await exact.count()) ? exact : frame.locator('.wk-item', { hasText: text })).first().click();
    await page.waitForTimeout(150);
  };
  const fillSetup = async () => {
    await setup.locator('[data-fk="set-name"]').click();
    await page.keyboard.type(NAME);
    await setup.locator('[data-fk="pt"]').click();
    await pickRow('Clients');
    await setup.locator('[data-fk="pc:name"]').click();
    await pickRow('Nom');
    await setup.locator('[data-fk="pc:email"]').click();
    await pickRow('Email');
  };
  const typeInto = async (fk, text) => {
    const input = frame.locator(`[data-fk="${fk}"]`);
    await input.click();
    await input.press('Control+a');
    await input.pressSequentially(text, { delay: 8 });
  };
  const listed = async () => (await pick.locator('.an-pk-row .an-pe-name').allInnerTexts()).map(text => text.trim());
  const ask = () => probeFrame(page).evaluate(() => { window.pending = window.sondeZr.choosePerson('Personne de l’événement'); });
  const answer = () => probeFrame(page).evaluate(() => window.pending);
  const names = async () => ((await rowsOf(gfs, 'Clients')) || []).map(row => row.Nom);

  // ----- Le document : des personnes dans `Clients` (Nom, Email), aucun annuaire ; la sonde ZR ouverte par la fenêtre « Apps », comme la personne.
  say('--- 0. un document avec des personnes et sans annuaire ---');
  await apply(gfs, [['AddColumn', 'Clients', 'Email', { type: 'Text' }], ['UpdateRecord', 'Clients', 1, { Email: 'dupont@exemple.fr' }],
    ['BulkAddRecord', 'Clients', [null, null], { Nom: ['Camille Durand', 'Léo Marin'], Email: ['camille.durand@exemple.fr', 'leo.marin@exemple.fr'] }]]);
  check('le document a trois personnes et aucune table `GFS_Directories`', (await names()).length === 3 && !(await rest.tables()).includes('GFS_Directories'), await names());
  await closeModules(page, frame).catch(() => {});
  await frame.locator('.tb', { hasText: t('gfs.apps') }).first().click();
  await frame.locator('.mod').waitFor();
  await frame.locator('[data-open="sonde-zr"]').click();
  const ready = await until(() => probeFrame(page) && probeFrame(page).evaluate(() => JSON.parse(document.body.dataset.sonde || '{}').contexte === true), 30000);
  await closeModules(page, frame).catch(() => {});
  await settle(page, frame);
  check('la sonde ZR est ouverte dans son cadre isolé et a reçu son contexte', Boolean(ready));

  // ----- 1. Aucun annuaire : un bouton, pas une impasse.
  say('--- 1. un document sans annuaire ---');
  await ask();
  await pick.waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  check('la fenêtre dit qu\'il n\'y a aucun annuaire à lire', (await pick.locator('.an-pk-problem').innerText()).trim() === t('an.pick.noAnnuaire'), await pick.locator('.an-pk-problem').innerText());
  check('elle ne dit pas en plus « aucune personne » (un seul message : pas d\'annuaire)', !(await pick.innerText()).includes(t('an.pick.empty')), await pick.innerText());
  const create = pick.locator('[data-fk="pk-go:create"]');
  check('elle propose « Créer un annuaire… », bouton actif, dans la page de 700 × 400', (await create.count()) === 1 && (await create.innerText()).trim() === t('an.pick.create')
    && (await create.getAttribute('aria-disabled')) === 'false' && await inside(create), await create.count());
  check('l\'info-bulle dit qu\'on revient ensuite au choix', (await create.getAttribute('title')) === t('an.pick.createTip'), await create.getAttribute('title'));
  await shot('1-aucun-annuaire-un-bouton');
  await pick.locator('[data-fk="pk-cancel"]').click();
  let reply = await answer();
  check('« Annuler » rend null à l\'app, rien n\'est écrit', reply.ok && reply.resultat === null && !(await rest.tables()).includes('GFS_Directories'), reply);

  // ----- 2. « Créer un annuaire… », puis « Annuler » : retour au choix.
  say('--- 2. « Créer un annuaire… », puis « Annuler » : on revient au choix ---');
  await ask();
  await pick.waitFor({ state: 'visible' });
  await pick.locator('[data-fk="pk-go:create"]').click();
  await setup.waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  check('la fenêtre de choix s\'est fermée, « Nouvel annuaire » est ouvert dans la page', (await pick.count()) === 0 && await inside(setup));
  await shot('2-nouvel-annuaire');
  await setup.locator('[data-fk="set-cancel"]').click();
  await pick.waitFor({ state: 'visible' });
  check('« Annuler » ramène au choix, avec le même bouton ; la fenêtre de l\'annuaire (le module) n\'est pas ouverte', (await pick.locator('[data-fk="pk-go:create"]').count()) === 1
    && (await frame.locator('.mod.an').count()) === 0);
  check('rien n\'est écrit', !(await rest.tables()).includes('GFS_Directories'));

  // ----- 3. Créer l'annuaire : la fenêtre de choix revient d'elle-même, avec les personnes.
  say('--- 3. « Créer un annuaire… », le réglage, la table acceptée : le choix revient avec les personnes ---');
  await pick.locator('[data-fk="pk-go:create"]').click();
  await setup.waitFor({ state: 'visible' });
  await fillSetup();
  await setup.locator('[data-fk="set-save"]').click();
  await frame.locator('.mod.ask').waitFor({ state: 'visible' });
  await frame.locator('[data-fk="ask-yes"]').click();
  await pick.waitFor({ state: 'visible', timeout: 20000 });
  await until(async () => (await listed()).length === 3);
  check('la fenêtre de choix est revenue avec les trois personnes de l\'annuaire', sameJson((await listed()).sort(), ['Camille Durand', 'Dupont', 'Léo Marin']), await listed());
  check('plus de problème ni de bouton de création', (await pick.locator('.an-pk-problem').count()) === 0 && (await pick.locator('[data-fk^="pk-go"]').count()) === 0);
  await shot('3-le-choix-revient');
  await pick.locator('.an-pk-row', { hasText: 'Camille Durand' }).first().click();
  await pick.locator('[data-fk="pk-ok"]').click();
  reply = await answer();
  check('la personne choisie est rendue à l\'app, avec le nom de l\'annuaire', reply.ok && reply.resultat && reply.resultat.nom === 'Camille Durand' && reply.resultat.annuaire === NAME, reply);

  // ----- 4. Un annuaire sans personne : « Ajouter des personnes… », puis « Annuler » : retour au choix.
  say('--- 4. un annuaire sans personne ---');
  await apply(gfs, [['BulkRemoveRecord', 'Clients', [1, 2, 3]]]);
  await ask();
  await pick.waitFor({ state: 'visible' });
  await until(async () => (await pick.locator('.an-pk-list').innerText()).includes(t('an.pick.empty')));
  check('la fenêtre dit que l\'annuaire n\'a aucune personne', (await pick.locator('.an-pk-list').innerText()).includes(t('an.pick.empty')), await pick.locator('.an-pk-list').innerText());
  const add = pick.locator('[data-fk="pk-go:add"]');
  check('elle propose « Ajouter des personnes… », bouton actif, dans la page ; l\'info-bulle nomme l\'annuaire', (await add.count()) === 1 && (await add.innerText()).trim() === t('an.pick.add')
    && (await add.getAttribute('aria-disabled')) === 'false' && await inside(add) && (await add.getAttribute('title')) === t('an.pick.addTip', { name: NAME }), await add.getAttribute('title'));
  await shot('4-annuaire-vide-un-bouton');
  await add.click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  check('la fenêtre de choix s\'est fermée, « Ajouter des personnes » est ouvert dans la page', (await pick.count()) === 0 && await inside(frame.locator('.mod.an-edit')));
  await frame.locator('.mod.an-edit [data-fk="ed-cancel"]').click();
  await pick.waitFor({ state: 'visible' });
  check('« Annuler » ramène au choix, avec le même bouton ; rien n\'est écrit dans la table', (await pick.locator('[data-fk="pk-go:add"]').count()) === 1 && (await names()).length === 0);

  // ----- 5. Ajouter une personne : le choix revient avec elle.
  say('--- 5. « Ajouter des personnes… », une fiche, l\'écriture : le choix revient avec elle ---');
  await pick.locator('[data-fk="pk-go:add"]').click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'visible' });
  await typeInto('ef:name', 'Mireille Vasseur');
  await typeInto('ef:email', 'mireille.vasseur@exemple.fr');
  await frame.locator('[data-fk="ed-next"]').click();
  await frame.locator('.an-ed-new h3').first().waitFor({ state: 'visible' });
  await frame.locator('[data-fk="ed-next"]').click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'detached', timeout: 20000 });
  await pick.waitFor({ state: 'visible', timeout: 20000 });
  await until(async () => (await listed()).length === 1);
  check('la fenêtre de choix est revenue avec la personne ajoutée', sameJson(await listed(), ['Mireille Vasseur']), await listed());
  check('la table `Clients` a une ligne : la personne ajoutée', sameJson(await names(), ['Mireille Vasseur']), await names());
  await shot('5-la-personne-ajoutee');
  await pick.locator('.an-pk-row', { hasText: 'Mireille Vasseur' }).first().click();
  await pick.locator('[data-fk="pk-ok"]').click();
  reply = await answer();
  check('elle est rendue à l\'app', reply.ok && reply.resultat && reply.resultat.nom === 'Mireille Vasseur' && reply.resultat.email === 'mireille.vasseur@exemple.fr', reply);

  // ----- 6. Grisé, jamais masqué : quand la personne ne peut pas ajouter (elle n'administre pas, ou c'est une copie), le bouton est là, grisé, et un clic dit pourquoi.
  say('--- 6. la personne n\'administre pas : le bouton est grisé, un clic dit pourquoi ---');
  const why = t('an.add.whyAdmins');
  await frame.evaluate(async ({ lang: locale, reason }) => {
    const { PickWindow } = await import('./js/annuaire/annuaire-pick.js');
    const { createI18n } = await import('./js/i18n/i18n.js');
    const { t: say } = createI18n(locale);
    const group = { label: 'Annuaire', people: [], path: () => '', origin: () => '', source: () => null, annuaire: { name: 'Annuaire' }, addBlocked: reason };
    window.__pk = new PickWindow({ container: document.getElementById('stage'), inertTargets: () => [], t: say, title: '', app: '', groups: [group], problem: '',
      redirects: { create: null, add: { label: say('an.pick.add'), blocked: '', tip: name => say('an.pick.addTip', { name }) } } }).run();
  }, { lang, reason: why });
  await pick.waitFor({ state: 'visible' });
  const grey = pick.locator('[data-fk="pk-go:add"]');
  check('le bouton « Ajouter des personnes… » est là, grisé (aria-disabled), dans la page', (await grey.count()) === 1 && (await grey.getAttribute('aria-disabled')) === 'true' && await inside(grey));
  const at = await grey.boundingBox(); // Playwright refuse de cliquer un bouton `aria-disabled` : la vraie souris, comme la personne
  await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  await page.waitForTimeout(150);
  check('un clic dit pourquoi, sans rien ouvrir : la fenêtre de choix reste', (await pick.locator('.mod-note').innerText()).trim() === why && (await pick.count()) === 1, await pick.locator('.mod-note').innerText());
  await shot('6-bouton-grise');
  await pick.locator('[data-fk="pk-cancel"]').click();
  check('« Annuler » ferme', (await frame.evaluate(() => window.__pk)) === null);

  const unexpected = gfs.problems.filter(problem => !gfs.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement dans la console (GFS, la sonde), ni violation de politique', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
