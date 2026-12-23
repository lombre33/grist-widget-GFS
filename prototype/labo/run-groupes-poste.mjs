// Le groupe d'un poste et la garde de création (22/12, « Groupe par poste », choix du porteur « Poste et garde ») dans un VRAI Grist (`GRIST_MULTI=1 bash vrai-serveur.sh`),
// avec les plans de GFS tels qu'ils partent (js/annuaire/annuaire-group-poste-plan.js) : chaque personne a sa session et sa page ouverte (lab-observe.mjs : l'ordre de
// recharger, les lignes qui arrivent en direct). Le modèle est celui du porteur : Personnel (une colonne Poste, référence vers Postes), Postes (une référence vers
// Structure), Structure.
//   1. le premier groupe : la ligne se pose sans recharger personne ; les règles (la protection du poste, la garde de création) rechargent tout le monde une fois ; les
//      membres sont les titulaires du poste ; un poste vacant donne un groupe vide, sans erreur ;
//   2. la protection tient : une éditrice ne change ni son adresse ni son poste, mais son téléphone ;
//   3. la garde ferme le trou mesuré le 22/12 : créer une fiche à son adresse avec le poste voulu est refusé ; créer une fiche sans poste reste permis, comme l'affecter reste refusé ;
//      le propriétaire crée avec poste ;
//   4. « si la personne change, on change juste le poste » : le propriétaire change le poste de la fiche, les fichiers changent en direct (la page ne recharge pas) ;
//   5. deux titulaires, plusieurs postes dans un groupe, un deuxième groupe sans règle de plus ;
//   6. le verrou réel posé par-dessus, puis retiré : la protection et la garde restent tant que des groupes lisent le poste.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-groupes-poste.mjs
import { chromium, say, check } from './lab-common.mjs';
import { login, newDocument, share, applyAs, rowsOf, columnar, GRIST } from './lab-multi.mjs';
import { watch, summary, sayWatch, short, sleep, fresh } from './lab-observe.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { groupColumns, GROUPS_TABLE, GROUP_ORG_COLUMNS } from '../js/sharing/sharing-model.js';
import { schemaOf } from '../js/annuaire/annuaire-schema.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { lockSpec, planLock, planUnlock, lockState, EDITORS_COLUMN } from '../js/annuaire/annuaire-lock.js';
import { planPosteGroup } from '../js/annuaire/annuaire-group-poste-plan.js';
import { posteChoices } from '../js/annuaire/annuaire-groups-poste-view.js';

const { t } = createI18n('fr');
const sayKey = key => t(`an.lock.note.${key}`);
const OWNER = 'owner@example.com', ANA = 'ana@example.com', BOB = 'bob@example.com', CLEO = 'cleo@example.com', ELI = 'eli@example.com', MALO = 'malo@example.com';
const config = (edit = {}) => readConfig({ name: 'Name', email: 'Email', title: 'Poste › Intitule', levels: [], edit });

const POSTES = [['Directeur des soins', 1], ['Cadre de santé', 1], ['Archiviste', 2]];
// Ana et Cleo sont cadres de santé, Bob dirige les soins, personne n'est archiviste, Eli n'a pas de poste.
const PEOPLE = [['Ana', ANA, 2], ['Bob', BOB, 1], ['Cleo', CLEO, 2], ['Eli', ELI, 0], ['Dan', 'dan@example.com', 2]];

const owner = await login(OWNER);
const accounts = Object.fromEntries(await Promise.all([ANA, BOB, CLEO, ELI].map(async email => [email, await login(email)])));
const docId = await newDocument(owner, `Groupes poste ${new Date().toISOString()}`);
const into = actions => applyAs(owner, docId, actions);
const ok = answer => answer.status === 200;
check('les quatre comptes ont accès au document (éditeurs)', ok(await share(owner, docId, Object.fromEntries(Object.keys(accounts).map(email => [email, 'editors'])))));

// ---------- le document : le modèle du porteur, des groupes « d'avant » (sans Node ni Scope), des fichiers partagés à des groupes ----------
const readersFormula = ['out = set()', 'for n in str($Shared or "").split(","):', '  n = n.strip().lower()', '  if n.startswith("#"):', `    g = ${GROUPS_TABLE}.lookupOne(NameL=n[1:])`,
  '    out.update(list(g.Members or ()) if g else [])', '  elif n:', '    out.add(n)', 'return tuple(sorted(out))'].join('\n');
