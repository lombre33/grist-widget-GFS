// Le groupe qui SUIT un service (23/12, lot 2 du choix par l'organigramme) : le groupe garde les nœuds de l'organigramme qu'il suit dans la colonne `Follow` (une
// colonne de plus, additive) ; la formule des membres relit la table des personnes à chaque calcul et prend toute personne dont le chemin (`GFS_Node`) est celui
// d'un service suivi ou passe dessous : un poste ou une personne ajoutés plus tard entrent sans aucun geste. Du code pur : la ligne et les plans
// (js/sharing/sharing-groups-model.js), la formule (jouée par Python), le plan avec la protection (js/annuaire/annuaire-group-poste-plan.js). Ce que Grist en fait
// (une fiche créée plus tard, une personne qui change de service) se mesure dans un vrai Grist : labo/run-choix-organigramme.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { planPosteGroup } from '../js/annuaire/annuaire-group-poste-plan.js';
import { groupsOfPerson } from '../js/annuaire/annuaire-edit-rights.js';
import * as model from '../js/sharing/sharing-model.js';

const POSTE = { table: 'People', email: 'Email', column: 'Poste', ids: [], follow: ['\u001f0:Soins'] };
const HAVE = new Set(['Name', 'People', 'Source', 'SourceEmail', 'SourceGroup', 'Node', 'Scope', 'Follow']);

test('la ligne d\'un groupe qui suit un service : la source reste « poste: », les numéros de poste sont vides, `Follow` garde les nœuds ; ni poste ni service : refusé', () => {
  const record = model.groupRecord({ name: 'Soins', poste: POSTE });
  assert.deepEqual(record, { Name: 'Soins', People: '', Source: 'poste:People', SourceEmail: 'Email', SourceGroup: 'Poste', Node: '', Follow: '\u001f0:Soins' });
  const both = model.groupRecord({ name: 'Mixte', people: 'zoe@exemple.fr', poste: { ...POSTE, ids: [4], follow: ['\u001f0:Soins', '\u001f0:Achats', '\u001f0:Soins'] } });
  assert.equal(both.Node, '4');
  assert.equal(both.Follow, '\u001f0:Soins\u001e\u001f0:Achats', 'chaque service une fois, séparés par un signe qu\'aucun nom n\'écrit');
  assert.equal(both.People, 'zoe@exemple.fr', 'les adresses tapées restent');
  assert.equal(model.groupRecord({ name: 'x', poste: { ...POSTE, follow: [] } }), null, 'ni poste ni service');
  assert.equal(model.groupRecord({ name: 'x', poste: { ...POSTE, follow: ['a\u001eb'] } }), null, 'un nœud qui porte le séparateur est écarté : il ne reste rien à suivre');
  assert.equal('Follow' in model.groupRecord({ name: 'x', poste: { ...POSTE, ids: [1], follow: [] } }), false, 'sans service suivi, la colonne n\'est pas écrite');
});

test('les groupes pour la fenêtre : `poste.follow` liste les services suivis ; un éditeur, qui ne lit pas `Follow`, voit un groupe de poste sans eux', () => {
  const [owner] = model.groupsOf([{ id: 1, Name: 'Soins', Count: 3, ...model.groupRecord({ name: 'Soins', poste: POSTE }), Members: ['a@x.fr'] }]);
  assert.deepEqual(owner.poste, { table: 'People', email: 'Email', column: 'Poste', ids: [], follow: ['\u001f0:Soins'] });
  const [editor] = model.groupsOf([{ id: 1, Name: 'Soins', Count: 3, Source: 'poste:People' }]);
  assert.deepEqual(editor.poste.follow, []);
  assert.deepEqual(model.followIdsOf('\u001f0:A\u001e\u001f0:B\u001e\u001e'), ['\u001f0:A', '\u001f0:B']);
});

test('les sources de la formule : un groupe qui suit un service compte pour son annuaire, qu\'il soit « poste: » ou « org: » ; la protection le compte aussi', () => {
  const rows = [{ Name: 'a', ...model.groupRecord({ name: 'a', poste: POSTE }) },
    { Name: 'b', Source: 'org:People', SourceEmail: 'Email', Node: '\u001f0:Achats', Follow: '\u001f0:Soins' },
    { Name: 'c', ...model.groupRecord({ name: 'c', poste: { ...POSTE, follow: [], ids: [2] } }) },
    { Name: 'd', Source: 'org:Autres', SourceEmail: 'Mail', Follow: '\u001f0:X' }];
  assert.deepEqual(model.followSourcesOf(rows).map(item => `${item.table}.${item.email}`).sort(), ['Autres.Mail', 'People.Email']);
  assert.deepEqual(model.followGroupsOn(rows, 'People').map(row => row.Name), ['a', 'b']);
  assert.deepEqual(model.orgGroupsOn(rows, 'People').map(row => row.Name), ['a', 'b'], 'un groupe qui suit un service lit les niveaux comme un groupe de l\'organigramme : leur protection suit');
  assert.deepEqual(model.followGroupsOn([{ Name: 'z', Source: 'poste:People', SourceEmail: 'Email', Follow: '' }], 'People'), [], 'un `Follow` vide ne suit rien');
});

