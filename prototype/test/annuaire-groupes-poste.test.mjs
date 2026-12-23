// Le groupe d'un poste (22/12, « Groupe par poste », choix « Poste et garde ») : un groupe du partage dont les membres sont les personnes qui tiennent un poste (la
// colonne « Poste » de leur fiche, une référence vers la table des postes). Du code pur : la ligne et le plan d'un groupe (js/sharing/sharing-model.js), la
// colonne du poste et le plan avec la protection (js/annuaire/annuaire-group-poste-plan.js), le brouillon de la fenêtre (js/annuaire/annuaire-groups-poste-view.js)
// et la preuve que la formule des membres suit la case « Poste » de la fiche (les formules sont jouées par Python). Ce que Grist en fait (le changement de
// titulaire, le poste vacant, la création d'une fiche refusée) se mesure dans un vrai Grist : labo/run-groupes-poste.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createI18n } from '../js/i18n/i18n.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { lockResources, planLock } from '../js/annuaire/annuaire-lock.js';
import { posteColumn, planPosteGroup } from '../js/annuaire/annuaire-group-poste-plan.js';
import { planOrgGroup } from '../js/annuaire/annuaire-group-plan.js';
import { posteChoices } from '../js/annuaire/annuaire-groups-poste-view.js';
import { groupBlock } from '../js/annuaire/annuaire-groups-view.js';
import * as model from '../js/sharing/sharing-model.js';

const { t } = createI18n('fr');
const col = (id, type, extra = {}) => ({ id, type, genre: type.startsWith('RefList:') ? 'reflist' : type.startsWith('Ref:') ? 'ref' : 'text', ref: /^Ref(List)?:/.test(type) ?
  type.replace(/^Ref(List)?:/, '') : '', visible: '', formula: false, ...extra });
const SCHEMA = {
  People: { columns: [col('Name', 'Text'), col('Email', 'Text'), col('Poste', 'Ref:Postes', { visible: 'Intitule' }), col('Autres', 'RefList:Postes'),
    col('Fonction', 'Text'), col('Calcul', 'Ref:Postes', { formula: true }), col('Structure', 'Ref:Structures', { visible: 'Pole' }), col('Service', 'Text')] },
  Postes: { columns: [col('Intitule', 'Text'), col('Structure', 'Ref:Structures', { visible: 'Pole' })] },
  Structures: { columns: [col('Pole', 'Text')] },
};
const config = (extra = {}) => readConfig({ name: 'Name', email: 'Email', title: 'Poste', levels: [], ...extra });
const say = key => `note ${key}`;
const TABLES = [{ id: 7, tableId: 'People' }];
const DEFAULT = { resources: [{ id: 1, tableId: '', colIds: '' }], rules: [{ id: 1, resource: 1, aclFormula: '', permissionsText: 'all', permissions: 63, rulePos: 1 }] };
const RAW = { tables: TABLES, columns: [], ...DEFAULT };

// ---------- la ligne et le plan d'un groupe ----------

const POSTE = { table: 'People', email: 'Email', column: 'Poste', ids: [3, 1] };

test('la ligne d\'un groupe d\'un poste : la source dit « poste: » et la table, la colonne et les numéros de ligne suivent ; un identifiant douteux ou aucun poste est refusé', () => {
  assert.deepEqual(model.groupRecord({ name: 'Direction des soins', poste: POSTE }), { Name: 'Direction des soins', People: '', Source: 'poste:People', SourceEmail: 'Email',
    SourceGroup: 'Poste', Node: '3,1' });
  assert.equal(model.groupRecord({ name: 'x', poste: { ...POSTE, ids: [2, 2, '2', 5] } }).Node, '2,5', 'chaque poste une seule fois');
  assert.equal(model.groupRecord({ name: 'x', poste: { ...POSTE, ids: [] } }), null, 'aucun poste, aucun groupe');
  assert.equal(model.groupRecord({ name: 'x', poste: { ...POSTE, ids: [0, -1, 1.5, 'a'] } }), null, 'un numéro de ligne est un entier positif');
  assert.equal(model.groupRecord({ name: 'x', poste: { ...POSTE, column: 'Po ste' } }), null);
  assert.equal(model.groupRecord({ name: 'x', poste: { ...POSTE, table: 'a; b' } }), null);
});

