// Étude du 03/12 (suite de run-permissions-annuaire.mjs) : des groupes formés des niveaux de l'organigramme de l'annuaire (« la Direction Finances, avec tout ce qui est
// dessous »), dans un VRAI Grist (`GRIST_MULTI=1 bash vrai-serveur.sh`). Ce que la mesure dit :
//   1. un groupe lu d'une colonne de l'annuaire (ce que GFS sait déjà, js/sharing/sharing-model.js `planGroupsRead`) confond deux directions de même nom sous deux pôles ;
//   2. un groupe de « nœud » (le chemin `GFS_Node` de l'annuaire, comme le verrou) donne le nœud ET tout ce qui est dessous, sans confusion : deux façons de le calculer (parcourir
//      la table ; chercher dans une colonne de chemins `GFS_Chain`), leur exactitude et leur coût à 3000 personnes et 38 groupes ;
//   3. une personne qui change de service change de groupe aussitôt, sans que sa page recharge (lignes en direct) ;
//   4. ce qui protège la colonne des niveaux : sans verrou, une personne qui peut modifier sa propre fiche se range elle-même dans un autre groupe.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-permissions-niveaux.mjs   (MODE=scan|chain, ONLY=1,2,3,4 pour une partie)
import { chromium, say, check } from './lab-common.mjs';
import { login, newDocument, share, applyAs, rowsOf, GRIST } from './lab-multi.mjs';
import { watch, summary, sayWatch, short, sleep, fresh } from './lab-observe.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { groupColumns, GROUPS_TABLE } from '../js/sharing/sharing-model.js';
import { schemaOf } from '../js/annuaire/annuaire-schema.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { lockSpec, planLock } from '../js/annuaire/annuaire-lock.js';
import { columnar } from './lab-multi.mjs';

const { t } = createI18n('fr');
const OWNER = 'owner@example.com', ANA = 'ana@example.com', BOB = 'bob@example.com', CLEO = 'cleo@example.com', ELI = 'eli@example.com', DAN = 'dan@example.com';
const SEP = '\u001f';
const ONLY = (process.env.ONLY || '1,2,3,4').split(',');
const timed = async run => { const t0 = performance.now(); const value = await run(); return [Math.round(performance.now() - t0), value]; };

// ---------- l'organigramme : 2 pôles, 6 directions (deux « Finances »), 5 services, 3000 personnes ----------
const TREE = { Ressources: ['Finances', 'RH', 'Achats'], Recherche: ['Finances', 'Laboratoire', 'Valorisation'] };
const SERVICES = ['Paie', 'Budget', 'Recrutement', 'Formation', 'Marchés'];
const LEVEL_COLS = ['Pole', 'Direction', 'Service'];
const pathOf = person => [person.Pole, person.Direction, person.Service].filter(Boolean);
const nodeOf = parts => parts.map((part, i) => `${SEP}${i}:${part}`).join('');
const people = [];
const add = (name, email, pole, direction, service) => people.push({ Name: name, Email: email, Pole: pole, Direction: direction, Service: service, Phone: '' });
add('Ana', ANA, 'Ressources', 'Finances', 'Paie');
add('Bob', BOB, 'Ressources', 'Finances', 'Budget');
add('Cleo', CLEO, 'Ressources', 'RH', 'Recrutement');
add('Eli', ELI, 'Recherche', 'Finances', 'Paie');
for (let i = 0; i < 2996; i++) {
  const pole = Object.keys(TREE)[i % 2];
  const direction = TREE[pole][Math.floor(i / 2) % 3];
  const service = i % 10 === 0 ? '' : SERVICES[Math.floor(i / 6) % 5];
  add(`P${i}`, `p${i}@example.org`, pole, direction, service);
}
const NODES = [];
for (const pole of Object.keys(TREE)) {
  NODES.push({ name: pole, parts: [pole] });
  for (const direction of TREE[pole]) {
    NODES.push({ name: `${pole} › ${direction}`, parts: [pole, direction] });
    for (const service of SERVICES) NODES.push({ name: `${pole} › ${direction} › ${service}`, parts: [pole, direction, service] });
  }
}
const under = parts => people.filter(person => { const own = pathOf(person); return parts.every((part, i) => own[i] === part); }).map(person => person.Email.toLowerCase()).sort();

// ---------- les formules ----------
const config = edit => readConfig({ name: 'Name', email: 'Email', levels: [{ label: 'Pôle', path: ['Pole'] }, { label: 'Direction', path: ['Direction'] },
  { label: 'Service', path: ['Service'] }], edit });
