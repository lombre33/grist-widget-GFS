// La remise en ordre à l'ouverture (js/sharing/upkeep.js, upkeep-control.js ; contrats 11.7, point 13.p ; 11/12, « bien plus fluide ») : la formule des fichiers que leur app
// range elle-même reprise en silence, les fichiers sans auteur comptés par une lecture légère, une seule question, « Plus tard » retenu pour le document. Ce que Grist en
// fait (le fichier suit le dossier lié) se mesure dans un vrai Grist : labo/run-remise-en-ordre.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSharing, appFolderPlan, targetsOf } from '../js/sharing/sharing-model.js';
import { authorlessStatements, countAuthorless, postponed, LATER_MS } from '../js/sharing/upkeep.js';
import { UpkeepControl, UPKEEP_TRIES, UPKEEP_RETRY_MS } from '../js/sharing/upkeep-control.js';
import { AuthorlessControl } from '../js/sharing/authorless-control.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { createI18n } from '../js/i18n/i18n.js';
import { base, withFormulas } from './sharing-fixtures.mjs';

const { t } = createI18n('fr');
const RANGE = { table: 'Publipostage_PreferencesModeles', utilisateur: 'Utilisateur', fichier: 'ModeleId', dossier: 'Dossier', epingle: 'Epingle', ecriture: { dossiers: 0 } };
const PP = { id: 'publipostage', fichiers: [{ table: 'Publipostage_Modeles', colonnes: { id: 'id' }, exclure: { TypeModele: ['reglages', "l'autre"] }, rangement: RANGE }] };
const FILING_COLUMNS = ['Utilisateur', 'ModeleId', 'Dossier', 'Epingle'];
const targets = targetsOf([PP]);

// Un document partagé avec la table des modèles de l'app ; `arrived` : la table de rangement de l'app est arrivée APRÈS l'activation du partage.
function sharedDoc({ arrived = false, activated = true } = {}) {
  const plain = { ...base(), tables: [{ id: 7, tableId: 'Publipostage_Modeles' }], columns: [{ parentId: 7, colId: 'Nom' }, { parentId: 7, colId: 'TypeModele' }],
    targets, files: { Publipostage_Modeles: [1] } };
  if (!activated) return plain;
  const first = withFormulas(plain, planSharing(plain, filesColumns()).actions);
  return arrived ? { ...first, tables: [...first.tables, { id: 80, tableId: RANGE.table }],
    columns: [...first.columns, ...FILING_COLUMNS.map(colId => ({ parentId: 80, colId }))] } : first;
}

test('la reprise de GFS_Folder seule : partage non activé, rien ; table de l\'app arrivée après, une ModifyColumn et rien d\'autre ; ensuite plus rien', () => {
  assert.deepEqual(appFolderPlan(sharedDoc({ activated: false })), { ok: false, reason: 'inactive' });
  assert.deepEqual(appFolderPlan(sharedDoc()), { ok: false, reason: 'already' }, 'la table de l\'app n\'est pas là : la formule reste celle d\'avant');
  const later = sharedDoc({ arrived: true });
  const plan = appFolderPlan(later);
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.actions.map(action => action.slice(0, 3)), [['ModifyColumn', 'Publipostage_Modeles', 'GFS_Folder']], 'ni règle, ni table, ni autre colonne');
  assert.ok(plan.actions[0][3].formula.includes('Publipostage_PreferencesModeles.lookupRecords('));
  assert.deepEqual(appFolderPlan(withFormulas(later, plan.actions)), { ok: false, reason: 'already' }, 'un second passage ne trouve plus rien');
});

test('les lectures légères : une par table de fichiers, la colonne d\'auteur du document, les lignes de réglages exclues, les apostrophes doublées', () => {
  const statements = authorlessStatements(sharedDoc(), targets);
  assert.deepEqual(statements.map(item => item.table), ['GFS_Files', 'Publipostage_Modeles']);
  assert.equal(statements[0].statement, 'SELECT COUNT(*) AS n FROM "GFS_Files" WHERE TRIM(COALESCE("GFS_Author", \'\')) = \'\'');
  assert.equal(statements[1].statement, 'SELECT COUNT(*) AS n FROM "Publipostage_Modeles" WHERE TRIM(COALESCE("GFS_Author", \'\')) = \'\' ' +
    'AND CAST(COALESCE("TypeModele", \'\') AS TEXT) NOT IN (\'reglages\', \'l\'\'autre\')');
});