const oldGroups = groupColumns().filter(column => !GROUP_ORG_COLUMNS.includes(column.id)).map(({ id, type, isFormula, formula }) => ({ id, type, ...(isFormula ? { isFormula, formula } : {}) }));
const DOCS = [['Budget des cadres', '#Cadres de santé'], ['Note de direction', '#Direction des soins'], ['Archives', '#Archiviste'], ['Planning commun', '#Soins']];
const built = await into([['AddTable', 'Structures', [{ id: 'Pole', type: 'Text' }]], ['AddTable', 'Postes', [{ id: 'Intitule', type: 'Text' }, { id: 'Structure', type: 'Ref:Structures' }]],
  ['AddTable', 'People', [{ id: 'Name', type: 'Text' }, { id: 'Email', type: 'Text' }, { id: 'Poste', type: 'Ref:Postes' }, { id: 'Phone', type: 'Text' }]],
  ['AddTable', GROUPS_TABLE, oldGroups],
  ['BulkAddRecord', 'Structures', [1, 2], { Pole: ['Soins', 'Archives'] }],
  ['BulkAddRecord', 'Postes', POSTES.map((_, i) => i + 1), { Intitule: POSTES.map(row => row[0]), Structure: POSTES.map(row => row[1]) }],
  ['BulkAddRecord', 'People', PEOPLE.map((_, i) => i + 1), { Name: PEOPLE.map(row => row[0]), Email: PEOPLE.map(row => row[1]), Poste: PEOPLE.map(row => row[2]) }],
  ['AddTable', 'Docs', [{ id: 'Title', type: 'Text' }, { id: 'Shared', type: 'Text' }, { id: 'GFS_Readers', type: 'Any', isFormula: true, formula: readersFormula }]],
  ['BulkAddRecord', 'Docs', DOCS.map((_, i) => i + 1), { Title: DOCS.map(row => row[0]), Shared: DOCS.map(row => row[1]) }]]);
check('le document : Personnel, Postes, Structure, des groupes d\'avant, des fichiers partagés', ok(built), built.text);
const docRules = await into([['AddRecord', '_grist_ACLResources', 2, { tableId: 'Docs', colIds: '*' }], ['BulkAddRecord', '_grist_ACLRules', [2, 3, 4], {
  resource: [2, 2, 2], aclFormula: ['user.Access in [OWNER]', 'user.Email and user.Email.lower() in rec.GFS_Readers', ''], permissionsText: ['+CRUD', '+R', '-CRUD'],
  userAttributes: ['', '', ''], rulePos: [1, 2, 3], memo: ['', '', '']
}]]);
check('les règles de lecture des fichiers (elles lisent GFS_Readers, aucune ne nomme une personne)', ok(docRules), docRules.text);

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
const listOf = cell => (Array.isArray(cell) ? (cell[0] === 'L' ? cell.slice(1) : cell) : []);
const titles = async person => { const rows = await rowsOf(person, docId, 'Docs'); return rows ? rows.map(row => row.Title).sort() : null; };
const membersOf = async name => listOf(((await groupState()).rows.find(row => row.Name === name) || {}).Members).slice().sort();

// ---------- les pages ouvertes ----------
const org = (await owner.call('GET', `/api/docs/${docId}`)).json.workspace.org.domain;
const url = `${GRIST}/o/${org}/doc/${docId}`;
const browser = await chromium.launch();
const watchers = [];
for (const email of [ANA, ELI, CLEO]) watchers.push(await watch(browser, email, url, 'Docs'));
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

// Ce que GFS écrit pour un groupe de postes : les postes lus comme le contrôle les lit, leurs titulaires comptés, puis le plan.
async function create(name, postNames, edit = {}) {
  const cfg = config(edit);
  const state = await existing();
  const groups = await groupState();
  const postes = posteChoices({ postRows: await rowsOf(owner, docId, 'Postes'), people: await rowsOf(owner, docId, 'People'), column: 'Poste', label: 'Intitule' });
  const picked = postes.filter(poste => postNames.includes(poste.label));
  const draft = { problem: '', people: picked.reduce((sum, poste) => sum + poste.holders, 0), vacant: picked.filter(poste => !poste.holders).map(poste => poste.label) };
  const plan = planPosteGroup({ raw: state, groupRows: groups.rows, groupColumns: groups.columns, table: 'People', config: cfg, schema: state.schema, name,
    ids: picked.map(poste => poste.id), say: sayKey });
  return { plan, draft, picked, cfg };
}

