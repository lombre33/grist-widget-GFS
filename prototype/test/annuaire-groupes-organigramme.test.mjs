// Les groupes de l'organigramme (03/12, « Groupes de l'organigramme ») : un groupe du partage dont les membres sont ceux d'un nœud de l'annuaire, avec ou sans ce
// qui est dessous. Du code pur : la ligne et le plan d'un groupe (js/sharing/sharing-model.js), la protection des colonnes de niveau que ces groupes demandent au
// verrou (js/annuaire/annuaire-lock.js), et la preuve que la formule des membres dit ce que dit l'arbre de l'annuaire (les formules sont jouées par Python).
// Ce que Grist en fait (règles lues, groupes qui bougent sans recharger la page) se mesure dans un vrai Grist : labo/run-groupes-organigramme.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { buildPeople, buildTree, peopleIn } from '../js/annuaire/annuaire-model.js';
import { lockSpec, lockResources, planLock, planUnlock, fullLockPosed, NODE_COLUMN, EDITORS_COLUMN } from '../js/annuaire/annuaire-lock.js';
import * as model from '../js/sharing/sharing-model.js';

const col = (id, type, extra = {}) => ({ id, type, genre: type.startsWith('Ref:') ? 'ref' : type === 'Bool' ? 'bool' : 'text', ref: type.startsWith('Ref:') ? type.slice(4) : '',
  visible: '', ...extra });
const SCHEMA = {
  People: { columns: [col('Name', 'Text'), col('Email', 'Text'), col('Structure', 'Ref:Structures', { visible: 'Pole' }), col('Service', 'Text'), col('Role', 'Bool')] },
  Structures: { columns: [col('Pole', 'Text'), col('Direction', 'Text')] },
};
const LEVELS = [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }];
const config = (edit = {}, extra = {}) => readConfig({ name: 'Name', email: 'Email', levels: LEVELS, edit, ...extra });
const say = key => `note ${key}`;
const spec = (edit, options = {}) => lockSpec({ table: 'People', config: config(edit), schema: SCHEMA, ...options });

// ---------- la ligne et le plan d'un groupe ----------

const ORG = { table: 'People', email: 'Email', node: '\u001f0:Ressources\u001f1:Finances', scope: 'below' };

test('la ligne d\'un groupe de l\'organigramme : la source dit « org: » et la table, le nœud et la portée suivent ; un identifiant douteux ou un nœud vide est refusé', () => {
  assert.deepEqual(model.groupRecord({ name: 'Finances', org: ORG }), { Name: 'Finances', People: '', Source: 'org:People', SourceEmail: 'Email', SourceGroup: '',
    Node: ORG.node, Scope: '' });
  assert.equal(model.groupRecord({ name: 'Finances', org: { ...ORG, scope: 'only' } }).Scope, 'only');
  assert.equal(model.groupRecord({ name: 'Finances', org: { ...ORG, table: 'Peo ple' } }), null);
  assert.equal(model.groupRecord({ name: 'Finances', org: { ...ORG, email: 'a; b' } }), null);
  assert.equal(model.groupRecord({ name: 'Finances', org: { ...ORG, node: '' } }), null, 'la racine n\'est pas un groupe');
  assert.deepEqual(model.groupRecord({ name: 'Achats', people: 'a@x.fr' }).Node, undefined, 'un groupe tapé n\'écrit aucune colonne que la table pourrait ignorer');
});

test('l\'ajout : les colonnes Node et Scope d\'abord quand la table les ignore, la formule des membres relue, puis la ligne ; un nom pris est refusé', () => {
  const record = model.groupRecord({ name: 'Finances', org: ORG });
  const old = model.planGroupOrg([], record, new Set(['Name', 'Members']));
  assert.equal(old.ok, true);
  assert.deepEqual(old.actions.map(action => action.slice(0, 3).map(String).join(' ')), ['AddColumn GFS_Groups Node', 'AddColumn GFS_Groups Scope', 'ModifyColumn GFS_Groups Members',
    'AddRecord GFS_Groups null']);
  assert.deepEqual(old.adds, ['Node', 'Scope']);
  const current = model.planGroupOrg([], record, new Set(['Node', 'Scope']));
  assert.deepEqual(current.actions.map(action => action[0]), ['ModifyColumn', 'AddRecord'], 'rien à ajouter quand les colonnes sont là');
  assert.equal(model.planGroupOrg([{ Name: 'finances' }], record).reason, 'exists');
  assert.equal(model.planGroupOrg([], null).reason, 'invalid');
});

