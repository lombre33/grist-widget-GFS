// Les lieux pour une app (contrats 5.4 point 21, 2.7 point 10, 3.4 point 9 ; décision du porteur du 04/12, « Tout, avec libre / occupée » : l'annuaire des lieux relié à Calendrier+), dans un vrai
// Grist (grist-static), à 700 × 400, avec le VRAI client du kit (0.46.0 : `GfsLink.places`) et le vrai script d'API de Grist. Deux sondes de la même page (labo/sondes/zr-reference/) : ZP déclare
// `actions.lieux.reference` (et rien de `personnes`), ZN ne déclare rien.
//   1. ZN : `lieux` est refusé (`GFS_REFUSE`), le motif nomme `actions.lieux.reference` ; la colonne d'aide d'une Référence vers les lieux reste refusée (« formules »).
//   2. ZP : `lieux` rend la table des lieux que le plan d'un annuaire désigne (une seule fois, même si deux annuaires la désignent), avec ses colonnes `Name`, `Use` et `Capacity` ; ni une table
//      d'annuaire de personnes, ni la copie d'un sous-annuaire ; rien ne s'écrit.
//   3. ZP : la colonne Référence vers les lieux se pose (`AddColumn`, `visibleCol`), puis sa colonne d'aide `SetDisplayFormula` `$Lieu.Name` passe SANS `formules` (et sans `personnes.reference`) :
//      Grist montre le nom du lieu.
//   4. ZP : toute autre formule d'aide, une colonne qui n'est pas une Référence, une Référence vers une table que l'app ne lit pas restent refusées.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark, KIT_DIR=<dossier du dépôt du kit>.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { startLab } from './lab-setup.mjs';
import { say, check, serveKit, probeDeclares } from './lab-common.mjs';
import { isGfsWarning } from './sondes-muettes.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';

const KIT = process.env.KIT_DIR || '/home/claude/grist-factory-kit';
if (!existsSync(join(KIT, 'js/gfs-link.js'))) {
  say(`le kit n'est pas là (${KIT}) : KIT_DIR=<dossier du dépôt grist-factory-kit>`);
  process.exit(1);
}
const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const ALWAYS = ['sonde-zp', 'sonde-zn'].map(id => probeDeclares(id, { permanente: true }));
const PAGE = /zr-reference\/index\.html/;

const lab = await startLab({ lang, colorScheme: scheme, probes: true, patches: ALWAYS });
const { page } = lab;
const warnings = [];
page.on('console', m => { if (m.type() === 'warning' && isGfsWarning(m.text())) warnings.push(m.text()); });
page.on('pageerror', error => warnings.push(error.message));
await serveKit(page, KIT);
await lab.fitPanel(undefined, 700, 400);

