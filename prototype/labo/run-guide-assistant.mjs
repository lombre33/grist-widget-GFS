// L'assistant « Nouveau guide » du module Guide (retour du porteur, 30/11) dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris et au vrai clavier :
// un seul écran (le nom, l'annuaire), qui dit ce que GFS ajoute ; son bouton est l'accord (pas de seconde question) ; la table des démarches, la colonne « Contact »
// (une référence à l'annuaire) et GFS_Guides naissent, avec les colonnes des six types, un « Tuto GFS » et cinq exemples (01/12), le guide s'ouvre ; rien n'est écrit
// avant le clic ; « Retirer le tuto et les exemples » les retire d'un lot. LAB_LANG=fr|en, LAB_SCHEME=light|dark, LAB_NODIR=1 : un document sans annuaire.
import { startLab } from './lab-setup.mjs';
import { check } from './lab-common.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { closeModules } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const nodir = process.env.LAB_NODIR === '1';
const run = `guide-assistant-${lang}-${scheme}${nodir ? '-sans-annuaire' : ''}`;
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
if (!nodir) await frame.evaluate(async config => {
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

await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-guide"]') }).click();
const win = frame.locator('.mod.gd');
await win.waitFor({ state: 'visible' });
await page.waitForTimeout(500);
await win.locator('.btn.primary').first().click();
const wiz = frame.locator('.mod.gd-wiz');
await wiz.waitFor({ state: 'visible' });
await page.waitForTimeout(300);
await shot('1-assistant');
const text = await wiz.innerText();
const lines = await wiz.locator('.ask-tables li').allInnerTexts();
check('l’assistant dit les deux tables que GFS ajoute, une par puce, chacune avec son rôle', lines.length === 2 && /^Guide_Procedures\W+\w{3}/.test(lines[0]) && /^GFS_Guides\W+\w{2}/.test(lines[1]), lines);
check('les colonnes sont repliées sous « Détails »', !/Form_link/.test(text) && (await wiz.locator('details.ask-more').count()) === 1, text);
await wiz.locator('.ask-more > summary').click();
await page.waitForTimeout(300);
const opened = await wiz.innerText();
await shot('1-assistant-detail');
check(nodir ? 'sans annuaire, l’assistant le dit : les contacts s’écriront en texte' : 'l’annuaire du document est proposé d’office',
  nodir ? /en texte|as text/.test(opened) : /Annuaire de l’établissement/.test(text), text);
check('dépliés, la colonne « Contact » et les colonnes des types ; le tuto et les exemples se lisent sans déplier', /Contact/.test(opened) && /Form_link/.test(opened) && /tuto/i.test(text), opened);
check('rien n’est écrit avant le clic', (await lab.actions()).length === 0 && !(await tables()).includes('Guide_Procedures'));
check('le bouton est actif avec le nom proposé', (await wiz.locator('[data-fk="wz-create"]').getAttribute('aria-disabled')) === 'false');
await wiz.locator('[data-fk="wz-name"]').fill('');
check('un nom vide grise le bouton', (await wiz.locator('[data-fk="wz-create"]').getAttribute('aria-disabled')) === 'true', await wiz.locator('.mod-note').innerText());
await wiz.locator('[data-fk="wz-name"]').fill('Démarches du personnel');
await wiz.locator('[data-fk="wz-name"]').press('Enter');
await win.locator('.gd-tile').first().waitFor({ timeout: 30000 });
await page.waitForTimeout(800);
const names = await tables();
check('la table des démarches et GFS_Guides sont créées, sans autre question', names.includes('Guide_Procedures') && names.includes('GFS_Guides'), names);
const procs = await frame.evaluate(() => grist.docApi.fetchTable('Guide_Procedures'));
check('la table a ses colonnes, la colonne « Contact » et celles des types', ['Title', 'Keywords', 'Steps', 'Details', 'Parent', 'Contact', 'Type', 'Delay', 'Place', 'When', 'Answer'].every(col => col in procs), Object.keys(procs));
const cols = await frame.evaluate(async () => { const c = await grist.docApi.fetchTable('_grist_Tables_column'); return c.colId.map((id, i) => `${id}:${c.type[i]}`); });
check(nodir ? '« Contact » est du texte' : '« Contact » est une référence à la table des personnes', cols.includes(nodir ? 'Contact:Text' : 'Contact:Ref:Personnes'), cols.filter(col => col.startsWith('Contact')));
const guides = await frame.evaluate(() => grist.docApi.fetchTable('GFS_Guides'));
const config = JSON.parse(guides.Config[0]);
check('le guide est écrit : nom, table, annuaire (ou aucun), rôle « Pour demander », six types', guides.Name[0] === 'Démarches du personnel' && guides.Table[0] === 'Guide_Procedures' &&
  Boolean(config.directory) === !nodir && config.roles.length === 1 && config.roles[0].col === 'Contact' && config.roles[0].preset === 'ask' && config.types.length === 6, config);
check('seize démarches écrites, dont le tuto et cinq exemples en thèmes', procs.Title.length === 16 && procs.Parent.filter(row => row === 0).length === 6, procs.Title);
check('le journal du tuto garde les seize lignes', config.starter.length === 16 && config.starter.every(row => procs.id.includes(row)), config.starter);
const at = title => procs.Title.indexOf(title);
const leave = lang === 'fr' ? 'Poser un congé' : 'Request leave';
check('un exemple porte son type et ses champs', procs.Type[at(leave)] === 'request' && /5 (jours|working)/.test(procs.Delay[at(leave)]) && procs.Steps[at(leave)].split('\n').length === 3, procs.Delay);
const badge = lang === 'fr' ? 'Retirer son badge' : 'Collect your badge';
check('une sous-démarche a sa mère et son jour de parcours', procs.Parent[at(badge)] !== 0 && /^[JD]−1$/.test(procs.When[at(badge)]), procs.When);
check(nodir ? 'sans annuaire, les contacts sont écrits en texte' : 'avec un annuaire, aucune personne n’est choisie à la place de la personne',
  nodir ? procs.Contact[at(leave)] !== '' && procs.Contact[at(leave)] !== 0 : procs.Contact.every(cell => !cell), procs.Contact);
check('le guide est ouvert sur ses thèmes, avec le bandeau du tuto', (await win.locator('.gd-tile').count()) === 6 && (await win.locator('[data-fk="starter-rm"]').count()) === 1, await win.innerText());
await shot('2-guide-cree');
await win.locator('.gd-tile', { hasText: leave }).click();
await page.waitForTimeout(500);
const fiche = await win.innerText();
check('la fiche d’un exemple montre ses étapes et ses champs', /5 (jours|working)/.test(fiche) && /Saisir la demande|Enter the request/.test(fiche), fiche);
await shot('3-fiche-exemple');
await win.locator('[data-fk="back"]').click();
await page.waitForTimeout(300);
await win.locator('[data-fk="starter-rm"]').click();
const sure = frame.locator('.mod', { hasText: /Retirer le tuto et les exemples \?|Remove the tutorial and the examples\?/ }).last();
await sure.waitFor({ state: 'visible' });
check('la confirmation dit combien de démarches partent', /16/.test(await sure.innerText()), await sure.innerText());
await shot('4-retirer');
await sure.locator('.btn.primary, .btn.danger').last().click();
await win.locator('.gd-empty').waitFor({ timeout: 15000 });
await page.waitForTimeout(500);
const left = await frame.evaluate(() => grist.docApi.fetchTable('Guide_Procedures'));
const after = JSON.parse((await frame.evaluate(() => grist.docApi.fetchTable('GFS_Guides'))).Config[0]);
check('tout est retiré d’un lot, le journal est vidé, le guide est vide', left.id.length === 0 && after.starter.length === 0 && (await win.locator('[data-fk="starter-rm"]').count()) === 0, [left.id, after.starter]);
await shot('5-guide-vide');
await win.locator('.btn.primary').first().click();
await page.waitForTimeout(600);
check('« Nouvelle démarche » s’ouvre sur le formulaire, avec le rôle « Pour demander » et les types', /Pour demander|To ask/.test(await frame.locator('body').innerText()) && (await frame.locator('[data-fk="pf:kind"]').count()) === 1);
await shot('6-premiere-demarche');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
const written = await lab.actions();
check('GFS n’écrit que ce que l’assistant a dit : les deux tables, leurs colonnes, la ligne du guide', written.every(action => /^(AddTable|AddColumn|SetDisplayFormula|AddRecord|UpdateRecord|RemoveRecord) (Guide_Procedures|GFS_Guides|_grist_Pages|_grist_Views_section)/.test(action)) &&
  !written.some(action => /Personnes|Structures|Postes|Clients/.test(action)), written);
check('aucun avertissement ni erreur de GFS ou de politique de sécurité', problems.length === 0, problems);
await lab.browser.close();
