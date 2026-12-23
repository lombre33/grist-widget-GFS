// La remise en ordre à l'ouverture (js/sharing/upkeep.js, upkeep-control.js ; contrats 11.7, point 13.p ; 11/12, « bien plus fluide ») : la formule des fichiers que leur app
// range elle-même reprise, les fichiers sans auteur comptés par une lecture légère puis attribués au propriétaire, le tout SANS question ni phrase (choix du porteur). Ce que
// Grist en fait (le fichier suit le dossier lié) se mesure dans un vrai Grist : labo/run-remise-en-ordre.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSharing, appFolderPlan, targetsOf } from '../js/sharing/sharing-model.js';
import { authorlessStatements, countAuthorless } from '../js/sharing/upkeep.js';
import { UpkeepControl } from '../js/sharing/upkeep-control.js';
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

// Le contrôleur : un faux Grist (les lignes que le lecteur rend, les écritures gardées) et la lecture légère réglée.
function make({ owner = true, existing = sharedDoc({ arrived: true }), counts = { GFS_Files: 0, Publipostage_Modeles: 0 }, blocked = null, failWrite = false, address = 'alice@x.fr',
  sql = null } = {}) {
  const written = []; const asked = []; const notices = []; const reads = []; const waits = [];
  const light = sql || (async statement => { reads.push(statement); return [{ n: counts[/FROM "(\w+)"/.exec(statement)[1]] }]; });
  const authorless = new AuthorlessControl({ t, container: null, inertTargets: () => [], targets: () => targets, files: () => [], identity: () => address,
    reader: { owner: async () => owner }, writeBlock: () => null, refresh: () => { written.push(['refresh']); }, notice: text => notices.push(text),
    port: { doc: { fetchTable: async name => {
      if (name === 'GFS_Files') return { id: [1, 2], GFS_Author: ['', ''] };
      if (name === 'Publipostage_Modeles') return { id: [10], TypeModele: ['document'], GFS_Author: [''] };
      throw new Error(`table absente : ${name}`); // GFS_Scripts, GFS_Directories… : pas dans ce document
    },
      applyUserActions: async actions => { written.push(['authorless', actions]); } } },
    ask: async options => { asked.push(options); return true; } });
  const control = new UpkeepControl({ targets: () => targets, authorless, sql: light, writeBlock: () => blocked, reader: { owner: async () => owner, raw: async () => existing },
    delay: async ms => { waits.push(ms); },
    port: { doc: { applyUserActions: async actions => { if (failWrite) throw new Error('refusé par Grist'); written.push(['upkeep', actions]); } } } });
  return { control, written, notices, asked, reads, waits };
}

test('à l\'ouverture, un document dont la table de l\'app est arrivée après : la formule est reprise (une seule ModifyColumn), sans phrase ni question ; tout a un auteur : rien de plus', async () => {
  const run = make();
  const out = await run.control.once();
  assert.deepEqual(out, { folders: true, assigned: 0 });
  assert.equal(run.written.length, 1);
  assert.deepEqual(run.written[0][1].map(action => action.slice(0, 3)), [['ModifyColumn', 'Publipostage_Modeles', 'GFS_Folder']]);
  assert.deepEqual([run.notices, run.asked], [[], []], 'aucune phrase, aucune question');
  assert.equal(run.reads.length, 2, 'une lecture légère par table, jamais la table en entier');
  assert.deepEqual(run.waits, [2500], 'la liste d\'abord : l\'attente avant tout');
});

test('des fichiers sans auteur : attribués à l\'adresse du propriétaire, en une écriture, sans question ni phrase ; la liste de l\'explorateur est relue', async () => {
  const run = make({ counts: { GFS_Files: 2, Publipostage_Modeles: 1 } });
  const out = await run.control.once();
  assert.deepEqual(out, { folders: true, assigned: 3 });
  assert.deepEqual(run.written.map(item => item[0]), ['upkeep', 'authorless', 'refresh'], 'la formule, l\'attribution, la relecture');
  const [, actions] = run.written[1];
  assert.deepEqual(actions.filter(action => action[0] === 'BulkUpdateRecord' && 'GFS_Author' in action[3]).map(action => [action[1], action[3].GFS_Author]),
    [['GFS_Files', ['alice@x.fr', 'alice@x.fr']], ['Publipostage_Modeles', ['alice@x.fr']]]);
  assert.deepEqual([run.notices, run.asked], [[], []], 'ni phrase ni question (choix du porteur)');
});

test('rouvert, tout est en ordre : plus rien ne s\'écrit (la remise en ordre est idempotente)', async () => {
  const later = sharedDoc({ arrived: true });
  const first = make({ existing: later, counts: { GFS_Files: 1, Publipostage_Modeles: 0 } });
  await first.control.once();
  const next = make({ existing: withFormulas(later, first.written[0][1]), counts: { GFS_Files: 0, Publipostage_Modeles: 0 } });
  assert.deepEqual(await next.control.once(), { folders: false, assigned: 0 });
  assert.deepEqual(next.written, []);
});

test('rien pour un non-propriétaire, un partage non activé ou une écriture bloquée ; une seule fois par ouverture', async () => {
  const counts = { GFS_Files: 2, Publipostage_Modeles: 1 };
  for (const options of [{ owner: false }, { existing: sharedDoc({ activated: false }) }, { blocked: 'lecture seule' }]) {
    const run = make({ counts, ...options });
    await run.control.once();
    assert.deepEqual([run.written, run.asked, run.reads, run.notices], [[], [], [], []], JSON.stringify(Object.keys(options)));
  }
  const once = make({ counts });
  await once.control.once();
  const writes = once.written.length;
  assert.equal(await once.control.once(), null, 'la seconde fois ne fait rien');
  assert.equal(once.written.length, writes);
});

test('une lecture légère refusée : la formule est reprise, rien n\'est attribué (le bouton des Options reste) ; une écriture refusée arrête tout', async () => {
  const noLight = make({ sql: async () => { throw new Error('refusé'); } });
  assert.deepEqual(await noLight.control.once(), { folders: true, assigned: 0 });
  assert.deepEqual(noLight.written.map(item => item[0]), ['upkeep']);
  const refused = make({ counts: { GFS_Files: 1, Publipostage_Modeles: 1 }, failWrite: true });
  assert.deepEqual(await refused.control.once(), { folders: false, assigned: 0 });
  assert.deepEqual([refused.written, refused.reads], [[], []]);
});

test('sans adresse connue, rien n\'est attribué (le bouton des Options réessaie) ; la formule est reprise quand même', async () => {
  const run = make({ counts: { GFS_Files: 2, Publipostage_Modeles: 0 }, existing: sharedDoc({ arrived: true }), address: '' });
  assert.deepEqual(await run.control.once(), { folders: true, assigned: 0 });
  assert.deepEqual(run.written.map(item => item[0]), ['upkeep']);
});