test('la formule des membres : le bloc des services suivis n\'est écrit que si un groupe en suit, et il lit la liste dans la ligne (aucun nom de service dans la formule)', () => {
  const none = model.planGroupSources([], [], [{ table: 'People', email: 'Email', column: 'Poste' }]).actions[0][3].formula;
  assert.doesNotMatch(none, /Follow/);
  const some = model.planGroupSources([], [], [{ table: 'People', email: 'Email', column: 'Poste' }], [{ table: 'People', email: 'Email' }]).actions[0][3].formula;
  assert.match(some, /\$Follow/);
  assert.match(some, /People\.all/);
  assert.doesNotMatch(some, /Soins/);
  const bad = model.planGroupSources([], [], [], [{ table: 'People"; import os', email: 'Email' }]).actions[0][3].formula;
  assert.doesNotMatch(bad, /import os/, 'un identifiant douteux n\'entre pas dans la formule');
});

// ---------- la formule suit le service : une fiche ajoutée plus tard entre toute seule ----------

const PYTHON = `
import json, re, sys
data = json.load(sys.stdin)
class Rec:
    def __init__(self, d):
        for k, v in d.items():
            setattr(self, k, v)
class Table:
    def __init__(self, rows): self.rows = rows; self.all = rows
    def lookupRecords(self, **kw): return [r for r in self.rows if all(getattr(r, k) == v for k, v in kw.items())]
rows = [Rec(r) for r in data['rows']]
def run(body, rec, scope):
    code = 'def _f(rec):\\n' + '\\n'.join('    ' + line for line in re.sub(r'\\$(\\w+)', r'rec.\\1', body).splitlines())
    exec(code, scope)
    return scope['_f'](rec)
print(json.dumps([sorted(run(data['members'], Rec(g), {'People': Table(rows)})) for g in data['groups']]))
`;
const python = spawnSync('python3', ['-c', 'import sys; sys.exit(0)']);
const SOINS = '\u001f0:Soins', URGENCES = '\u001f0:Soins\u001f1:Urgences', BLOC = '\u001f0:Soins\u001f1:Bloc', SOINS_PLUS = '\u001f0:SoinsPlus', ACHATS = '\u001f0:Achats';
const PEOPLE = [
  { id: 1, Email: 'ana@exemple.fr', Poste: 1, GFS_Node: URGENCES }, { id: 2, Email: ' BOB@Exemple.fr ', Poste: 2, GFS_Node: BLOC },
  { id: 3, Email: 'cleo@exemple.fr', Poste: 3, GFS_Node: SOINS }, { id: 4, Email: 'dan@exemple.fr', Poste: 4, GFS_Node: ACHATS },
  { id: 5, Email: 'eve@exemple.fr', Poste: 5, GFS_Node: SOINS_PLUS }, { id: 6, Email: '', Poste: 1, GFS_Node: URGENCES }, { id: 7, Email: 'fay@exemple.fr', Poste: 0, GFS_Node: '' },
];

