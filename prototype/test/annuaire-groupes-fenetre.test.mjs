// Ce que la fenêtre « Nouveau groupe depuis l'organigramme » montre et ce que le verrou en dit (03/12, « Groupes de l'organigramme », maquette du porteur) :
// du code pur, d'après la hiérarchie de l'annuaire et les lignes des tables internes de Grist. Le dessin se mesure dans un vrai Grist, à 700 × 400, en clair et
// en sombre (labo/run-groupes-organigramme-ui.mjs) ; ce que les règles font se mesure plus bas (labo/run-groupes-organigramme.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createI18n } from '../js/i18n/i18n.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { buildTree } from '../js/annuaire/annuaire-model.js';
import { lockSpec, lockResources, lockKey, NODE_COLUMN, EDITORS_COLUMN } from '../js/annuaire/annuaire-lock.js';
import { lockModel } from '../js/annuaire/annuaire-lock-view.js';
import { SEP, pathOf, openAt, defaultName, groupDraft, filterTree, takenNames, groupBlock, nameProblem } from '../js/annuaire/annuaire-groups-view.js';
import { multiChoice, startOf } from '../js/annuaire/annuaire-groups-multi.js';
import * as sharing from '../js/sharing/sharing-model.js';

const { t } = createI18n('fr');
const person = (name, ...levels) => ({ name, levels, email: `${name.toLowerCase()}@x.fr` });
// « Pôle A » est le début de « Pôle AB » ; « Finances » existe dans deux pôles.
const TREE = buildTree([
  person('Ana', 'Pôle A', 'Finances'), person('Bob', 'Pôle A', 'Finances', 'Budget'), person('Cléo', 'Pôle A'),
  person('Dan', 'Pôle AB', 'Finances'), person('Eve', 'Pôle AB', 'Achats'), person('Fay', 'Pôle Éducation', 'Vie scolaire'),
], [{ label: 'Pôle' }, { label: 'Direction' }, { label: 'Service' }], 'Annuaire');
const ID = { a: '\u001f0:Pôle A', aFin: '\u001f0:Pôle A\u001f1:Finances', aBudget: '\u001f0:Pôle A\u001f1:Finances\u001f2:Budget', ab: '\u001f0:Pôle AB',
  abFin: '\u001f0:Pôle AB\u001f1:Finances', edu: '\u001f0:Pôle Éducation' };

test('le chemin d\'un niveau va du premier niveau jusqu\'à lui, au séparateur près : « Pôle A » n\'est pas le début de « Pôle AB »', () => {
  assert.deepEqual(pathOf(TREE, ID.aBudget), ['Pôle A', 'Finances', 'Budget']);
  assert.deepEqual(pathOf(TREE, ID.abFin), ['Pôle AB', 'Finances'], 'sous « Pôle AB », jamais sous « Pôle A » qui le précède dans la liste');
  assert.deepEqual(pathOf(TREE, ''), [], 'la racine n\'a pas de chemin');
  assert.equal(pathOf(TREE, '\u001f0:Pôle Z'), null);
  assert.equal(pathOf(TREE, `${ID.a}\u001f1:Achats`), null, 'un service qui n\'est pas dans ce pôle');
});

test('ce qu\'on déplie pour voir un niveau : la racine, ses ancêtres et lui-même', () => {
  assert.deepEqual([...openAt(TREE, ID.aFin)].sort(), ['', ID.a, ID.aFin].sort());
  assert.deepEqual([...openAt(TREE, ID.abFin)].sort(), ['', ID.ab, ID.abFin].sort(), 'le pôle voisin au nom plus court ne se déplie pas');
  assert.deepEqual([...openAt(TREE, '')], ['']);
});