const SPEC_OWN = lockSpec({ table: 'People', config: config({ self: true, level: 'own' }), schema: { People: { Name: { genre: 'text' }, Email: { genre: 'text' } } } });
const nodeFormula = '' +
  'nodes = [str(x) if x not in (None, "") else "" for x in ($Pole, $Direction, $Service,)]\n' +
  'return "".join("\\x1f%d:%s" % (i, v) for i, v in enumerate(nodes) if v)';
const chainFormula = 'parts = [p for p in str($GFS_Node or "").split("\\x1f") if p]\n' +
  'return ["\\x1f" + "\\x1f".join(parts[:k]) for k in range(1, len(parts) + 1)]';
const baseMembers = groupColumns([]).find(column => column.id === 'Members').formula;
function membersFormula(mode) {
  const block = mode === 'chain'
    ? 'if $Node:\n  for r in People.lookupRecords(GFS_Chain=$Node):\n    out.add(str(r.Email or "").strip().lower())'
    : 'if $Node:\n  n = $Node\n  for r in People.all:\n    if r.GFS_Node == n or r.GFS_Node.startswith(n + "\\x1f"):\n      out.add(str(r.Email or "").strip().lower())';
  return baseMembers.replace('out.discard("")', `${block}\nout.discard("")`);
}
const readersFormula = ['out = set()', 'for n in str($Shared or "").split(","):', '  n = n.strip().lower()', '  if n.startswith("#"):',
  `    g = ${GROUPS_TABLE}.lookupOne(NameL=n[1:])`, '    out.update(list(g.Members or ()) if g else [])', '  elif n:', '    out.add(n)', 'return tuple(sorted(out))'].join('\n');
const columnsOf = rows => Object.fromEntries(Object.keys(rows[0]).map(key => [key, rows.map(row => row[key])]));

const DOCS = [['Budget Ressources', '#Ressources › Finances'], ['Budget Recherche', '#Recherche › Finances'], ['Plan de recrutement', '#Ressources › RH'],
  ['Note du pôle Ressources', '#Ressources'], ['Charte de la paie (service)', '#Ressources › Finances › Paie']];

const owner = await login(OWNER);
const accounts = Object.fromEntries(await Promise.all([ANA, BOB, CLEO, ELI, DAN].map(async email => [email, await login(email)])));

async function build(mode) {
  const docId = await newDocument(owner, `Niveaux ${mode} ${new Date().toISOString()}`);
  const shared = await share(owner, docId, Object.fromEntries(Object.keys(accounts).map(email => [email, 'editors'])));
  check(`${mode} : les cinq comptes ont accès au document`, shared.status === 200, shared.text);
  const [msTables, tables] = await timed(() => applyAs(owner, docId, [
    ['AddTable', 'People', ['Name', 'Email', 'Pole', 'Direction', 'Service', 'Phone'].map(id => ({ id, type: 'Text' }))],
    ['AddTable', GROUPS_TABLE, [...groupColumns([]).map(({ id, type, isFormula, formula }) => ({ id, type, ...(isFormula ? { isFormula, formula: id === 'Members' ? membersFormula(mode) : formula } : {}) })),
      { id: 'Node', type: 'Text' }]]]));
  check(`${mode} : les tables naissent`, tables.status === 200, tables.text);
  const [msPeople, bulk] = await timed(() => applyAs(owner, docId, [['BulkAddRecord', 'People', people.map((_, i) => i + 1), columnsOf(people)]]));
  check(`${mode} : ${people.length} personnes ajoutées`, bulk.status === 200, bulk.text);
  const [msHelpers, helpers] = await timed(() => applyAs(owner, docId, [
    ['AddColumn', 'People', 'GFS_Node', { type: 'Text', isFormula: true, formula: nodeFormula }],
    ...(mode === 'chain' ? [['AddColumn', 'People', 'GFS_Chain', { type: 'ChoiceList', isFormula: true, formula: chainFormula }]] : [])]));
  check(`${mode} : les colonnes d'aide de l'annuaire se calculent`, helpers.status === 200, helpers.text);
  const [msGroups, groups] = await timed(() => applyAs(owner, docId, [['BulkAddRecord', GROUPS_TABLE, NODES.map((_, i) => i + 1),
    { Name: NODES.map(node => node.name), Node: NODES.map(node => nodeOf(node.parts)) }]]));
  check(`${mode} : ${NODES.length} groupes de nœuds ajoutés`, groups.status === 200, groups.text);
  const docs = await applyAs(owner, docId, [['AddTable', 'Docs', [{ id: 'Title', type: 'Text' }, { id: 'Shared', type: 'Text' },
    { id: 'GFS_Readers', type: 'Any', isFormula: true, formula: readersFormula }]],
  ['BulkAddRecord', 'Docs', DOCS.map((_, i) => i + 1), { Title: DOCS.map(row => row[0]), Shared: DOCS.map(row => row[1]) }]]);
  check(`${mode} : les fichiers partagés aux groupes`, docs.status === 200, docs.text);
  say(`  coût de la pose (ms) : tables ${msTables}, ${people.length} personnes ${msPeople}, colonnes d'aide ${msHelpers}, ${NODES.length} groupes ${msGroups}`);
  const rules = await applyAs(owner, docId, [['AddRecord', '_grist_ACLResources', 2, { tableId: 'Docs', colIds: '*' }], ['BulkAddRecord', '_grist_ACLRules', [2, 3, 4], {
    resource: [2, 2, 2], aclFormula: ['user.Access in [OWNER]', 'user.Email and user.Email.lower() in rec.GFS_Readers', ''], permissionsText: ['+CRUD', '+R', '-CRUD'],
    userAttributes: ['', '', ''], rulePos: [1, 2, 3], memo: ['', '', '']
  }]]);
  check(`${mode} : les règles de lecture de Docs (ne nomment personne)`, rules.status === 200, rules.text);
  return docId;
}

