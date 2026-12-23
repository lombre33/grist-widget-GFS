// Les fichiers sans auteur (js/sharing/authorless.js et authorless-control.js ; contrats 11.7, point 13.p) : ce qui n'a pas d'auteur, l'attribution à la personne qui la demande,
// et la proposition qui suit un lien ou un partage de dossier de « Moi ». Ce que Grist en fait (le fichier suit alors le dossier lié) se mesure dans un vrai Grist :
// labo/run-remise-en-ordre.mjs (l’ouverture) et le banc k20 des deux comptes (hors dépôt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorlessRows, planAuthorless, authorTargets } from '../js/sharing/authorless.js';
import { AuthorlessControl } from '../js/sharing/authorless-control.js';
import { targetsOf } from '../js/sharing/sharing-model.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const RANGE = { table: 'Publipostage_PreferencesModeles', utilisateur: 'Utilisateur', fichier: 'ModeleId', dossier: 'Dossier', epingle: 'Epingle', ecriture: { dossiers: 0 } };
const PP = { id: 'publipostage', fichiers: [{ table: 'Publipostage_Modeles', colonnes: { id: 'id' }, exclure: { TypeModele: ['reglages'] }, rangement: RANGE }] };
const targets = targetsOf([PP]);

// Les tables telles que `fetchTable` les rend : une colonne par clé, une ligne par rang.
const pdfs = { id: [1, 2, 3, 4], FileId: ['a', 'b', 'c', 'd'], Author: ['', 'bob@x.fr', '', ''], GFS_Author: ['', 'bob@x.fr', '  ', null] };
const models = { id: [10, 11, 12], Nom: ['Lettre', 'Réglages', 'Devis'], TypeModele: ['document', 'reglages', 'document'], GFS_Author: ['', '', 'ed@x.fr'] };

test('les lignes sans auteur : vide, blanc ou absent ; jamais une ligne que l\'app déclare n\'être pas un fichier (ses réglages) ; une table sans la colonne n\'en a aucune', () => {
  const [files, app] = authorTargets(targets);
  assert.deepEqual(authorlessRows(files, pdfs), [1, 3, 4]);
  assert.deepEqual(authorlessRows(app, models), [10], 'la ligne de réglages (TypeModele = reglages) n\'est pas un fichier ; Devis a son auteur');
  assert.deepEqual(authorlessRows(files, { id: [1], FileId: ['a'] }), [], 'sans `GFS_Author` : l\'ajouter est l\'affaire du partage, pas de ce geste');
  assert.deepEqual(authorlessRows(files, pdfs, new Set([3, 4])), [3, 4], 'seulement les lignes demandées (les fichiers d\'un dossier)');
});

test('l\'annuaire n\'est jamais attribué : un annuaire principal reste ouvert à tous', () => {
  assert.ok(!authorTargets(targets).some(target => target.prefix.startsWith('annuaire')));
  assert.deepEqual(authorTargets(targets).map(target => target.prefix), ['gfs-fichiers:', 'publipostage:', 'gfs-scripts:'], 'les PDF, les apps, puis les scripts (auteur écrit par Grist)');
});

test('attribuer : l\'auteur écrit par Grist, et l\'auteur affiché des PDF quand il est vide ; une écriture par table, les lignes des réglages exclues', () => {
  const plan = planAuthorless({ targets, tables: { GFS_Files: pdfs, Publipostage_Modeles: models }, address: 'alice@x.fr' });
  assert.equal(plan.ok, true);
  assert.equal(plan.count, 4);
  assert.deepEqual(plan.tables, [{ table: 'GFS_Files', count: 3 }, { table: 'Publipostage_Modeles', count: 1 }]);
  assert.deepEqual(plan.actions, [
    ['BulkUpdateRecord', 'GFS_Files', [1, 3, 4], { GFS_Author: ['alice@x.fr', 'alice@x.fr', 'alice@x.fr'] }],
    ['BulkUpdateRecord', 'GFS_Files', [1, 3, 4], { Author: ['alice@x.fr', 'alice@x.fr', 'alice@x.fr'] }],
    ['BulkUpdateRecord', 'Publipostage_Modeles', [10], { GFS_Author: ['alice@x.fr'] }]]);
});

test('attribuer : sans adresse ou sans fichier sans auteur, rien ; les noms d\'avant l\'anglais (GFS_Auteur, Auteur) s\'écrivent tels que la table les porte', () => {
  assert.deepEqual(planAuthorless({ targets, tables: { GFS_Files: pdfs }, address: '' }), { ok: false, reason: 'address' });
  assert.deepEqual(planAuthorless({ targets, tables: { GFS_Files: { ...pdfs, GFS_Author: ['a', 'b', 'c', 'd'] } }, address: 'a@x.fr' }), { ok: false, reason: 'none' });
  const french = { id: [1], Identifiant: ['a'], Auteur: [''], GFS_Auteur: [''] };
  const target = { ...authorTargets(targets)[0], table: 'GFS_Fichiers' };
  const plan = planAuthorless({ targets: [target], tables: { GFS_Fichiers: french }, address: 'a@x.fr' });
  assert.deepEqual(plan.actions.map(action => Object.keys(action[3])[0]), ['GFS_Auteur', 'Auteur']);
});