test('le brouillon d\'un groupe : le nom suit le niveau, la portée change qui entre, le nom écrit à la main ne suit plus', () => {
  const below = groupDraft({ tree: TREE, id: ID.aFin, t });
  assert.equal(below.name, `Pôle A${SEP}Finances`);
  assert.equal(below.clean, `Pôle A${SEP}Finances`);
  assert.deepEqual([below.scope, below.people, below.direct], ['below', 2, 1], 'ce niveau et dessous : Ana, et Bob au service Budget');
  assert.deepEqual(below.kids, [{ name: 'Budget', n: 1 }]);
  const only = groupDraft({ tree: TREE, id: ID.aFin, scope: 'only', t });
  assert.deepEqual([only.scope, only.people, only.kids], ['only', 1, []], 'ce niveau seulement : sans ses services');
  assert.equal(only.name, defaultName(['Pôle A', 'Finances'], true, t));
  assert.match(only.name, /ce niveau seul/);
  const typed = groupDraft({ tree: TREE, id: ID.aFin, name: 'Mon groupe', edited: true, t });
  assert.equal(typed.name, 'Mon groupe', 'le nom écrit ne suit plus le niveau');
  assert.equal(groupDraft({ tree: TREE, id: '', t }), null, 'la racine : tout l\'annuaire, pas un niveau');
  assert.equal(groupDraft({ tree: TREE, id: '\u001f0:Pôle Z', t }), null);
});

test('le brouillon dit les homonymes (hors du groupe) et ce que le nom empêche', () => {
  const draft = groupDraft({ tree: TREE, id: ID.aFin, t });
  assert.deepEqual(draft.twins, [`Pôle AB${SEP}Finances`], 'la « Finances » d\'un autre pôle n\'est pas dans ce groupe, et la fenêtre le dit');
  assert.deepEqual(groupDraft({ tree: TREE, id: ID.edu, t }).twins, []);
  assert.equal(draft.problem, '');
  assert.equal(groupDraft({ tree: TREE, id: ID.aFin, name: '   ', edited: true, t }).problem, 'empty');
  assert.equal(groupDraft({ tree: TREE, id: ID.aFin, name: '#ouvert', edited: true, t }).problem, 'invalid');
  assert.equal(groupDraft({ tree: TREE, id: ID.aFin, name: 'x'.repeat(61), edited: true, t }).problem, 'invalid');
  const taken = takenNames([{ Name: ' Pôle A › Finances ' }, { Name: '' }, {}]);
  assert.deepEqual([...taken], ['pôle a › finances'], 'les noms pris, en minuscules, sans les vides');
  assert.equal(groupDraft({ tree: TREE, id: ID.aFin, taken, t }).problem, 'taken');
  assert.equal(groupDraft({ tree: TREE, id: ID.aFin, name: 'PÔLE A › FINANCES', edited: true, taken, t }).problem, 'taken', 'la casse ne distingue pas deux groupes');
  assert.deepEqual([...takenNames(null)], []);
});

test('la recherche d\'un niveau : mots dans n\'importe quel ordre, accents et casse ignorés ; un nœud reste quand un descendant correspond', () => {
  const none = filterTree(TREE, '  ');
  assert.equal(none.root, TREE);
  assert.equal(none.open, null, 'sans recherche, la fenêtre garde ce que la personne a déplié');
  const found = filterTree(TREE, 'budget finances');
  assert.deepEqual(found.root.ch.map(node => node.name), ['Pôle A'], 'les mots se cherchent dans le chemin entier, dans l\'ordre qu\'on veut');
  assert.deepEqual(found.root.ch[0].ch.map(node => node.name), ['Finances']);
  assert.deepEqual(found.root.ch[0].ch[0].ch.map(node => node.name), ['Budget']);
  assert.deepEqual([...found.open].sort(), ['', ID.a, ID.aFin].sort(), 'ce qui correspond se voit : les ancêtres se déplient');
  const accent = filterTree(TREE, 'POLE EDUCATION');
  assert.deepEqual(accent.root.ch.map(node => node.name), ['Pôle Éducation']);
  assert.deepEqual(filterTree(TREE, 'zzz').root.ch, [], 'rien ne correspond : une hiérarchie vide');
  assert.equal(TREE.ch.length, 3, 'la hiérarchie de l\'annuaire n\'est pas modifiée');
});