// ---------- 1. le premier groupe ----------
say('--- 1. le premier groupe : « Cadres de santé » (le poste n° 2) ---');
const first = await create('Cadres de santé', ['Cadre de santé']);
check('le brouillon : un poste, trois titulaires, aucun problème', first.draft.problem === '' && first.draft.people === 3 && first.picked.length === 1, first.draft);
check('le plan est prêt, sans colonne d\'aide (le poste se lit dans sa colonne)', first.plan.ok && first.plan.helpers.length === 0, first.plan.reason);
check('il pose des règles : l\'adresse et le poste aux propriétaires, la création avec poste refusée aux autres', first.plan.rules && first.plan.protect.join() === 'Email,Poste' &&
  first.plan.guard.join() === 'Poste', { rules: first.plan.rules, protect: first.plan.protect, guard: first.plan.guard });
check('la table des groupes d\'avant reçoit Node dans la même écriture', first.plan.group.some(action => action[0] === 'AddColumn' && action[2] === 'Node'), first.plan.group.map(a => a.slice(0, 3)));
const stepOne = await event('1. la colonne Node, la formule des membres et la ligne du groupe (rien à recharger)', () => into([...first.plan.helpers, ...first.plan.group]));
check('Grist accepte la colonne, la formule et la ligne', ok(stepOne.answer), stepOne.answer.text);
check('aucune page ne recharge', !anyReload(stepOne.seen), stepOne.seen);
check('les membres sont les trois titulaires du poste (Ana, Cleo, Dan)', JSON.stringify(await membersOf('Cadres de santé')) === JSON.stringify([ANA, CLEO, 'dan@example.com'].sort()), await membersOf('Cadres de santé'));
check('la ligne garde la source « poste: », la colonne du poste et le numéro de ligne (pas le libellé)', (await groupState()).rows.some(row => row.Name === 'Cadres de santé' && row.Source === 'poste:People' &&
  row.SourceGroup === 'Poste' && row.SourceEmail === 'Email' && row.Node === '2'));

const stepTwo = await event('2. les règles (Grist les écrit : la page de tout le monde recharge, une fois)', async () => {
  const lock = planLock(await existing(), first.plan.spec, sayKey);
  check('le plan des règles est prêt', lock.ok === true, lock.reason);
  return into(lock.actions);
});
check('Grist accepte la liasse (la règle de création `-C` avec `newRec` y est)', ok(stepTwo.answer), stepTwo.answer.text);
check('tout le monde recharge, une seule fois', allReload(stepTwo.seen), stepTwo.seen);
let state = await existing();
check('GFS relit l\'état : posé, à jour', lockState(state, first.plan.spec, sayKey) === 'current', lockState(state, first.plan.spec, sayKey));
const peopleRules = state.resources.filter(row => row.tableId === 'People').map(row => row.colIds).sort();
check('deux ressources sur l\'annuaire : les colonnes (adresse, poste) et la table entière (la garde seule)', peopleRules.join('|') === '*|Email,Poste', peopleRules);

// ---------- 2. un poste vacant ----------
say('--- 2. un poste vacant donne un groupe vide, sans erreur ---');
const vacant = await create('Archiviste', ['Archiviste']);
check('le brouillon dit que le poste est vacant', JSON.stringify(vacant.draft.vacant) === JSON.stringify(['Archiviste']) && vacant.draft.people === 0, vacant.draft);
check('le deuxième groupe n\'a aucune règle à poser (déjà posées)', vacant.plan.ok && vacant.plan.rules === false, vacant.plan.reason || vacant.plan.rules);
const stepThree = await event('3. la ligne du groupe vacant', () => into([...vacant.plan.helpers, ...vacant.plan.group]));
check('Grist accepte, personne ne recharge', ok(stepThree.answer) && !anyReload(stepThree.seen), stepThree.seen);
check('le groupe est vide', (await membersOf('Archiviste')).length === 0, await membersOf('Archiviste'));
const direction = await create('Direction des soins', ['Directeur des soins']);
check('un troisième groupe (le poste de direction) : toujours aucune règle de plus', direction.plan.ok && direction.plan.rules === false, direction.plan.reason || direction.plan.rules);
await into([...direction.plan.helpers, ...direction.plan.group]);
check('la direction a son seul titulaire', JSON.stringify(await membersOf('Direction des soins')) === JSON.stringify([BOB]), await membersOf('Direction des soins'));
const readableEli = await titles(accounts[ELI]);
check('Eli (sans poste) ne lit aucun fichier de poste', JSON.stringify(readableEli) === JSON.stringify([]), readableEli);

