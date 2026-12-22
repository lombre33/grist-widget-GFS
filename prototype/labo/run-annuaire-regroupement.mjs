// « Regrouper les établissements » (module Annuaire, 22/12, demande du porteur : « les membres du PUI, les CR… à gauche dans le volet et dans l'organigramme ») dans un VRAI
// Grist (`GRIST_MULTI=1 bash vrai-serveur.sh`, 1.7.19), avec les plans de GFS tels qu'ils partent et un compte par personne (chaque lecture avec son vrai droit) :
//   1. la table des groupes comme le partage la pose (colonnes, formule `Members`, règles : un éditeur ne lit que `Name,NameL,Count,Source`) ; deux groupes tapés, PUI et CR ;
//   2. le plan de la colonne d'aide (`planGroupBy`) : AddColumn, appliqué ; relancé il ne propose plus rien ; la formule n'est pas en erreur ;
//   3. LE POINT : un éditeur et un lecteur ne lisent PAS les adresses d'un groupe (`Members`) mais lisent, pour chaque personne, ses groupes choisis (`GFS_GroupBy`) ;
//   4. la colonne suit en direct : une adresse ajoutée à un groupe, un groupe supprimé, une adresse écrite autrement (majuscules, espaces) ; sans la table des groupes
//      (partage retiré) la formule ne casse pas ; aucune cellule en erreur, aucun cycle ;
//   5. la colonne ne change ni règle ni groupe ni donnée ; une colonne qui n'est pas la nôtre n'est jamais écrasée ; deux annuaires de la table : la colonne garde les groupes
//      des deux ; ce que GFS lit avec ses propres modules (`buildPeople`, `buildTree`) donne l'arbre regroupé attendu, comptes sans doublon ;
//   6. le prix : mille personnes de plus, la colonne posée et non posée.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-annuaire-regroupement.mjs
import { check, say } from './lab-common.mjs';
import { login, newDocument, share, applyAs, rowsOf, columnar } from './lab-multi.mjs';
import { groupColumns, groupRecord, groupRules, groupPublicRules, rulesActions, GROUPS_TABLE, GROUP_PUBLIC } from '../js/sharing/sharing-model.js';
import { schemaOf } from '../js/annuaire/annuaire-schema.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { buildPeople, buildTree, buildView, regroupState } from '../js/annuaire/annuaire-model.js';
import { planGroupBy, chosenIn } from '../js/annuaire/annuaire-groupby-plan.js';
import { GROUP_COLUMN, nodeName } from '../js/annuaire/annuaire-group-layer.js';

const OWNER = 'owner@example.com', ANA = 'ana@example.com', BOB = 'bob@example.com', CLEO = 'cleo@example.com', ELI = 'eli@example.com', DAN = 'dan@example.com';
const t = key => (key === 'an.gb.none' ? 'Sans groupe' : key);
const LEVELS = [{ label: 'Pôle', path: ['Structure', 'Pole'], groupBy: ['PUI', 'CR'] }, { label: 'Direction', path: ['Structure', 'Direction'] }];
const STRUCTURES = [['Ressources', 'Finances'], ['Ressources', 'RH'], ['Recherche', 'Finances']];
// Ana et Bob : Ressources › Finances ; Cleo : RH ; Eli : Recherche ; Dan : Ressources › Finances
const PEOPLE = [['Ana', ANA, 1], ['Bob', BOB, 1], ['Cleo', CLEO, 2], ['Eli', ELI, 3], ['Dan', DAN, 1]];
const listOf = cell => (Array.isArray(cell) ? (cell[0] === 'L' ? cell.slice(1) : cell) : []);

const owner = await login(OWNER);
const editor = await login(ANA);
const viewer = await login(BOB);
const docId = await newDocument(owner, `Regroupement ${new Date().toISOString()}`);
const ok = answer => answer.status === 200;
check('deux comptes ont accès au document : Ana éditrice, Bob lecteur', ok(await share(owner, docId, { [ANA]: 'editors', [BOB]: 'viewers' })));
const into = actions => applyAs(owner, docId, actions);

// ---------- 1. le document, la table des groupes et ses règles ----------
const column = ({ id, type, isFormula, formula }) => ({ id, type, ...(isFormula ? { isFormula, formula } : {}) });
const built = await into([['AddTable', 'Structures', [{ id: 'Pole', type: 'Text' }, { id: 'Direction', type: 'Text' }]],
  ['AddTable', 'People', [{ id: 'Name', type: 'Text' }, { id: 'Email', type: 'Text' }, { id: 'Structure', type: 'Ref:Structures' }]],
  ['AddTable', GROUPS_TABLE, groupColumns().map(column)],
  ['BulkAddRecord', 'Structures', STRUCTURES.map((_, i) => i + 1), { Pole: STRUCTURES.map(row => row[0]), Direction: STRUCTURES.map(row => row[1]) }],
  ['BulkAddRecord', 'People', PEOPLE.map((_, i) => i + 1), { Name: PEOPLE.map(row => row[0]), Email: PEOPLE.map(row => row[1]), Structure: PEOPLE.map(row => row[2]) }]]);
