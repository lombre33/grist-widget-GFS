// Étude du 03/12 : brancher les permissions sur l'annuaire (les groupes par niveaux de l'organigramme), sans recharger personne ? Ce qui recharge la page de Grist et ce qui
// ne la recharge pas, mesuré dans un VRAI Grist (l'image officielle 1.7.19, `GRIST_MULTI=1 bash vrai-serveur.sh`), avec de vraies pages ouvertes (Chromium) pour cinq personnes :
// pour chacune, ce que le serveur envoie à sa page (l'ordre `docShutdown` = le rechargement, les lignes qui arrivent ou partent en direct) et ce que le serveur lui laisse lire.
//   A  « l'appareillage » : la table des personnes elle-même est déclarée « attribut de personne » dans les règles de Grist (`user.Me.Direction == rec.Direction`) ;
//   A2 un attribut de personne sur une petite table de droits dont la Direction est une formule lue de l'annuaire (l'entre-deux à table de plus) ;
//   B  ce que GFS fait déjà : un groupe lu d'une colonne de l'annuaire (`GFS_Groups`, js/sharing/sharing-model.js), des colonnes d'aide à formule sur les fichiers, des règles
//      qui ne nomment personne (`user.Email.lower() in rec.GFS_Readers`) ; la table de l'annuaire n'est touchée par rien.
// Les gestes : une personne change de direction ; un champ sans effet change (celle d'une autre, la sienne, par un propriétaire) ; une nouvelle personne arrive ; une fiche
// est supprimée ; on réécrit une règle sans rien changer ; on importe 200 personnes.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-permissions-annuaire.mjs   (RESULTS=chemin.json pour garder le détail)
import { writeFileSync } from 'node:fs';
import { chromium, say, check } from './lab-common.mjs';
import { login, newDocument, share, applyAs, rowsOf, GRIST } from './lab-multi.mjs';
import { watch, summary, short, sleep, fresh } from './lab-observe.mjs';
import { groupColumns, planGroupsRead, GROUPS_TABLE } from '../js/sharing/sharing-model.js';

const OWNER = 'owner@example.com', ANA = 'ana@example.com', BOB = 'bob@example.com', CLEO = 'cleo@example.com', DAN = 'dan@example.com';
const WATCH = [OWNER, ANA, BOB, CLEO, DAN];
const PEOPLE = [['Ana', ANA, 'Ressources', 'Finances', 'Paie'], ['Bob', BOB, 'Ressources', 'Finances', 'Achats'], ['Cleo', CLEO, 'Ressources', 'RH', 'Recrutement']];
const DOCS = [['Budget 2026', 'Finances'], ['Salaires', 'Finances'], ['Plan de recrutement', 'RH'], ['Charte RH', 'RH']];
const PEOPLE_COLUMNS = [{ id: 'Name', type: 'Text' }, { id: 'Email', type: 'Text' }, { id: 'Pole', type: 'Text' }, { id: 'Direction', type: 'Text' }, { id: 'Service', type: 'Text' },
  { id: 'Phone', type: 'Text' }];
const personRow = (row, extra = {}) => ({ Name: row[0], Email: row[1], Pole: row[2], Direction: row[3], Service: row[4], Phone: '', ...extra });
const columnsOf = rows => Object.fromEntries(Object.keys(rows[0]).map(key => [key, rows.map(row => row[key])]));
const results = {};

// ---------- les trois documents ----------

