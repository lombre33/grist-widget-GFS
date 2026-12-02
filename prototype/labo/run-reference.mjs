// L'avenant « Personne » de Calendrier+ (contrats 5.4 point 17, 3.4 point 9, 2.7 point 8 ; réponse du porteur du 02/12, « formule limitée »), dans un vrai Grist (grist-static), à 700 × 400, à la
// vraie souris, avec le VRAI client du kit (0.38.0 : `GfsLink.directories`, `choosePerson`) et le vrai script d'API de Grist. Deux sondes de la même page (labo/sondes/zr-reference/) : ZR déclare
// `actions.personnes.reference`, ZN ne la déclare pas.
//   1. ZN : `annuaires` refusé (`GFS_REFUSE`) ; `choisirPersonne` rend ses cinq textes, sans `table` ni `ligne` ; la colonne d'aide `SetDisplayFormula` reste refusée (« formules »).
//   2. ZR : `annuaires` rend les annuaires principaux (le nom de la table, la colonne du nom quand elle est simple, null pour un prénom à part), jamais un sous-annuaire ; rien ne s'écrit.
//   3. ZR : la personne choisie à la souris porte la table et la ligne de son annuaire (la vraie ligne du document : relue) ; la copie d'un sous-annuaire, null et null ; « Annuler » rend null.
//   4. ZR : la colonne Référence vers l'annuaire (une Référence, puis une Liste de références) se pose (`AddColumn`, `visibleCol`), puis sa colonne d'aide `SetDisplayFormula` `$colonne.Nom` passe SANS
//      `formules` : Grist montre alors le nom.
//   5. ZR : toute autre formule d'aide, une colonne qui n'est pas une Référence et une Référence vers une table que l'app ne lit pas restent refusées ; une colonne à formule aussi.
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
const run = `reference-${lang}-${scheme}`;
const WORDS = lang === 'fr' ? { choose: 'Choisir', cancel: 'Annuler', title: 'Personne de l’événement' } : { choose: 'Choose', cancel: 'Cancel', title: 'The event’s person' };
const ALWAYS = ['sonde-zr', 'sonde-zn'].map(id => probeDeclares(id, { permanente: true }));
const PAGE = /zr-reference\/index\.html/;

const lab = await startLab({ lang, colorScheme: scheme, probes: true, patches: ALWAYS });
const { page } = lab;
const warnings = [];
page.on('console', m => { if (m.type() === 'warning' && isGfsWarning(m.text())) warnings.push(m.text()); });
page.on('pageerror', error => warnings.push(error.message));
await serveKit(page, KIT);
await lab.fitPanel(undefined, 700, 400);