test('les lignes d\'un groupe d\'un poste : `Node` est une liste de numéros, jamais un chemin d\'organigramme ; les sources et les colonnes que les règles protègent s\'en déduisent', () => {
  assert.deepEqual(model.posteIdsOf('3,1'), [3, 1]);
  assert.deepEqual(model.posteIdsOf(' 7 '), [7]);
  assert.deepEqual(model.posteIdsOf('\u001f0:Pôle'), [], 'le nœud d\'un groupe de l\'organigramme n\'est pas un poste');
  assert.deepEqual(model.posteIdsOf('3,,1'), []);
  assert.deepEqual(model.posteIdsOf(''), []);
  const rows = [{ Name: 'A', ...model.groupRecord({ name: 'A', poste: POSTE }) }, { Name: 'B', ...model.groupRecord({ name: 'B', poste: { ...POSTE, ids: [9] } }) },
    { Name: 'C', Source: 'poste:People', SourceEmail: 'Email', SourceGroup: 'Poste', Node: '' }, { Name: 'D', Source: 'org:People', SourceEmail: 'Email', Node: '\u001f0:X' }];
  assert.deepEqual(model.posteSourcesOf(rows), [{ table: 'People', email: 'Email', column: 'Poste' }], 'une source, même pour deux groupes ; un groupe sans poste n\'en est pas');
  assert.deepEqual(model.posteColumnsOn(rows, 'People'), ['Poste']);
  assert.deepEqual(model.posteColumnsOn(rows, 'Autre'), []);
  assert.deepEqual(model.sourcesOf(rows), [], 'ni l\'organigramme ni un poste ne sont une source « une table, une colonne »');
});

test('les groupes pour la fenêtre : le poste se dit sans fausse source ; un éditeur, qui ne lit pas `Node`, sait que le groupe vient d\'un poste sans ses numéros', () => {
  const [owner] = model.groupsOf([{ id: 1, Name: 'Soins', Count: 2, ...model.groupRecord({ name: 'Soins', poste: POSTE }), Members: ['a@x.fr', 'b@x.fr'] }]);
  assert.deepEqual(owner.poste, { table: 'People', email: 'Email', column: 'Poste', ids: [3, 1], follow: [] });
  assert.equal(owner.source, '', 'ce n\'est pas un groupe lu d\'une table');
  assert.equal(owner.org, null);
  const [editor] = model.groupsOf([{ id: 1, Name: 'Soins', Count: 2, Source: 'poste:People' }]);
  assert.deepEqual(editor.poste, { table: 'People', email: '', column: '', ids: [], follow: [] });
  assert.equal(model.groupsOf([{ id: 2, Name: 'Achats', Count: 1, People: 'a@x.fr' }])[0].poste, null);
});

test('l\'ajout : la colonne Node d\'abord quand la table l\'ignore, la formule des membres relue, puis la ligne ; un nom pris ou une ligne sans poste est refusé', () => {
  const record = model.groupRecord({ name: 'Soins', poste: POSTE });
  const old = model.planGroupPoste([], record, new Set(['Name', 'Members']));
  assert.equal(old.ok, true);
  assert.deepEqual(old.actions.map(action => action.slice(0, 3).map(String).join(' ')), ['AddColumn GFS_Groups Node', 'ModifyColumn GFS_Groups Members', 'AddRecord GFS_Groups null']);
  assert.deepEqual(old.adds, ['Node']);
  assert.deepEqual(model.planGroupPoste([], record, new Set(['Node'])).actions.map(action => action[0]), ['ModifyColumn', 'AddRecord']);
  assert.equal(model.planGroupPoste([{ Name: 'soins' }], record, new Set(['Node'])).reason, 'exists');
  assert.equal(model.planGroupPoste([], null).reason, 'invalid');
  assert.equal(model.planGroupPoste([], { ...record, Node: '' }).reason, 'invalid');
});

