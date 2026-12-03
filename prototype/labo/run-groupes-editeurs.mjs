// « Personnes d'un groupe » (03/12, suite des groupes de l'organigramme : « qui modifie les fiches » accepte un groupe ; js/annuaire/annuaire-lock.js, `groupLines`) dans
// un VRAI Grist (`GRIST_MULTI=1 bash vrai-serveur.sh`), avec les plans de GFS tels qu'ils partent : chaque personne a sa session et sa page ouverte (lab-observe.mjs : l'ordre de
// recharger, les lignes qui arrivent en direct).
//   1. un groupe de l'organigramme, puis le verrou réel qui désigne ce groupe : la colonne d'aide des éditeurs relit la ligne du groupe par son nom (rien ne recharge), les
//      règles s'écrivent (la page de tout le monde recharge, une fois) ;
//   2. les personnes du groupe modifient toutes les fiches, les autres aucune ; personne ne change sa place (la protection des niveaux tient) ;
//   3. une personne change de service : ses droits suivent, en direct, sans recharger sa page ;
//   4. le groupe supprimé n'ouvre plus aucune fiche ; sans la table des groupes, le calcul ne casse pas (ni erreur de formule, ni droit donné) ;
//   5. le prix : ajouter 200 personnes au groupe, avec et sans le groupe désigné.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-groupes-editeurs.mjs
import { chromium, say, check, constat } from './lab-common.mjs';
import { login, newDocument, share, applyAs, rowsOf, columnar, GRIST } from './lab-multi.mjs';
import { watch, summary, sayWatch, short, sleep, fresh } from './lab-observe.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { groupColumns, GROUPS_TABLE } from '../js/sharing/sharing-model.js';
import { schemaOf } from '../js/annuaire/annuaire-schema.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { buildPeople, buildTree, findNode } from '../js/annuaire/annuaire-model.js';
import { lockSpec, planLock, lockState, EDITORS_COLUMN } from '../js/annuaire/annuaire-lock.js';
import { planOrgGroup } from '../js/annuaire/annuaire-group-plan.js';

const { t } = createI18n('fr');
const sayKey = key => t(`an.lock.note.${key}`);
const OWNER = 'owner@example.com', ANA = 'ana@example.com', BOB = 'bob@example.com', CLEO = 'cleo@example.com', ELI = 'eli@example.com', DAN = 'dan@example.com';
const SEP = '\u001f';
const LEVELS = [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }];
const GROUP = { name: 'Ressources › Finances', node: `${SEP}0:Ressources${SEP}1:Finances`, scope: 'below' };
const config = edit => readConfig({ name: 'Name', email: 'Email', levels: LEVELS, edit });

const STRUCTURES = [['Ressources', 'Finances'], ['Ressources', 'RH'], ['Recherche', 'Finances']];
const PEOPLE = [['Ana', ANA, 1, 'Paie'], ['Bob', BOB, 1, 'Budget'], ['Cleo', CLEO, 2, 'Recrutement'], ['Eli', ELI, 3, 'Paie'], ['Dan', DAN, 1, '']];

const owner = await login(OWNER);
const accounts = Object.fromEntries(await Promise.all([ANA, BOB, CLEO, ELI, DAN].map(async email => [email, await login(email)])));
const docId = await newDocument(owner, `Groupe qui modifie ${new Date().toISOString()}`);
const into = actions => applyAs(owner, docId, actions);
const ok = answer => answer.status === 200;
check('les cinq comptes ont accès au document', ok(await share(owner, docId, Object.fromEntries(Object.keys(accounts).map(email => [email, 'editors'])))));

// ---------- le document : un annuaire, la table des groupes, sans règle ----------
const oldGroups = groupColumns().filter(column => !['Node', 'Scope'].includes(column.id)).map(({ id, type, isFormula, formula }) => ({ id, type, ...(isFormula ? { isFormula, formula } : {}) }));
const built = await into([['AddTable', 'Structures', [{ id: 'Pole', type: 'Text' }, { id: 'Direction', type: 'Text' }]],
  ['AddTable', 'People', [{ id: 'Name', type: 'Text' }, { id: 'Email', type: 'Text' }, { id: 'Structure', type: 'Ref:Structures' }, { id: 'Service', type: 'Text' }, { id: 'Phone', type: 'Text' }]],
  ['AddTable', GROUPS_TABLE, oldGroups],
  ['BulkAddRecord', 'Structures', STRUCTURES.map((_, i) => i + 1), { Pole: STRUCTURES.map(row => row[0]), Direction: STRUCTURES.map(row => row[1]) }],
  ['BulkAddRecord', 'People', PEOPLE.map((_, i) => i + 1), { Name: PEOPLE.map(row => row[0]), Email: PEOPLE.map(row => row[1]), Structure: PEOPLE.map(row => row[2]),
    Service: PEOPLE.map(row => row[3]) }]]);
