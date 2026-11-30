// L'assistant « Nouveau guide » du module Guide (retour du porteur, 30/11) dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris et au vrai clavier :
// un seul écran (le nom, l'annuaire), qui dit ce que GFS ajoute ; son bouton est l'accord (pas de seconde question) ; la table des démarches, la colonne « Contact »
// (une référence à l'annuaire) et GFS_Guides naissent, le guide s'ouvre ; rien n'est écrit avant le clic. LAB_LANG=fr|en, LAB_SCHEME=light|dark.
import { startLab } from './lab-setup.mjs';
import { check } from './lab-common.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { closeModules } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `guide-assistant-${lang}-${scheme}`;
const lab = await startLab({ lang, colorScheme: scheme });
const { page } = lab;
const problems = [];
page.on('console', m => { if ((m.type() === 'warning' || m.type() === 'error') && /^GFS|Refused|CSP|Content Security/.test(m.text())) problems.push(m.text()); });
page.on('pageerror', error => { problems.push(error.message); console.log('PAGEERROR', error.message); });
await lab.fitPanel(undefined, 700, 400);
const frame = lab.frame;
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await closeModules(page, frame);
await seedAnnuaire(frame);
await frame.evaluate(async config => {
  const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
  await new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true }).create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
}, { v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', lead: 'Chef', manager: 'Responsable', relations: [], columns: ['email'],
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }], fields: [] });
await page.waitForTimeout(3500); // la lecture partagée du démarrage (3 s, broker/startup-reads.js) ne doit pas masquer les tables créées ici
await lab.forgetActions();
const tables = () => frame.evaluate(() => grist.docApi.listTables());
const shot = async name => {
  const seen = await frame.locator('body').innerText();
  check(`aucun « null » ni « undefined » à l’écran (${name})`, !/\b(null|undefined|NaN)\b|\[object/.test(seen), seen.match(/.{0,30}\b(null|undefined)\b.{0,30}/));
  await lab.shotPanel(run, name);
};

await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-guide"]') }).click();
const win = frame.locator('.mod.gd');
await win.waitFor({ state: 'visible' });
await page.waitForTimeout(500);
await win.locator('.btn.primary').first().click();
const wiz = frame.locator('.mod.gd-wiz');
await wiz.waitFor({ state: 'visible' });
await page.waitForTimeout(300);
await shot('1-assistant');
const text = await wiz.innerText();
check('l’assistant dit ce que GFS ajoute : la table, la colonne, GFS_Guides', /Guide_Procedures/.test(text) && /Contact/.test(text) && /GFS_Guides/.test(text), text);
check('l’annuaire du document est proposé d’office', /Annuaire de l’établissement/.test(text), text);
check('rien n’est écrit avant le clic', (await lab.actions()).length === 0 && !(await tables()).includes('Guide_Procedures'));
check('le bouton est actif avec le nom proposé', (await wiz.locator('[data-fk="wz-create"]').getAttribute('aria-disabled')) === 'false');
await wiz.locator('[data-fk="wz-name"]').fill('');
check('un nom vide grise le bouton', (await wiz.locator('[data-fk="wz-create"]').getAttribute('aria-disabled')) === 'true', await wiz.locator('.mod-note').innerText());
await wiz.locator('[data-fk="wz-name"]').fill('Démarches du personnel');
await wiz.locator('[data-fk="wz-name"]').press('Enter');
await win.locator('.gd-empty').waitFor({ timeout: 15000 });
await page.waitForTimeout(800);
const names = await tables();
check('la table des démarches et GFS_Guides sont créées, sans autre question', names.includes('Guide_Procedures') && names.includes('GFS_Guides'), names);
const procs = await frame.evaluate(() => grist.docApi.fetchTable('Guide_Procedures'));
check('la table a ses colonnes et la colonne « Contact »', ['Title', 'Keywords', 'Steps', 'Details', 'Parent', 'Contact'].every(col => col in procs), Object.keys(procs));
const cols = await frame.evaluate(async () => { const c = await grist.docApi.fetchTable('_grist_Tables_column'); return c.colId.map((id, i) => `${id}:${c.type[i]}`); });
check('« Contact » est une référence à la table des personnes', cols.includes('Contact:Ref:Personnes'), cols.filter(col => col.startsWith('Contact')));
const guides = await frame.evaluate(() => grist.docApi.fetchTable('GFS_Guides'));
const config = JSON.parse(guides.Config[0]);
check('le guide est écrit : nom, table, annuaire, rôle « Pour demander »', guides.Name[0] === 'Démarches du personnel' && guides.Table[0] === 'Guide_Procedures' && Boolean(config.directory) &&
  config.roles.length === 1 && config.roles[0].col === 'Contact' && config.roles[0].preset === 'ask', config);
check('le guide est ouvert, sur l’écran « aucune démarche »', (await win.innerText()).includes('Démarches du personnel'), await win.innerText());
await shot('2-guide-cree');
await win.locator('.btn.primary').first().click();
await page.waitForTimeout(600);
check('« Nouvelle démarche » s’ouvre sur le formulaire, avec le rôle « Pour demander »', /Pour demander|To ask/.test(await frame.locator('body').innerText()));
await shot('3-premiere-demarche');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
const written = await lab.actions();
check('GFS n’écrit que ce que l’assistant a dit : les deux tables, leurs colonnes, la ligne du guide', written.every(action => /^(AddTable|AddColumn|SetDisplayFormula|AddRecord|UpdateRecord) (Guide_Procedures|GFS_Guides|_grist_Pages|_grist_Views_section)/.test(action)) &&
  !written.some(action => /Personnes|Structures|Postes|Clients/.test(action)), written);
check('aucun avertissement ni erreur de GFS ou de politique de sécurité', problems.length === 0, problems);
await lab.browser.close();