// ----- Le document : les 18 personnes du labo (Personnes), deux autres annuaires (Équipe projet, Prénom et nom), un sous-annuaire (la copie des titulaires) et une table d'événements.
await seedAnnuaire(lab.frame);
const setup = await lab.frame.evaluate(async () => {
  const api = grist.docApi;
  await api.applyUserActions([
    ['AddTable', 'Equipe', [{ id: 'Nom', type: 'Text' }, { id: 'Email', type: 'Text' }]],
    ['AddTable', 'Contacts', [{ id: 'Prenom', type: 'Text' }, { id: 'Nom', type: 'Text' }, { id: 'Email', type: 'Text' }]],
    ['AddTable', 'Evenements', [{ id: 'Titre', type: 'Text' }, { id: 'Note', type: 'Text' }]],
  ]);
  await api.applyUserActions([
    ['BulkAddRecord', 'Equipe', [null, null], { Nom: ['Ariane Voisin', 'Camille Durand'], Email: ['ariane.voisin@exemple.fr', 'camille.durand@exemple.fr'] }],
    ['BulkAddRecord', 'Contacts', [null, null], { Prenom: ['Léo', 'Maya'], Nom: ['Marin', 'Perret'], Email: ['leo.marin@exemple.fr', 'maya.perret@exemple.fr'] }],
    ['AddRecord', 'Evenements', null, { Titre: 'Point budget', Note: 'texte' }],
  ]);
  const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
  const store = new AnnuaireStore({ port: { doc: api }, consent: async () => true });
  const base = { v: 1, name: 'Nom', email: 'Email', columns: ['email'], levels: [], fields: [] };
  const main = await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config: { ...base, title: 'Fonction', phone: 'Tel', manager: 'Responsable', relations: [], fields: [{ col: 'Contrat', filter: true }] } });
  await store.create({ name: 'Équipe projet', table: 'Equipe', config: { ...base, relations: [] } });
  await store.create({ name: 'Prénom et nom', table: 'Contacts', config: { ...base, first: 'Prenom', relations: [] } });
  const parent = (await store.list()).find(each => each.name === main.name);
  const read = await store.read(parent);
  await store.createSub({ name: 'Copie des titulaires', parent, sub: { key: 'Contrat', label: 'Contrat', values: ['Titulaire'] }, read, at: new Date().toISOString() });
  return (await store.list()).map(each => ({ nom: each.name, table: each.table, parent: each.parent }));
});
say('annuaires du document :', setup);
check('le document a quatre annuaires, dont une copie de sous-annuaire (même table que son annuaire)', setup.length === 4 && setup.filter(each => each.parent).length === 1, setup);
await page.waitForTimeout(1000);
await lab.frame.evaluate(() => location.reload());
await page.waitForTimeout(1000);
let frame = await lab.gfsFrame(/access=full/);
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
// Une table du document, relue par la sonde ; un tableau de lignes { colonne: valeur }.
const rowsOf = table => lab.frame.evaluate(async name => {
  const data = await grist.docApi.fetchTable(name);
  const keys = Object.keys(data).filter(key => key !== 'manualSort');
  return data.id.map((id, i) => Object.fromEntries(keys.map(key => [key, data[key][i]])));
}, table);
const pick = frame.locator('.mod.an-pk');
const listed = async () => (await pick.locator('.an-pk-row').allInnerTexts()).map(text => text.replace(/\s+/g, ' ').trim());
const chooseIn = async (app, who, group) => {
  const asked = app.evaluate(title => window.sondeZr.choosePerson(title), WORDS.title);
  await pick.waitFor({ state: 'visible' });
  await page.waitForTimeout(600);
  if (group) {
    await pick.locator('.an-pk-from').click();
    await frame.locator('.mod.pk').getByText(group, { exact: false }).first().click();
    await page.waitForTimeout(400);
    say('(liste de', group, ':', (await listed()).length, 'personnes)');
  }
  await pick.locator('.an-pk-row', { hasText: who }).first().click({ timeout: 8000 }).catch(async error => { await shot(`erreur-${who}`); say('(rangées vues :', await listed(), ')'); throw error; });
  await pick.getByRole('button', { name: WORDS.choose, exact: true }).click();
  await pick.waitFor({ state: 'hidden' });
  return asked;
};

// ----- 1. ZN : l'app qui ne déclare pas `reference` ne reçoit rien de plus.
say('\n1. ZN, sans `actions.personnes.reference` : rien de plus que le point 16');
let app = await openProbe('sonde-zn');
await lab.forgetActions();
let seen = await app.evaluate(() => window.sondeZr.directories());
check('`annuaires` est refusé (GFS_REFUSE), le motif nomme la déclaration', !seen.ok && seen.code === 'GFS_REFUSE' && /actions\.personnes\.reference/.test(seen.message), seen);
const askedRaw = app.evaluate(title => window.sondeZr.raw('choisirPersonne', { titre: title }), WORDS.title);
await pick.waitFor({ state: 'visible' });
await page.waitForTimeout(600);
await pick.locator('.an-pk-row', { hasText: 'Camille Durand' }).first().click();
await pick.getByRole('button', { name: WORDS.choose, exact: true }).click();
await pick.waitFor({ state: 'hidden' });
let answer = await askedRaw;
check('la réponse de GFS garde ses cinq textes, sans `table` ni `ligne`', answer.ok && JSON.stringify(Object.keys(answer.data).sort()) === JSON.stringify(['annuaire', 'email', 'nom', 'telephone', 'titre']), answer);
const ownColumn = await app.evaluate(() => window.sondeZr.apply([['AddColumn', 'Evenements', 'Personne', { type: 'RefList:Personnes', isFormula: false }]]));
check('la colonne Référence se pose (une colonne simple : permise)', ownColumn.ok, ownColumn);
const meta = await rowsOf('_grist_Tables_column');
const tables = await rowsOf('_grist_Tables');
const tableRow = name => tables.find(row => row.tableId === name).id;
const colRow = (table, col) => meta.find(row => row.parentId === tableRow(table) && row.colId === col).id;
const refusedZn = await app.evaluate(ref => window.sondeZr.apply([['SetDisplayFormula', 'Evenements', null, ref, '$Personne.Nom']]), colRow('Evenements', 'Personne'));
check('la colonne d\'aide est refusée sans la déclaration (« formules » demandée)', !refusedZn.ok && refusedZn.code === 'GFS_REFUSE' && /formules/.test(refusedZn.message), refusedZn);
check('GFS n\'a rien écrit de lui-même pendant ces appels (seule la colonne de l\'app)', (await lab.actions()).every(line => /^(AddColumn|AddRecord|UpdateRecord) /.test(line) || /Evenements/.test(line)), await lab.actions());