check('le document : un annuaire (Ana, Bob et Dan en « Ressources › Finances », Cleo en RH, Eli à la Recherche) et la table des groupes', ok(built), built.text);

async function existing() {
  const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(owner, docId, name)));
  return { resources, rules, tables, columns, schema: schemaOf(columnar(tables), columnar(columns)) };
}
const groupState = async () => {
  const rows = (await rowsOf(owner, docId, GROUPS_TABLE)) || [];
  const state = await existing();
  const table = state.tables.find(row => row.tableId === GROUPS_TABLE);
  return { rows, columns: new Set(state.columns.filter(column => column.parentId === table.id).map(column => column.colId)) };
};
const treeOf = async cfg => {
  const state = await existing();
  const grid = { People: columnar(await rowsOf(owner, docId, 'People')), Structures: columnar(await rowsOf(owner, docId, 'Structures')) };
  return buildTree(buildPeople(cfg, 'People', grid, state.schema), cfg.levels, 'Racine');
};
const listOf = cell => (Array.isArray(cell) ? (cell[0] === 'L' ? cell.slice(1) : cell) : []);
const personRow = async email => (await rowsOf(owner, docId, 'People')).find(row => row.Email === email);

// ---------- les pages ouvertes ----------
const org = (await owner.call('GET', `/api/docs/${docId}`)).json.workspace.org.domain;
const url = `${GRIST}/o/${org}/doc/${docId}`;
const browser = await chromium.launch();
const watchers = [];
for (const email of [ANA, ELI, CLEO]) watchers.push(await watch(browser, email, url, 'People'));
const event = async (label, run) => {
  for (const watcher of watchers) watcher.log = fresh();
  const answer = await run();
  await sleep(4000);
  const seen = Object.fromEntries(watchers.map(watcher => [short(watcher.email), summary(watcher)]));
  say(`  ${label} [${answer.status ?? ''}]`);
  say(`      ${sayWatch(watchers, seen)}`);
  return { answer, seen };
};
const anyReload = seen => Object.values(seen).some(one => one.reload);
const allReload = seen => Object.values(seen).every(one => one.reload);

// ---------- 1. le groupe de l'organigramme, puis le verrou qui le désigne ----------
say('--- 1. le groupe « Ressources › Finances », puis le verrou réel qui le désigne ---');
const cfgOrg = config({});
const state0 = await existing();
const groups0 = await groupState();
const tree = await treeOf(cfgOrg);
const node = findNode(tree, GROUP.node);
const made = planOrgGroup({ raw: state0, groupRows: groups0.rows, groupColumns: groups0.columns, table: 'People', config: cfgOrg, schema: state0.schema, name: GROUP.name, node: node.id,
  scope: 'below', say: sayKey });
check('le plan du groupe est prêt', made.ok, made.reason);
await into([...made.helpers, ...made.group]);
const protection = planLock(await existing(), made.spec, sayKey);
check('la protection des groupes s\'écrit (la colonne du nœud, puis les règles des niveaux)', ok(await into(protection.actions)), protection.reason);
await sleep(6000); // les pages rechargent pour ces règles : on attend qu'elles aient fini avant de compter les rechargements de l'étape suivante