test('les lectures légères : une table sans sa colonne d\'auteur (l\'ajouter est l\'affaire du partage) ou absente du document n\'en a pas ; le nom d\'avant l\'anglais s\'écrit tel quel', () => {
  const noStamp = { ...sharedDoc(), columns: sharedDoc().columns.filter(col => !(col.colId === 'GFS_Author' && col.parentId === 7)) };
  assert.deepEqual(authorlessStatements(noStamp, targets).map(item => item.table), ['GFS_Files']);
  assert.deepEqual(authorlessStatements({ ...base(), targets }, targets), []);
  const french = { ...base(), tables: [{ id: 7, tableId: 'GFS_Files' }], columns: [{ parentId: 7, colId: 'GFS_Auteur' }, { parentId: 7, colId: 'FileId' }] };
  assert.match(authorlessStatements(french, targets)[0].statement, /TRIM\(COALESCE\("GFS_Auteur", ''\)\)/);
});

test('compter : la somme des tables ; une lecture refusée ou une réponse sans nombre rend null (GFS ne demande alors rien, le bouton des Options reste)', async () => {
  const counts = { GFS_Files: 3, Publipostage_Modeles: 1 };
  const sql = async statement => [{ n: counts[/FROM "(\w+)"/.exec(statement)[1]] }];
  assert.equal(await countAuthorless(sharedDoc(), targets, sql), 4);
  assert.equal(await countAuthorless(sharedDoc(), targets, async () => [{ n: 0 }]), 0);
  assert.equal(await countAuthorless(sharedDoc(), targets, async () => { throw new Error('refusé'); }), null);
  assert.equal(await countAuthorless(sharedDoc(), targets, async () => []), null);
});

test('« Plus tard » : valable une semaine, jamais une valeur étrangère ni une date à venir', () => {
  const now = 1_800_000_000_000;
  assert.equal(postponed(String(now - 1000), now), true);
  assert.equal(postponed(String(now - LATER_MS + 1), now), true);
  assert.equal(postponed(String(now - LATER_MS), now), false);
  for (const odd of [null, '', 'abc', String(now + 5000), '12', 42]) assert.equal(postponed(odd, now), false, String(odd));
});

// Le contrôleur : un faux Grist (les lignes que le lecteur rend, les écritures gardées), la lecture légère réglée, une fenêtre ouverte ou non.
function make({ owner = true, existing = sharedDoc({ arrived: true }), counts = { GFS_Files: 0, Publipostage_Modeles: 0 }, blocked = null, answers = ['yes'], remembered = null,
  modals = 0, failWrite = false, address = 'alice@x.fr' } = {}) {
  const written = []; const notices = []; const asked = []; const reads = []; const waits = []; const memory = { value: remembered }; let open = modals;
  const sql = async statement => { reads.push(statement); return [{ n: counts[/FROM "(\w+)"/.exec(statement)[1]] }]; };
  const authorless = new AuthorlessControl({ t, container: null, inertTargets: () => [], targets: () => targets, files: () => [], identity: () => address,
    reader: { owner: async () => owner }, writeBlock: () => null, refresh: () => {}, notice: () => {},
    port: { doc: { fetchTable: async name => (name === 'GFS_Files' ? { id: [1, 2], GFS_Author: ['', ''] } : { id: [10], TypeModele: ['document'], GFS_Author: [''] }), applyUserActions: async actions => { written.push(['authorless', actions]); } } },
    ask: async options => { asked.push(options); return answers.shift() === 'yes'; } });
  const container = { querySelector: () => (open > 0 ? {} : null) };
  const control = new UpkeepControl({ t, container, targets: () => targets, authorless, sql, notice: text => notices.push(text), writeBlock: () => blocked,
    reader: { owner: async () => owner, raw: async () => existing }, now: () => 1_800_000_000_000,
    store: async () => ({ read: () => memory.value, write: value => { memory.value = value; } }),
    delay: async ms => { waits.push(ms); if (ms === UPKEEP_RETRY_MS) open = Math.max(0, open - 1); },
    port: { doc: { applyUserActions: async actions => { if (failWrite) throw new Error('refusé par Grist'); written.push(['upkeep', actions]); } } } });
  return { control, written, notices, asked, reads, waits, memory };
}

test('à l\'ouverture, un document dont la table de l\'app est arrivée après : la formule est reprise en silence (une seule ModifyColumn) et la phrase le dit ; aucune question quand tout a un auteur', async () => {
  const run = make();
  const out = await run.control.once();
  assert.deepEqual(out, { folders: true, asked: 0 });
  assert.equal(run.written.length, 1);
  assert.deepEqual(run.written[0][1].map(action => action.slice(0, 3)), [['ModifyColumn', 'Publipostage_Modeles', 'GFS_Folder']]);
  assert.deepEqual(run.notices, [t('upkeep.appfolder.done')]);
  assert.deepEqual(run.asked, [], 'rien à demander : tout a un auteur');
  assert.equal(run.reads.length, 2, 'une lecture légère par table, jamais la table en entier');
});