// ---------- 3. la protection tient, la garde ferme le trou ----------
say('--- 3. la protection et la garde de création ---');
const ana = accounts[ANA], eli = accounts[ELI];
const people = await rowsOf(owner, docId, 'People');
const anaRow = people.find(row => row.Email === ANA);
const eliRow = people.find(row => row.Email === ELI);
const attempt = fields => applyAs(ana, docId, [['UpdateRecord', 'People', anaRow.id, fields]]);
check('Ana (éditrice) ne change pas son poste', (await attempt({ Poste: 1 })).status === 403);
check('elle ne change pas son adresse', (await attempt({ Email: 'autre@example.com' })).status === 403);
check('elle change son téléphone', ok(await attempt({ Phone: '01 02 03 04 05' })));
check('Eli (sans poste) ne s\'attribue pas le poste de direction', (await applyAs(eli, docId, [['UpdateRecord', 'People', eliRow.id, { Poste: 1 }]])).status === 403);
const hole = await applyAs(eli, docId, [['AddRecord', 'People', null, { Name: 'Eli bis', Email: ELI, Poste: 1 }]]);
check('LE TROU : Eli crée une fiche à son adresse avec le poste de direction : refusé', hole.status === 403, hole.text);
const holeOwn = await applyAs(ana, docId, [['AddRecord', 'People', null, { Name: 'Ana bis', Email: ANA, Poste: 1 }]]);
check('Ana ne crée pas non plus une fiche à son adresse avec un autre poste', holeOwn.status === 403, holeOwn.text);
const plain = await applyAs(eli, docId, [['AddRecord', 'People', null, { Name: 'Nouvelle personne', Email: 'nouvelle@example.org' }]]);
check('créer une fiche sans poste reste permis (la garde ne bloque pas l\'ajout ordinaire)', ok(plain), plain.text);
const newId = plain.json && plain.json.retValues && plain.json.retValues[0];
check('mais lui donner un poste ensuite est refusé', newId ? (await applyAs(eli, docId, [['UpdateRecord', 'People', newId, { Poste: 1 }]])).status === 403 : false);
check('Eli ne lit toujours aucun fichier de poste (le trou est fermé)', JSON.stringify(await titles(eli)) === JSON.stringify([]), await titles(eli));
const byOwner = await into([['AddRecord', 'People', null, { Name: 'Malo', Email: MALO, Poste: 1 }]]);
check('le propriétaire crée une fiche avec poste', ok(byOwner), byOwner.text);
const malo = byOwner.json && byOwner.json.retValues && byOwner.json.retValues[0];

// ---------- 4. si la personne change, on change juste le poste ----------
say('--- 4. le propriétaire change le poste de la fiche : les fichiers changent en direct ---');
const readable = await titles(ana);
check('Ana lit les fichiers du groupe « Cadres de santé »', JSON.stringify(readable) === JSON.stringify(['Budget des cadres']), readable);
const move = await event('4. le propriétaire range Ana au poste « Directeur des soins » (on change le poste, pas le groupe)', () => into([['UpdateRecord', 'People', anaRow.id, { Poste: 1 }]]));
check('Grist accepte', ok(move.answer), move.answer.text);
check('personne ne recharge', !anyReload(move.seen), move.seen);
check('Ana reçoit des lignes en direct (des fichiers arrivent et partent)', move.seen.ana.added + move.seen.ana.removed > 0, move.seen.ana);
const afterMove = await titles(ana);
check('ses fichiers sont ceux du poste de direction (REST, juste après)', JSON.stringify(afterMove) === JSON.stringify(['Note de direction']), afterMove);
check('Cleo, toujours cadre, lit toujours le budget des cadres', JSON.stringify(await titles(accounts[CLEO])) === JSON.stringify(['Budget des cadres']));
const vacated = await into([['UpdateRecord', 'People', anaRow.id, { Poste: 0 }]]);
check('une fiche sans poste (la personne a quitté le poste) : plus aucun fichier', ok(vacated) && JSON.stringify(await titles(ana)) === JSON.stringify([]), await titles(ana));
await into([['UpdateRecord', 'People', anaRow.id, { Poste: 2 }]]);

