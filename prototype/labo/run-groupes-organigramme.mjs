// Les groupes de l'organigramme (03/12, « Groupes de l'organigramme », js/annuaire/annuaire-group-plan.js) dans un VRAI Grist (`GRIST_MULTI=1 bash vrai-serveur.sh`), avec les
// plans de GFS tels qu'ils partent : chaque personne a sa session et sa page ouverte (lab-observe.mjs : l'ordre de recharger, les lignes qui arrivent en direct).
//   1. le premier groupe : les colonnes d'aide et la ligne se posent sans recharger personne ; les règles (la protection des colonnes de niveau) rechargent tout le monde
//      une fois ; les membres sont ceux du nœud, avec ce qui est dessous ; deux directions de même nom sous deux pôles ne se mêlent pas ;
//   2. la protection tient dans Grist : une éditrice ne change ni son adresse ni sa place, mais son téléphone ; elle ne se range donc pas dans un autre groupe ;
//   3. un deuxième groupe, « ce niveau seulement » : aucune règle de plus, rien ne recharge ;
//   4. une personne change de service : ses fichiers changent en direct, sans recharger sa page ;
//   5. le verrou réel posé par-dessus, puis retiré : la protection des niveaux reste tant que des groupes lisent l'annuaire.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-groupes-organigramme.mjs
import { chromium, say, check } from './lab-common.mjs';
import { login, newDocument, share, applyAs, rowsOf, columnar, GRIST } from './lab-multi.mjs';
import { watch, summary, sayWatch, short, sleep, fresh } from './lab-observe.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { groupColumns, GROUPS_TABLE, GROUP_ORG_COLUMNS } from '../js/sharing/sharing-model.js';
import { schemaOf } from '../js/annuaire/annuaire-schema.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { buildPeople, buildTree, findNode, peopleIn } from '../js/annuaire/annuaire-model.js';
import { lockSpec, planLock, planUnlock, lockState, NODE_COLUMN, EDITORS_COLUMN } from '../js/annuaire/annuaire-lock.js';
import { planOrgGroup, groupLockSpec } from '../js/annuaire/annuaire-group-plan.js';

const { t } = createI18n('fr');
const sayKey = key => t(`an.lock.note.${key}`);
const OWNER = 'owner@example.com', ANA = 'ana@example.com', BOB = 'bob@example.com', CLEO = 'cleo@example.com', ELI = 'eli@example.com';
const SEP = '\u001f';
const LEVELS = [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }];
const config = edit => readConfig({ name: 'Name', email: 'Email', levels: LEVELS, edit });

const STRUCTURES = [['Ressources', 'Finances'], ['Ressources', 'RH'], ['Recherche', 'Finances']];
const PEOPLE = [['Ana', ANA, 1, 'Paie'], ['Bob', BOB, 1, 'Budget'], ['Cleo', CLEO, 2, 'Recrutement'], ['Eli', ELI, 3, 'Paie'], ['Dan', 'dan@example.com', 1, '']];
for (let i = 0; i < 40; i++) PEOPLE.push([`P${i}`, `p${i}@example.org`, (i % 3) + 1, ['Paie', 'Budget', '', 'Achats'][i % 4]]);

const owner = await login(OWNER);
const accounts = Object.fromEntries(await Promise.all([ANA, BOB, CLEO, ELI].map(async email => [email, await login(email)])));
const docId = await newDocument(owner, `Groupes organigramme ${new Date().toISOString()}`);
const into = actions => applyAs(owner, docId, actions);
const ok = answer => answer.status === 200;
check('les quatre comptes ont accès au document', ok(await share(owner, docId, Object.fromEntries(Object.keys(accounts).map(email => [email, 'editors'])))));

// ---------- le document : un annuaire, des groupes « d'avant » (sans Node ni Scope), des fichiers partagés à des groupes ----------
const readersFormula = ['out = set()', 'for n in str($Shared or "").split(","):', '  n = n.strip().lower()', '  if n.startswith("#"):', `    g = ${GROUPS_TABLE}.lookupOne(NameL=n[1:])`,
  '    out.update(list(g.Members or ()) if g else [])', '  elif n:', '    out.add(n)', 'return tuple(sorted(out))'].join('\n');
const oldGroups = groupColumns().filter(column => !GROUP_ORG_COLUMNS.includes(column.id)).map(({ id, type, isFormula, formula }) => ({ id, type, ...(isFormula ? { isFormula, formula } : {}) }));
const DOCS = [['Budget Ressources', '#Ressources › Finances'], ['Budget Recherche', '#Recherche › Finances'], ['Plan de recrutement', '#Ressources › RH'], ['Note du pôle', '#Ressources'],
  ['Charte de la paie', '#Paie (Ressources)']];
