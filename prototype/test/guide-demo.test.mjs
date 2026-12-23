// Le guide de démonstration (« Nouveau > Depuis un modèle », demande du porteur du 10/12) : ce que le plan contient, et surtout ce que le guide DIT une fois écrit
// (qui contacter, l'héritage, le repli, « À vérifier »), lu par le vrai modèle du guide et de l'annuaire sur un document fait du plan. L'écriture dans Grist est
// mesurée dans un vrai Grist (labo/run-guide-demo.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_PEOPLE, DEMO_PROCEDURES, DEMO_SERVICES, DEMO_ROLES, DEMO_COLUMNS, demoPlan, demoNames, demoCounts, tokenOf, byDepth, freeName, emailOf, monthsBefore,
  directoryConfig, guideBase, procedureRecord } from '../js/guide/guide-demo.js';
import { GUIDE_DEMO_STRINGS } from '../js/i18n/i18n-guide-demo.js';
import { GUIDE_STRINGS } from '../js/i18n/i18n-guide.js';
import { BUILTIN_TYPES, BUILTIN_FIELDS, withBuiltins, dayOf, KIND_COLUMN } from '../js/guide/guide-types.js';
import { readConfig as readGuide } from '../js/guide/guide-config.js';
import { readConfig as readDirectory } from '../js/annuaire/annuaire-config.js';
import { schemaOf, columnOf } from '../js/annuaire/annuaire-schema.js';
import { buildPeople, buildTree } from '../js/annuaire/annuaire-model.js';
import { buildProcedures, buildIndex, rolesFor } from '../js/guide/guide-model.js';
import { directoryOf, answerOf } from '../js/guide/guide-contacts.js';
import { checksOf } from '../js/guide/guide-checks.js';
import { loadCatalogue, parseCatalogue } from '../js/apps/templates-catalogue.js';
import { GUIDES_MANIFEST } from '../js/files/guide-files.js';
import { readFileSync } from 'node:fs';

const TODAY = '2026-12-10';
const lang = code => (key, vars = {}) => String(GUIDE_STRINGS[code][key] ?? `?${key}`).replace(/\{(\w+)\}/g, (all, name) => (name in vars ? vars[name] : all));

test('plan : chaque mère vient avant ses filles, chaque champ appartient au type de sa démarche, chaque contact est du genre de sa colonne', () => {
  const seen = new Set();
  for (const proc of DEMO_PROCEDURES) {
    assert.ok(proc.parent === null || seen.has(proc.parent), `${proc.id} : sa mère est écrite avant`);
    seen.add(proc.id);
    if (proc.kind) {
      const type = BUILTIN_TYPES.find(each => each.id === proc.kind);
      assert.ok(type, `${proc.id} : un type livré`);
      for (const part of proc.parts.filter(each => each.startsWith('x.'))) assert.ok(type.fields.includes(part.slice(2)), `${proc.id} : ${part} est un champ du type ${proc.kind}`);
    } else assert.ok(!proc.parts.some(part => part.startsWith('x.')), `${proc.id} : un thème sans type n'a pas de champ de type`);
    for (const [role, token] of Object.entries(proc.roles)) {
      assert.ok(DEMO_ROLES.includes(role), `${proc.id} : ${role} est un rôle du guide`);
      const found = tokenOf(token, key => key);
      assert.equal(found.kind, { ask: 'person', fallback: 'person', validate: 'service', problem: 'text' }[role], `${proc.id} : le contact de « ${role} » est du genre de sa colonne`);
      if (found.kind === 'person') assert.ok(DEMO_PEOPLE.some(person => person.id === found.value), `${proc.id} : personne ${found.value}`);
      if (found.kind === 'service') assert.ok(DEMO_SERVICES.some(service => service.id === found.value), `${proc.id} : service ${found.value}`);
    }
  }
  assert.equal(DEMO_PROCEDURES.length, 14);
  assert.deepEqual(byDepth(DEMO_PROCEDURES).map(level => level.length), [5, 5, 4], 'cinq à la racine, cinq dessous, les quatre étapes du parcours');
  for (const level of byDepth(DEMO_PROCEDURES).slice(1)) for (const proc of level) assert.ok(DEMO_PROCEDURES.some(each => each.id === proc.parent));
});