test('la formule des membres garde chaque source : un groupe lu d\'une table ajouté après un groupe de l\'organigramme ne le fait pas oublier, et inversement', () => {
  const rows = [{ Name: 'Finances', ...model.groupRecord({ name: 'Finances', org: ORG }) }];
  const read = model.planGroupAdd(rows, model.groupRecord({ name: 'Achats', source: { table: 'Contacts', email: 'Mail', group: 'Equipe' } }));
  assert.match(read.actions[0][3].formula, /Contacts\.lookupRecords\(Equipe=\$Name\)[\s\S]*People\.all/);
  const reading = model.planGroupsRead(rows, { table: 'Contacts', email: 'Mail', group: 'Equipe' }, ['Achats']);
  assert.match(reading.actions[0][3].formula, /People\.all/);
  const more = model.planGroupOrg(rows, model.groupRecord({ name: 'Paie', org: { ...ORG, node: '\u001f0:Ressources\u001f1:Finances\u001f2:Paie' } }), new Set(['Node', 'Scope']));
  assert.equal((more.actions[0][3].formula.match(/People\.all/g) || []).length, 1, 'un seul parcours par annuaire, pas un par groupe');
});

test('un groupe de l\'organigramme pour la fenêtre : le nœud et la portée, jamais pris pour un groupe lu d\'une table ni pour un groupe qu\'on tape', () => {
  const [typed, group] = model.groupsOf([{ id: 1, Name: 'Finances', Count: 4, Source: 'org:People', SourceEmail: 'Email', Node: ORG.node, Scope: 'only' }, { id: 2, Name: 'Achats', People: 'a@x.fr' }]);
  assert.deepEqual(group.org, { table: 'People', email: 'Email', node: ORG.node, scope: 'only' });
  assert.equal(group.source, '', 'pas une table lue');
  assert.equal(typed.org, null);
  const hidden = model.groupsOf([{ id: 3, Name: 'Finances', Count: 4, Source: 'org:People' }])[0];
  assert.deepEqual([hidden.org.table, hidden.org.node, hidden.org.scope], ['People', '', 'below'], 'un éditeur ne lit pas le nœud : le groupe reste dit de l\'organigramme');
  assert.deepEqual(model.orgGroupsOn([{ Node: 'x', Source: 'org:People' }, { Node: '', Source: 'org:People' }, { Node: 'y', Source: 'org:Autre' }, { Source: 'People' }], 'People').length, 1);
  assert.deepEqual(model.orgSourcesOf([{ Source: 'org:People', SourceEmail: 'Email', Node: 'x' }, { Source: 'org:People', SourceEmail: 'Email', Node: 'y' },
    { Source: 'org:a b', SourceEmail: 'Email', Node: 'x' }, { Source: 'Contacts', SourceEmail: 'Mail', SourceGroup: 'G' }]), [{ table: 'People', email: 'Email' }]);
  assert.deepEqual(model.sourcesOf([{ Source: 'org:People', SourceEmail: 'Email', SourceGroup: '', Node: 'x' }]), [], 'une source « org: » n\'est pas une table lue par colonne');
});

// ---------- ce que ces groupes demandent au verrou ----------