test('des fichiers sans auteur : une seule question, qui dit combien et à quelle adresse ; « Attribuer » écrit une fois et le dit', async () => {
  const run = make({ counts: { GFS_Files: 2, Publipostage_Modeles: 1 } });
  const out = await run.control.once();
  assert.equal(out.asked, 3);
  assert.equal(run.asked.length, 1, 'une seule question');
  assert.equal(run.asked[0].title, t('authorless.start.title'));
  assert.match(run.asked[0].message, /^3 fichiers n’ont pas d’auteur/);
  assert.match(run.asked[0].message, /alice@x\.fr/);
  assert.equal(run.asked[0].cancelLabel, t('authorless.later'));
  assert.deepEqual(run.written.map(item => item[0]), ['upkeep', 'authorless'], 'la formule, puis l\'attribution');
  assert.equal(run.notices.length, 2);
  assert.equal(run.notices[1], t('authorless.done', { n: 3, address: 'alice@x.fr' }));
});

test('« Plus tard » : rien n\'est écrit, le choix se retient pour ce document ; l\'ouverture suivante ne redemande pas avant une semaine, puis redemande', async () => {
  const first = make({ counts: { GFS_Files: 2, Publipostage_Modeles: 0 }, answers: ['later'], existing: sharedDoc() });
  await first.control.once();
  assert.deepEqual(first.written, [], 'rien écrit : pas de formule à reprendre, pas d\'attribution');
  assert.equal(first.memory.value, '1800000000000');
  const next = make({ counts: { GFS_Files: 2, Publipostage_Modeles: 0 }, existing: sharedDoc(), remembered: first.memory.value });
  await next.control.once();
  assert.deepEqual([next.asked.length, next.reads.length], [0, 0], 'pas de question, pas même de lecture');
  const week = make({ counts: { GFS_Files: 2, Publipostage_Modeles: 0 }, existing: sharedDoc(), remembered: String(1_800_000_000_000 - LATER_MS - 1) });
  await week.control.once();
  assert.equal(week.asked.length, 1, 'une semaine après, la question revient');
});

test('rien pour un non-propriétaire, un partage non activé ou une écriture bloquée ; rien non plus sans lecture légère ; une seule fois par ouverture', async () => {
  const counts = { GFS_Files: 2, Publipostage_Modeles: 1 };
  for (const options of [{ owner: false }, { existing: sharedDoc({ activated: false }) }, { blocked: 'lecture seule' }]) {
    const run = make({ counts, ...options });
    await run.control.once();
    assert.deepEqual([run.written, run.asked, run.reads, run.notices], [[], [], [], []], JSON.stringify(Object.keys(options)));
  }
  const once = make({ counts });
  await once.control.once();
  assert.equal(await once.control.once(), null, 'la seconde fois ne fait rien');
  assert.equal(once.asked.length, 1);
});

test('une lecture légère refusée : la formule est reprise, aucune question (le bouton des Options reste) ; une écriture refusée arrête tout, sans phrase', async () => {
  const run = make({ counts: { GFS_Files: 1, Publipostage_Modeles: 1 } });
  run.control = new UpkeepControl({ t, container: null, targets: () => targets, authorless: { suggest: async () => assert.fail('pas de question') },
    sql: async () => { throw new Error('refusé'); }, notice: text => run.notices.push(text), writeBlock: () => null, now: () => 1,
    reader: { owner: async () => true, raw: async () => sharedDoc({ arrived: true }) }, delay: async () => {},
    port: { doc: { applyUserActions: async actions => { run.written.push(actions); } } } });
  const out = await run.control.once();
  assert.deepEqual(out, { folders: true, asked: 0 });
  assert.deepEqual(run.notices, [t('upkeep.appfolder.done')]);
  const refused = make({ counts: { GFS_Files: 1, Publipostage_Modeles: 1 }, failWrite: true });
  const result = await refused.control.once();
  assert.deepEqual([result, refused.notices, refused.asked, refused.reads], [{ folders: false, asked: 0 }, [], [], []]);
});

test('une fenêtre ouverte : la question attend (trois essais) et ne passe jamais par-dessus ; fermée entre-temps, elle part', async () => {
  const counts = { GFS_Files: 2, Publipostage_Modeles: 0 };
  const stuck = make({ counts, modals: 99, existing: sharedDoc() });
  await stuck.control.once();
  assert.equal(stuck.asked.length, 0, 'toujours une fenêtre : pas de question');
  assert.equal(stuck.waits.filter(ms => ms === UPKEEP_RETRY_MS).length, UPKEEP_TRIES);
  assert.equal(stuck.memory.value, null, 'et rien retenu : l\'ouverture suivante redemande');
  const freed = make({ counts, modals: 1, existing: sharedDoc() });
  await freed.control.once();
  assert.equal(freed.asked.length, 1, 'fermée après un essai : la question part');
});

test('la proposition de l\'ouverture sans adresse connue ne demande rien ; « Plus tard » ne se retient que pour la question', async () => {
  const run = make({ counts: { GFS_Files: 2, Publipostage_Modeles: 0 }, existing: sharedDoc(), address: '' });
  await run.control.once();
  assert.deepEqual([run.asked, run.written, run.memory.value], [[], [], null]);
});