test('qui peut créer un groupe depuis un niveau : jamais la liste fusionnée ni une copie, seulement un propriétaire, et seulement s\'il y a des niveaux', () => {
  const ok = { merged: false, sub: false, admin: true, config: { levels: [{ label: 'Pôle' }] } };
  assert.equal(groupBlock(ok, null, t), '');
  assert.equal(groupBlock(null, null, t), '');
  assert.equal(groupBlock({ ...ok, merged: true }, null, t), t('an.grp.noMerged'));
  assert.equal(groupBlock({ ...ok, sub: true }, null, t), t('an.grp.noSub'));
  assert.equal(groupBlock(ok, 'Le document est en lecture seule.', t), 'Le document est en lecture seule.');
  assert.equal(groupBlock({ ...ok, admin: false }, null, t), t('an.grp.whyAdmins'));
  assert.equal(groupBlock({ ...ok, config: { levels: [] } }, null, t), t('an.grp.noLevels'));
  for (const key of ['noMerged', 'noSub', 'whyAdmins', 'noLevels']) assert.ok(t(`an.grp.${key}`).length > 20, key);
});

test('les personnes d\'un groupe lues par l\'API : l\'étiquette « L » de la liste n\'est pas une adresse', () => {
  const [group] = sharing.groupsOf([{ id: 1, Name: 'Finances', Count: 2, Source: 'org:People', Node: ID.aFin, Members: ['L', 'ana@x.fr', 'bob@x.fr'] }]);
  assert.deepEqual(group.members, ['ana@x.fr', 'bob@x.fr'], 'deux personnes, pas trois : l\'étiquette de liste que Grist ajoute s\'en va');
  assert.deepEqual(sharing.groupsOf([{ id: 2, Name: 'Achats', Members: ['a@x.fr'] }])[0].members, ['a@x.fr']);
  assert.deepEqual(sharing.groupsOf([{ id: 3, Name: 'Vide', Members: null }])[0].members, []);
  assert.deepEqual(sharing.groupsOf([{ id: 4, Name: 'Mêlé', Members: ['L', 'a@x.fr', 12, null] }])[0].members, ['a@x.fr']);
});

// ---------- le verrou, avec des groupes de l'organigramme ----------

const col = (id, type, extra = {}) => ({ id, type, genre: type.startsWith('Ref:') ? 'ref' : type === 'Bool' ? 'bool' : 'text', ref: type.startsWith('Ref:') ? type.slice(4) : '',
  visible: '', ...extra });
const SCHEMA = {
  People: { columns: [col('Name', 'Text'), col('Email', 'Text'), col('Structure', 'Ref:Structures', { visible: 'Pole' }), col('Service', 'Text'), col('Role', 'Bool')] },
  Structures: { columns: [col('Pole', 'Text'), col('Direction', 'Text')] },
};
const LEVELS = [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }];
const config = (edit = {}) => readConfig({ name: 'Name', email: 'Email', levels: LEVELS, edit });
const say = key => t(`an.lock.note.${key}`);
const DEFAULT = { resources: [{ id: 1, tableId: '', colIds: '' }], rules: [{ id: 1, resource: 1, aclFormula: '', permissionsText: 'all', permissions: 63, rulePos: 1 }] };
const BASE_COLUMNS = [{ id: 70, parentId: 7, colId: 'Name' }, { id: 71, parentId: 7, colId: 'Email' }];