const built = await into([['AddTable', 'Structures', [{ id: 'Pole', type: 'Text' }, { id: 'Direction', type: 'Text' }]],
  ['AddTable', 'People', [{ id: 'Name', type: 'Text' }, { id: 'Email', type: 'Text' }, { id: 'Structure', type: 'Ref:Structures' }, { id: 'Service', type: 'Text' },
    { id: 'Phone', type: 'Text' }]],
  ['AddTable', GROUPS_TABLE, oldGroups],
  ['BulkAddRecord', 'Structures', STRUCTURES.map((_, i) => i + 1), { Pole: STRUCTURES.map(row => row[0]), Direction: STRUCTURES.map(row => row[1]) }],
  ['BulkAddRecord', 'People', PEOPLE.map((_, i) => i + 1), { Name: PEOPLE.map(row => row[0]), Email: PEOPLE.map(row => row[1]), Structure: PEOPLE.map(row => row[2]),
    Service: PEOPLE.map(row => row[3]) }],
  ['AddTable', 'Docs', [{ id: 'Title', type: 'Text' }, { id: 'Shared', type: 'Text' }, { id: 'GFS_Readers', type: 'Any', isFormula: true, formula: readersFormula }]],
  ['BulkAddRecord', 'Docs', DOCS.map((_, i) => i + 1), { Title: DOCS.map(row => row[0]), Shared: DOCS.map(row => row[1]) }]]);
check('le document : un annuaire, des groupes d\'avant, des fichiers partagés', ok(built), built.text);
const docRules = await into([['AddRecord', '_grist_ACLResources', 2, { tableId: 'Docs', colIds: '*' }], ['BulkAddRecord', '_grist_ACLRules', [2, 3, 4], {
  resource: [2, 2, 2], aclFormula: ['user.Access in [OWNER]', 'user.Email and user.Email.lower() in rec.GFS_Readers', ''], permissionsText: ['+CRUD', '+R', '-CRUD'],
  userAttributes: ['', '', ''], rulePos: [1, 2, 3], memo: ['', '', '']
}]]);
check('les règles de lecture des fichiers (elles lisent GFS_Readers, aucune ne nomme une personne)', ok(docRules), docRules.text);

// ---------- ce que Grist dit des tables et des règles, lu par le propriétaire : de quoi faire les plans de GFS ----------
async function existing() {
  const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(owner, docId, name)));
  return { resources, rules, tables, columns, schema: schemaOf(columnar(tables), columnar(columns)) };
}
const tableRows = async () => ({ People: await rowsOf(owner, docId, 'People'), Structures: await rowsOf(owner, docId, 'Structures') });
const groupState = async () => {
  const rows = (await rowsOf(owner, docId, GROUPS_TABLE)) || [];
  const state = await existing();
  const table = state.tables.find(row => row.tableId === GROUPS_TABLE);
  return { rows, columns: new Set(state.columns.filter(column => column.parentId === table.id).map(column => column.colId)) };
};
const treeOf = async cfg => {
  const state = await existing();
  const grid = { People: columnar((await tableRows()).People.map(row => ({ ...row, Structure: row.Structure }))), Structures: columnar((await tableRows()).Structures) };
  return buildTree(buildPeople(cfg, 'People', grid, state.schema), cfg.levels, 'Racine');
};
const nodeAt = (tree, ...parts) => { let at = ''; parts.forEach((part, i) => { at += `${SEP}${i}:${part}`; }); return findNode(tree, at); };
const listOf = cell => (Array.isArray(cell) ? (cell[0] === 'L' ? cell.slice(1) : cell) : []);
const mail = list => list.map(person => person.email.trim().toLowerCase()).filter(Boolean).sort();
const titles = async (person) => { const rows = await rowsOf(person, docId, 'Docs'); return rows ? rows.map(row => row.Title).sort() : null; };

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

// Écrit le plan d'un groupe comme le fait GFS : les colonnes d'aide et la ligne d'abord ; les règles ensuite, relues au moment même.
async function create(name, nodeParts, scope, edit = {}) {
  const cfg = config(edit);
  const tree = await treeOf(cfg);
  const node = nodeAt(tree, ...nodeParts);
  const state = await existing();
  const groups = await groupState();
  const plan = planOrgGroup({ raw: state, groupRows: groups.rows, groupColumns: groups.columns, table: 'People', config: cfg, schema: state.schema, name, node: node.id, scope, say: sayKey });
  return { plan, node, cfg };
}