const edit = { group: GROUP };
const state1 = await existing();
const spec = lockSpec({ table: 'People', config: config(edit), schema: state1.schema, groups: true });
check('le verrou qui désigne le groupe : la colonne des éditeurs relit la ligne du groupe par son nom, la table se ferme aux autres', spec.ok && spec.group === GROUP.name &&
  spec.editors && /GFS_Groups\.lookupOne\(NameL=str\("Ressources › Finances"\)/.test(spec.helpers.find(each => each.id === EDITORS_COLUMN).formula), spec.reason);
const helpersPlan = planLock(state1, spec, sayKey);
check('le plan demande d\'abord la colonne d\'aide', helpersPlan.reason === 'no-helper' && helpersPlan.columns.some(action => action[2] === EDITORS_COLUMN), helpersPlan.reason);
const stepA = await event('1a. la colonne d\'aide des éditeurs (une formule : rien à recharger)', () => into(helpersPlan.columns));
check('Grist accepte la formule, personne ne recharge', ok(stepA.answer) && !anyReload(stepA.seen), stepA.answer.text || stepA.seen);
const people = await rowsOf(owner, docId, 'People');
const wanted = listOf((await groupState()).rows.find(row => row.Name === GROUP.name).Members).slice().sort();
check('la colonne des éditeurs donne, pour chaque fiche, les personnes du groupe', people.every(row => JSON.stringify(listOf(row[EDITORS_COLUMN]).slice().sort()) === JSON.stringify(wanted)) &&
  wanted.length === 3, { wanted, first: listOf(people[0][EDITORS_COLUMN]) });
const stepB = await event('1b. les règles du verrou (Grist les écrit : la page de tout le monde recharge, une fois)', async () => into(planLock(await existing(), spec, sayKey).actions));
check('Grist accepte la liasse', ok(stepB.answer), stepB.answer.text);
check('tout le monde recharge, une seule fois', allReload(stepB.seen), stepB.seen);
const state2 = await existing();
check('GFS relit l\'état : le verrou est posé, à jour', lockState(state2, spec, sayKey) === 'current', lockState(state2, spec, sayKey));

// ---------- 2. les personnes du groupe modifient, les autres non ----------
say('--- 2. les personnes du groupe modifient toutes les fiches ; les autres aucune ---');
const rowOf = Object.fromEntries(await Promise.all([ANA, BOB, CLEO, ELI, DAN].map(async email => [email, (await personRow(email)).id])));
const phone = (who, whom, value) => applyAs(accounts[who], docId, [['UpdateRecord', 'People', rowOf[whom], { Phone: value }]]);
check('Ana (du groupe) modifie la fiche de Bob (du groupe)', ok(await phone(ANA, BOB, '01')));
check('Ana modifie aussi celle de Cleo (RH : pas du groupe) : « toutes les fiches »', ok(await phone(ANA, CLEO, '02')));
check('Ana modifie celle d\'Eli (une autre direction)', ok(await phone(ANA, ELI, '03')));
check('Cleo (pas du groupe) ne modifie la fiche de personne : ni celle d\'Ana', (await phone(CLEO, ANA, '04')).status === 403);
check('ni la sienne (« chacun sa fiche » n\'est pas allumé)', (await phone(CLEO, CLEO, '05')).status === 403);
check('Eli (pas du groupe) non plus', (await phone(ELI, BOB, '06')).status === 403);
const place = (who, whom, fields) => applyAs(accounts[who], docId, [['UpdateRecord', 'People', rowOf[whom], fields]]);
check('Ana ne change ni sa place ni celle d\'une autre (le service est réservé aux propriétaires)', (await place(ANA, ANA, { Service: 'Recrutement' })).status === 403 &&
  (await place(ANA, CLEO, { Service: 'Paie' })).status === 403);
check('ni la structure', (await place(ANA, CLEO, { Structure: 1 })).status === 403);
check('ni l\'adresse (elle se rangerait dans un autre groupe)', (await place(ANA, BOB, { Email: 'autre@example.com' })).status === 403);
check('le propriétaire garde la main sur les colonnes de niveau', ok(await applyAs(owner, docId, [['UpdateRecord', 'People', rowOf[ANA], { Service: 'Paie' }]])));
check('le propriétaire modifie toujours toutes les fiches', ok(await applyAs(owner, docId, [['UpdateRecord', 'People', rowOf[CLEO], { Phone: '07' }]])));

// ---------- 3. une personne change de service : ses droits suivent, en direct ----------
say('--- 3. Dan quitte « Finances », Cleo y entre : les droits suivent, sans recharger ---');
const leave = await event('3a. Dan (du groupe) est rangé en RH', () => into([['UpdateRecord', 'People', rowOf[DAN], { Structure: 2 }]]));
check('personne ne recharge', !anyReload(leave.seen), leave.seen);
check('Dan ne modifie plus les fiches (il a quitté le groupe)', (await phone(DAN, BOB, '08')).status === 403);
const join = await event('3b. Cleo est rangée en « Ressources › Finances »', () => into([['UpdateRecord', 'People', rowOf[CLEO], { Structure: 1, Service: 'Budget' }]]));
check('personne ne recharge', !anyReload(join.seen), join.seen);
check('Cleo modifie désormais la fiche d\'Ana (elle est entrée dans le groupe)', ok(await phone(CLEO, ANA, '09')));
const memberRows = listOf((await personRow(BOB))[EDITORS_COLUMN]).slice().sort();
check('la colonne des éditeurs suit : Ana, Bob et Cleo, plus Dan', JSON.stringify(memberRows) === JSON.stringify([ANA, BOB, CLEO]), memberRows);

// ---------- 4. le groupe supprimé n'ouvre plus rien ----------
say('--- 4. le groupe supprimé n\'ouvre plus aucune fiche ---');
const groupId = (await groupState()).rows.find(row => row.Name === GROUP.name).id;
const gone = await event('4a. le propriétaire supprime le groupe', () => into([['RemoveRecord', GROUPS_TABLE, groupId]]));
check('personne ne recharge', !anyReload(gone.seen), gone.seen);
check('Ana ne modifie plus la fiche de Bob : le groupe n\'existe plus', (await phone(ANA, BOB, '10')).status === 403);
const noEditors = listOf((await personRow(BOB))[EDITORS_COLUMN]);
check('la colonne des éditeurs est vide (aucune erreur de formule)', noEditors.length === 0, noEditors);
const columnsNow = (await existing()).columns.find(column => column.colId === EDITORS_COLUMN);
check('la formule n\'est pas en erreur', !/Error|#/.test(JSON.stringify((await personRow(BOB))[EDITORS_COLUMN] ?? '')), (await personRow(BOB))[EDITORS_COLUMN]);
check('le propriétaire modifie toujours', ok(await applyAs(owner, docId, [['UpdateRecord', 'People', rowOf[BOB], { Phone: '11' }]])) && Boolean(columnsNow));

// ---------- 5. le prix ----------
say('--- 5. ce que cela coûte : ajouter 200 personnes au groupe ---');
const recreated = planOrgGroup({ raw: await existing(), groupRows: (await groupState()).rows, groupColumns: (await groupState()).columns, table: 'People', config: config(edit),
  schema: (await existing()).schema, name: GROUP.name, node: node.id, scope: 'below', say: sayKey });
check('le groupe se recrée sans rien poser de plus', recreated.ok && !recreated.rules, recreated.reason);
await into([...recreated.helpers, ...recreated.group]);
const add = count => into([['BulkAddRecord', 'People', Array(count).fill(null), { Name: Array.from({ length: count }, (_, i) => `N${Date.now()}${i}`),
  Email: Array.from({ length: count }, (_, i) => `n${Date.now()}${i}@example.org`), Structure: Array(count).fill(1), Service: Array(count).fill('Paie') }]]);
const timed = async () => { const from = Date.now(); const answer = await add(200); return { answer, ms: Date.now() - from }; };
const membersNow = async () => listOf((await personRow(ANA))[EDITORS_COLUMN]).length;
const runs = [];
for (const round of [1, 2, 3]) {
  const one = await timed();
  runs.push({ round, ms: one.ms, group: await membersNow() });
  check(`200 personnes s'ajoutent au groupe désigné (tour ${round})`, ok(one.answer), one.answer.text);
}
const stateEnd = await existing();
const without = lockSpec({ table: 'People', config: config({ self: true }), schema: stateEnd.schema, groups: true });
await into(planLock(stateEnd, without, sayKey).actions);
await sleep(3000);
const noGroup = await timed();
constat('l\'ajout de 200 personnes, groupe désigné (taille du groupe : temps), puis sans groupe', true,
  `${runs.map(run => `${run.group} : ${run.ms} ms`).join(' ; ')} ; sans groupe, ${((await rowsOf(owner, docId, 'People')).length)} fiches : ${noGroup.ms} ms`);
say(`  200 personnes ajoutées, groupe désigné : ${runs.map(run => `${run.group} membres ${run.ms} ms`).join(', ')} ; sans groupe : ${noGroup.ms} ms`);

await browser.close();
say(process.exitCode ? 'ÉCHEC (voir plus haut)' : 'Tout est vérifié.');