const titles = async (person, docId) => { const rows = await rowsOf(person, docId, 'Docs'); return rows ? rows.map(row => row.Title).sort() : null; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const MODE = process.env.MODE || 'chain';

say(`=== mode « ${MODE} » : ${people.length} personnes, ${NODES.length} groupes ===`);
const docId = await build(MODE);

if (ONLY.includes('1')) {
  say('\n--- 1. un groupe lu de la colonne « Direction » (ce que GFS sait déjà) confond les deux « Finances » ---');
  const flat = people.filter(person => person.Direction === 'Finances').length;
  const real = under(['Ressources', 'Finances']).length;
  check(`le groupe « Finances » lu de la colonne mêlerait ${flat} personnes ; la direction Finances du pôle Ressources en compte ${real}`, flat > real, { flat, real });
}

if (ONLY.includes('2')) {
  say('\n--- 2. un groupe de nœud : le nœud et tout ce qui est dessous, exactement ---');
  const groups = await rowsOf(owner, docId, GROUPS_TABLE);
  let wrong = [];
  for (const node of NODES) {
    const row = groups.find(group => group.Name === node.name);
    const got = (row && Array.isArray(row.Members) ? (row.Members[0] === 'L' ? row.Members.slice(1) : row.Members) : []).slice().sort();
    if (!same(got, under(node.parts))) wrong.push([node.name, got.length, under(node.parts).length]);
  }
  check(`les ${NODES.length} groupes donnent les mêmes personnes que le calcul fait ici (${MODE})`, wrong.length === 0, wrong.slice(0, 5));
  const row = groups.find(group => group.Name === 'Ressources › Finances');
  say(`CONSTAT « Ressources › Finances » : ${row ? row.Count : '?'} personnes, dont celles des services (« Paie », « Budget »…) et celles sans service`);
  say('--- ce que chacun lit ---');
  for (const [email, person] of Object.entries(accounts)) say(`  ${short(email)} :`, JSON.stringify(await titles(person, docId)));
  check('Ana (Ressources › Finances › Paie) lit le budget de sa direction, la note du pôle et la charte de la paie, pas celui de la recherche',
    same(await titles(accounts[ANA], docId), ['Budget Ressources', 'Charte de la paie (service)', 'Note du pôle Ressources']));
  check('Bob (Ressources › Finances › Budget) ne lit pas la charte de la paie (un service est plus étroit)',
    same(await titles(accounts[BOB], docId), ['Budget Ressources', 'Note du pôle Ressources']));
  check('Eli (Recherche › Finances) lit le budget de la recherche, pas celui des ressources malgré le même nom de direction',
    same(await titles(accounts[ELI], docId), ['Budget Recherche']));

  say('--- le coût d\'un changement dans l\'annuaire (ms, avec les recalculs de tous les groupes) ---');
  const [msPhone] = await timed(() => applyAs(owner, docId, [['UpdateRecord', 'People', 1, { Phone: '01' }]]));
  const [msMove] = await timed(() => applyAs(owner, docId, [['UpdateRecord', 'People', 1, { Service: 'Budget' }]]));
  const [msBack] = await timed(() => applyAs(owner, docId, [['UpdateRecord', 'People', 1, { Service: 'Paie', Phone: '' }]]));
  const batch = Array.from({ length: 200 }, (_, i) => ({ Name: `N${i}`, Email: `n${i}@example.org`, Pole: 'Ressources', Direction: 'RH', Service: 'Paie', Phone: '' }));
  const [msBulk, bulk] = await timed(() => applyAs(owner, docId, [['BulkAddRecord', 'People', batch.map((_, i) => 9000 + i), columnsOf(batch)]]));
  await applyAs(owner, docId, [['BulkRemoveRecord', 'People', batch.map((_, i) => 9000 + i)]]);
  say(`  un téléphone : ${msPhone} ms ; un changement de service : ${msMove} ms (et retour ${msBack} ms) ; 200 personnes ajoutées : ${msBulk} ms (${bulk.status})`);
}

if (ONLY.includes('3')) {
  say('\n--- 3. une personne change de service : ses fichiers changent aussitôt, sans recharger sa page ---');
  const org = (await owner.call('GET', `/api/docs/${docId}`)).json.workspace.org.domain;
  const url = `${GRIST}/o/${org}/doc/${docId}`;
  const browser = await chromium.launch();
  const watchers = [];
  for (const email of [ANA, ELI, CLEO, OWNER]) watchers.push(await watch(browser, email, url));
  const event = async (label, actions) => {
    for (const watcher of watchers) watcher.log = fresh();
    const answer = await applyAs(owner, docId, actions);
    await sleep(4000);
    const seen = Object.fromEntries(watchers.map(watcher => [short(watcher.email), summary(watcher)]));
    say(`  ${label} [${answer.status}]`);
    say(`      ${sayWatch(watchers, seen)}`);
    return seen;
  };
  const pose = await event('GFS pose un nouveau groupe de nœud (formule de « Members » relue, une colonne d\'aide de plus sur l\'annuaire, la ligne du groupe)', [
    ['ModifyColumn', GROUPS_TABLE, 'Members', { formula: `${membersFormula(MODE)}\n# relue` }],
    ['AddColumn', 'People', 'GFS_Aide', { type: 'Text', isFormula: true, formula: 'return $Name' }],
    ['AddRecord', GROUPS_TABLE, 500, { Name: 'Recherche › Laboratoire', Node: nodeOf(['Recherche', 'Laboratoire']) }]]);
  check('poser un groupe (formules et colonnes) ne recharge la page de personne', !Object.values(pose).some(one => one.reload), pose);
  const move = await event('Ana change de direction : Ressources › Finances › Paie  →  Ressources › RH › Recrutement', [['UpdateRecord', 'People', 1, { Direction: 'RH', Service: 'Recrutement' }]]);
  check('la page d\'Ana ne recharge pas', !move.ana.reload, move.ana);
  check('elle reçoit en direct la perte des fichiers de Finances et le gain de ceux des RH', move.ana.removed >= 2 && move.ana.added >= 1, move.ana);
  check('ce que le serveur lui laisse lire change aussi', same(await titles(accounts[ANA], docId), ['Note du pôle Ressources', 'Plan de recrutement']), await titles(accounts[ANA], docId));
  check('celle d\'Eli (autre pôle, même nom de direction) ne bouge pas', !move.eli.reload && move.eli.added === 0 && move.eli.removed === 0, move.eli);
  await event('Ana revient', [['UpdateRecord', 'People', 1, { Direction: 'Finances', Service: 'Paie' }]]);
  const fresh1 = await event('une nouvelle personne (Dan, Ressources › RH) entre dans l\'annuaire', [['AddRecord', 'People', 9500, { Name: 'Dan', Email: DAN, Pole: 'Ressources', Direction: 'RH', Service: 'Recrutement', Phone: '' }]]);
  check('sa fiche ne recharge la page de personne', !Object.values(fresh1).some(one => one.reload), fresh1);
  check('Dan (sans fiche avant) lit désormais le plan de recrutement et la note du pôle', same(await titles(accounts[DAN], docId), ['Note du pôle Ressources', 'Plan de recrutement']), await titles(accounts[DAN], docId));
  await event('la fiche de Dan disparaît', [['RemoveRecord', 'People', 9500]]);
  check('Dan ne lit plus rien', same(await titles(accounts[DAN], docId), []), await titles(accounts[DAN], docId));
  await browser.close();
}

if (ONLY.includes('4')) {
  say('\n--- 4. qui protège les niveaux de l\'organigramme : sans verrou, la personne se range elle-même ---');
  const escape = await applyAs(accounts[ANA], docId, [['UpdateRecord', 'People', 1, { Direction: 'RH', Service: 'Recrutement' }]]);
  check('SANS verrou, Ana (éditrice) change sa propre direction : Grist accepte', escape.status === 200, escape.text);
  check('elle lit alors les fichiers des RH qui n\'étaient pas à elle', (await titles(accounts[ANA], docId)).includes('Plan de recrutement'), await titles(accounts[ANA], docId));
  await applyAs(owner, docId, [['UpdateRecord', 'People', 1, { Direction: 'Finances', Service: 'Paie' }]]);

  // Le verrou de l'annuaire (js/annuaire/annuaire-lock.js), comme GFS le pose : « chacun sa fiche » seul, puis avec « les gens de son niveau » (colonnes des niveaux réservées).
  const existing = async () => {
    const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(owner, docId, name)));
    return { resources, rules, tables, columns, schema: schemaOf(columnar(tables), columnar(columns)) };
  };
  const say_ = key => t(`an.lock.note.${key}`);
  const specOf = async edit => lockSpec({ table: 'People', config: config(edit), schema: (await existing()).schema });
  const spec = await specOf({ self: true });
  check('le verrou « chacun sa fiche » (sans niveau) réserve : ' + JSON.stringify(spec.protect), spec.ok, spec.reason);
  say(`CONSTAT le verrou ne réserve ${spec.protect.includes('Direction') ? 'PAS seulement' : 'PAS'} la colonne des niveaux quand « chacun sa fiche » est le seul réglage : colonnes réservées = ${JSON.stringify(spec.protect)}`);
  let plan = planLock(await existing(), spec, say_);
  if (plan.reason === 'no-helper') {
    const added = await applyAs(owner, docId, plan.columns);
    check('les colonnes d\'aide du verrou naissent', added.status === 200, added.text);
    plan = planLock(await existing(), spec, say_);
  }
  const posed = await applyAs(owner, docId, plan.actions || []);
  check('le verrou « chacun sa fiche » est posé', plan.ok && posed.status === 200, plan.reason || posed.text);
  const again = await applyAs(accounts[ANA], docId, [['UpdateRecord', 'People', 1, { Direction: 'RH', Service: 'Recrutement' }]]);
  say(`CONSTAT avec le verrou « chacun sa fiche » seul, Ana change sa direction : ${again.status}`);
  await applyAs(owner, docId, [['UpdateRecord', 'People', 1, { Direction: 'Finances', Service: 'Paie' }]]);
  const phone = await applyAs(accounts[ANA], docId, [['UpdateRecord', 'People', 1, { Phone: '06' }]]);
  check('(témoin) Ana modifie son téléphone avec ce verrou', phone.status === 200, phone.text);
}

