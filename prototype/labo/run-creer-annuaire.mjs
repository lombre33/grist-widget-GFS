// `creerAnnuaire` (contrats 5.4 point 19 ; choix du porteur du 03/12, carte « Calendrier+ peut-il ouvrir « Nouvel annuaire » quand il n'y en a pas ? », option « Ouvrir la création »), dans un
// vrai Grist (grist-static), à 700 × 400, à la vraie souris, avec le vrai script d'API de Grist. Deux sondes de la même page (labo/sondes/zr-reference/) : ZR déclare
// `actions.personnes.reference`, ZN ne la déclare pas. Le kit n'a pas encore l'enveloppe `GfsLink.createDirectory()` (patch à demander au projet de Calendrier+) : la sonde fait l'appel brut.
// Le document n'a aucun annuaire (une table `Personnes` seule).
//   1. ZN : `creerAnnuaire` refusé (`GFS_REFUSE`, le motif nomme la déclaration) ; aucune fenêtre ne s'ouvre.
//   2. ZR : la fenêtre « Nouvel annuaire » s'ouvre par-dessus l'app, dans la page de 700 × 400 ; « Annuler » : { cree: false, raison: 'annule' } ; rien n'est écrit ; la fenêtre de l'annuaire ne s'ouvre pas.
//   3. ZR : réglage rempli puis « Créer l'annuaire » : GFS demande de créer `GFS_Directories` ; « Non » : { cree: false, raison: 'annule' }, aucune table.
//   4. ZR : même réglage, « Oui » : { cree: true } ; `GFS_Directories` naît avec une ligne ; `annuaires` rend le nouvel annuaire ; GFS n'a écrit que cela.
//   5. ZR : `creerAnnuaire` quand un annuaire existe : { cree: false, raison: 'existe' }, sans fenêtre ni écriture.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark, KIT_DIR=<dossier du dépôt du kit>.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { startLab } from './lab-setup.mjs';
import { say, check, serveKit, probeDeclares } from './lab-common.mjs';
import { isGfsWarning } from './sondes-muettes.mjs';
import { SHORT, fillShort, openAdvanced } from './lab-gestes.mjs';

const KIT = process.env.KIT_DIR || '/home/claude/grist-factory-kit';
if (!existsSync(join(KIT, 'js/gfs-link.js'))) {
  say(`le kit n'est pas là (${KIT}) : KIT_DIR=<dossier du dépôt grist-factory-kit>`);
  process.exit(1);
}
const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `creer-annuaire-${lang}-${scheme}`;
const NAME = 'Annuaire de l’établissement';
const ALWAYS = ['sonde-zr', 'sonde-zn'].map(id => probeDeclares(id, { permanente: true }));
const PAGE = /zr-reference\/index\.html/;

const lab = await startLab({ lang, colorScheme: scheme, probes: true, patches: ALWAYS });
const { page } = lab;
const warnings = [];
page.on('console', m => { if (m.type() === 'warning' && isGfsWarning(m.text())) warnings.push(m.text()); });
page.on('pageerror', error => warnings.push(error.message));
await serveKit(page, KIT);
await lab.fitPanel(undefined, 700, 400);