function members(groups, rows = PEOPLE) {
  const formula = model.planGroupSources([], [{ table: 'People', email: 'Email' }], [{ table: 'People', email: 'Email', column: 'Poste' }],
    [{ table: 'People', email: 'Email' }]).actions[0][3].formula;
  const run = spawnSync('python3', ['-I', '-c', PYTHON], { input: JSON.stringify({ rows, members: formula, groups: groups.map(group => ({ Name: '', People: '', Source: '', SourceEmail: '',
    SourceGroup: '', Node: '', Scope: '', Follow: '', ...group })) }), encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}
const follows = (...ids) => ({ Name: 'g', Source: 'poste:People', SourceEmail: 'Email', SourceGroup: 'Poste', Follow: ids.join('\u001e') });

test('un groupe qui suit un service : le service et tout ce qui est dessous, jamais un service voisin dont le nom commence pareil', { skip: python.status !== 0 && 'python3 absent' }, () => {
  const [soins, urgences, achats, both, nothing] = members([follows(SOINS), follows(URGENCES), follows(ACHATS), follows(URGENCES, ACHATS), follows()]);
  assert.deepEqual(soins, ['ana@exemple.fr', 'bob@exemple.fr', 'cleo@exemple.fr'], 'le service, ses sous-services, la fiche sans adresse écartée, l\'adresse nettoyée ; pas « SoinsPlus »');
  assert.deepEqual(urgences, ['ana@exemple.fr'], 'un sous-service : lui seul');
  assert.deepEqual(achats, ['dan@exemple.fr']);
  assert.deepEqual(both, ['ana@exemple.fr', 'dan@exemple.fr'], 'plusieurs services : la réunion');
  assert.deepEqual(nothing, [], 'sans service suivi, personne (jamais tout l\'annuaire)');
});

test('un groupe qui suit un service reste vivant : une fiche créée plus tard entre, une fiche qui change de service sort, un service vide donne un groupe vide', { skip: python.status !== 0 && 'python3 absent' }, () => {
  const group = follows(URGENCES);
  const added = [...PEOPLE, { id: 8, Email: 'gus@exemple.fr', Poste: 9, GFS_Node: URGENCES }];
  assert.deepEqual(members([group], added)[0], ['ana@exemple.fr', 'gus@exemple.fr'], 'une personne ajoutée à ce service entre sans aucun geste');
  const moved = PEOPLE.map(row => (row.id === 1 ? { ...row, GFS_Node: ACHATS } : row));
  assert.deepEqual(members([group], moved)[0], [], 'la fiche qui change de service sort');
  assert.deepEqual(members([follows('\u001f0:Absent')])[0], [], 'un service qui n\'existe plus : un groupe vide, sans erreur');
});

test('un groupe mêle services, postes et adresses tapées ; un groupe de l\'organigramme peut aussi suivre un service en plus de son nœud', { skip: python.status !== 0 && 'python3 absent' }, () => {
  const mixed = { ...follows(ACHATS), People: 'zoe@exemple.fr', Node: '1' };
  assert.deepEqual(members([mixed])[0], ['ana@exemple.fr', 'dan@exemple.fr', 'zoe@exemple.fr'], 'le service suivi, le poste 1 (Ana ; la fiche sans adresse est écartée) et l\'adresse tapée');
  const org = { Name: 'o', Source: 'org:People', SourceEmail: 'Email', Node: ACHATS, Scope: '', Follow: SOINS };
  assert.deepEqual(members([org])[0], ['ana@exemple.fr', 'bob@exemple.fr', 'cleo@exemple.fr', 'dan@exemple.fr']);
});

// ---------- les plans ----------

test('l\'ajout d\'un groupe qui suit un service : `Node` et `Follow` d\'abord quand la table des groupes les ignore, jamais une colonne absente écrite', () => {
  const record = model.groupRecord({ name: 'Soins', poste: POSTE });
  const bare = model.planGroupPoste([], record, new Set(['Name', 'People']));
  assert.deepEqual(bare.adds, ['Node', 'Follow']);
  assert.deepEqual(bare.actions.map(action => action[0] + ' ' + (action[2] || '')), ['AddColumn Node', 'AddColumn Follow', 'ModifyColumn Members', 'AddRecord ']);
  assert.match(bare.actions[2][3].formula, /\$Follow/, 'la formule des membres est relue avec ce groupe');
  assert.deepEqual(model.planGroupPoste([], record, HAVE).adds, []);
  const old = model.planGroupPoste([], model.groupRecord({ name: 'x', poste: { ...POSTE, ids: [1], follow: [] } }), new Set(['Name', 'People']));
  assert.deepEqual(old.adds, ['Node'], 'un groupe de postes seuls n\'ajoute pas `Follow`');
  assert.equal(model.planGroupPoste([], { ...record, Node: '', Follow: '' }, HAVE).reason, 'invalid', 'ni poste ni service');
});

const ROW = { id: 11, Name: 'Soins', People: '', ...model.groupRecord({ name: 'Soins', poste: { ...POSTE, follow: [], ids: [3] } }) };

test('modifier un groupe : lui donner un service ajoute `Follow` s\'il manque, ne plus en suivre le vide (si la colonne existe), un retrait de tout en fait un groupe d\'adresses', () => {
  const add = model.planGroupPosteUpdate([ROW], 11, { people: '', poste: POSTE }, new Set(['Name', 'People', 'Node']));
  assert.deepEqual(add.actions.map(action => action[0] + ' ' + (action[2] || '')), ['AddColumn Follow', 'ModifyColumn Members', 'UpdateRecord 11']);
  assert.equal(add.actions[2][3].Follow, '\u001f0:Soins');
  assert.equal(add.actions[2][3].Node, '');
  const drop = model.planGroupPosteUpdate([{ ...ROW, Follow: SOINS }], 11, { people: '', poste: { ...POSTE, follow: [], ids: [3] } }, HAVE);
  assert.equal(drop.actions.at(-1)[3].Follow, '', 'le service n\'est plus suivi : la colonne se vide');
  const without = model.planGroupPosteUpdate([ROW], 11, { people: '', poste: { ...POSTE, follow: [], ids: [3] } }, new Set(['Name', 'People', 'Node']));
  assert.equal('Follow' in without.actions.at(-1)[3], false, 'une colonne absente ne s\'écrit jamais');
  const none = model.planGroupPosteUpdate([{ ...ROW, Follow: SOINS }], 11, { people: 'a@exemple.fr', poste: null }, HAVE);
  assert.deepEqual(none.actions, [['UpdateRecord', 'GFS_Groups', 11, { People: 'a@exemple.fr', Source: '', SourceEmail: '', SourceGroup: '', Node: '', Follow: '' }]]);
  assert.equal(model.planGroupPosteUpdate([ROW], 11, { people: '', poste: { ...POSTE, follow: [], ids: [] } }, HAVE).reason, 'invalid', 'ni poste ni service');
});

// ---------- le plan avec la protection ----------

const col = (id, type, extra = {}) => ({ id, type, genre: type.startsWith('Ref:') ? 'ref' : 'text', ref: /^Ref:/.test(type) ? type.slice(4) : '', visible: '', formula: false, ...extra });
const SCHEMA = {
  People: { columns: [col('Name', 'Text'), col('Email', 'Text'), col('Poste', 'Ref:Postes', { visible: 'Intitule' }), col('Service', 'Text'), col('Pole', 'Text')] },
  Postes: { columns: [col('Intitule', 'Text')] },
};
const configOf = extra => readConfig({ name: 'Name', email: 'Email', title: 'Poste', levels: [], ...extra });
const LEVELS = [{ label: 'Pôle', path: ['Pole'] }, { label: 'Service', path: ['Service'] }];
const DEFAULT = { resources: [{ id: 1, tableId: '', colIds: '' }], rules: [{ id: 1, resource: 1, aclFormula: '', permissionsText: 'all', permissions: 63, rulePos: 1 }] };
const RAW = { tables: [{ id: 7, tableId: 'People' }], columns: [], ...DEFAULT };
const plan = (extra = {}) => planPosteGroup({ raw: RAW, groupRows: [], groupColumns: new Set(['Node', 'Follow']), table: 'People', config: configOf({ levels: LEVELS }),
  schema: SCHEMA, name: 'Soins', ids: [], follow: [SOINS], say: key => `note ${key}`, ...extra });

test('le plan d\'un groupe qui suit un service : le chemin des personnes (`GFS_Node`) et la protection des niveaux sont posés ; sans niveaux, rien à suivre (raison dite)', () => {
  const made = plan();
  assert.equal(made.ok, true);
  assert.equal(made.record.Follow, SOINS);
  assert.equal(made.record.Node, '');
  assert.equal(made.rules, true);
  assert.ok(made.spec.nodes, 'le chemin des personnes sert à la formule : il est posé avec la protection');
  assert.ok(made.helpers.some(action => action[0] === 'AddColumn' && action[2] === 'GFS_Node'), 'la colonne d\'aide est créée avec l\'accord de la première pose');
  assert.ok(made.protect.includes('Pole') && made.protect.includes('Service'), made.protect.join());
  assert.equal(plan({ config: configOf() }).reason, 'no-level', 'un annuaire sans niveaux : rien à suivre, l\'écran propose de les régler');
  assert.equal(plan({ config: configOf(), follow: [], ids: [1] }).ok, true, 'des postes seuls n\'ont pas besoin de niveaux');
});

test('la fiche d\'une personne dit « service » pour un groupe qui ne suit que des services, « poste » pour les postes (et pour un mélange)', () => {
  const groups = [{ name: 'Soins', org: null, source: '', poste: { ids: [], follow: [SOINS] }, members: ['a@exemple.fr'] },
    { name: 'Cadres', org: null, source: '', poste: { ids: [3], follow: [] }, members: ['a@exemple.fr'] },
    { name: 'Mixte', org: null, source: '', poste: { ids: [3], follow: [SOINS] }, members: ['a@exemple.fr'] }];
  assert.deepEqual(groupsOfPerson({ email: 'a@exemple.fr' }, groups), [{ name: 'Soins', kind: 'service' }, { name: 'Cadres', kind: 'poste' }, { name: 'Mixte', kind: 'poste' }]);
});