// ---------- 1. le premier groupe ----------
say('--- 1. le premier groupe : « Ressources › Finances » ---');
let first = await create('Ressources › Finances', ['Ressources', 'Finances'], 'below');
check('le plan est prêt', first.plan.ok, first.plan.reason);
check('il pose la colonne du nœud, les règles de protection, la première règle de l\'annuaire', first.plan.node && first.plan.rules, { node: first.plan.node, rules: first.plan.rules });
check('il protège l\'adresse et les trois colonnes de niveau (ici : Email, Structure, Service)', JSON.stringify(first.plan.protect) === JSON.stringify(['Email', 'Structure', 'Service']), first.plan.protect);
const stepOne = await event('1. les colonnes d\'aide et la ligne du groupe (rien à recharger)', () => into([...first.plan.helpers, ...first.plan.group]));
check('Grist accepte les colonnes d\'aide, les colonnes Node et Scope de la table des groupes, la formule et la ligne', ok(stepOne.answer), stepOne.answer.text);
check('aucune page ne recharge', !anyReload(stepOne.seen), stepOne.seen);
let groups = await groupState();
const created = groups.rows.find(row => row.Name === 'Ressources › Finances');
const tree = await treeOf(first.cfg);
const financesRessources = nodeAt(tree, 'Ressources', 'Finances');
const financesRecherche = nodeAt(tree, 'Recherche', 'Finances');
check('les membres sont ceux du nœud et de tout ce qui est dessous', JSON.stringify(listOf(created.Members).slice().sort()) === JSON.stringify(mail(peopleIn(financesRessources))), listOf(created.Members).length);
check('la direction « Finances » d\'un autre pôle n\'y est pas', !listOf(created.Members).some(address => mail(peopleIn(financesRecherche)).includes(address)));
check('la ligne garde Source, Node, Scope (la source dit l\'annuaire, pas une table lue)', created.Source === 'org:People' && created.Node === financesRessources.id && !created.Scope, created);

const stepTwo = await event('2. les règles de protection (Grist les écrit : la page de tout le monde recharge, une fois)', async () => {
  const fresh1 = await existing();
  const lock = planLock(fresh1, first.plan.spec, sayKey);
  check('le plan des règles est prêt (la colonne d\'aide est là)', lock.ok === true, lock.reason);
  return into(lock.actions);
});
check('Grist accepte la liasse de règles', ok(stepTwo.answer), stepTwo.answer.text);
check('tout le monde recharge, une seule fois (le seul geste qui recharge)', allReload(stepTwo.seen), stepTwo.seen);
let state = await existing();
check('GFS relit l\'état : posé, à jour', lockState(state, first.plan.spec, sayKey) === 'current', lockState(state, first.plan.spec, sayKey));
const ruleSets = state.resources.filter(row => row.tableId === 'People');
const tableWide = state.rules.filter(rule => ruleSets.some(row => row.id === rule.resource && row.colIds === '*'));
check('deux ressources pour l\'annuaire : les colonnes de l\'adresse et des niveaux, et la table entière avec la seule garde de création (-C)', ruleSets.length === 2 &&
  ruleSets.some(row => row.colIds.split(',').sort().join() === 'Email,Service,Structure') && tableWide.length === 1 && tableWide[0].permissionsText === '-C', { ruleSets, tableWide });

// ---------- 2. la protection tient ----------
say('--- 2. la protection tient dans Grist ---');
const ana = accounts[ANA];
const people = (await tableRows()).People;
const anaRow = people.find(row => row.Email === ANA);
const attempt = fields => applyAs(ana, docId, [['UpdateRecord', 'People', anaRow.id, fields]]);
check('Ana (éditrice) ne change pas sa place : le service est refusé', (await attempt({ Service: 'Recrutement' })).status === 403);
check('elle ne change pas sa structure', (await attempt({ Structure: 2 })).status === 403);
check('elle ne change pas son adresse', (await attempt({ Email: 'autre@example.com' })).status === 403);
check('elle change son téléphone (les autres champs restent modifiables comme avant)', ok(await attempt({ Phone: '01 02 03 04 05' })));
// 22/12 : la protection d'une colonne ne vaut qu'en modification, Grist laisse CRÉER une fiche avec la place voulue (mesuré : labo/run-groupes-poste.mjs). La garde de création
// (js/annuaire/annuaire-lock.js, `guard`) la refuse aux non-propriétaires quand une colonne de niveau est remplie ; l'ajout d'une fiche sans niveau reste permis.
const placed = await applyAs(ana, docId, [['AddRecord', 'People', null, { Name: 'Intrus', Email: ANA, Structure: 1, Service: 'Paie' }]]);
check('Ana ne crée pas une fiche à son adresse avec la place voulue (la garde de création)', placed.status === 403, placed.text);
check('ni avec une structure seule', (await applyAs(ana, docId, [['AddRecord', 'People', null, { Name: 'Intrus', Email: ANA, Structure: 1 }]])).status === 403);
check('Ana ajoute une personne sans place (l\'ajout reste à Grist)', ok(await applyAs(ana, docId, [['AddRecord', 'People', null, { Name: 'Nouveau', Email: 'nouveau@example.org' }]])));
check('le propriétaire crée une fiche avec sa place', ok(await applyAs(owner, docId, [['AddRecord', 'People', null, { Name: 'Placé', Email: 'place@example.org', Structure: 1, Service: 'Paie' }]])));
const owned = await applyAs(owner, docId, [['UpdateRecord', 'People', anaRow.id, { Service: 'Paie' }]]);
check('le propriétaire garde la main sur les colonnes de niveau', ok(owned), owned.text);
const readable = await titles(ana);
check('les fichiers qu\'Ana lit : ceux de son groupe et de ses parents', JSON.stringify(readable) === JSON.stringify(['Budget Ressources']), readable);