// ----- Le document : une table de personnes, aucun annuaire.
await lab.frame.evaluate(async () => {
  const api = grist.docApi;
  await api.applyUserActions([['AddTable', 'Personnes', [{ id: 'Nom', type: 'Text' }, { id: 'Email', type: 'Text' }]]]);
  await api.applyUserActions([['BulkAddRecord', 'Personnes', [null, null, null], { Nom: ['Ariane Voisin', 'Camille Durand', 'Léo Marin'],
    Email: ['ariane.voisin@exemple.fr', 'camille.durand@exemple.fr', 'leo.marin@exemple.fr'] }]]);
});
await page.waitForTimeout(1000);
await lab.frame.evaluate(() => location.reload());
await page.waitForTimeout(1000);
const frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
if (await frame.locator('.mod').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
const shot = name => lab.shotPanel(run, name, frame);
const until = async (probe, timeout = 8000) => {
  const end = Date.now() + timeout;
  let value;
  while (Date.now() < end) { value = await probe().catch(() => false); if (value) return value; await page.waitForTimeout(150); }
  return value;
};
const openProbe = async id => {
  await lab.openModules(frame);
  const before = new Set(page.frames().filter(each => PAGE.test(each.url()) && !each.isDetached()));
  await frame.locator(`[data-open="${id}"]`).click();
  let target = null;
  for (let i = 0; i < 60 && !target; i++) {
    target = await lab.appFrame(PAGE);
    if (target && before.has(target)) { target = null; await page.waitForTimeout(250); }
  }
  await until(() => target.evaluate(() => Boolean(JSON.parse(document.body.dataset.sonde || '{}').contexte)), 15000);
  return target;
};
const tablesOf = () => lab.frame.evaluate(() => grist.docApi.listTables());
const rowsOf = table => lab.frame.evaluate(async name => {
  const data = await grist.docApi.fetchTable(name);
  const keys = Object.keys(data).filter(key => key !== 'manualSort');
  return data.id.map((id, i) => Object.fromEntries(keys.map(key => [key, data[key][i]])));
}, table);
const short = frame.locator(SHORT);
const setup = frame.locator('.mod.an-set:not(.an-new)');
const inside = async locator => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};
// Une ligne de la liste avec recherche : par sa clé (`pick-use:Nom`) ou, pour une table, par son texte.
const pickRow = async text => {
  const exact = frame.locator(`[data-fk="pick-use:${text}"]`);
  await ((await exact.count()) ? exact : frame.locator('.wk-item', { hasText: text })).first().click();
  await page.waitForTimeout(150);
};
const fillSetup = async () => {
  await setup.locator('[data-fk="set-name"]').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(NAME);
  await setup.locator('[data-fk="pt"]').click();
  await pickRow('Personnes');
  await setup.locator('[data-fk="pc:name"]').click();
  await pickRow('Nom');
  await setup.locator('[data-fk="pc:email"]').click();
  await pickRow('Email');
};

check('le document n\'a ni annuaire ni table `GFS_Directories`', !(await tablesOf()).includes('GFS_Directories'));

// ----- 1. ZN : sans la déclaration.
say('\n1. ZN, sans `actions.personnes.reference`');
let app = await openProbe('sonde-zn');
let answer = await app.evaluate(() => window.sondeZr.raw('creerAnnuaire'));
check('`creerAnnuaire` est refusé (GFS_REFUSE), le motif nomme la déclaration', !answer.ok && answer.code === 'GFS_REFUSE' && /actions\.personnes\.reference/.test(answer.message), answer);
check('aucune fenêtre ne s\'est ouverte', (await short.count()) === 0 && (await setup.count()) === 0 && (await frame.locator('.mod.an').count()) === 0);

// ----- 2. ZR : la fenêtre, puis « Annuler ».
say('\n2. ZR : la fenêtre « Nouvel annuaire », puis « Annuler »');
app = await openProbe('sonde-zr');
await lab.forgetActions();
await app.evaluate(() => { window.pending = window.sondeZr.raw('creerAnnuaire'); });
await short.waitFor({ state: 'visible' });
await page.waitForTimeout(400);
check('« Nouvel annuaire » s\'ouvre par-dessus l\'app, dans la page de 700 × 400', await inside(short), await short.boundingBox());
check('la fenêtre de l\'annuaire (le module) n\'est pas ouverte derrière', (await frame.locator('.mod.an').count()) === 0);
await shot('1-fenetre-par-dessus-l-app');
await short.locator('[data-fk="wz-cancel"]').click();
await short.waitFor({ state: 'detached' });
answer = await app.evaluate(() => window.pending);
check('« Annuler » : { cree: false, raison: annule }', answer.ok && answer.data.cree === false && answer.data.raison === 'annule', answer);
check('rien n\'est écrit dans le document', (await lab.actions()).length === 0 && !(await tablesOf()).includes('GFS_Directories'), await lab.actions());