// ----- Le document : les personnes du labo (Personnes), une table de lieux, deux annuaires qui la désignent par leur plan, un annuaire d'une autre table et la copie d'un sous-annuaire.
await seedAnnuaire(lab.frame);
const setup = await lab.frame.evaluate(async () => {
  const api = grist.docApi;
  await api.applyUserActions([
    ['AddTable', 'Directory_Places', [{ id: 'Name', type: 'Text' }, { id: 'Kind', type: 'Text' }, { id: 'Use', type: 'Text' }, { id: 'Capacity', type: 'Int' }]],
    ['AddTable', 'Equipe', [{ id: 'Nom', type: 'Text' }, { id: 'Email', type: 'Text' }]],
    ['AddTable', 'Evenements', [{ id: 'Titre', type: 'Text' }, { id: 'Note', type: 'Text' }]],
  ]);
  await api.applyUserActions([
    ['BulkAddRecord', 'Directory_Places', [null, null, null], { Name: ['Salle Atlas', 'Salle Boréal', 'Bureau 101'], Kind: ['Room', 'Room', 'Room'], Use: ['Meeting', 'Meeting', 'Office'], Capacity: [12, 6, 2] }],
    ['BulkAddRecord', 'Equipe', [null, null], { Nom: ['Ariane Voisin', 'Camille Durand'], Email: ['ariane.voisin@exemple.fr', 'camille.durand@exemple.fr'] }],
    ['AddRecord', 'Evenements', null, { Titre: 'Point budget', Note: 'texte' }],
  ]);
  const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
  const store = new AnnuaireStore({ port: { doc: api }, consent: async () => true });
  const base = { v: 1, name: 'Nom', email: 'Email', columns: ['email'], levels: [], fields: [], relations: [] };
  const plan = { table: 'Directory_Places', office: 'Bureau' };
  const main = await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config: { ...base, title: 'Fonction', phone: 'Tel', manager: 'Responsable', plan, fields: [{ col: 'Contrat', filter: true }] } });
  await store.create({ name: 'Équipe projet', table: 'Equipe', config: { ...base, plan } });
  const parent = (await store.list()).find(each => each.name === main.name);
  const read = await store.read(parent);
  await store.createSub({ name: 'Copie des titulaires', parent, sub: { key: 'Contrat', label: 'Contrat', values: ['Titulaire'] }, read, at: new Date().toISOString() });
  return (await store.list()).map(each => ({ nom: each.name, table: each.table, parent: each.parent }));
});
say('annuaires du document :', setup);
check('le document a trois annuaires dont une copie de sous-annuaire, et deux annuaires désignent la même table de lieux', setup.length === 3 && setup.filter(each => each.parent).length === 1, setup);
await page.waitForTimeout(1000);
await lab.frame.evaluate(() => location.reload());
await page.waitForTimeout(1000);
const frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
if (await frame.locator('.mod').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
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
const rowsOf = table => lab.frame.evaluate(async name => {
  const data = await grist.docApi.fetchTable(name);
  const keys = Object.keys(data).filter(key => key !== 'manualSort');
  return data.id.map((id, i) => Object.fromEntries(keys.map(key => [key, data[key][i]])));
}, table);

// ----- 1. ZN : l'app qui ne déclare rien ne reçoit rien.
say('\n1. ZN, sans `actions.lieux.reference` : rien');
let app = await openProbe('sonde-zn');
await lab.forgetActions();
let seen = await app.evaluate(() => window.sondeZr.places());
check('`lieux` est refusé (GFS_REFUSE), le motif nomme la déclaration', !seen.ok && seen.code === 'GFS_REFUSE' && /actions\.lieux\.reference/.test(seen.message), seen);
const ownColumn = await app.evaluate(() => window.sondeZr.apply([['AddColumn', 'Evenements', 'Lieu', { type: 'Ref:Directory_Places', isFormula: false }]]));
check('la colonne Référence vers les lieux se pose (une colonne simple : permise)', ownColumn.ok, ownColumn);
const meta = await rowsOf('_grist_Tables_column');
const tables = await rowsOf('_grist_Tables');
const tableRow = name => tables.find(row => row.tableId === name).id;
const colRow = (table, col) => meta.find(row => row.parentId === tableRow(table) && row.colId === col).id;
const refusedZn = await app.evaluate(ref => window.sondeZr.apply([['SetDisplayFormula', 'Evenements', null, ref, '$Lieu.Name']]), colRow('Evenements', 'Lieu'));
check('la colonne d\'aide est refusée sans la déclaration (« formules » demandée)', !refusedZn.ok && refusedZn.code === 'GFS_REFUSE' && /formules/.test(refusedZn.message), refusedZn);

// ----- 2. ZP : les lieux.
say('\n2. ZP, avec la déclaration : les tables de lieux du document');
app = await openProbe('sonde-zp');
await lab.forgetActions();
seen = await app.evaluate(() => window.sondeZr.places());
say('lieux donnés :', seen);
check('`lieux` rend une seule table (deux annuaires la désignent, la copie n\'en désigne aucune) : son nom, ses trois colonnes',
  seen.ok && seen.resultat.length === 1 && seen.resultat[0].table === 'Directory_Places' && seen.resultat[0].colonneNom === 'Name' && seen.resultat[0].colonneUsage === 'Use'
  && seen.resultat[0].colonneCapacite === 'Capacity' && seen.resultat[0].nom === 'Annuaire de l’établissement', seen);
check('rien d\'autre que ces cinq clés n\'est dit de l\'annuaire', seen.ok && JSON.stringify(Object.keys(seen.resultat[0]).sort()) === JSON.stringify(['colonneCapacite', 'colonneNom', 'colonneUsage', 'nom', 'table']), seen);
check('la table d\'un annuaire de personnes n\'est pas une table de lieux', seen.ok && !seen.resultat.some(each => ['Personnes', 'Equipe'].includes(each.table)), seen);
check('l\'appel n\'écrit rien dans le document', (await lab.actions()).length === 0, await lab.actions());
const twice = await app.evaluate(() => Promise.all([window.sondeZr.places(), window.sondeZr.places()]));
check('deux demandes en même temps rendent la même liste', twice.every(each => each.ok && each.resultat.length === 1), twice);
const directories = await app.evaluate(() => window.sondeZr.directories());
check('`annuaires` reste refusé : lieux.reference ne donne pas les personnes', !directories.ok && directories.code === 'GFS_REFUSE', directories);

// ----- 3. ZP : la Référence vers les lieux et sa colonne d'aide.
say('\n3. ZP : la colonne Référence vers les lieux et sa colonne d\'aide, sans « formules »');
const metaNow = await rowsOf('_grist_Tables_column');
const tablesNow = await rowsOf('_grist_Tables');
const rowOf = (table, col) => metaNow.find(row => row.parentId === tablesNow.find(each => each.tableId === table).id && row.colId === col).id;
const created = await app.evaluate(name => window.sondeZr.apply([['AddColumn', 'Evenements', 'Salle', { type: 'Ref:Directory_Places', isFormula: false, visibleCol: name }]]), rowOf('Directory_Places', 'Name'));
check('la colonne Référence vers la table des lieux se pose avec la colonne du nom visible', created.ok, created);
const refRow = (await rowsOf('_grist_Tables_column')).find(row => row.colId === 'Salle').id;
const helper = await app.evaluate(ref => window.sondeZr.apply([['SetDisplayFormula', 'Evenements', null, ref, '$Salle.Name']]), refRow);
check('la colonne d\'aide `$Salle.Name` passe sans la capacité « formules » et sans `personnes.reference`', helper.ok, helper);
const afterMeta = await rowsOf('_grist_Tables_column');
const column = afterMeta.find(row => row.id === refRow);
const helperColumn = afterMeta.find(row => row.id === column.displayCol);
check('Grist a posé la colonne d\'aide : displayCol de la Référence, de formule `$Salle.Name`', column.displayCol > 0 && helperColumn && helperColumn.formula === '$Salle.Name', { column, helperColumn });
const atlas = (await rowsOf('Directory_Places')).find(row => row.Name === 'Salle Atlas').id;
const written = await app.evaluate(ref => window.sondeZr.apply([['UpdateRecord', 'Evenements', 1, { Salle: ref }]]), atlas);
check('la ligne du lieu s\'écrit dans la Référence', written.ok, written);
const cell = (await rowsOf('Evenements'))[0];
check('Grist montre le NOM de la salle (la colonne d\'aide), pas le numéro', cell.Salle === atlas && helperColumn && cell[helperColumn.colId] === 'Salle Atlas', { cell, helperColumn });
const createdList = await app.evaluate(name => window.sondeZr.apply([['AddColumn', 'Evenements', 'Salles', { type: 'RefList:Directory_Places', isFormula: false, visibleCol: name }]]), rowOf('Directory_Places', 'Name'));
check('une Liste de références vers les lieux se pose de même', createdList.ok, createdList);
const listRow = (await rowsOf('_grist_Tables_column')).find(row => row.colId === 'Salles').id;
const helperList = await app.evaluate(ref => window.sondeZr.apply([['SetDisplayFormula', 'Evenements', null, ref, '$Salles.Name']]), listRow);
check('sa colonne d\'aide `$Salles.Name` passe de même', helperList.ok, helperList);

// ----- 4. ZP : rien d'autre ne passe.
say('\n4. ZP : toute autre formule reste refusée');
const no = (actions, reason) => app.evaluate(list => window.sondeZr.apply(list), actions).then(result => ({ result, refused: !result.ok && result.code === 'GFS_REFUSE' && reason.test(result.message) }));
const textRow = rowOf('Evenements', 'Titre');
const others = [
  ['une autre formule d\'aide (`$Salle.Name + "x"`)', [['SetDisplayFormula', 'Evenements', null, refRow, '$Salle.Name + "x"']], /formules/],
  ['une formule qui appelle une fonction', [['SetDisplayFormula', 'Evenements', null, refRow, 'UPPER($Salle.Name)']], /formules/],
  ['une colonne de texte (pas une Référence)', [['SetDisplayFormula', 'Evenements', null, textRow, '$Titre.Name']], /Référence/],
  ['une colonne à formule libre', [['AddColumn', 'Evenements', 'Calcul', { type: 'Numeric', isFormula: true, formula: '1 + 1' }]], /formules/],
];
for (const [label, actions, reason] of others) {
  const outcome = await no(actions, reason);
  check(`${label} : refusée`, outcome.refused, outcome.result);
}
const unknown = await no([['SetDisplayFormula', 'Evenements', null, 999999, '$Salle.Name']], /introuvable/);
check('un numéro de colonne que le document ne connaît pas : refusé', unknown.refused, unknown.result);

say('avertissements GFS (attendus : les refus ci-dessus) :', warnings.length);
check('aucun avertissement de GFS en dehors des refus que la sonde a provoqués', warnings.every(text => /refusé \(GFS_REFUSE\)/.test(text)), warnings);
await lab.browser.close();