test('plan : chaque texte existe en français et en anglais, les jours du parcours se lisent dans les deux langues, aucun « tu »', () => {
  assert.deepEqual(Object.keys(GUIDE_DEMO_STRINGS.fr), Object.keys(GUIDE_DEMO_STRINGS.en));
  const wanted = [
    ...DEMO_PROCEDURES.flatMap(proc => proc.parts.map(part => `gd.demo.${proc.id}.${part}`)),
    ...DEMO_SERVICES.flatMap(service => [`gd.demo.svc.${service.id}`, `gd.demo.pole.${service.pole}`]), ...DEMO_PEOPLE.map(person => `gd.demo.title.${person.id}`),
    'gd.demo.post.rssi', 'gd.demo.name', 'gd.demo.directoryName', 'gd.demo.askTitle', 'gd.demo.role.services', 'gd.demo.role.people', 'gd.demo.role.procedures', 'gd.demo.create', 'gd.demo.done', 'gd.demo.failed',
    'gd.demo.level.pole', 'gd.demo.level.service'];
  for (const code of ['fr', 'en']) {
    for (const key of wanted) assert.ok(GUIDE_DEMO_STRINGS[code][key], `${code} ${key}`);
    const extra = Object.keys(GUIDE_DEMO_STRINGS[code]).filter(key => !wanted.includes(key));
    assert.deepEqual(extra, [], `${code} : aucun texte inutile`);
    const days = DEMO_PROCEDURES.filter(proc => proc.parts.includes('x.when')).map(proc => dayOf(GUIDE_DEMO_STRINGS[code][`gd.demo.${proc.id}.x.when`]));
    assert.ok(days.every(Number.isFinite), `${code} : des jours`);
    assert.deepEqual([...days].sort((a, b) => a - b), days, `${code} : rangés du plus tôt au plus tard`);
  }
  assert.ok(!/(^|[^\p{L}])(tu|ton|ta|tes|t’)([^\p{L}]|$)/iu.test(Object.values(GUIDE_DEMO_STRINGS.fr).join(' ')), 'vouvoiement');
  for (const key of ['gd.demo.leave.x.form', 'gd.demo.car.x.booking']) for (const code of ['fr', 'en']) assert.match(GUIDE_DEMO_STRINGS[code][key], /^https:\/\/demo\.example\//);
});

test('plan : personnes inventées, adresses sur un domaine réservé, un service sans responsable, un poste que personne ne tient', () => {
  for (const person of DEMO_PEOPLE) assert.match(emailOf(person), /^[a-z]+\.[a-z]+@demo\.example$/, person.name);
  assert.equal(new Set(DEMO_PEOPLE.map(emailOf)).size, DEMO_PEOPLE.length, 'chaque adresse est à une seule personne');
  assert.deepEqual(DEMO_SERVICES.filter(service => !DEMO_PEOPLE.some(person => person.service === service.id && person.lead)).map(service => service.id), ['security'],
    'seul « Sécurité numérique » n\'a pas de responsable');
  const t = lang('fr');
  const titles = DEMO_PEOPLE.map(person => t(`gd.demo.title.${person.id}`).toLowerCase());
  assert.ok(!titles.some(title => title.includes(t('gd.demo.post.rssi').toLowerCase())), 'le poste de la sécurité des systèmes d\'information est vacant');
  assert.equal(monthsBefore('2026-12-10', 14), '2025-10-10');
  assert.equal(monthsBefore('2026-03-31', 1), '2026-03-03', 'mars − 1 mois : le jour reste dans le mois calculé par Date');
});

test('noms : un nom pris reçoit un numéro, le guide et l\'annuaire aussi ; la question dit combien', () => {
  assert.equal(freeName(['Demo_People'], 'Demo_People'), 'Demo_People_2');
  assert.equal(freeName(['demo_people', 'Demo_People_2'], 'Demo_People'), 'Demo_People_3');
  assert.equal(freeName(['Guide de démonstration'], 'Guide de démonstration', ' '), 'Guide de démonstration 2');
  const t = lang('fr');
  assert.deepEqual(demoNames({ Notes: {} }, t), { services: 'Demo_Services', people: 'Demo_People', procedures: 'Demo_Procedures', guide: 'Guide de démonstration',
    directory: 'Annuaire de démonstration' });
  const taken = demoNames({ Demo_Services: {}, Demo_People: {}, Demo_Procedures: {} }, t, ['Guide de démonstration'], ['Annuaire de démonstration']);
  assert.deepEqual(taken, { services: 'Demo_Services_2', people: 'Demo_People_2', procedures: 'Demo_Procedures_2', guide: 'Guide de démonstration 2',
    directory: 'Annuaire de démonstration 2' });
  assert.deepEqual(demoCounts(), { s: 6, p: 10, n: 14 });
  for (const code of ['fr', 'en']) {
    const text = ['services', 'people', 'procedures'].map(key => lang(code)(`gd.demo.role.${key}`, demoCounts())).join(' ');
    for (const word of ['6', '10', '14', '@demo.example']) assert.ok(text.includes(word), `${code} : ${word}`);
    assert.ok(!/\{\w+\}/.test(text), `${code} : aucune variable laissée`);
  }
});

// Le document que le plan donne une fois écrit : trois tables, leurs colonnes et leurs lignes (les numéros de ligne sont 1, 2, 3… dans l'ordre du plan).
function documentOf(code) {
  const t = lang(code);
  const plan = demoPlan(t, TODAY);
  const rows = { people: new Map(plan.people.map((item, at) => [item.id, at + 1])), services: new Map(plan.services.map((item, at) => [item.id, at + 1])),
    procs: new Map(plan.procedures.map((item, at) => [item.id, at + 1])) };
  const meta = [['Demo_Services', [['Name', 'Text'], ['Pole', 'Text']]],
    ['Demo_People', [['Name', 'Text'], ['Email', 'Text'], ['Title', 'Text'], ['Lead', 'Bool'], ['Service', 'Ref:Demo_Services', 'Name']]],
    ['Demo_Procedures', [['Title', 'Text'], ['Keywords', 'Text'], ['Steps', 'Text'], ['Details', 'Text'], ['Parent', 'Ref:Demo_Procedures', 'Title'],
      [DEMO_COLUMNS.ask, 'Ref:Demo_People', 'Name'], [DEMO_COLUMNS.validate, 'Ref:Demo_Services', 'Name'], [DEMO_COLUMNS.problem, 'Text'],
      [DEMO_COLUMNS.fallback, 'Ref:Demo_People', 'Name'], [DEMO_COLUMNS.draft, 'Bool'], [DEMO_COLUMNS.verified, 'Date'], [KIND_COLUMN, 'Text'],
      ...BUILTIN_FIELDS.map(field => [field.col, 'Text'])]]];
  const tables = { id: [], tableId: [], summarySourceTable: [] };
  const columns = { id: [], parentId: [], colId: [], type: [], visibleCol: [], widgetOptions: [], isFormula: [] };
  let next = 100;
  const ids = new Map();
  meta.forEach(([name, list], at) => {
    tables.id.push(at + 1); tables.tableId.push(name); tables.summarySourceTable.push(0);
    for (const [col, type] of list) { ids.set(`${name}.${col}`, next); columns.id.push(next++); columns.parentId.push(at + 1); columns.colId.push(col); columns.type.push(type);
      columns.widgetOptions.push(''); columns.isFormula.push(false); }
  });
  meta.forEach(([name, list]) => list.forEach(([col, type, show]) => columns.visibleCol.push(show ? ids.get(`${/^Ref:(.+)$/.exec(type)[1]}.${show}`) : 0)));
  const schema = schemaOf(tables, columns);
  const doc = {
    Demo_Services: { id: plan.services.map((_, at) => at + 1), Name: plan.services.map(item => item.name), Pole: plan.services.map(item => item.pole) },
    Demo_People: { id: plan.people.map((_, at) => at + 1), Name: plan.people.map(item => item.name), Email: plan.people.map(item => item.email),
      Title: plan.people.map(item => item.title), Lead: plan.people.map(item => item.lead), Service: plan.people.map(item => rows.services.get(item.service)) },
  };
  const dir = readDirectory(directoryConfig({ name: 'Name', email: 'Email', title: 'Title', lead: 'Lead', service: 'Service', pole: 'Pole' }, t));
  const people = buildPeople(dir, 'Demo_People', doc, schema);
  const directory = directoryOf({ annuaire: { table: 'Demo_People', name: 'Demo' }, people, tree: buildTree(people, dir.levels, 'Demo') });
  const cols = { title: 'Title', parent: 'Parent', keywords: 'Keywords', steps: 'Steps', details: 'Details', ...DEMO_COLUMNS };
  const typeColumns = Object.fromEntries([...BUILTIN_FIELDS.map(field => [field.id, field.col]), ['kind', KIND_COLUMN]]);
  const config = withBuiltins(readGuide(guideBase(cols, 1, t)), typeColumns);
  const records = plan.procedures.map(proc => procedureRecord(proc, { config, rows, t }));
  const table = { id: plan.procedures.map((_, at) => at + 1) };
  for (const col of schema.Demo_Procedures.columns) table[col.id] = records.map(record => record[col.id]);
  doc.Demo_Procedures = table;
  const procs = buildProcedures(config, 'Demo_Procedures', doc, schema);
  const index = buildIndex(procs);
  const rowOf = id => rows.procs.get(id);
  const answerFor = id => answerOf(rolesFor(index, config, rowOf(id)), col => columnOf(schema, 'Demo_Procedures', col), directory);
  return { plan, config, procs, index, directory, answerFor, rowOf, records, rows };
}

const who = item => item.entries.flatMap(entry => entry.people.map(person => person.name));
const roleOf = (answer, preset) => answer.find(item => item.role.preset === preset);

for (const code of ['fr', 'en']) {
  test(`guide écrit (${code}) : les contacts viennent de l'annuaire (une personne, un service, un poste), l'héritage et le repli « À défaut » jouent`, () => {
    const demo = documentOf(code);
    assert.equal(demo.procs.length, 14, 'les quatorze démarches se lisent');
    assert.equal(demo.index.roots.length, 5, 'cinq thèmes');
    assert.equal(demo.index.loops.size, 0, 'aucune boucle');
    // une personne, un service (son responsable), un poste (celle qui le tient) : trois genres
    const leave = demo.answerFor('leave');
    assert.equal(roleOf(leave, 'ask').kind, 'person');
    assert.deepEqual(who(roleOf(leave, 'ask')), ['Sam Lefèvre']);
    assert.equal(roleOf(leave, 'validate').kind, 'service');
    assert.deepEqual(who(roleOf(leave, 'validate')), ['Camille Durand'], 'le responsable du service Ressources humaines');
    const danger = demo.answerFor('danger');
    assert.equal(roleOf(danger, 'problem').kind, 'post');
    assert.deepEqual(who(roleOf(danger, 'problem')), ['Charlie Fontaine'], 'le poste « Responsable de l\'accueil » a une personne');
    assert.equal(roleOf(danger, 'problem').viaFallback, false);
    // l'héritage : Poser un congé reprend le thème, une étape en choisit un autre
    assert.equal(roleOf(leave, 'ask').own, false);
    assert.equal(roleOf(leave, 'ask').from, demo.rowOf('hr'));
    assert.deepEqual(who(roleOf(demo.answerFor('arrive-prep'), 'ask')), ['Sam Lefèvre'], 'trois niveaux plus haut : le thème RH');
    assert.equal(roleOf(demo.answerFor('arrive-prep'), 'ask').from, demo.rowOf('hr'));
    assert.deepEqual(who(roleOf(demo.answerFor('arrive-badge'), 'ask')), ['Morgan Lambert']);
    assert.equal(roleOf(demo.answerFor('arrive-badge'), 'ask').own, true);
    assert.deepEqual(who(roleOf(demo.answerFor('arrive-day'), 'ask')), ['Robin Girard']);
    assert.deepEqual(who(roleOf(demo.answerFor('arrive-month'), 'validate')), ['Camille Durand'], 'une étape reprend aussi le service qui valide');
    assert.deepEqual(who(roleOf(demo.answerFor('car'), 'ask')), ['Noa Bernard']);
    // le repli : un poste que personne ne tient est remplacé par « À défaut » du thème Informatique
    const security = demo.answerFor('it-security');
    const post = roleOf(security, 'problem');
    assert.equal(post.viaFallback, true, 'le poste vacant est remplacé');
    assert.deepEqual(who(post), ['Jordan Petit'], 'par le responsable du support, dit par le thème Informatique');
    assert.equal(post.fallbackFrom, demo.rowOf('it'));
    assert.deepEqual(who(roleOf(security, 'ask')), ['Maxime Roux']);
  });

  test(`guide écrit (${code}) : « À vérifier » relève exactement ce que la démonstration veut montrer`, () => {
    const demo = documentOf(code);
    const report = checksOf({ procs: demo.procs, index: demo.index, config: demo.config }, { answerFor: row => demo.answerFor(DEMO_PROCEDURES.find(
      proc => demo.rowOf(proc.id) === row).id), today: TODAY });
    const found = Object.fromEntries(report.items.map(item => [DEMO_PROCEDURES.find(proc => demo.rowOf(proc.id) === item.proc.row).id, item.issues.map(issue => issue.code)]));
    assert.deepEqual(found, { 'it-security': ['vacant'], telework: ['noContact', 'stale', 'draft'], car: ['stale'], danger: ['draft'] });
  });
}

test('guide écrit : les colonnes et les types sont ceux que la démonstration crée, et chaque démarche porte son type', () => {
  const demo = documentOf('fr');
  assert.deepEqual(demo.config.roles.map(role => role.preset), ['ask', 'validate', 'problem', 'fallback']);
  assert.equal(demo.config.directory, '1');
  assert.equal(demo.config.draft, 'Draft');
  assert.equal(demo.config.verified, 'Verified');
  assert.equal(demo.config.types.length, 6);
  const typed = demo.procs.filter(proc => proc.kind);
  assert.equal(typed.length, 11, 'onze démarches typées, trois thèmes sans type');
  assert.deepEqual([...new Set(typed.map(proc => proc.kind))].sort(), ['contact', 'info', 'meeting', 'report', 'request', 'route']);
  const days = demo.procs.filter(proc => proc.kind === 'route' && proc.extra.when).map(proc => dayOf(proc.extra.when));
  assert.deepEqual(days.sort((a, b) => a - b), [-30, -1, 0, 30], 'les quatre étapes du parcours, de J−30 à J+30');
  // la relecture : le mois dernier pour presque tous, il y a 14 mois pour le véhicule, jamais pour le télétravail
  const verified = Object.fromEntries(demo.procs.map(proc => [proc.title, proc.verified]));
  assert.equal(verified['Réserver un véhicule de service'], '2025-10-10');
  assert.equal(verified.Télétravail, '');
  assert.equal(verified['Poser un congé'], '2026-11-10');
});

test('écriture : la ligne d\'une démarche ne porte que des colonnes de la configuration, les racines ont la mère 0', () => {
  const demo = documentOf('fr');
  const known = new Set([demo.config.title, demo.config.parent, demo.config.keywords, demo.config.steps, demo.config.details, demo.config.kind, demo.config.draft,
    demo.config.verified, ...demo.config.fields.map(field => field.col), ...demo.config.roles.map(role => role.col)]);
  for (const record of demo.records) for (const col of Object.keys(record)) assert.ok(known.has(col), `colonne ${col}`);
  const hr = demo.records[0];
  assert.equal(hr.Parent, 0);
  assert.equal(hr.Contact, demo.rows.people.get('hrOfficer'));
  assert.equal(hr.Validator, demo.rows.services.get('hr'));
  assert.equal(hr.Fallback, demo.rows.people.get('hrHead'));
  assert.equal(hr.Escalation, undefined, 'un rôle que le thème ne dit pas reste vide');
  const danger = demo.records[DEMO_PROCEDURES.findIndex(proc => proc.id === 'danger')];
  assert.equal(danger.Draft, true);
  assert.equal(danger.Escalation, 'Responsable de l’accueil');
  assert.equal(demo.records[DEMO_PROCEDURES.findIndex(proc => proc.id === 'leave')].Parent, demo.rows.procs.get('hr'));
});

test('catalogue : le guide déclare un modèle de démonstration, lu comme celui d\'une app, avec ses tables', async () => {
  const raw = JSON.parse(readFileSync(new URL('../modeles/guide/modeles.json', import.meta.url), 'utf8'));
  const read = parseCatalogue(raw, GUIDES_MANIFEST);
  assert.deepEqual(read.dropped, []);
  assert.equal(read.models.length, 1);
  assert.equal(read.models[0].id, 'demonstration');
  assert.equal(read.models[0].type, 'guide');
  assert.equal(read.models[0].tables, true);
  const loaded = await loadCatalogue(GUIDES_MANIFEST, async path => { assert.equal(path, 'modeles/guide/modeles.json'); return raw; });
  assert.equal(loaded.state, 'ok');
  const wrong = parseCatalogue([{ ...raw[0], type: 'inconnu' }], GUIDES_MANIFEST);
  assert.equal(wrong.models.length, 0, 'un type que le guide ne porte pas est écarté');
});

test('configs : celle de l\'annuaire inventé se relit à l\'identique, deux niveaux dont le pôle lu par le service', () => {
  const config = directoryConfig({ name: 'Name', email: 'Email', title: 'Title', lead: 'Lead', service: 'Service', pole: 'Pole' }, lang('fr'));
  const read = readDirectory(config);
  assert.deepEqual(read.levels, [{ label: 'Pôle', path: ['Service', 'Pole'] }, { label: 'Service', path: ['Service'] }]);
  assert.equal(read.lead, 'Lead');
  assert.equal(read.hierarchy, true);
});