// Le document tel qu'il est une fois ce que demande `wanted` posé : ses colonnes d'aide, ses ressources et ses règles.
function posed(wanted) {
  const columns = [...BASE_COLUMNS, ...wanted.helpers.map((each, at) => ({ id: 80 + at, parentId: 7, colId: each.id, isFormula: true, formula: each.formula }))];
  const groups = lockResources(wanted, say);
  const resources = [...DEFAULT.resources, ...groups.map((group, at) => ({ id: 10 + at, tableId: 'People', colIds: group.colIds }))];
  let rule = 1;
  const rules = [...DEFAULT.rules, ...groups.flatMap((group, at) => group.rules.map((each, rank) => ({ id: (rule += 1), resource: 10 + at, aclFormula: each.formula,
    permissionsText: each.rights, rulePos: rank + 1, memo: each.memo })))];
  return { tables: [{ id: 7, tableId: 'People' }], columns, resources, rules };
}
const raw0 = () => ({ tables: [{ id: 7, tableId: 'People' }], columns: BASE_COLUMNS, resources: DEFAULT.resources, rules: DEFAULT.rules });
const modelOf = (raw, org, edit = { self: true }) => lockModel({ raw, table: 'People', config: config(edit), schema: SCHEMA, t, locale: 'fr', org });
const specOf = (options, edit = { self: true }) => lockSpec({ table: 'People', config: config(edit), schema: SCHEMA, ...options });

test('la fenêtre du verrou avec des groupes : seule leur protection posée n\'est pas un verrou complet, et « Retirer » ne la retire pas', () => {
  const protection = posed(specOf({ groups: true, partial: true }));
  const withGroups = modelOf(protection, true);
  assert.equal(withGroups.state, 'groups', 'la protection des groupes est posée, le verrou complet ne l\'est pas');
  assert.equal(withGroups.ready, true);
  assert.equal(withGroups.put, 'put', 'poser le verrou complet reste proposé');
  assert.equal(withGroups.remove, false, 'rien à retirer que la protection des groupes, qui reste : le geste est grisé');
  assert.notEqual(withGroups.keep, null);
  assert.equal(withGroups.text, t('an.lock.state.groups', { table: 'People' }));
  assert.notEqual(modelOf(protection, false).state, 'groups', 'sans groupe, la protection posée n\'est qu\'un verrou périmé');
  assert.equal(modelOf(protection, false).remove, true, 'sans groupe, rien ne la garde : on la retire');
});

test('la fenêtre du verrou avec des groupes : le verrou complet posé est « à jour », et son retrait garde la protection des groupes', () => {
  const full = posed(specOf({ groups: true }));
  const model = modelOf(full, true);
  assert.equal(model.state, 'current');
  assert.equal(model.remove, true, 'le verrou complet se retire (« qui modifie les fiches » part)');
  assert.deepEqual(model.keep.protect, ['Email', 'Structure', 'Service'], 'ce que le retrait laisse en place');
  assert.deepEqual(model.keep.helpers.map(each => each.id), [NODE_COLUMN]);
  assert.equal(modelOf(posed(specOf({})), true).keep.protect.length, 3);
  assert.equal(modelOf(posed(specOf({})), false).keep, null, 'sans groupe, rien ne reste');
});

test('chaque phrase des groupes existe en français et en anglais', () => {
  const fr = createI18n('fr').t, en = createI18n('en').t;
  for (const key of ['button', 'tip', 'title', 'level', 'search', 'name', 'scope.below', 'scope.only', 'create', 'pose.title', 'pose.ok', 'pose.reload', 'done', 'off.title']) {
    assert.notEqual(fr(`an.grp.${key}`), `an.grp.${key}`, `fr ${key}`);
    assert.notEqual(en(`an.grp.${key}`), `an.grp.${key}`, `en ${key}`);
    assert.notEqual(fr(`an.grp.${key}`, { name: 'x' }), en(`an.grp.${key}`, { name: 'x' }), `la phrase ${key} est traduite`);
  }
  assert.equal(en('manage.groups.org.hide'), 'Hide', 'l\'anglais de « Replier »');
});

// ---------- le verrou, avec un groupe qui modifie les fiches (« Personnes d'un groupe ») ----------

const GROUP = { name: 'Finances', node: '\u001f0:Ressources\u001f1:Finances', scope: 'below' };
const editorsOf = spec => spec.helpers.find(each => each.id === EDITORS_COLUMN);