const RULE_OWNERS = 'user.Access in [OWNER]';
function aclActions({ attribute, formula }) {
  const rules = [...(attribute ? [{ resource: 3, aclFormula: '', permissionsText: '', userAttributes: JSON.stringify(attribute), rulePos: 1 }] : []),
    { resource: 2, aclFormula: RULE_OWNERS, permissionsText: '+CRUD', rulePos: 2 }, { resource: 2, aclFormula: formula, permissionsText: '+R', rulePos: 3 },
    { resource: 2, aclFormula: '', permissionsText: '-CRUD', rulePos: 4 }];
  // La règle 1 de Grist (ressource 1, vide) est celle d'un document neuf : les nôtres suivent.
  return [['AddRecord', '_grist_ACLResources', 2, { tableId: 'Docs', colIds: '*' }], ...(attribute ? [['AddRecord', '_grist_ACLResources', 3, { tableId: '*', colIds: '*' }]] : []),
    ['BulkAddRecord', '_grist_ACLRules', rules.map((_, at) => at + 2), {
    resource: rules.map(rule => rule.resource), aclFormula: rules.map(rule => rule.aclFormula), permissionsText: rules.map(rule => rule.permissionsText),
    userAttributes: rules.map(rule => rule.userAttributes || ''), rulePos: rules.map(rule => rule.rulePos), memo: rules.map(() => '')
  }]];
}

const VARIANTS = {
  A: {
    title: 'A. l\'annuaire est l\'appareillage (attribut de personne sur la table des personnes)',
    async build(owner, docId) {
      await applyAs(owner, docId, [['AddTable', 'People', PEOPLE_COLUMNS], ['AddTable', 'Docs', [{ id: 'Title', type: 'Text' }, { id: 'Direction', type: 'Text' }]],
        ['BulkAddRecord', 'People', PEOPLE.map((_, i) => i + 1), columnsOf(PEOPLE.map(row => personRow(row)))],
        ['BulkAddRecord', 'Docs', DOCS.map((_, i) => i + 1), { Title: DOCS.map(row => row[0]), Direction: DOCS.map(row => row[1]) }]]);
      return applyAs(owner, docId, aclActions({ attribute: { name: 'Me', tableId: 'People', lookupColId: 'Email', charId: 'Email' },
        formula: 'user.Me.Direction and user.Me.Direction == rec.Direction' }));
    },
    addPerson: row => [['AddRecord', 'People', 4, personRow(row)]],
    removePerson: () => [['RemoveRecord', 'People', 4]],
  },
  A2: {
    title: 'A2. attribut de personne sur une petite table de droits (Direction = formule lue de l\'annuaire)',
    async build(owner, docId) {
      await applyAs(owner, docId, [['AddTable', 'People', PEOPLE_COLUMNS], ['AddTable', 'Docs', [{ id: 'Title', type: 'Text' }, { id: 'Direction', type: 'Text' }]],
        ['AddTable', 'Droits', [{ id: 'Email', type: 'Text' }, { id: 'Direction', type: 'Text', isFormula: true, formula: 'return People.lookupOne(Email=$Email).Direction' }]],
        ['BulkAddRecord', 'People', PEOPLE.map((_, i) => i + 1), columnsOf(PEOPLE.map(row => personRow(row)))],
        ['BulkAddRecord', 'Droits', PEOPLE.map((_, i) => i + 1), { Email: PEOPLE.map(row => row[1]) }],
        ['BulkAddRecord', 'Docs', DOCS.map((_, i) => i + 1), { Title: DOCS.map(row => row[0]), Direction: DOCS.map(row => row[1]) }]]);
      return applyAs(owner, docId, aclActions({ attribute: { name: 'Me', tableId: 'Droits', lookupColId: 'Email', charId: 'Email' },
        formula: 'user.Me.Direction and user.Me.Direction == rec.Direction' }));
    },
    addPerson: row => [['AddRecord', 'People', 4, personRow(row)], ['AddRecord', 'Droits', 4, { Email: row[1] }]],
    removePerson: () => [['RemoveRecord', 'People', 4], ['RemoveRecord', 'Droits', 4]],
  },
  B: {
    title: 'B. groupes lus de l\'annuaire (ce que GFS fait déjà), colonnes d\'aide, règles qui ne nomment personne',
    async build(owner, docId) {
      const source = { table: 'People', email: 'Email', group: 'Direction' };
      const read = planGroupsRead([], source, ['Finances', 'RH']);
      await applyAs(owner, docId, [['AddTable', 'People', PEOPLE_COLUMNS],
        ['AddTable', GROUPS_TABLE, groupColumns([source]).map(({ id, type, isFormula, formula }) => ({ id, type, ...(isFormula ? { isFormula, formula } : {}) }))],
        ['BulkAddRecord', 'People', PEOPLE.map((_, i) => i + 1), columnsOf(PEOPLE.map(row => personRow(row)))]]);
      await applyAs(owner, docId, read.actions.filter(action => action[1] === GROUPS_TABLE));
      await applyAs(owner, docId, [['AddTable', 'Docs', [{ id: 'Title', type: 'Text' }, { id: 'Shared', type: 'Text' }, { id: 'GFS_Readers', type: 'Any', isFormula: true, formula: [
        'out = set()', 'for n in str($Shared or "").split(","):', '  n = n.strip().lower()', '  if n.startswith("#"):', `    g = ${GROUPS_TABLE}.lookupOne(NameL=n[1:])`,
        '    out.update(list(g.Members or ()) if g else [])', '  elif n:', '    out.add(n)', 'return tuple(sorted(out))'].join('\n') }]],
        ['BulkAddRecord', 'Docs', DOCS.map((_, i) => i + 1), { Title: DOCS.map(row => row[0]), Shared: DOCS.map(row => `#${row[1]}`) }]]);
      return applyAs(owner, docId, aclActions({ formula: 'user.Email and user.Email.lower() in rec.GFS_Readers' }));
    },
    addPerson: row => [['AddRecord', 'People', 4, personRow(row)]],
    removePerson: () => [['RemoveRecord', 'People', 4]],
  },
};