// ----- 2. ZR : les annuaires.
say('\n2. ZR, avec la déclaration : les annuaires du document');
await rowsOf('Evenements');
app = await openProbe('sonde-zr');
await lab.forgetActions();
seen = await app.evaluate(() => window.sondeZr.directories());
say('annuaires donnés :', seen);
check('`annuaires` rend trois annuaires principaux, dans l\'ordre de la liste, sans leur définition', seen.ok && seen.resultat.length === 3 && seen.resultat.every(each => JSON.stringify(Object.keys(each).sort()) === JSON.stringify(['colonneNom', 'nom', 'table'])), seen);
check('le premier : sa table et la colonne du nom (une colonne simple)', seen.ok && seen.resultat[0].table === 'Personnes' && seen.resultat[0].colonneNom === 'Nom' && seen.resultat[0].nom === 'Annuaire de l’établissement', seen.resultat && seen.resultat[0]);
check('le deuxième aussi', seen.ok && seen.resultat[1].table === 'Equipe' && seen.resultat[1].colonneNom === 'Nom', seen.resultat && seen.resultat[1]);
check('un prénom à part : pas de colonne du nom (null)', seen.ok && seen.resultat[2].table === 'Contacts' && seen.resultat[2].colonneNom === null, seen.resultat && seen.resultat[2]);
check('la copie d\'un sous-annuaire n\'y est pas (elle n\'a pas de table à viser)', seen.ok && !seen.resultat.some(each => /Copie/.test(each.nom)), seen.resultat);
check('l\'appel n\'écrit rien dans le document', (await lab.actions()).length === 0, await lab.actions());
const twice = await app.evaluate(() => Promise.all([window.sondeZr.directories(), window.sondeZr.directories()]));
check('deux demandes en même temps rendent la même liste', twice.every(each => each.ok && each.resultat.length === 3), twice);