// ---------- 5. plusieurs postes, deux titulaires, un poste qui se renomme ----------
say('--- 5. plusieurs postes dans un groupe, deux titulaires, un poste renommé ---');
const both = await create('Soins', ['Cadre de santé', 'Directeur des soins']);
check('le nom proposé réunit les postes ; le brouillon compte cadres et direction (Maxime n\'est pas encore là)', both.draft.problem === '' && both.picked.length === 2, both.draft);
await into([...both.plan.helpers, ...both.plan.group]);
const expected = [ANA, BOB, CLEO, 'dan@example.com', MALO].sort();
check('les membres sont la réunion des titulaires des deux postes', JSON.stringify(await membersOf('Soins')) === JSON.stringify(expected), await membersOf('Soins'));
check('Ana lit le planning commun et le budget des cadres', JSON.stringify(await titles(ana)) === JSON.stringify(['Budget des cadres', 'Planning commun']), await titles(ana));
await into([['UpdateRecord', 'Postes', 2, { Intitule: 'Cadre supérieur de santé' }]]);
check('renommer le poste ne change aucun groupe (le groupe suit la ligne, pas le libellé)', JSON.stringify(await membersOf('Cadres de santé')).includes(ANA) &&
  JSON.stringify(await membersOf('Soins')) === JSON.stringify(expected));
await into([['UpdateRecord', 'Postes', 2, { Intitule: 'Cadre de santé' }]]);
const named = await create('cadres de santé', ['Cadre de santé']);
check('un nom déjà pris est refusé avant toute écriture', named.draft.problem === '' && named.plan.reason === 'exists', { draft: named.draft.problem, plan: named.plan.reason });

// ---------- 6. le verrou réel par-dessus, puis retiré ----------
say('--- 6. le verrou réel posé par-dessus, puis retiré : la protection et la garde restent ---');
const full = { self: true };
state = await existing();
const fullSpec = lockSpec({ table: 'People', config: config(full), schema: state.schema, groups: false, posts: ['Poste'] });
check('le verrou réel, avec des groupes de poste : « qui modifie » en plus de la protection', fullSpec.ok && fullSpec.partial === false && fullSpec.helpers.some(each => each.id === EDITORS_COLUMN) &&
  fullSpec.guard.join() === 'Poste', fullSpec);
let plan = planLock(state, fullSpec, sayKey);
check('le plan dit d\'abord la colonne d\'aide des éditeurs', plan.reason === 'no-helper', plan.reason);
check('Grist accepte la colonne d\'aide', ok(await into(plan.columns)));
state = await existing();
plan = planLock(state, fullSpec, sayKey);
const putFull = await into(plan.actions);
check('Grist accepte la liasse du verrou réel (la garde y est, avant la fermeture de la table)', ok(putFull), putFull.text);
const holeFull = await applyAs(eli, docId, [['AddRecord', 'People', null, { Name: 'Eli ter', Email: ELI, Poste: 1 }]]);
check('le trou reste fermé sous le verrou réel', holeFull.status === 403, holeFull.text);
state = await existing();
const keepSpec = lockSpec({ table: 'People', config: config(full), schema: state.schema, groups: false, partial: true, posts: ['Poste'] });
const unlock = planUnlock(state, 'People', { keep: keepSpec, say: sayKey });
check('retirer le verrou garde la protection et la garde', unlock.ok && unlock.kept, unlock.reason);
check('Grist accepte', ok(await into(unlock.actions)));
state = await existing();
check('la table entière ne garde que la garde ; la protection du poste et de l\'adresse reste', state.resources.some(row => row.tableId === 'People' && row.colIds === '*') &&
  state.resources.some(row => row.tableId === 'People' && row.colIds === 'Email,Poste') && !state.columns.some(column => column.colId === EDITORS_COLUMN));
const holeAfter = await applyAs(eli, docId, [['AddRecord', 'People', null, { Name: 'Eli quater', Email: ELI, Poste: 1 }]]);
check('le trou reste fermé une fois le verrou retiré', holeAfter.status === 403, holeAfter.text);
check('le propriétaire crée toujours avec poste', ok(await into([['UpdateRecord', 'People', malo, { Phone: '06 06 06 06 06' }]])));

await browser.close();
say(process.exitCode ? 'ÉCHEC (voir plus haut)' : 'Tout est vérifié.');