if (ONLY.includes('4')) {
  say('\n--- 4b. le même verrou avec « les gens de son niveau » : la colonne des niveaux est réservée aux propriétaires ---');
  const existing2 = async () => {
    const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(owner, docId, name)));
    return { resources, rules, tables, columns, schema: schemaOf(columnar(tables), columnar(columns)) };
  };
  const state2 = await existing2();
  const specLevel = lockSpec({ table: 'People', config: config({ self: true, level: 'own' }), schema: state2.schema });
  check('le verrou réserve alors les niveaux : ' + JSON.stringify(specLevel.protect), specLevel.ok && specLevel.protect.includes('Pole'), specLevel.reason || specLevel.protect);
  let plan2 = planLock(state2, specLevel, key => t(`an.lock.note.${key}`));
  say('  plan :', JSON.stringify({ ok: plan2.ok, reason: plan2.reason, actions: (plan2.actions || []).length, columns: (plan2.columns || []).length }));
  if (plan2.reason === 'no-helper') { await applyAs(owner, docId, plan2.columns); plan2 = planLock(await existing2(), specLevel, key => t(`an.lock.note.${key}`)); }
  const posed2 = await applyAs(owner, docId, plan2.actions || []);
  check('le verrou est mis à jour', plan2.ok && posed2.status === 200, plan2.reason || posed2.text);
  const blocked = await applyAs(accounts[ANA], docId, [['UpdateRecord', 'People', 1, { Direction: 'RH', Service: 'Recrutement' }]]);
  check('Ana ne peut plus changer sa propre direction : Grist refuse', blocked.status !== 200, blocked.text.slice(0, 200));
  const phone2 = await applyAs(accounts[ANA], docId, [['UpdateRecord', 'People', 1, { Phone: '07' }]]);
  check('elle modifie toujours son téléphone', phone2.status === 200, phone2.text);
  const moved = await applyAs(owner, docId, [['UpdateRecord', 'People', 1, { Direction: 'RH', Service: 'Recrutement' }]]);
  check('un propriétaire peut la ranger ailleurs', moved.status === 200, moved.text);
}