test('des groupes lisent les niveaux : la colonne d\'aide du nœud, l\'adresse et les colonnes de niveau aux propriétaires seuls, quel que soit « qui modifie les fiches »', () => {
  const wanted = spec({}, { groups: true });
  assert.equal(wanted.ok, true);
  assert.deepEqual(wanted.helpers.map(each => each.id), [NODE_COLUMN]);
  assert.deepEqual(wanted.protect, ['Email', 'Structure', 'Service']);
  const resources = lockResources(wanted, say);
  assert.deepEqual(resources.map(group => group.colIds), ['Email,Structure,Service', '*'], 'sans « qui modifie » : le verrou réel d\'avant (les propriétaires seuls) tient');
  const withSelf = spec({ self: true }, { groups: true });
  assert.deepEqual(withSelf.helpers.map(each => each.id), [NODE_COLUMN, EDITORS_COLUMN]);
  assert.deepEqual(withSelf.protect, ['Email', 'Structure', 'Service'], 'avec « chacun sa fiche » seul, on ne se range plus soi-même ailleurs (constaté, 03/12)');
  assert.deepEqual(spec({ self: true }).protect, ['Email'], 'sans groupe, rien ne change');
});

test('la protection seule (sans verrou réel) : les colonnes de niveau aux propriétaires, rien d\'autre ne se ferme', () => {
  const wanted = spec({ self: true, level: 'below', role: 'Role' }, { groups: true, partial: true });
  assert.equal(wanted.partial, true);
  assert.deepEqual(wanted.helpers.map(each => each.id), [NODE_COLUMN], 'pas de colonne d\'aide des éditeurs');
  assert.deepEqual(wanted.protect, ['Email', 'Structure', 'Service']);
  const resources = lockResources(wanted, say);
  assert.deepEqual(resources.map(group => group.colIds), ['Email,Structure,Service', '*'], 'sur la table entière, la seule règle de création : les autres champs restent modifiables comme avant');
  assert.deepEqual(resources[0].rules.map(rule => rule.rights), ['+U', '-U']);
  assert.deepEqual(resources[1].rules.map(rule => [rule.formula, rule.rights]), [['user.Access not in [OWNER] and (newRec.Structure or newRec.Service)', '-C']],
    'un éditeur ne crée pas une fiche déjà rangée (22/12, mesuré dans un vrai Grist)');
  assert.deepEqual(wanted.guard, ['Structure', 'Service'], 'l\'adresse seule ne range personne : elle n\'est pas gardée');
  const noLevel = lockSpec({ table: 'People', config: readConfig({ name: 'Name', email: 'Email' }), schema: SCHEMA, groups: true, partial: true });
  assert.deepEqual([noLevel.helpers, noLevel.protect], [[], []], 'sans organigramme, rien à protéger');
});

const TABLES = [{ id: 7, tableId: 'People' }];
const COLUMNS = [{ id: 70, parentId: 7, colId: 'Name' }, { id: 71, parentId: 7, colId: 'Email' }];
const DEFAULT = { resources: [{ id: 1, tableId: '', colIds: '' }], rules: [{ id: 1, resource: 1, aclFormula: '', permissionsText: 'all', permissions: 63, rulePos: 1 }] };
const existing = (rules = DEFAULT.rules, resources = DEFAULT.resources, columns = COLUMNS) => ({ tables: TABLES, columns, rules, resources });

test('poser la protection : la colonne du nœud d\'abord, puis les colonnes de niveau et la règle de création, sans autre règle sur la table ; déjà posée, le plan le dit', () => {
  const wanted = spec({}, { groups: true, partial: true });
  const first = planLock(existing(), wanted, say);
  assert.equal(first.reason, 'no-helper');
  assert.deepEqual(first.columns.map(action => action.slice(0, 3)), [['AddColumn', 'People', NODE_COLUMN]]);
  const columns = [...COLUMNS, { id: 72, parentId: 7, colId: NODE_COLUMN, formula: wanted.helpers[0].formula, isFormula: true }];
  const plan = planLock(existing(DEFAULT.rules, DEFAULT.resources, columns), wanted, say);
  assert.equal(plan.ok, true);
  assert.equal(plan.firstRule, true, 'la première règle du document : le plan le dit (elle coûte l\'import et la copie aux éditeurs)');
  const resources = plan.actions.filter(action => action[1] === '_grist_ACLResources').map(action => action[3]);
  assert.deepEqual(resources, [{ tableId: 'People', colIds: 'Email,Structure,Service' }, { tableId: 'People', colIds: '*' }]);
  const rules = plan.actions.filter(action => action[1] === '_grist_ACLRules').map(action => [action[3].aclFormula, action[3].permissionsText]);
  assert.deepEqual(rules, [['user.Access in [OWNER]', '+U'], ['', '-U'], ['user.Access not in [OWNER] and (newRec.Structure or newRec.Service)', '-C']]);
  const done = { ...existing(DEFAULT.rules, DEFAULT.resources, columns) };
  const posed = { ...done, resources: [...done.resources, { id: 2, tableId: 'People', colIds: 'Email,Structure,Service' }, { id: 3, tableId: 'People', colIds: '*' }],
    rules: [...done.rules, { id: 2, resource: 2, aclFormula: 'user.Access in [OWNER]', permissionsText: '+U', rulePos: 1, memo: 'GFS : Annuaire · x' },
      { id: 3, resource: 2, aclFormula: '', permissionsText: '-U', rulePos: 2, memo: 'GFS : Annuaire · y' },
      { id: 4, resource: 3, aclFormula: 'user.Access not in [OWNER] and (newRec.Structure or newRec.Service)', permissionsText: '-C', rulePos: 1, memo: 'GFS : Annuaire · z' }] };
  assert.equal(planLock(posed, wanted, say).reason, 'already');
});