// ----- 3. ZR : par « Réglage avancé… », la table refusée (là, GFS pose encore sa question).
say('\n3. ZR : « Réglage avancé… », le réglage rempli, la table `GFS_Directories` refusée');
await app.evaluate(() => { window.pending = window.sondeZr.raw('creerAnnuaire'); });
await short.waitFor({ state: 'visible' });
await openAdvanced(frame);
await fillSetup();
await shot('2-reglage-rempli');
await setup.locator('[data-fk="set-save"]').click();
await frame.locator('.mod.ask').waitFor({ state: 'visible' });
check('GFS demande l\'accord de la personne pour créer la table', (await frame.locator('.mod.ask').innerText()).includes('GFS_Directories'), await frame.locator('.mod.ask').innerText());
await shot('3-accord-de-la-table');
await frame.locator('[data-fk="ask-no"]').click();
answer = await app.evaluate(() => window.pending);
check('« Non » : { cree: false, raison: annule }, la table n\'est pas créée', answer.ok && answer.data.cree === false && answer.data.raison === 'annule' && !(await tablesOf()).includes('GFS_Directories'), answer);

// ----- 4. ZR : la fenêtre courte, dont « Créer l'annuaire » est l'accord.
say('\n4. ZR : la fenêtre courte, « Créer l\'annuaire »');
await lab.forgetActions();
await app.evaluate(() => { window.pending = window.sondeZr.raw('creerAnnuaire'); });
await short.waitFor({ state: 'visible' });
await fillShort(frame, NAME, 'Personnes');
check('la fenêtre dit ce qui s\'ajoute au document : la table de GFS, et que « Personnes » ne change pas', /GFS_Directories/.test(await short.innerText()) && /Personnes/.test(await short.innerText()), await short.innerText());
await shot('4-fenetre-courte');
await short.locator('[data-fk="wz-create"]').click();
await short.waitFor({ state: 'detached', timeout: 20000 });
check('aucune deuxième question', (await frame.locator('.mod.ask').count()) === 0);
answer = await app.evaluate(() => window.pending);
check('« Créer l\'annuaire » : { cree: true }', answer.ok && answer.data.cree === true && Object.keys(answer.data).join() === 'cree', answer);
const tables = await tablesOf();
check('`GFS_Directories` est née, avec la ligne de l\'annuaire', tables.includes('GFS_Directories') && (await rowsOf('GFS_Directories')).length === 1, await rowsOf('GFS_Directories'));
// La page de la table nouvelle se range sous celle de GFS (`_grist_Pages`, `_grist_Views_section`) : l'arrangement que GFS fait à toute table qu'il crée.
check('GFS n\'a écrit que la table, sa ligne et le rangement de sa page : rien dans `Personnes`', (await lab.actions()).length > 0
  && (await lab.actions()).every(line => /GFS_Directories|_grist_Pages|_grist_Views_section/.test(line) && !/Personnes/.test(line)), await lab.actions());
check('la fenêtre de l\'annuaire (le module) ne s\'est pas ouverte', (await frame.locator('.mod.an').count()) === 0);
const listed = await app.evaluate(() => window.sondeZr.directories());
check('`annuaires` rend le nouvel annuaire : nom, table, colonne du nom', listed.ok && listed.resultat.length === 1 && listed.resultat[0].nom === NAME && listed.resultat[0].table === 'Personnes'
  && listed.resultat[0].colonneNom === 'Nom', listed);

// ----- 5. ZR : un annuaire existe déjà.
say('\n5. ZR : le document a un annuaire');
await lab.forgetActions();
answer = await app.evaluate(() => window.sondeZr.raw('creerAnnuaire'));
check('{ cree: false, raison: existe }, sans fenêtre ni écriture', answer.ok && answer.data.cree === false && answer.data.raison === 'existe' && (await short.count()) === 0 && (await lab.actions()).length === 0, answer);

check('aucun avertissement de GFS ni erreur de page', warnings.length === 0, warnings);
await lab.browser.close();