// ----- 3. ZR : la personne choisie porte sa table et sa ligne.
say('\n3. ZR : la personne choisie à la souris');
const camilleRow = (await rowsOf('Personnes')).find(row => row.Nom === 'Camille Durand').id;
const arianeRow = (await rowsOf('Equipe')).find(row => row.Nom === 'Ariane Voisin').id;
const otherRow = (await rowsOf('Personnes')).find(row => row.Nom === 'Hélène Marchetti').id;
const merged = app.evaluate(title => window.sondeZr.choosePerson(title), WORDS.title);
await pick.waitFor({ state: 'visible' });
await page.waitForTimeout(600);
const mergedList = await listed();
say('« Tous mes annuaires » :', mergedList.length, 'personnes');
await shot('1-tous-les-annuaires');
await pick.locator('.an-pk-row', { hasText: 'Camille Durand' }).first().click();
await pick.getByRole('button', { name: WORDS.choose, exact: true }).click();
await pick.waitFor({ state: 'hidden' });
answer = await merged;
check('une personne citée par deux annuaires : la table et la ligne du premier (Personnes), la vraie ligne du document', answer.ok && answer.resultat.table === 'Personnes' && answer.resultat.ligne === camilleRow, { answer, camilleRow });
const direct = await chooseIn(app, 'Ariane Voisin', 'Équipe projet');
answer = await direct;
check('une personne d\'un seul annuaire (choisi dans la liste) : sa table et sa ligne', answer.ok && answer.resultat.table === 'Equipe' && answer.resultat.ligne === arianeRow && answer.resultat.nom === 'Ariane Voisin', { answer, arianeRow });
check('les cinq textes sont toujours là', answer.ok && answer.resultat.email === 'ariane.voisin@exemple.fr' && answer.resultat.annuaire === 'Équipe projet', answer);
const sub = await chooseIn(app, 'Camille Durand', 'Copie des titulaires');
answer = await sub;
check('la copie d\'un sous-annuaire : la personne, mais ni table ni ligne (null et null)', answer.ok && answer.resultat.nom === 'Camille Durand' && answer.resultat.table === null && answer.resultat.ligne === null, answer);
const cancelled = app.evaluate(title => window.sondeZr.choosePerson(title), WORDS.title);
await pick.waitFor({ state: 'visible' });
await pick.getByRole('button', { name: WORDS.cancel, exact: true }).click();
await pick.waitFor({ state: 'hidden' });
answer = await cancelled;
check('« Annuler » rend null', answer.ok && answer.resultat === null, answer);
check('aucun de ces choix n\'écrit dans le document', (await lab.actions()).length === 0, await lab.actions());

// ----- 4. ZR : la Référence vers l'annuaire et sa colonne d'aide.
say('\n4. ZR : la colonne Référence et sa colonne d\'aide, sans « formules »');
const metaNow = await rowsOf('_grist_Tables_column');
const tablesNow = await rowsOf('_grist_Tables');
const rowOf = (table, col) => metaNow.find(row => row.parentId === tablesNow.find(each => each.tableId === table).id && row.colId === col).id;
const created = await app.evaluate(nom => window.sondeZr.apply([['AddColumn', 'Evenements', 'Intervenant', { type: 'Ref:Personnes', isFormula: false, visibleCol: nom }]]), rowOf('Personnes', 'Nom'));
check('la colonne Référence vers la table de l\'annuaire se pose avec la colonne du nom visible', created.ok, created);
const refRow = (await rowsOf('_grist_Tables_column')).find(row => row.colId === 'Intervenant').id;
const before = (await rowsOf('_grist_Tables_column')).filter(row => /gristHelper/.test(row.colId)).length;
const helper = await app.evaluate(ref => window.sondeZr.apply([['SetDisplayFormula', 'Evenements', null, ref, '$Intervenant.Nom']]), refRow);
check('la colonne d\'aide `$Intervenant.Nom` passe sans la capacité « formules »', helper.ok, helper);
const afterMeta = await rowsOf('_grist_Tables_column');
const column = afterMeta.find(row => row.id === refRow);
const helperColumn = afterMeta.find(row => row.id === column.displayCol);
check('Grist a posé la colonne d\'aide : displayCol de la Référence, de formule `$Intervenant.Nom`', column.displayCol > 0 && helperColumn && helperColumn.formula === '$Intervenant.Nom' && afterMeta.filter(row => /gristHelper/.test(row.colId)).length === before + 1, { displayCol: column.displayCol, helper: helperColumn && helperColumn.formula });
const written = await app.evaluate(ref => window.sondeZr.apply([['UpdateRecord', 'Evenements', 1, { Intervenant: ref }]]), camilleRow);
check('la ligne de la personne choisie s\'écrit dans la Référence', written.ok, written);
const cell = (await rowsOf('Evenements'))[0];
const display = helperColumn ? cell[helperColumn.colId] : null;
check('Grist montre le NOM de la personne (la colonne d\'aide), pas le numéro', cell.Intervenant === camilleRow && display === 'Camille Durand', { cell, display });
// Plusieurs personnes par événement (Calendrier+ pose une Liste de références) : la même colonne d'aide, `$Equipe.Nom`, sur une `RefList:`.
const createdList = await app.evaluate(nom => window.sondeZr.apply([['AddColumn', 'Evenements', 'Equipe', { type: 'RefList:Personnes', isFormula: false, visibleCol: nom }]]), rowOf('Personnes', 'Nom'));
check('une Liste de références vers la table de l\'annuaire se pose de même', createdList.ok, createdList);
const listRow = (await rowsOf('_grist_Tables_column')).find(row => row.colId === 'Equipe').id;
const helperList = await app.evaluate(ref => window.sondeZr.apply([['SetDisplayFormula', 'Evenements', null, ref, '$Equipe.Nom']]), listRow);
check('sa colonne d\'aide `$Equipe.Nom` passe de même, sans `formules`', helperList.ok, helperList);
await app.evaluate(([ref, rows]) => window.sondeZr.apply([['UpdateRecord', 'Evenements', 1, { Equipe: ['L', ...rows] }]]), [listRow, [camilleRow, otherRow]]);
const listColumn = (await rowsOf('_grist_Tables_column')).find(row => row.id === listRow);
const listHelper = (await rowsOf('_grist_Tables_column')).find(row => row.id === listColumn.displayCol);
const listCell = (await rowsOf('Evenements'))[0];
check('Grist montre les noms des personnes de la liste (la colonne d\'aide), pas les numéros', Boolean(listHelper) && JSON.stringify(listCell[listHelper.colId]).includes('Camille Durand') && JSON.stringify(listCell[listHelper.colId]).includes('Hélène Marchetti'), { listCell, helper: listHelper && listHelper.formula });
await shot('2-reference-posee');