test('retirer le verrou quand des groupes lisent les niveaux : « qui modifie les fiches » part, la protection des niveaux et la colonne du nœud restent', () => {
  const full = spec({ self: true, level: 'below' }, { groups: true });
  const keep = spec({ self: true, level: 'below' }, { groups: true, partial: true });
  const columns = [...COLUMNS, { id: 72, parentId: 7, colId: NODE_COLUMN, formula: keep.helpers[0].formula, isFormula: true }, { id: 73, parentId: 7, colId: EDITORS_COLUMN }];
  const wantedFull = lockResources(full, say);
  const resources = [...DEFAULT.resources, ...wantedFull.map((group, i) => ({ id: 10 + i, tableId: 'People', colIds: group.colIds }))];
  let rule = 1;
  const rules = [...DEFAULT.rules, ...wantedFull.flatMap((group, i) => group.rules.map((each, at) => ({ id: (rule += 1), resource: 10 + i, aclFormula: each.formula,
    permissionsText: each.rights, rulePos: at + 1, memo: each.memo })))];
  const plan = planUnlock(existing(rules, resources, columns), 'People', { keep, say });
  assert.equal(plan.ok, true);
  assert.equal(plan.kept, true);
  assert.deepEqual(plan.actions.filter(action => action[0] === 'RemoveColumn'), [['RemoveColumn', 'People', EDITORS_COLUMN]], 'la colonne du nœud reste : des groupes la lisent');
  assert.ok(!plan.actions.some(action => action[0] === 'RemoveColumn' && action[2] === NODE_COLUMN));
  const written = plan.actions.filter(action => action[1] === '_grist_ACLResources' && action[0] === 'AddRecord').map(action => action[3].colIds);
  assert.deepEqual(written, ['Email,Structure,Service', '*'], 'la table entière n\'est plus fermée aux autres : seule reste la règle de création');
  const left = plan.actions.filter(action => action[1] === '_grist_ACLRules' && action[0] === 'AddRecord').map(action => action[3].permissionsText);
  assert.deepEqual(left, ['+U', '-U', '-C'], 'ni « +CRUD » des propriétaires ni « -U » pour les autres sur la table');
  assert.equal(fullLockPosed(existing(rules, resources, columns), 'People'), true, 'le verrou réel est posé tant que sa règle des propriétaires l\'est');
  assert.equal(planUnlock(existing(rules, resources, columns), 'People').actions.some(action => action[0] === 'RemoveColumn' && action[2] === NODE_COLUMN), true, 'sans groupe, comme avant');
});

// ---------- la formule des membres dit ce que dit l'arbre ----------