test('un groupe qui modifie les fiches : la colonne d\'aide relit la ligne du groupe par son nom, et le verrou protège l\'adresse et les niveaux', () => {
  const spec = specOf({ groups: true }, { group: GROUP });
  assert.equal(spec.ok, true);
  assert.equal(spec.group, 'Finances');
  assert.equal(spec.editors, true, 'un groupe désigné demande la colonne des éditeurs');
  assert.deepEqual(spec.protect, ['Email', 'Structure', 'Service'], 'qui change sa place changerait de groupe : seuls les propriétaires la changent');
  const formula = editorsOf(spec).formula;
  assert.match(formula, /g = GFS_Groups\.lookupOne\(NameL=str\("Finances"\)\.strip\(\)\.lower\(\)\)/, 'la ligne est relue par son nom, comme les partages de fichiers');
  assert.match(formula, /out\.update\(g\.Members or \(\)\)/);
  assert.match(formula, /except NameError:\n  pass/, 'sans la table des groupes, le calcul ne casse pas');
  assert.match(formula, /return tuple\(sorted\(out\)\)$/);
  const rules = lockResources(spec, say).find(each => each.colIds === '*').rules.map(rule => rule.key);
  assert.deepEqual(rules, ['owners', 'create.guard', 'editors', 'others'], 'la règle de création vient juste après celle des propriétaires');
  assert.equal(specOf({}, { group: GROUP }).group, 'Finances', 'sans groupe de l\'organigramme lu, le groupe désigné ouvre quand même la colonne des éditeurs');
  assert.equal(specOf({ groups: true }, { self: true }).group, '', 'aucun groupe désigné : rien de plus dans la formule');
  assert.ok(!editorsOf(specOf({ groups: true }, { self: true })).formula.includes('GFS_Groups'));
});

test('le nom du groupe entre dans la formule comme un texte : guillemets et barre oblique ne la cassent pas', () => {
  const name = 'Pôle "A" \\ B';
  const formula = editorsOf(specOf({ groups: true }, { group: { ...GROUP, name } })).formula;
  assert.ok(formula.includes(`str(${JSON.stringify(name)})`), formula);
  assert.ok(!formula.includes(`str("${name}")`), 'jamais le nom collé tel quel');
});

test('la protection seule ne garde pas le groupe qui modifie (aucun verrou réel n\'est demandé), et le verrou suit le groupe enregistré', () => {
  const partial = specOf({ groups: true, partial: true }, { group: GROUP });
  assert.deepEqual([partial.group, partial.editors, partial.helpers.map(each => each.id)], ['', false, [NODE_COLUMN]]);
  const key = edit => lockKey(config(edit), 'People');
  assert.notEqual(key({ self: true }), key({ self: true, group: GROUP }), 'désigner un groupe change ce que le verrou veut');
  assert.notEqual(key({ group: GROUP }), key({ group: { ...GROUP, name: 'Achats' } }));
  assert.equal(key({ group: GROUP }), key({ group: { ...GROUP, node: '\u001f0:Autre', scope: 'only' } }), 'la copie du nœud ne regarde que GFS, pas les règles de Grist');
});

test('la fenêtre du verrou dit le groupe, ce qu\'il coûte, et le verrou posé avec lui est « à jour »', () => {
  const edit = { group: GROUP };
  const wanted = specOf({ groups: true }, edit);
  const posedWithGroup = posed(wanted);
  const model = modelOf(posedWithGroup, true, edit);
  assert.equal(model.state, 'current');
  assert.ok(model.rules.some(line => line.includes('groupe « Finances »')), model.rules.join(' | '));
  const fresh = modelOf(raw0(), true, edit);
  assert.ok(fresh.costs.some(line => line.includes('« Finances »') && line.includes('relu')), 'le prix du groupe est dit avant la pose');
  assert.ok(!modelOf(raw0(), true, { self: true }).costs.some(line => line.includes('relu')), 'sans groupe, pas cette phrase');
  const withoutGroup = modelOf(posedWithGroup, true, { self: true });
  assert.equal(withoutGroup.state, 'stale', 'le groupe retiré du réglage : la colonne d\'aide n\'est plus la bonne, la fenêtre propose la mise à jour');
});