// ---------- les pages observées : lab-observe.mjs ----------

// Ce que le serveur laisse lire à chacun dans `Docs`.
async function truth(people, docId) {
  const out = {};
  for (const [email, person] of Object.entries(people)) {
    const rows = await rowsOf(person, docId, 'Docs');
    out[short(email)] = rows ? rows.map(row => row.Title).sort() : null;
  }
  return out;
}

async function play(name) {
  const variant = VARIANTS[name];
  say(`\n=== ${variant.title} ===`);
  const people = Object.fromEntries(await Promise.all(WATCH.map(async email => [email, await login(email)])));
  const owner = people[OWNER];
  const docId = await newDocument(owner, `Permissions annuaire ${name} ${new Date().toISOString()}`);
  const shared = await share(owner, docId, { [ANA]: 'editors', [BOB]: 'editors', [CLEO]: 'editors', [DAN]: 'editors' });
  check(`${name} : les quatre personnes ont accès au document`, shared.status === 200, shared.text);
  const built = await variant.build(owner, docId);
  check(`${name} : les tables, les règles de Grist sont posées`, built.status === 200, built.text);
  const org = (await owner.call('GET', `/api/docs/${docId}`)).json.workspace.org.domain;
  const url = `${GRIST}/o/${org}/doc/${docId}`;

  const start = await truth(people, docId);
  say('  lecture au départ :', JSON.stringify(start));
  // Dan n'a pas de fiche : rien à lire (B : une liste vide ; A et A2 : Grist refuse la table entière, 403).
  check(`${name} : Ana et Bob lisent la Direction Finances, Cleo celle des RH, Dan rien`,
    JSON.stringify(start.ana) === JSON.stringify(['Budget 2026', 'Salaires']) && JSON.stringify(start.bob) === JSON.stringify(['Budget 2026', 'Salaires'])
    && JSON.stringify(start.cleo) === JSON.stringify(['Charte RH', 'Plan de recrutement']) && (!start.dan || start.dan.length === 0), start);

  const browser = await chromium.launch();
  const watchers = [];
  for (const email of WATCH) watchers.push(await watch(browser, email, url, 'Docs'));
  say(`  ${watchers.length} pages ouvertes, une par personne`);
  const out = results[name] = {};

  async function event(key, label, who, actions, revert) {
    for (const watcher of watchers) watcher.log = fresh();
    const answer = await applyAs(who, docId, actions);
    await sleep(4000);
    const seen = Object.fromEntries(watchers.map(watcher => [short(watcher.email), summary(watcher)]));
    const reads = await truth(people, docId);
    const line = WATCH.map(email => { const s = seen[short(email)]; return `${short(email)}:${s.reload ? 'RECHARGE' : 'non'}${s.added || s.removed ? ` (+${s.added}/-${s.removed} lignes en direct)` : ''}`; }).join('  ');
    say(`  ${key} ${label}  [${answer.status}]`);
    say(`      ${line}`);
    say(`      lit ensuite : ${JSON.stringify(reads)}`);
    out[key] = { label, status: answer.status, seen, reads };
    if (answer.status !== 200) say('      REFUS :', answer.text);
    if (revert) {
      const back = await applyAs(owner, docId, revert);
      if (back.status !== 200) say('      le retour en arrière échoue :', back.text);
      await sleep(5000);
    }
    return answer;
  }

  await event('E1', 'Ana passe de la Direction Finances à la Direction RH (par un propriétaire)', owner, [['UpdateRecord', 'People', 1, { Direction: 'RH' }]],
    [['UpdateRecord', 'People', 1, { Direction: 'Finances' }]]);
  await event('E2', 'le téléphone de Bob change (champ sans effet sur les droits, par un propriétaire)', owner, [['UpdateRecord', 'People', 2, { Phone: '01 00' }]],
    [['UpdateRecord', 'People', 2, { Phone: '' }]]);
  await event('E3', 'Ana change son propre téléphone (champ sans effet, par elle-même)', people[ANA], [['UpdateRecord', 'People', 1, { Phone: '02 00' }]],
    [['UpdateRecord', 'People', 1, { Phone: '' }]]);
  await event('E4', 'Dan, nouvelle personne de la Direction Finances, entre dans l\'annuaire', owner, variant.addPerson(['Dan', DAN, 'Ressources', 'Finances', 'Achats']),
    variant.removePerson());
  await event('E5', 'la fiche d\'Ana est supprimée', owner, [['RemoveRecord', 'People', 1], ...(name === 'A2' ? [['RemoveRecord', 'Droits', 1]] : [])],
    [['AddRecord', 'People', 1, personRow(PEOPLE[0])], ...(name === 'A2' ? [['AddRecord', 'Droits', 1, { Email: ANA }]] : [])]);
  await event('E6', 'on importe 200 personnes dans l\'annuaire', owner, [['BulkAddRecord', 'People', Array.from({ length: 200 }, (_, i) => 100 + i),
    columnsOf(Array.from({ length: 200 }, (_, i) => personRow([`P${i}`, `p${i}@example.org`, 'Ressources', i % 2 ? 'Finances' : 'RH', 'X'])))]],
  [['BulkRemoveRecord', 'People', Array.from({ length: 200 }, (_, i) => 100 + i)]]);
  const rules = await rowsOf(owner, docId, '_grist_ACLRules');
  const ownerRule = (rules || []).find(rule => rule.aclFormula === RULE_OWNERS) || { id: 2 };
  await event('E7', 'on réécrit une règle de Grist sans rien y changer (témoin : ce qui recharge toujours)', owner, [['UpdateRecord', '_grist_ACLRules', ownerRule.id,
    { aclFormula: RULE_OWNERS }]], null);
  await browser.close();
}

for (const name of (process.env.VARIANTS || 'A,A2,B').split(',')) await play(name.trim());
if (process.env.RESULTS) writeFileSync(process.env.RESULTS, JSON.stringify(results, null, 1));

// ---------- le résumé ----------
say('\n=== Résumé : qui voit sa page se recharger ===');
for (const [name, events] of Object.entries(results)) {
  say(`\n${VARIANTS[name].title}`);
  for (const [key, one] of Object.entries(events)) {
    const reloaded = Object.entries(one.seen).filter(([, s]) => s.reload).map(([who]) => who);
    say(`  ${key} ${one.label} → recharge : ${reloaded.length ? reloaded.join(', ') : 'personne'}`);
  }
}