const PYTHON = `
import json, re, sys
data = json.load(sys.stdin)
class Rec:
    def __init__(self, d):
        for k, v in d.items():
            setattr(self, k, Rec(v) if isinstance(v, dict) else v)
class Table:
    def __init__(self, rows): self.all = rows
rows = [Rec(r) for r in data['rows']]
def run(body, rec, scope):
    code = 'def _f(rec):\\n' + '\\n'.join('    ' + line for line in re.sub(r'\\$(\\w+)', r'rec.\\1', body).splitlines())
    exec(code, scope)
    return scope['_f'](rec)
for r in rows:
    r.GFS_Node = run(data['node'], r, {})
out = []
for g in data['groups']:
    out.append(sorted(run(data['members'], Rec(g), {'People': Table(rows)})))
print(json.dumps(out))
`;
const STRUCTURES = { id: [1, 2, 3], Pole: ['Ressources', 'Ressources', 'Recherche'], Direction: ['Finances', 'Personnel', 'Finances'] };
const PEOPLE_DATA = {
  id: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  Name: ['Ana', 'Bob', 'Cleo', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy'],
  Email: ['a@exemple.fr', ' B@Exemple.fr ', 'c@exemple.fr', 'd@exemple.fr', 'e@exemple.fr', 'f@exemple.fr', 'g@exemple.fr', 'h@exemple.fr', ''],
  Structure: [1, 1, 1, 1, 2, 3, 0, 0, 1],
  Service: ['Paie', 'Paie', 'Achats', '', 'Recrutement', 'Paie', '', 'Paie', 'Paie'],
  Role: [false, false, false, true, false, false, false, false, false],
};
const GRID = { People: PEOPLE_DATA, Structures: STRUCTURES };
const python = spawnSync('python3', ['-c', 'import sys; sys.exit(0)']);

function members(groups) {
  const wanted = spec({}, { groups: true, partial: true });
  const rows = PEOPLE_DATA.id.map((id, i) => {
    const ref = STRUCTURES.id.indexOf(PEOPLE_DATA.Structure[i]);
    return { id, Email: PEOPLE_DATA.Email[i], Service: PEOPLE_DATA.Service[i], Structure: ref < 0 ? { Pole: '', Direction: '' } : { Pole: STRUCTURES.Pole[ref], Direction: STRUCTURES.Direction[ref] } };
  });
  const formula = model.planGroupSources([], [{ table: 'People', email: 'Email' }]).actions[0][3].formula;
  const run = spawnSync('python3', ['-I', '-c', PYTHON], { input: JSON.stringify({ rows, node: wanted.helpers[0].formula, members: formula,
    groups: groups.map(group => ({ Name: group.Name, People: group.People || '', Source: group.Source, Node: group.Node, Scope: group.Scope })) }), encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test('la formule des membres dit ce que dit l\'arbre de l\'annuaire : chaque nœud avec ce qui est dessous, ou lui seul ; deux directions de même nom ne se mêlent pas', { skip: python.status !== 0 && 'python3 absent' }, () => {
  const cfg = config();
  const people = buildPeople(cfg, 'People', GRID, SCHEMA);
  const tree = buildTree(people, cfg.levels, 'Racine');
  const nodes = [];
  const walk = node => { for (const child of node.ch) { nodes.push(child); walk(child); } };
  walk(tree);
  assert.ok(nodes.length >= 6, 'des pôles, des directions, des services');
  const mail = list => list.map(person => person.email.trim().toLowerCase()).filter(Boolean).sort();
  for (const scope of ['below', 'only']) {
    const found = members(nodes.map(node => model.groupRecord({ name: node.name, org: { table: 'People', email: 'Email', node: node.id, scope } })));
    nodes.forEach((node, i) => assert.deepEqual(found[i], mail(scope === 'only' ? node.own : peopleIn(node)), `${node.id.replace(/\u001f/g, '/')} (${scope})`));
  }
  const finances = nodes.filter(node => node.name === 'Finances');
  assert.equal(finances.length, 2, 'la direction « Finances » existe sous deux pôles');
  const [a, b] = members(finances.map(node => model.groupRecord({ name: 'F', org: { table: 'People', email: 'Email', node: node.id, scope: 'below' } })));
  assert.equal(a.filter(each => b.includes(each)).length, 0, 'aucun membre commun : le chemin complet distingue les deux');
  assert.deepEqual(members([{ Name: 'x', Source: 'org:People', Node: '', Scope: '' }]), [[]], 'un nœud vide ne donne personne (jamais tout l\'annuaire)');
});