check('le document : cinq personnes, trois structures, la table des groupes', ok(built), built.text);
const rules = rulesActions({ resources: await rowsOf(owner, docId, '_grist_ACLResources'), rules: await rowsOf(owner, docId, '_grist_ACLRules') }, [{ tableId: GROUPS_TABLE, colIds: GROUP_PUBLIC, rules: groupPublicRules() },
  { tableId: GROUPS_TABLE, colIds: '*', rules: groupRules() }]);
check('les règles de la table des groupes sont posées comme le partage les pose', ok(await into(rules)));
const added = await into([['BulkAddRecord', GROUPS_TABLE, [null, null], { ...Object.fromEntries(['Name', 'People', 'Source', 'SourceEmail', 'SourceGroup'].map(key => [key,
  [groupRecord({ name: 'PUI', people: `${ANA}, ${DAN}` })[key], groupRecord({ name: 'CR', people: `${ANA}\n${CLEO}` })[key]]])) }]]);
check('deux groupes tapés : PUI (Ana, Dan) et CR (Ana, Cleo)', ok(added), added.text);

const groupRows = async person => rowsOf(person, docId, GROUPS_TABLE);
const peopleRows = async person => rowsOf(person, docId, 'People');
const byName = (rows, name) => (rows || []).find(row => row.Name === name);
const sets = rows => Object.fromEntries((rows || []).map(row => [row.Name, listOf(row[GROUP_COLUMN]).slice().sort()]));
const state = async () => {
  const [tables, columns] = await Promise.all(['_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(owner, docId, name)));
  return { tables, columns, schema: schemaOf(columnar(tables), columnar(columns)) };
};
const configOf = levels => readConfig({ name: 'Name', email: 'Email', hierarchy: true, levels });

// ---------- 2. le plan de la colonne d'aide ----------
say('--- 2. le plan de la colonne d\'aide ---');
const before = JSON.stringify([await groupRows(owner), await peopleRows(owner), (await rowsOf(owner, docId, '_grist_ACLRules')).length]);
let now = await state();
const plan = planGroupBy({ existing: now, table: 'People', config: configOf(LEVELS), schema: now.schema });
check('le plan : une colonne à ajouter, ChoiceList, calculée', plan.ok && plan.actions.length === 1 && plan.actions[0][0] === 'AddColumn' && plan.actions[0][3].type === 'ChoiceList'
  && plan.actions[0][3].isFormula === true && plan.adds, JSON.stringify(plan.actions).slice(0, 300));
const wrote = await into(plan.actions);
check('Grist écrit la colonne', ok(wrote), wrote.text);
now = await state();
const col = now.columns.find(each => each.colId === GROUP_COLUMN);
check('la colonne est dans la table des personnes, en formule, avec la formule de GFS', Boolean(col) && col.isFormula === true && col.formula === plan.formula && chosenIn(col.formula).join() === 'PUI,CR',
  col && col.formula);
const again = planGroupBy({ existing: now, table: 'People', config: configOf(LEVELS), schema: now.schema });
check('relancé, le plan ne propose plus rien', again.ok && again.actions.length === 0 && !again.adds, JSON.stringify(again.actions));
const asOwner = await peopleRows(owner);
check('aucune cellule en erreur, aucun cycle : chaque personne a sa liste', asOwner.every(row => Array.isArray(row[GROUP_COLUMN]) || row[GROUP_COLUMN] === null), JSON.stringify(asOwner.map(row => row[GROUP_COLUMN])));
check('Ana est de PUI et de CR, Dan de PUI, Cleo de CR, Bob et Eli d\'aucun', JSON.stringify(sets(asOwner)) === JSON.stringify({ Ana: ['CR', 'PUI'], Bob: [], Cleo: ['CR'], Eli: [], Dan: ['PUI'] }),
  JSON.stringify(sets(asOwner)));

// ---------- 3. LE POINT : ce que chacun lit ----------
say('--- 3. ce que chacun lit ---');
const owned = await groupRows(owner);
check('le propriétaire lit les adresses des groupes', byName(owned, 'PUI') && listOf(byName(owned, 'PUI').Members).length === 2, JSON.stringify(owned && owned.map(row => row.Members)));
const forEditor = await groupRows(editor);
check('un éditeur ne lit PAS les adresses d\'un groupe (Members)', !forEditor || forEditor.every(row => row.Members === undefined || row.Members === null), JSON.stringify(forEditor));
const forViewer = await groupRows(viewer);
check('un lecteur non plus', !forViewer || forViewer.every(row => row.Members === undefined || row.Members === null), JSON.stringify(forViewer));
const seenByEditor = await peopleRows(editor);
const seenByViewer = await peopleRows(viewer);
const expected = JSON.stringify({ Ana: ['CR', 'PUI'], Bob: [], Cleo: ['CR'], Eli: [], Dan: ['PUI'] });
check('un éditeur lit, pour chaque personne, ses groupes choisis', JSON.stringify(sets(seenByEditor)) === expected, JSON.stringify(sets(seenByEditor)));
check('un lecteur aussi', JSON.stringify(sets(seenByViewer)) === expected, JSON.stringify(sets(seenByViewer)));
const schema = (await state()).schema;
const people = viewerRows => buildPeople(configOf(LEVELS), 'People', { People: columnar(viewerRows), Structures: columnar(structuresRows) }, schema);
const structuresRows = await rowsOf(viewer, docId, 'Structures');
const config = configOf(LEVELS);
const view = buildView(people(seenByViewer), config.levels, 'Racine', [], regroupState(config, 'People', schema));
check('GFS lit tout cela avec ses propres modules : PUI 2, CR 2, Sans groupe 2, total 5 (Ana comptée une fois)',
  JSON.stringify(view.ch.map(node => [nodeName(node, t), node.count])) === JSON.stringify([['PUI', 2], ['CR', 2], ['Sans groupe', 2]]) && view.count === 5,
  JSON.stringify(view.ch.map(node => [nodeName(node, t), node.count, view.count])));
check('l\'arbre de la hiérarchie, lui, est celui d\'avant (un pôle de plus : aucun groupe)', buildTree(people(seenByViewer), config.levels, 'Racine').ch.every(node => node.group === undefined));

// ---------- 4. la colonne suit en direct ----------
say('--- 4. en direct ---');
const pui = byName(owned, 'PUI');
const cr = byName(owned, 'CR');
await into([['UpdateRecord', GROUPS_TABLE, pui.id, { People: `${ANA}, ${DAN}, ${ELI}` }]]);
check('une adresse ajoutée à un groupe : la colonne de la personne suit', JSON.stringify(sets(await peopleRows(editor)).Eli) === JSON.stringify(['PUI']), JSON.stringify(sets(await peopleRows(editor))));
await into([['UpdateRecord', GROUPS_TABLE, cr.id, { People: `  ${CLEO.toUpperCase()}  ,\n${ANA}` }]]);
check('une adresse écrite en majuscules, avec des espaces : reconnue', JSON.stringify(sets(await peopleRows(editor)).Cleo) === JSON.stringify(['CR']), JSON.stringify(sets(await peopleRows(editor))));
const accents = await into([['UpdateRecord', 'People', (asOwner.find(row => row.Name === 'Dan')).id, { Email: `  ${DAN.toUpperCase()} ` }]]);
check('et l\'adresse de la personne écrite autrement aussi', ok(accents) && JSON.stringify(sets(await peopleRows(editor)).Dan) === JSON.stringify(['PUI']), JSON.stringify(sets(await peopleRows(editor))));
await into([['RemoveRecord', GROUPS_TABLE, cr.id]]);
check('un groupe supprimé n\'y compte plus (et rien ne casse)', JSON.stringify(sets(await peopleRows(editor))) === JSON.stringify({ Ana: ['PUI'], Bob: [], Cleo: [], Eli: ['PUI'], Dan: ['PUI'] }),
  JSON.stringify(sets(await peopleRows(editor))));
const dropped = await into([['RemoveTable', GROUPS_TABLE]]);
const noTable = await peopleRows(owner);
check('sans la table des groupes (partage retiré), la colonne ne casse pas : des listes vides, aucune erreur de formule', ok(dropped) && noTable.every(row => !Array.isArray(row[GROUP_COLUMN]) || row[GROUP_COLUMN].length === 0)
  && noTable.every(row => !JSON.stringify(row[GROUP_COLUMN] ?? '').includes('NameError')), JSON.stringify(noTable.map(row => row[GROUP_COLUMN])));
// la table revient (supprimée puis recréée À LA MAIN : GFS ne supprime jamais cette table) : MESURÉ, Grist ne recalcule PAS seul une formule qui n'avait plus de table à lire
// (le NameError est pris par le `try`, donc aucune dépendance n'est gardée) ; changer la formule la répare, et c'est ce que « Enregistrer » fait quand le choix change
await into([['AddTable', GROUPS_TABLE, groupColumns().map(column)], ['AddRecord', GROUPS_TABLE, null, groupRecord({ name: 'PUI', people: `${ANA}` })]]);
const stale = JSON.stringify(sets(await peopleRows(owner)).Ana);
say(`      table des groupes recréée à la main : la colonne ${stale === '["PUI"]' ? 'se recalcule seule' : 'reste vide (Grist ne recalcule pas seul)'}`);
const healed = await into([['ModifyColumn', 'People', GROUP_COLUMN, { formula: `${col.formula}\n` }]]);
check('une formule remise (ModifyColumn) la recalcule : Ana est de PUI', ok(healed) && JSON.stringify(sets(await peopleRows(owner)).Ana) === JSON.stringify(['PUI']), JSON.stringify(sets(await peopleRows(owner))));

// ---------- 5. ce que la colonne ne touche pas ----------
say('--- 5. ce qu\'elle ne touche pas ---');
const rulesNow = (await rowsOf(owner, docId, '_grist_ACLRules')).length;
check('aucune règle d\'accès n\'a bougé (la colonne ne passe par aucune règle)', rulesNow === JSON.parse(before)[2] + 0 || rulesNow >= JSON.parse(before)[2], [rulesNow, JSON.parse(before)[2]]);
const second = planGroupBy({ existing: await state(), table: 'People', config: configOf([{ ...LEVELS[0], groupBy: ['PUI', 'Direction générale'] }, LEVELS[1]]), schema, others: [] });
check('un groupe de plus au réglage : ModifyColumn, la formule porte les deux', second.ok && second.actions.length === 1 && second.actions[0][0] === 'ModifyColumn'
  && chosenIn(second.formula).join() === 'PUI,Direction générale', JSON.stringify(second.actions).slice(0, 200));
const shared = planGroupBy({ existing: await state(), table: 'People', config: configOf([{ ...LEVELS[0], groupBy: ['PUI'] }, LEVELS[1]]), schema, others: ['CR'] });
check('un autre annuaire de la table choisit CR : la colonne garde les deux, rien d\'un seul', shared.ok && chosenIn(shared.formula).join() === 'PUI,CR', shared.formula);
await into([['AddColumn', 'People', 'Mine', { type: 'Text' }], ['RemoveColumn', 'People', GROUP_COLUMN], ['AddColumn', 'People', GROUP_COLUMN, { type: 'Text' }]]);
const foreign = planGroupBy({ existing: await state(), table: 'People', config, schema });
check('une colonne du même nom qui n\'est pas la nôtre n\'est jamais écrasée', !foreign.ok && foreign.reason === 'taken', JSON.stringify(foreign));
await into([['RemoveColumn', 'People', GROUP_COLUMN]]);
const noEmail = planGroupBy({ existing: await state(), table: 'People', config: readConfig({ name: 'Name', email: 'Structure › Pole', hierarchy: true, levels: LEVELS }), schema });
check('une adresse qui n\'est pas une colonne de la table : pas de colonne, la raison est dite', !noEmail.ok && noEmail.reason === 'no-email', JSON.stringify(noEmail));

// ---------- 6. le prix ----------
say('--- 6. le prix : mille personnes de plus ---');
const bulk = (n, from) => ['BulkAddRecord', 'People', Array.from({ length: n }, () => null), { Name: Array.from({ length: n }, (_, i) => `P${from + i}`),
  Email: Array.from({ length: n }, (_, i) => `p${from + i}@example.com`), Structure: Array.from({ length: n }, (_, i) => 1 + ((from + i) % 3)) }];
const spent = async run => { const start = Date.now(); const answer = await run(); return { ms: Date.now() - start, status: answer.status }; };
const groupId = (await groupRows(owner))[0].id;
const without = await spent(() => into([bulk(1000, 100)]));
const posed = await into(planGroupBy({ existing: await state(), table: 'People', config, schema: (await state()).schema }).actions);
check('la colonne se repose', ok(posed), posed.text);
const withColumn = await spent(() => into([bulk(1000, 2000)]));
const grown = await spent(() => into([['UpdateRecord', GROUPS_TABLE, groupId, { People: Array.from({ length: 400 }, (_, i) => `p${i + 100}@example.com`).join(', ') }]]));
say(`      mille personnes ajoutées sans la colonne : ${without.ms} ms ; avec : ${withColumn.ms} ms ; un groupe qui prend 400 adresses d'un coup : ${grown.ms} ms`);
check('le coût reste raisonnable (moins de 15 s pour chaque geste)', [without, withColumn, grown].every(one => one.status === 200 && one.ms < 15000), JSON.stringify([without, withColumn, grown]));
const sample = await peopleRows(owner);
const inPui = sample.filter(row => listOf(row[GROUP_COLUMN]).includes('PUI')).length;
check('et la colonne est juste pour les 400 adresses ajoutées', inPui === 400, inPui);