// ---------- 3. un deuxième groupe ----------
say('--- 3. un deuxième groupe, « ce niveau seulement » : aucune règle de plus ---');
const second = await create('Ressources › Finances (ce niveau seul)', ['Ressources', 'Finances'], 'only');
check('le plan n\'a aucune règle à poser (déjà posées)', second.plan.ok && second.plan.rules === false && !second.plan.node, second.plan);
const stepThree = await event('3. la ligne du deuxième groupe', () => into([...second.plan.helpers, ...second.plan.group]));
check('Grist accepte, personne ne recharge', ok(stepThree.answer) && !anyReload(stepThree.seen), stepThree.seen);
groups = await groupState();
const only = groups.rows.find(row => row.Name === 'Ressources › Finances (ce niveau seul)');
check('« ce niveau seulement » : les personnes rangées à ce nœud, pas celles de ses services', JSON.stringify(listOf(only.Members).slice().sort()) === JSON.stringify(mail(financesRessources.own)),
  { got: listOf(only.Members).length, own: financesRessources.own.length });
const again = await create('ressources › finances', ['Ressources', 'Finances'], 'below');
check('un nom déjà pris est refusé avant toute écriture', again.plan.reason === 'exists', again.plan.reason);
const paie = await create('Paie (Ressources)', ['Ressources', 'Finances', 'Paie'], 'below');
check('le groupe d\'un service : aucun plan d\'écriture de règles', paie.plan.ok && !paie.plan.rules, paie.plan);
await into([...paie.plan.helpers, ...paie.plan.group]);
const rh = await create('Ressources › RH', ['Ressources', 'RH'], 'below');
const recherche = await create('Recherche › Finances', ['Recherche', 'Finances'], 'below');
const pole = await create('Ressources', ['Ressources'], 'below');
for (const next of [rh, recherche, pole]) await into([...next.plan.helpers, ...next.plan.group]);
groups = await groupState();
const treeNow = await treeOf(first.cfg); // des personnes sont arrivées depuis (celle qu'Ana a ajoutée)
const exact = [['Ressources › RH', nodeAt(treeNow, 'Ressources', 'RH')], ['Recherche › Finances', nodeAt(treeNow, 'Recherche', 'Finances')], ['Ressources', nodeAt(treeNow, 'Ressources')],
  ['Paie (Ressources)', nodeAt(treeNow, 'Ressources', 'Finances', 'Paie')], ['Ressources › Finances', nodeAt(treeNow, 'Ressources', 'Finances')]]
  .every(([name, node]) => JSON.stringify(listOf(groups.rows.find(row => row.Name === name).Members).slice().sort()) === JSON.stringify(mail(peopleIn(node))));
check('chaque groupe de nœud donne les mêmes personnes que l\'arbre de l\'annuaire', exact);

// ---------- 4. une personne change de service ----------
say('--- 4. Ana change de direction : ses fichiers changent en direct, sans recharger sa page ---');
const move = await event('4. le propriétaire range Ana dans « Ressources › RH »', () => into([['UpdateRecord', 'People', anaRow.id, { Structure: 2, Service: 'Recrutement' }]]));
check('personne ne recharge', !anyReload(move.seen), move.seen);
check('Ana reçoit des lignes en direct (des fichiers arrivent et partent)', move.seen.ana.added + move.seen.ana.removed > 0, move.seen.ana);
const afterMove = await titles(ana);
check('ses fichiers sont ceux de son nouveau groupe', JSON.stringify(afterMove) === JSON.stringify(['Plan de recrutement', 'Note du pôle'].sort()), afterMove);
await into([['UpdateRecord', 'People', anaRow.id, { Structure: 1, Service: 'Paie' }]]);