// 23/12 (« ADERA › ADERA ») : un service qui porte le nom de son pôle est DANS le groupe « et dessous » ; il n'est hors du groupe que pour « ce niveau seulement ».
const SAME = buildTree([person('Ana', 'ADERA', 'ADERA'), person('Bob', 'ADERA', 'Achats'), person('Cléo', 'CNRS', 'ADERA')], [{ label: 'Pôle' }, { label: 'Service' }], 'Annuaire');

test('un niveau de même nom sous le niveau choisi n\'est pas un homonyme « et dessous » (il est dans le groupe), il l\'est « seulement »', () => {
  const id = '\u001f0:ADERA';
  assert.deepEqual(groupDraft({ tree: SAME, id, t }).twins, [`CNRS${SEP}ADERA`], 'seul le service d\'un autre pôle est hors du groupe');
  assert.deepEqual(groupDraft({ tree: SAME, id, scope: 'only', t }).twins, [`ADERA${SEP}ADERA`, `CNRS${SEP}ADERA`], 'sans ses services, son propre service est dehors');
});

test('le nom d\'un groupe : ce que le groupe portera, et ce qui l\'empêche (vide, douteux, déjà pris)', () => {
  assert.deepEqual(nameProblem(' Soins ', new Set()), { clean: 'Soins', problem: '' });
  assert.equal(nameProblem('   ').problem, 'empty');
  assert.equal(nameProblem('@x').problem, 'invalid');
  assert.equal(nameProblem('Soins', new Set(['soins'])).problem, 'taken');
});

test('« Cocher plusieurs… » : le choix part du niveau choisi (suivi tout entier), le nom propose le chemin d\'un service suivi seul, rien de coché ne change rien', () => {
  assert.deepEqual(startOf({ multi: null, node: ID.aFin, scope: 'below' }), { postes: [], people: [], follow: [ID.aFin] });
  assert.deepEqual(startOf({ multi: null, node: ID.aFin, scope: 'only' }), { postes: [], people: [], follow: [] }, '« ce niveau seulement » ne se suit pas');
  assert.deepEqual(startOf({ multi: null, node: '', scope: 'below' }).follow, []);
  const kept = { postes: [3], people: [], follow: [] };
  assert.equal(startOf({ multi: kept, node: ID.aFin, scope: 'below' }), kept, 'le choix déjà fait se rouvre tel quel');
  const org = null;
  const one = multiChoice({ answer: { postes: [], people: [], follow: [ID.aFin] }, orgTree: org, tree: TREE, t });
  assert.equal(one.suggest, `Pôle A${SEP}Finances`);
  assert.equal(one.summary, '1 service suivi');
  const many = multiChoice({ answer: { postes: [4], people: [7, 8], follow: [ID.aFin] }, orgTree: org, tree: TREE, t });
  assert.equal(many.suggest, '', 'plusieurs choses : la personne donne le nom');
  assert.equal(many.summary, '1 service suivi · 1 poste · 2 personnes');
  assert.equal(multiChoice({ answer: { postes: [], people: [], follow: [] }, orgTree: org, tree: TREE, t }), null);
});

test('la recherche de la colonne des niveaux garde sa hauteur : `.inp-search` a une base de 150 px, qui dans une colonne est une hauteur (mesuré : 150 px sans `flex: none`, 30 px avec)', () => {
  const base = readFileSync(new URL('../css/explorer.css', import.meta.url), 'utf8').match(/^\.inp-search \{[^}]*\}/m)[0];
  assert.match(base, /flex: 0 1000000 150px/, 'la base de 150 px que la règle suivante doit défaire dans une colonne');
  const rule = readFileSync(new URL('../css/annuaire-tools.css', import.meta.url), 'utf8').match(/^\.inp-search\.an-grp-search \{[^}]*\}/m)[0];
  assert.match(rule, /flex: none/, 'sans cela, la recherche mesure 150 px quand la colonne de droite est plus haute : un vide entre la recherche et la liste');
});