// ----- 5. ZR : rien d'autre ne passe.
say('\n5. ZR : toute autre formule reste refusée');
const no = (actions, reason) => app.evaluate(list => window.sondeZr.apply(list), actions).then(result => ({ result, refused: !result.ok && result.code === 'GFS_REFUSE' && reason.test(result.message) }));
const textRow = rowOf('Evenements', 'Titre');
const others = [
  ['une autre formule d\'aide (`$Intervenant.Nom + "x"`)', [['SetDisplayFormula', 'Evenements', null, refRow, '$Intervenant.Nom + "x"']], /formules/],
  ['une formule qui appelle une fonction', [['SetDisplayFormula', 'Evenements', null, refRow, 'UPPER($Intervenant.Nom)']], /formules/],
  ['une colonne de texte (pas une Référence)', [['SetDisplayFormula', 'Evenements', null, textRow, '$Titre.Nom']], /Référence/],
  ['une colonne à formule libre', [['AddColumn', 'Evenements', 'Calcul', { type: 'Numeric', isFormula: true, formula: '1 + 1' }]], /formules/],
];
for (const [label, actions, reason] of others) {
  const outcome = await no(actions, reason);
  check(`${label} : refusée`, outcome.refused, outcome.result);
}
const toGfs = await app.evaluate(() => window.sondeZr.apply([['AddColumn', 'Evenements', 'Cachee', { type: 'Ref:GFS_Filing', isFormula: false }]]));
if (toGfs.ok) {
  const hidden = (await rowsOf('_grist_Tables_column')).find(row => row.colId === 'Cachee').id;
  const outcome = await no([['SetDisplayFormula', 'Evenements', null, hidden, '$Cachee.User']], /ne lit pas|réservée/);
  check('une Référence vers une table de GFS : la colonne d\'aide est refusée', outcome.refused, outcome.result);
} else {
  check('une Référence vers une table de GFS : la colonne elle-même est refusée (la table n\'est pas à l\'app)', toGfs.code === 'GFS_REFUSE', toGfs);
}
const unknown = await no([['SetDisplayFormula', 'Evenements', null, 999999, '$Intervenant.Nom']], /introuvable/);
check('un numéro de colonne que le document ne connaît pas : refusé', unknown.refused, unknown.result);

say('avertissements GFS (attendus : les refus ci-dessus) :', warnings.length);
check('aucun avertissement de GFS en dehors des refus que la sonde a provoqués', warnings.every(text => /refusé \(GFS_REFUSE\)/.test(text)), warnings);
await lab.browser.close();