// ---------- 5. le verrou réel par-dessus, puis retiré ----------
say('--- 5. le verrou réel posé par-dessus, puis retiré : la protection des niveaux reste ---');
const full = { self: true, level: 'below' };
state = await existing();
const fullSpec = lockSpec({ table: 'People', config: config(full), schema: state.schema, groups: true });
check('le verrou réel, avec des groupes : « qui modifie » en plus de la protection des niveaux (colonne d\'aide des éditeurs, table fermée)', fullSpec.ok && fullSpec.partial === false &&
  fullSpec.helpers.some(each => each.id === EDITORS_COLUMN) && fullSpec.protect.join() === 'Email,Structure,Service', fullSpec);
let plan = planLock(state, fullSpec, sayKey);
check('le plan dit d\'abord la colonne d\'aide des éditeurs', plan.reason === 'no-helper' && plan.columns.some(action => action[2] === EDITORS_COLUMN), plan.reason);
check('Grist accepte la colonne d\'aide', ok(await into(plan.columns)));
state = await existing();
plan = planLock(state, fullSpec, sayKey);
const putFull = await into(plan.actions);
check('Grist accepte la liasse du verrou réel (elle remplace la protection seule)', ok(putFull), putFull.text);
state = await existing();
check('la protection des niveaux y est (Email, Structure, Service) avec la fermeture de la table', state.resources.some(row => row.tableId === 'People' && row.colIds === '*') &&
  state.resources.some(row => row.tableId === 'People' && row.colIds.split(',').sort().join() === 'Email,Service,Structure'));
check('Ana, qui peut modifier sa fiche (chacun sa fiche), ne change toujours pas sa place', (await attempt({ Service: 'Recrutement' })).status === 403);
check('et son téléphone se change', ok(await attempt({ Phone: '06 06 06 06 06' })));
const keepSpec = lockSpec({ table: 'People', config: config(full), schema: state.schema, groups: true, partial: true });
const afterFull = await create('Ressources › Finances › Budget', ['Ressources', 'Finances', 'Budget'], 'below', full);
check('un groupe créé quand le verrou réel est posé : rien à poser de plus (il tient déjà la protection)', afterFull.plan.ok && afterFull.plan.rules === false && afterFull.plan.spec.partial === false,
  afterFull.plan.reason || afterFull.plan.rules);
const unlock = planUnlock(state, 'People', { keep: keepSpec, say: sayKey });
check('retirer le verrou garde la protection : le plan remplace les règles et retire la colonne des éditeurs', unlock.ok && unlock.kept && unlock.actions.some(action => action[0] === 'RemoveColumn' && action[2] === EDITORS_COLUMN) &&
  !unlock.actions.some(action => action[0] === 'RemoveColumn' && action[2] === NODE_COLUMN), unlock.reason || unlock.actions.map(action => action.slice(0, 3)));
const removed = await into(unlock.actions);
check('Grist accepte', ok(removed), removed.text);
state = await existing();
const wide = state.resources.filter(row => row.tableId === 'People' && row.colIds === '*');
check('plus de fermeture de la table entière : elle ne garde que la garde de création (-C), et la protection des niveaux reste', wide.length === 1 &&
  state.rules.filter(rule => rule.resource === wide[0].id).map(rule => rule.permissionsText).join() === '-C' &&
  state.resources.some(row => row.tableId === 'People' && row.colIds.split(',').sort().join() === 'Email,Service,Structure'));
check('la garde tient encore une fois le verrou retiré : Ana ne crée pas de fiche avec une place', (await applyAs(ana, docId, [['AddRecord', 'People', null, { Name: 'Intrus', Email: ANA, Service: 'Paie' }]])).status === 403);
check('la colonne du nœud reste (des groupes la lisent), celle des éditeurs est partie', state.columns.some(column => column.colId === NODE_COLUMN) && !state.columns.some(column => column.colId === EDITORS_COLUMN));
check('Ana ne change toujours pas sa place', (await attempt({ Service: 'Recrutement' })).status === 403);
check('le plan « retirer » d\'un verrou déjà réduit ne trouve rien à retirer', planUnlock(state, 'People', { keep: keepSpec, say: sayKey }).reason === 'none');
groups = await groupState();
check('les groupes n\'ont pas bougé', groups.rows.filter(row => row.Node).length === 6, groups.rows.map(row => row.Name));

await browser.close();
say(process.exitCode ? 'ÉCHEC (voir plus haut)' : 'Tout est vérifié.');