test('la formule des membres garde chaque source : un groupe d\'un poste, un groupe lu d\'une table et un groupe de l\'organigramme se lisent dans la même formule', () => {
  const posted = [{ Name: 'Soins', ...model.groupRecord({ name: 'Soins', poste: POSTE }) }];
  const read = model.planGroupAdd(posted, model.groupRecord({ name: 'Achats', source: { table: 'Contacts', email: 'Mail', group: 'Equipe' } }));
  assert.match(read.actions[0][3].formula, /Contacts\.lookupRecords\(Equipe=\$Name\)[\s\S]*People\.lookupRecords\(Poste=int\(pid\)\)/);
  const org = model.planGroupOrg(posted, model.groupRecord({ name: 'Finances', org: { table: 'People', email: 'Email', node: '\u001f0:Ressources', scope: 'below' } }),
    new Set(['Node', 'Scope']));
  assert.match(org.actions[0][3].formula, /People\.all[\s\S]*People\.lookupRecords\(Poste=int\(pid\)\)/);
  const one = model.planGroupPoste(posted, model.groupRecord({ name: 'Autres soins', poste: { ...POSTE, ids: [5] } }), new Set(['Node']));
  assert.equal((one.actions[0][3].formula.match(/lookupRecords\(Poste=/g) || []).length, 1, 'une seule lecture par colonne de poste, pas une par groupe');
});

// ---------- la formule des membres suit la case « Poste » de la fiche ----------

const PYTHON = `
import json, re, sys
data = json.load(sys.stdin)
class Rec:
    def __init__(self, d):
        for k, v in d.items():
            setattr(self, k, v)
class Table:
    def __init__(self, rows): self.rows = rows
    def lookupRecords(self, **kw): return [r for r in self.rows if all(getattr(r, k) == v for k, v in kw.items())]
rows = [Rec(r) for r in data['rows']]
def run(body, rec, scope):
    code = 'def _f(rec):\\n' + '\\n'.join('    ' + line for line in re.sub(r'\\$(\\w+)', r'rec.\\1', body).splitlines())
    exec(code, scope)
    return scope['_f'](rec)
print(json.dumps([sorted(run(data['members'], Rec(g), {'People': Table(rows)})) for g in data['groups']]))
`;
const PEOPLE = [
  { id: 1, Email: 'ana@exemple.fr', Poste: 1 }, { id: 2, Email: ' BOB@Exemple.fr ', Poste: 1 }, { id: 3, Email: 'cleo@exemple.fr', Poste: 2 },
  { id: 4, Email: 'dan@exemple.fr', Poste: 0 }, { id: 5, Email: '', Poste: 1 }, { id: 6, Email: 'eve@exemple.fr', Poste: 3 },
];
const python = spawnSync('python3', ['-c', 'import sys; sys.exit(0)']);

function members(groups) {
  const formula = model.planGroupSources([], [], [{ table: 'People', email: 'Email', column: 'Poste' }]).actions[0][3].formula;
  const run = spawnSync('python3', ['-I', '-c', PYTHON], { input: JSON.stringify({ rows: PEOPLE, members: formula,
    groups: groups.map(group => ({ Name: group.Name, People: group.People || '', Source: group.Source, SourceEmail: group.SourceEmail, SourceGroup: group.SourceGroup,
      Node: group.Node })) }), encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}
const group = list => model.groupRecord({ name: 'g', poste: { ...POSTE, ids: list } });

test('la formule des membres : les titulaires du poste, l\'adresse nettoyée, un poste vacant ou une adresse vide ne donnent personne', { skip: python.status !== 0 && 'python3 absent' }, () => {
  const [one, two, both, vacant, unknown] = members([group([1]), group([2]), group([1, 2]), group([4]), group([99])]);
  assert.deepEqual(one, ['ana@exemple.fr', 'bob@exemple.fr'], 'deux titulaires : les deux, l\'adresse en minuscules et sans espaces, la fiche sans adresse écartée');
  assert.deepEqual(two, ['cleo@exemple.fr']);
  assert.deepEqual(both, ['ana@exemple.fr', 'bob@exemple.fr', 'cleo@exemple.fr'], 'plusieurs postes : la réunion');
  assert.deepEqual(vacant, [], 'un poste que personne ne tient : un groupe vide, sans erreur');
  assert.deepEqual(unknown, [], 'un poste qui n\'existe plus : un groupe vide');
});

test('la formule des membres : « le poste change, pas la personne » : la fiche qui change de poste change de groupe ; une personne sans poste n\'est dans aucun groupe', { skip: python.status !== 0 && 'python3 absent' }, () => {
  const before = members([group([1])])[0];
  assert.ok(before.includes('ana@exemple.fr'));
  PEOPLE[0].Poste = 2;
  const [first, second] = members([group([1]), group([2])]);
  PEOPLE[0].Poste = 1;
  assert.ok(!first.includes('ana@exemple.fr'), 'Ana quitte le poste 1');
  assert.ok(second.includes('ana@exemple.fr'), 'et tient le poste 2');
  assert.ok(![...first, ...second].includes('dan@exemple.fr'), 'Dan n\'a pas de poste');
  assert.deepEqual(members([{ Name: 'x', Source: 'poste:People', SourceEmail: 'Email', SourceGroup: 'Poste', Node: '' }]), [[]], 'sans numéro de poste, personne (jamais tout l\'annuaire)');
  assert.deepEqual(members([{ Name: 'x', Source: 'poste:People', SourceEmail: 'Email', SourceGroup: 'Poste', Node: '1; import os' }]), [[]], 'un numéro douteux ne passe pas');
});

// ---------- la colonne du poste et le plan ----------

test('la colonne du poste : celle du réglage « Poste », une référence saisie ; une autre, une liste, un texte, un calcul ou rien se refusent avec leur raison', () => {
  assert.deepEqual(posteColumn({ config: config(), table: 'People', schema: SCHEMA }), { column: 'Poste', table: 'Postes', label: 'Intitule' });
  assert.deepEqual(posteColumn({ config: config({ title: 'Poste › Intitule' }), table: 'People', schema: SCHEMA }), { column: 'Poste', table: 'Postes', label: 'Intitule' });
  assert.equal(posteColumn({ config: config({ title: 'Poste › Structure' }), table: 'People', schema: SCHEMA }).label, 'Intitule', 'une colonne qui est elle-même une référence ne nomme pas un poste');
  assert.equal(posteColumn({ config: config({ title: '' }), table: 'People', schema: SCHEMA }).why, 'no-title');
  assert.equal(posteColumn({ config: config({ title: 'Absente' }), table: 'People', schema: SCHEMA }).why, 'no-column');
  assert.equal(posteColumn({ config: config({ title: 'Fonction' }), table: 'People', schema: SCHEMA }).why, 'text', 'un libellé ne désigne pas un poste');
  assert.equal(posteColumn({ config: config({ title: 'Autres' }), table: 'People', schema: SCHEMA }).why, 'list');
  assert.equal(posteColumn({ config: config({ title: 'Calcul' }), table: 'People', schema: SCHEMA }).why, 'formula');
});

const plan = (extra = {}) => planPosteGroup({ raw: RAW, groupRows: [], groupColumns: new Set(['Node']), table: 'People',
  config: config(), schema: SCHEMA, name: 'Soins', ids: [1], say, ...extra });

test('le plan : la première fois, des règles à poser (le poste et l\'adresse aux propriétaires, la création d\'une fiche avec poste refusée aux autres), aucune colonne d\'aide', () => {
  const made = plan();
  assert.equal(made.ok, true);
  assert.equal(made.kind, 'poste');
  assert.equal(made.rules, true);
  assert.deepEqual(made.helpers, [], 'le poste se lit dans sa colonne : aucune colonne de plus dans l\'annuaire');
  assert.deepEqual(made.protect, ['Email', 'Poste']);
  assert.deepEqual(made.guard, ['Poste']);
  assert.equal(made.column, 'Poste');
  assert.deepEqual(made.group.map(action => action[0]), ['ModifyColumn', 'AddRecord']);
  assert.match(made.group[0][3].formula, /lookupRecords\(Poste=int\(pid\)\)/);
  const codes = lockResources(made.spec, say).flatMap(resource => resource.rules.map(each => `${each.formula} ${each.rights}`));
  assert.ok(codes.some(each => /user\.Access not in \[OWNER\] and \(newRec\.Poste\) -C/.test(each)), codes.join(' | '));
});

test('le plan : la table des groupes sans `Node` la reçoit dans la même écriture ; un nom pris, une règle d\'un autre auteur, un annuaire sans adresse se refusent', () => {
  assert.deepEqual(plan({ groupColumns: new Set(['Name']) }).group.map(action => action.slice(0, 3).map(String).join(' ')), ['AddColumn GFS_Groups Node', 'ModifyColumn GFS_Groups Members',
    'AddRecord GFS_Groups null']);
  assert.equal(plan({ groupRows: [{ Name: 'soins' }] }).reason, 'exists');
  assert.equal(plan({ name: '@soins' }).reason, 'invalid');
  assert.equal(plan({ config: config({ email: '' }) }).reason, 'no-email');
  assert.equal(plan({ config: config({ title: 'Fonction' }) }).reason, 'text');
  assert.equal(plan({ table: 'Absente' }).reason, 'no-table');
  const foreign = { ...RAW, rules: [...DEFAULT.rules, { id: 9, resource: 9, aclFormula: 'user.Access == EDITOR', permissionsText: '-U', rulePos: 1, memo: 'à la main' }],
    resources: [...DEFAULT.resources, { id: 9, tableId: 'People', colIds: '*' }] };
  assert.equal(plan({ raw: foreign }).reason, 'foreign', 'une règle qui n\'est pas de GFS : GFS n\'y touche pas');
});

// Les règles que Grist garde une fois le plan de `spec` écrit : les lignes que `planLock` ajoute, relues comme Grist les rend.
function posed(spec) {
  const done = planLock(RAW, spec, say);
  const rules = done.actions.filter(action => action[1] === '_grist_ACLRules').map(action => ({ id: action[2], ...action[3] }));
  const resources = done.actions.filter(action => action[1] === '_grist_ACLResources').map(action => ({ id: action[2], ...action[3] }));
  return { ...RAW, rules: [...DEFAULT.rules, ...rules], resources: [...DEFAULT.resources, ...resources] };
}

test('le plan : une fois la protection posée, un deuxième groupe du même poste n\'écrit plus de règle ; une autre colonne de poste en ajoute', () => {
  const first = plan();
  assert.equal(first.rules, true);
  const rows = [{ Name: 'Soins', ...first.record }];
  const again = plan({ raw: posed(first.spec), groupRows: rows, name: 'Urgences', ids: [2] });
  assert.equal(again.ok, true);
  assert.equal(again.rules, false, 'la protection est déjà là : rien à poser, la page de personne ne se recharge');
  const other = [{ Name: 'Soins', ...model.groupRecord({ name: 'Soins', poste: { ...POSTE, column: 'Autres' } }) }];
  const more = plan({ raw: posed(first.spec), groupRows: other, name: 'Urgences', ids: [2] });
  assert.equal(more.rules, true, 'la colonne « Poste » n\'était pas encore protégée : la liasse est mise à jour');
  assert.deepEqual(more.protect, ['Email', 'Autres', 'Poste']);
});

test('le groupe de l\'organigramme et le groupe d\'un poste se protègent ensemble : le plan de l\'un garde la protection de l\'autre', () => {
  const rows = [{ Name: 'Soins', ...model.groupRecord({ name: 'Soins', poste: POSTE }) }];
  const withLevels = config({ levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Service', path: ['Service'] }] });
  const org = planOrgGroup({ raw: RAW, groupRows: rows, groupColumns: new Set(['Node', 'Scope']), table: 'People',
    config: withLevels, schema: SCHEMA, name: 'Finances', node: '\u001f0:Ressources', scope: 'below', say });
  assert.equal(org.ok, true);
  assert.ok(org.protect.includes('Poste') && org.protect.includes('Structure'), org.protect.join());
  assert.deepEqual(org.guard, ['Structure', 'Service', 'Poste'], 'la garde du groupe de l\'organigramme garde aussi le poste du groupe qui existe déjà');
});

// ---------- les postes que le champ propose ----------

const POSTES = [{ id: 1, Intitule: 'Cadre de santé' }, { id: 2, Intitule: 'Directeur 10' }, { id: 3, Intitule: 'Directeur 2' }, { id: 4, Intitule: '' }, { id: 5, Intitule: 'Archiviste' }];

test('les postes à proposer : triés par libellé (les nombres comme des nombres), leurs titulaires comptés par la ligne du poste, jamais une ligne sans nom', () => {
  const found = posteChoices({ postRows: POSTES, people: PEOPLE, column: 'Poste', label: 'Intitule' });
  assert.deepEqual(found.map(poste => poste.label), ['#4', 'Archiviste', 'Cadre de santé', 'Directeur 2', 'Directeur 10']);
  assert.deepEqual(found.map(poste => poste.holders), [0, 0, 3, 1, 1]);
  assert.deepEqual(posteChoices({ postRows: POSTES, people: [], column: 'Poste', label: '' }).map(poste => poste.label), ['#1', '#2', '#3', '#4', '#5'], 'sans colonne de libellé, le numéro');
  assert.equal(posteChoices({ postRows: [{ id: 1, Intitule: ['L', 'Soins'] }], people: [], column: 'Poste', label: 'Intitule' })[0].label, 'Soins');
  assert.deepEqual(posteChoices({ postRows: [], people: PEOPLE, column: 'Poste', label: 'Intitule' }), []);
});

test('les postes à proposer disent leurs titulaires (pour l\'info-bulle) : le nom de la fiche, à défaut son adresse, triés ; un poste vacant n\'en a aucun', () => {
  const people = [{ id: 1, Nom: 'Zoé', Email: 'z@x.fr', Poste: 1 }, { id: 2, Nom: 'Ana', Email: 'a@x.fr', Poste: 1 }, { id: 3, Nom: '', Email: 'c@x.fr', Poste: 1 },
    { id: 4, Nom: '', Email: '', Poste: 2 }];
  const found = posteChoices({ postRows: POSTES.slice(0, 3), people, column: 'Poste', label: 'Intitule', who: 'Nom', mail: 'Email' });
  assert.deepEqual(found.find(poste => poste.id === 1).names, ['Ana', 'c@x.fr', 'Zoé']);
  assert.equal(found.find(poste => poste.id === 1).holders, 3);
  assert.deepEqual(found.find(poste => poste.id === 2).names, [], 'une fiche sans nom ni adresse : comptée, jamais nommée');
  assert.equal(found.find(poste => poste.id === 2).holders, 1);
  assert.deepEqual(found.find(poste => poste.id === 3).names, []);
});

test('ce qui empêche de créer un groupe de poste : une liste fusionnée, une copie, une écriture bloquée, un compte qui n\'administre pas ; un annuaire sans niveau n\'empêche rien', () => {
  const data = { admin: true, merged: false, sub: false, config: config() };
  assert.equal(groupBlock(data, '', t, { levels: false }), '');
  assert.equal(groupBlock(data, '', t), t('an.grp.noLevels'), 'le groupe de l\'organigramme, lui, veut des niveaux');
  assert.equal(groupBlock({ ...data, merged: true }, '', t, { levels: false }), t('an.grp.noMerged'));
  assert.equal(groupBlock({ ...data, sub: true }, '', t, { levels: false }), t('an.grp.noSub'));
  assert.equal(groupBlock(data, 'bloqué', t, { levels: false }), 'bloqué');
  assert.equal(groupBlock({ ...data, admin: false }, '', t, { levels: false }), t('an.grp.whyAdmins'));
});

test('les textes du groupe d\'un poste existent en français et en anglais, avec leurs variables', () => {
  const fr = createI18n('fr').t;
  const en = createI18n('en').t;
  for (const key of ['an.pgrp.vacantWarn', 'an.pgrp.noPoste', 'an.pgrp.empty', 'an.pgrp.readFail', 'an.pgrp.fail.text', 'an.pgrp.fail.list', 'an.pgrp.fail.formula', 'an.pgrp.fail.no-title',
    'an.pgrp.fail.no-column', 'imp.poste.title', 'imp.poste.set', 'manage.groups.postes.placeholder', 'manage.groups.postes.label', 'manage.groups.postes.removeOne',
    'manage.groups.postes.loading', 'manage.groups.postes.people', 'manage.groups.postes.notReady', 'manage.groups.postes.tip', 'an.fiche.groups.poste']) {
    assert.notEqual(fr(key), key, `${key} en français`);
    assert.notEqual(en(key), key, `${key} en anglais`);
    assert.notEqual(fr(key), en(key), `${key} traduit`);
  }
  assert.equal(fr('an.pgrp.holders', { n: 0 }), 'titulaire', 'zéro est au singulier en français');
  assert.equal(fr('an.pgrp.holders', { n: 2 }), 'titulaires');
  assert.equal(en('an.pgrp.holders', { n: 0 }), 'holders');
  assert.equal(fr('manage.groups.postes.people', { n: 1 }), '1 personne tient ces postes aujourd’hui.');
  assert.equal(fr('manage.groups.postes.people', { n: 3 }), '3 personnes tiennent ces postes aujourd’hui.');
  assert.equal(en('manage.groups.postes.people', { n: 2 }), '2 people hold these posts today.');
  assert.equal(fr('manage.groups.postes.removeOne', { label: 'Cadre' }), 'Retirer le poste Cadre');
});

// « Regrouper par » (11.37) ne regarde pas l'origine d'un groupe : il lit les adresses de `Members`. Un groupe de poste y est donc proposé et regroupe ses titulaires
// (relevé du 22/12 par l'autre chantier, lu dans `annuaire-groupby-control.js` ; ici joué avec le vrai aperçu).
test('« Regrouper par » propose un groupe de poste et regroupe ses titulaires', async () => {
  const { previewRead } = await import('../js/annuaire/annuaire-groupby-preview.js');
  const { schemaOf } = await import('../js/annuaire/annuaire-schema.js');
  const { buildPeople, regroupState } = await import('../js/annuaire/annuaire-model.js');
  const { documentFixture, configFixture } = await import('./annuaire-fixtures.mjs');
  const doc = documentFixture();
  const schema = schemaOf(doc._grist_Tables, doc._grist_Tables_column);
  const config = { ...readConfig(configFixture()), levels: [{ label: 'Pôle', path: ['Structure', 'Pole'], groupBy: ['Direction des soins'] }], hierarchy: true };
  const people = buildPeople(config, 'Personnes', doc, schema);
  const row = { id: 3, Name: 'Direction des soins', Count: 2, Source: 'poste:Personnes', SourceEmail: 'Email', SourceGroup: 'Poste', Node: '4,5',
    Members: ['L', 'Camille.Durand@exemple.fr ', 'ines.marchand@exemple.fr'] };
  assert.deepEqual(model.groupsOf([row]).map(group => [group.name, group.count]), [['Direction des soins', 2]], 'la liste de « Regrouper par » le contient');
  const read = { people, config, annuaire: { name: 'Tout' }, empties: [], regroup: regroupState(config, 'Personnes', schema) };
  const shown = previewRead(read, [row]);
  assert.equal(shown.regroup.preview, true, 'un aperçu est dessiné pour le propriétaire');
  const members = shown.people.filter(person => person.groups.includes('Direction des soins')).map(person => person.name.split(' ')[0]).sort();
  assert.deepEqual(members, ['Camille', 'Inès'], 'les titulaires du poste (adresse normalisée) sont rangés sous le groupe');
});

// ---------- adresses et postes dans le même groupe (23/12, le formulaire de « Gérer les partages ») ----------

test('un groupe peut garder ses adresses tapées en plus de ses postes : la ligne les porte, la formule réunit les deux', { skip: python.status !== 0 && 'python3 absent' }, () => {
  const mixed = model.groupRecord({ name: 'Fondateurs', people: ' zoe@exemple.fr \n  Y@exemple.fr', poste: { ...POSTE, ids: [2] } });
  assert.equal(mixed.People, 'zoe@exemple.fr \n  Y@exemple.fr', 'les adresses tapées restent, nettoyées aux bords');
  assert.equal(mixed.Node, '2');
  assert.equal(model.groupRecord({ name: 'x', poste: { ...POSTE, ids: [1] } }).People, '', 'sans adresse tapée, rien');
  const [both] = members([mixed]);
  assert.deepEqual(both, ['cleo@exemple.fr', 'y@exemple.fr', 'zoe@exemple.fr'], 'le poste 2 (une personne) et deux adresses tapées, en minuscules');
  const [mail] = model.groupsOf([{ id: 1, Name: 'Fondateurs', Count: 3, ...mixed, Members: ['L', 'cleo@exemple.fr'] }]);
  assert.equal(mail.here, mixed.People, 'le formulaire relit les adresses');
  assert.deepEqual(mail.poste.ids, [2], 'et les postes');
});

const ROWS = [{ id: 11, Name: 'Achats', People: 'a@exemple.fr', Source: '', SourceEmail: '', SourceGroup: '' }];
const HAVE = new Set(['Name', 'People', 'Source', 'SourceEmail', 'SourceGroup', 'Node']);

test('modifier un groupe d\'adresses pour lui donner des postes : la ligne change, la formule des membres est relue avec ce poste, le nom ne bouge pas', () => {
  const plan = model.planGroupPosteUpdate(ROWS, 11, { people: 'a@exemple.fr', poste: POSTE }, HAVE);
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.actions.map(action => action[0]), ['ModifyColumn', 'UpdateRecord']);
  assert.match(plan.actions[0][3].formula, /lookupRecords\(Poste=int\(pid\)\)/);
  const [, , id, fields] = plan.actions[1];
  assert.equal(id, 11);
  assert.deepEqual(fields, { People: 'a@exemple.fr', Source: 'poste:People', SourceEmail: 'Email', SourceGroup: 'Poste', Node: '3,1' });
  assert.equal('Name' in fields, false, 'le nom est fixe');
  const bare = model.planGroupPosteUpdate(ROWS, 11, { people: '', poste: POSTE }, new Set(['Name', 'People']));
  assert.deepEqual(bare.actions.map(action => action[0]), ['AddColumn', 'ModifyColumn', 'UpdateRecord'], 'la colonne Node d\'abord quand la table l\'ignore');
  assert.equal(model.planGroupPosteUpdate(ROWS, 99, { people: '', poste: POSTE }, HAVE).reason, 'invalid', 'un groupe qui n\'existe pas');
  assert.equal(model.planGroupPosteUpdate(ROWS, 11, { people: '', poste: { ...POSTE, ids: [] } }, HAVE).reason, 'invalid', 'un poste au moins');
});

test('retirer tous les postes d\'un groupe : il redevient un groupe d\'adresses (l\'origine et les numéros s\'effacent, les adresses restent)', () => {
  const rows = [{ id: 12, Name: 'Soins', ...model.groupRecord({ name: 'Soins', people: 'a@exemple.fr', poste: POSTE }) }];
  const plan = model.planGroupPosteUpdate(rows, 12, { people: 'a@exemple.fr\nb@exemple.fr', poste: null }, HAVE);
  assert.deepEqual(plan.actions, [['UpdateRecord', 'GFS_Groups', 12, { People: 'a@exemple.fr\nb@exemple.fr', Source: '', SourceEmail: '', SourceGroup: '', Node: '' }]]);
  const withoutNode = model.planGroupPosteUpdate(rows, 12, { people: '', poste: null }, new Set(['Name', 'People']));
  assert.equal('Node' in withoutNode.actions[0][3], false, 'une colonne absente ne s\'écrit jamais');
});

test('le plan d\'un groupe de postes qu\'on modifie : le même plan de règles, l\'écriture est une modification et non un ajout (le nom existe déjà)', () => {
  const rows = [{ id: 11, Name: 'Soins', People: '', Source: '', SourceEmail: '', SourceGroup: '' }];
  const made = plan({ groupRows: rows, name: 'Soins', ids: [1, 2], people: 'zoe@exemple.fr', id: 11 });
  assert.equal(made.ok, true, made.reason);
  assert.deepEqual(made.group.map(action => action[0]), ['ModifyColumn', 'UpdateRecord']);
  assert.equal(made.group[1][3].People, 'zoe@exemple.fr');
  assert.equal(made.rules, true, 'la protection de la colonne du poste se pose avec le premier groupe de postes');
  assert.equal(plan({ groupRows: rows, name: 'Soins', ids: [1] }).reason, 'exists', 'sans `id`, un nom déjà pris reste refusé');
});