// Le contrôleur : un faux Grist (les tables lues, les écritures gardées) et des questions qu'on réglemente.
function make({ owner = true, tables = { GFS_Files: pdfs, Publipostage_Modeles: models }, files = [], answers = [true], address = 'alice@x.fr', identify = null } = {}) {
  const written = []; const asked = []; const notices = []; const reads = []; let refreshed = 0;
  const control = new AuthorlessControl({ t, container: null, inertTargets: () => [], targets: () => targets, files: () => files, identity: () => address, rangement: identify ? { identify } : null,
    reader: { owner: async () => owner }, writeBlock: () => null, refresh: () => { refreshed += 1; }, notice: text => notices.push(text),
    port: { doc: { fetchTable: async name => { reads.push(name); if (!tables[name]) throw new Error('absente'); return tables[name]; }, applyUserActions: async actions => { written.push(actions); } } },
    ask: async options => { asked.push(options); return answers.shift(); } });
  return { control, written, asked, notices, reads, refreshed: () => refreshed };
}

test('le bouton des Options : la question dit combien et à quelle adresse, puis une seule écriture et la relecture des fichiers ; renoncer n\'écrit rien', async () => {
  const yes = make();
  const answer = await yes.control.run();
  assert.deepEqual([answer.ok, answer.note], [true, t('authorless.done', { n: 4, address: 'alice@x.fr' })]);
  assert.equal(yes.asked[0].title, 'Attribuer 4 fichiers à votre nom ?');
  assert.match(yes.asked[0].message, /alice@x\.fr/);
  assert.equal(yes.written.length, 1, 'une seule écriture');
  assert.equal(yes.refreshed(), 1);
  const no = make({ answers: [false] });
  assert.equal(await no.control.run(), null);
  assert.deepEqual(no.written, []);
});

test('le bouton des Options : tout a un auteur, la phrase le dit sans rien demander ; l\'adresse inconnue s\'apprend (sonde) avant de renoncer', async () => {
  const done = make({ tables: { GFS_Files: { ...pdfs, GFS_Author: ['a', 'b', 'c', 'd'] } } });
  const answer = await done.control.run();
  assert.deepEqual([answer.ok, answer.note], [true, t('authorless.none')]);
  assert.deepEqual(done.asked, []);
  const learned = make({ address: '', identify: async () => 'alice@x.fr' });
  assert.equal((await learned.control.run()).ok, true, 'l\'adresse est apprise par la sonde du rangement');
  const unknown = make({ address: '', identify: async () => '' });
  assert.deepEqual(await unknown.control.run(), { ok: false, message: t('authorless.noAddress') });
  assert.deepEqual(unknown.asked, []);
});

const file = (table, row, folder, extra = {}) => ({ table, row, folder, ...extra });

test('la proposition après un lien ou un partage : seulement les fichiers sans auteur du dossier (sous-dossiers compris), un « oui » les attribue et le dit', async () => {
  const files = [file('GFS_Files', 1, 'Groupe 1'), file('GFS_Files', 3, 'Groupe 1/Sous'), file('GFS_Files', 4, 'Autre'), file('GFS_Files', 2, 'Groupe 1'),
    file('Publipostage_Modeles', 10, 'Groupe 1', { space: { key: 'ventes' } }), file('Publipostage_Modeles', 10, 'Groupe 1', { linked: { space: 'ventes' } })];
  const run = make({ files });
  assert.deepEqual(await run.control.offer('Groupe 1', 'Groupe 1'), { ok: true, note: t('authorless.done', { n: 2, address: 'alice@x.fr' }) });
  assert.equal(run.asked[0].title, t('authorless.offer.title', { name: 'Groupe 1' }));
  assert.match(run.asked[0].message, /^2 fichiers de ce dossier n’ont pas d’auteur/, 'les lignes 1 et 3 : celle qui a un auteur, un autre dossier, un espace et une copie de lien ne comptent pas');
  assert.equal(run.asked[0].cancelLabel, t('authorless.later'));
  assert.deepEqual(run.reads, ['GFS_Files'], 'seule la table des fichiers du dossier est lue');
  assert.deepEqual(run.written[0].map(action => [action[1], action[2]]), [['GFS_Files', [1, 3]], ['GFS_Files', [1, 3]]]);
  assert.deepEqual(run.notices, [], 'la phrase est dite par celui qui appelle, après la fenêtre (posée avant, elle couvrirait ses boutons)');
  assert.equal(run.refreshed(), 1);
});

test('la proposition : rien pour un non-propriétaire, un dossier sans fichier sans auteur ou sans fichier ; « Plus tard » ne se redemande pas pour ce dossier', async () => {
  const files = [file('GFS_Files', 1, 'Groupe 1')];
  const other = make({ owner: false, files });
  assert.equal(await other.control.offer('Groupe 1', 'Groupe 1'), null);
  assert.deepEqual([other.asked, other.reads], [[], []]);
  const empty = make({ files: [] });
  assert.equal(await empty.control.offer('Groupe 1', 'Groupe 1'), null);
  const known = make({ files: [file('GFS_Files', 2, 'Groupe 1')] });
  assert.equal(await known.control.offer('Groupe 1', 'Groupe 1'), null, 'le fichier de ce dossier a son auteur');
  const later = make({ files, answers: [false, true] });
  assert.equal(await later.control.offer('Groupe 1', 'Groupe 1'), null);
  assert.equal(await later.control.offer('Groupe 1', 'Groupe 1'), null, 'dit « Plus tard » : la phrase ne revient pas');
  assert.equal(later.asked.length, 1);
  assert.deepEqual(later.written, []);
});
