// Les versions d'un fichier ne se lisent ni ne s'écrivent que de ceux qui écrivent le fichier (23/12, étude « Historique des modifications par app », choix du porteur :
// « Sécuriser d'abord, puis le magasin » ; contrats 11.19 point 9, faits vérifiés 373). Avant ce lot, les tables de versions de Publipostage+ (clé de texte, hors du
// partage) et de Board+ (hors du partage, exprès) n'avaient AUCUNE règle : tout le document lisait les versions de tous les fichiers (m6-versions-fuite.mjs, mesuré
// le 23/12). Cette passe mesure, dans un VRAI Grist 1.7.19, avec le vrai plan de partage de GFS (`planSharing`), les VRAIS manifestes (`manifestes/publipostage.json`,
// `manifestes/board.json`) et la donnée brute par l'API REST (une session par personne, lab-multi.mjs), ce que chacun lit et écrit des versions.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-versions-partage.mjs
// Une troisième passe (Publipostage+ « estampillée ») mesure l'auteur et l'heure écrits par Grist (contrats 11.19 point 10) : l'ajout d'une version dont l'auteur n'est pas
// celui qui écrit est refusé, ni l'auteur ni l'heure ne se changent ; puis une quatrième, la mise à niveau d'une table posée avant (auteur ordinaire, puis formule).
// Personnes : owner (propriétaire), ana (lecture sur A), bob (écriture sur A), cat (administration de A), dan (aucun partage), eve (écriture sur B), zoe (lectrice du document).
import { readFileSync } from 'node:fs';
import { say, check, constat } from './lab-common.mjs';
import { login, newDocument, share, applyAs, rowsOf } from './lab-multi.mjs';
import { planSharing, targetsOf, SHARES_TABLE, shareRecord } from '../js/sharing/sharing-model.js';
import { filesColumns } from '../js/files/gfs-files.js';

const text = id => ({ id, type: 'Text' });
const stamped = (id, type, formula) => ({ id, type, isFormula: false, formula, recalcWhen: 0, recalcDeps: null });
const APPS = [
  { id: 'publipostage', label: 'Publipostage+ (versions rangées par le jeton, clé de texte)', files: 'Publipostage_Modeles', name: 'Nom', versions: 'Publipostage_Versions',
    tables: [['Publipostage_Modeles', [text('Nom'), text('TypeModele'), text('Jeton'), text('ModifiePar')]],
      ['Publipostage_Versions', [text('Jeton'), { id: 'Date', type: 'Int' }, text('Author'), text('Name'), text('Kind'), text('Data')]]],
    file: (name, key) => ({ Nom: name, TypeModele: 'document', Jeton: key, ModifiePar: 'owner@example.com' }),
    version: (key, id, note) => ({ Jeton: key, Date: 1800000000, Author: 'owner@example.com', Name: '', Kind: '', Data: note }) },
  { id: 'publipostage', stamp: true, label: 'Publipostage+ avec l\'auteur et l\'heure écrits par Grist (estampille, contrats 11.19 point 10)', files: 'Publipostage_Modeles', name: 'Nom',
    versions: 'Publipostage_Versions',
    tables: [['Publipostage_Modeles', [text('Nom'), text('TypeModele'), text('Jeton'), text('ModifiePar')]],
      ['Publipostage_Versions', [text('Jeton'), text('Name'), text('Kind'), text('Data'), stamped('Author', 'Text', 'user.Email'), stamped('Date', 'DateTime:UTC', 'NOW()')]]],
    file: (name, key) => ({ Nom: name, TypeModele: 'document', Jeton: key, ModifiePar: 'owner@example.com' }),
    version: (key, id, note) => ({ Jeton: key, Name: '', Kind: '', Data: note }) },
  { id: 'board', label: 'Board+ (versions rangées par une Référence vers le tableau)', files: 'Board_Boards', name: 'Name', versions: 'Board_Versions',
    tables: [['Board_Boards', [text('Name'), text('Key'), text('BoardType'), text('Folder'), text('ModifiedBy')]],
      ['Board_Elements', [{ id: 'Board', type: 'Ref:Board_Boards' }, text('BoardKey'), text('Data')]],
      ['Board_Versions', [{ id: 'Board', type: 'Ref:Board_Boards' }, text('BoardKey'), text('Name'), text('Author'), { id: 'Count', type: 'Int' }, text('Data')]]],
    file: (name, key) => ({ Name: name, Key: key, BoardType: 'tableau', Folder: '', ModifiedBy: 'owner@example.com' }),
    version: (key, id, note) => ({ Board: id, BoardKey: key, Name: '', Author: 'owner@example.com', Count: 1, Data: note }) },
];

const people = ['owner', 'ana', 'bob', 'cat', 'dan', 'eve', 'zoe'];
const mail = name => `${name}@example.com`;
const P = Object.fromEntries(await Promise.all(people.map(async name => [name, await login(mail(name))])));
const ok = answer => answer.status === 200;

for (const app of APPS) {
  say(`\n===== ${app.label} =====`);
  const manifest = JSON.parse(readFileSync(new URL(`../manifestes/${app.id}.json`, import.meta.url), 'utf8'));
  const docId = await newDocument(P.owner, `Versions ${app.id} ${new Date().toISOString()}`);
  const into = (who, actions) => applyAs(P[who], docId, actions);
  check('les six personnes ont accès au document (zoe en lecture)', ok(await share(P.owner, docId, Object.fromEntries(people.slice(1).map(name => [mail(name), name === 'zoe' ? 'viewers' : 'editors'])))));
  const existing = async () => {
    const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(P.owner, docId, name)));
    return { resources, rules, tables, columns };
  };
  if (app.stamp) manifest.fichiers[0].partage.liees[0].estampille = { auteur: 'Author', date: 'Date' };
  const target = targetsOf([manifest]).at(-1);
  const linkOf = target.linked.find(link => link.table === app.versions);
  check('le manifeste déclare les versions en « écriture seulement »', Boolean(linkOf) && linkOf.acces === 'ecriture', linkOf);

  // Le document, d'abord SANS la table des versions (l'app la crée à son premier besoin, avec l'accord de la personne) : le partage du fichier seul.
  const noVersions = app.tables.filter(([name]) => name !== app.versions);
  await into('owner', noVersions.map(([name, cols]) => ['AddTable', name, cols]));
  const first = planSharing(await existing(), filesColumns(), [target]);
  check('le plan active le partage (une liasse), sans table des versions', first.ok && ok(await into('owner', first.actions)) && !(first.linkedTables || []).includes(app.versions), first.reason);

  await into('owner', [['BulkAddRecord', app.files, [null, null], Object.fromEntries(Object.keys(app.file('x', 'y')).map(col => [col, [app.file('Fichier A', 'KA')[col], app.file('Fichier B', 'KB')[col]]]))]]);
  const files = await rowsOf(P.owner, docId, app.files);
  const idA = files.find(row => row[app.name] === 'Fichier A').id, idB = files.find(row => row[app.name] === 'Fichier B').id;
  const grant = (key, who, right) => ['AddRecord', SHARES_TABLE, null, shareRecord({ target: `${app.id}:${key}`, who: mail(who), right })];
  await into('owner', [grant(idA, 'ana', 'lecture'), grant(idA, 'bob', 'ecriture'), grant(idA, 'cat', 'admin'), grant(idB, 'eve', 'ecriture')]);

  // La table des versions arrive APRÈS le partage (« Compléter le partage… »), avec des versions déjà là : celles de A, de B, une sans fichier, une sans clé.
  await into('owner', [['AddTable', app.versions, app.tables.find(([name]) => name === app.versions)[1]]]);
  const seeded = [['KA', idA, 'A v1'], ['KA', idA, 'A v2'], ['KB', idB, 'B v1 SECRET'], ['KB', idB, 'B v2 SECRET'], ['KZ', 0, 'orpheline'], ['', 0, 'sans clé']];
  const rows = seeded.map(([key, id, note]) => app.version(key, id, note));
  const cols = Object.keys(rows[0]);
  await into('owner', [['BulkAddRecord', app.versions, rows.map(() => null), Object.fromEntries(cols.map(col => [col, rows.map(row => row[col])]))]]);
  const readable = async who => { const found = await rowsOf(P[who], docId, app.versions); return Array.isArray(found) ? found.map(row => row.Data).sort() : null; };
  check('AVANT « Compléter le partage… », une éditrice du document lit toutes les versions, celles du fichier B comprises (le trou que ce lot ferme)',
    (await readable('ana')).length === 6, await readable('ana'));
  const second = planSharing(await existing(), filesColumns(), [target]);
  check('le plan complète le partage : la table des versions, rien d\'autre ne change pour le fichier',
    second.ok && second.extends === true && (second.linkedTables || []).join() === app.versions, second.reason);
  check('« Compléter le partage… » s\'écrit en une liasse', ok(await into('owner', second.actions)));
  check('une fois posé, le plan n\'a plus rien à faire', planSharing(await existing(), filesColumns(), [target]).reason === 'already');

  // ---- lire
  const seen = async who => (await readable(who)) || ['(refus)'];
  say('ce que chacun lit des versions :');
  for (const who of people) say(' ', who, ':', (await seen(who)).join(' | ') || '(rien)');
  check('le propriétaire lit tout, y compris la version orpheline et celle sans clé', (await readable('owner')).length === 6, await readable('owner'));
  check('ana (lecture sur A) ne lit AUCUNE version : le passé d\'un fichier n\'est pas à ceux qui ne font que le lire', (await seen('ana')).length === 0, await seen('ana'));
  check('bob (écriture sur A) lit les versions de A, et seulement elles', (await seen('bob')).join() === 'A v1,A v2', await seen('bob'));
  check('cat (administration de A) de même', (await seen('cat')).join() === 'A v1,A v2', await seen('cat'));
  check('eve (écriture sur B) lit celles de B, jamais celles de A', (await seen('eve')).join() === 'B v1 SECRET,B v2 SECRET', await seen('eve'));
  check('dan (aucun partage) et zoe (lectrice du document) ne lisent rien', (await seen('dan')).length === 0 && (await seen('zoe')).length === 0, [await seen('dan'), await seen('zoe')]);
  check('la version sans fichier et celle sans clé ne sont lues que du propriétaire (une clé vide ne rattache rien)',
    !(await seen('bob')).concat(await seen('eve')).some(note => note === 'orpheline' || note === 'sans clé'));

  // ---- écrire
  const fileTouch = who => ['UpdateRecord', app.files, idA, { [app.id === 'board' ? 'ModifiedBy' : 'ModifiePar']: mail(who) }];
  const addTo = (who, key, id, note = `ajoutée par ${who}`) => into(who, [['AddRecord', app.versions, null, app.version(key, id, note)]]);
  check('bob (écriture sur A) ajoute une version à A', ok(await addTo('bob', 'KA', idA)));
  check('bob enregistre le fichier ET sa version dans la MÊME liasse (comme Publipostage+ : le modèle et l\'état remplacé)',
    ok(await into('bob', [fileTouch('bob'), ['AddRecord', app.versions, null, app.version('KA', idA, 'dans la même liasse')]])));
  check('cat (administration) ajoute une version à A', ok(await addTo('cat', 'KA', idA)));
  check('bob n\'ajoute PAS de version à B, où il n\'a rien', !ok(await addTo('bob', 'KB', idB)));
  check('ana (lecture sur A) n\'ajoute PAS de version à A', !ok(await addTo('ana', 'KA', idA)));
  check('dan n\'ajoute rien nulle part', !ok(await addTo('dan', 'KA', idA)) && !ok(await addTo('dan', 'KB', idB)));
  check('zoe (lectrice du document) n\'ajoute rien', !ok(await addTo('zoe', 'KA', idA)));
  if (app.stamp) {
    const rowOf = async note => (await rowsOf(P.owner, docId, app.versions)).find(row => row.Data === note);
    check('l\'auteur est écrit par Grist : bob n\'a rien donné, sa version porte son adresse et une heure', (await rowOf('ajoutée par bob')).Author === mail('bob') &&
      Number((await rowOf('ajoutée par bob')).Date) > 1700000000, await rowOf('ajoutée par bob'));
    check('bob ne peut PAS ajouter une version au nom de cat (auteur donné)', !ok(await into('bob', [['AddRecord', app.versions, null, { ...app.version('KA', idA, 'forgée'), Author: mail('cat') }]])));
    check('bob donnant sa propre adresse : accepté', ok(await into('bob', [['AddRecord', app.versions, null, { ...app.version('KA', idA, 'son adresse'), Author: mail('bob') }]])));
    const dated = await into('bob', [['AddRecord', app.versions, null, { ...app.version('KA', idA, 'heure donnée'), Date: 1 }]]);
    constat('bob donne l\'heure de sa propre version (Grist garde la valeur qu\'on lui donne ; seule l\'adresse est gardée par une règle)', !ok(dated), `${dated.status}`);
    const target_ = await rowOf('A v2');
    check('bob ne change PAS l\'auteur d\'une version', !ok(await into('bob', [['UpdateRecord', app.versions, target_.id, { Author: mail('bob') }]])));
    check('bob ne change PAS l\'heure d\'une version', !ok(await into('bob', [['UpdateRecord', app.versions, target_.id, { Date: 1 }]])));
    check('le propriétaire peut corriger un auteur', ok(await into('owner', [['UpdateRecord', app.versions, target_.id, { Author: mail('cat') }]])));
  }
  check('personne n\'ajoute une version sans clé ni fichier (bob)', !ok(await addTo('bob', '', 0)));
  const mine = (await rowsOf(P.owner, docId, app.versions)).find(row => row.Data === 'ajoutée par bob');
  const secret = (await rowsOf(P.owner, docId, app.versions)).find(row => row.Data === 'B v1 SECRET');
  check('bob renomme (modifie) une version de A', ok(await into('bob', [['UpdateRecord', app.versions, mine.id, { Name: 'avant la relecture' }]])));
  check('bob ne modifie PAS une version de B', !ok(await into('bob', [['UpdateRecord', app.versions, secret.id, { Data: 'effacée' }]])));
  check('bob ne DÉPLACE PAS une de ses versions vers le fichier B', !ok(await into('bob', [['UpdateRecord', app.versions, mine.id, app.id === 'board' ? { Board: idB, BoardKey: 'KB' } : { Jeton: 'KB' }]])));
  check('bob n\'efface PAS une version de B', !ok(await into('bob', [['RemoveRecord', app.versions, secret.id]])));
  check('bob élague une version de A (le plafond de l\'app efface les plus anciennes)', ok(await into('bob', [['RemoveRecord', app.versions, mine.id]])));
  check('ana n\'efface pas une version de A', !ok(await into('ana', [['RemoveRecord', app.versions, (await rowsOf(P.owner, docId, app.versions)).find(row => row.Data === 'A v1').id]])));

  // ---- un nouveau modèle ou tableau : son auteur est son administrateur, ses versions suivent aussitôt
  const made = await into('bob', [['AddRecord', app.files, null, app.file('Fichier de bob', 'KN')]]);
  const idN = (await rowsOf(P.owner, docId, app.files)).find(row => row[app.name] === 'Fichier de bob').id;
  check('bob crée un fichier (il en est l\'auteur)', ok(made));
  check('… puis lui ajoute sa première version (deux liasses)', ok(await addTo('bob', 'KN', idN, 'N v1')));
  const sameBatch = await into('bob', [['AddRecord', app.files, null, app.file('Autre fichier de bob', 'KM')], ['AddRecord', app.versions, null, app.version('KM', 0, 'M v1')]]);
  constat('bob crée un fichier et sa première version dans la MÊME liasse (la version naît avant que Grist ne connaisse le fichier : la règle voit-elle son jeton ?)', ok(sameBatch), `${sameBatch.status} ${sameBatch.text}`);

  // ---- le partage suit en direct
  await into('owner', [grant(idA, 'ana', 'ecriture')]);
  check('ana passe en écriture sur A : elle lit aussitôt ses versions (sans rechargement)', (await seen('ana')).includes('A v1'), await seen('ana'));
  const grants = (await rowsOf(P.owner, docId, SHARES_TABLE)).filter(row => row.Target === `${app.id}:${idA}` && row.PersonL === mail('ana'));
  await into('owner', [['BulkRemoveRecord', SHARES_TABLE, grants.map(row => row.id)]]);
  check('le partage d\'ana retiré : elle ne lit plus rien', (await seen('ana')).length === 0, await seen('ana'));
  const bobOnA = (await rowsOf(P.owner, docId, SHARES_TABLE)).find(row => row.Target === `${app.id}:${idA}` && row.PersonL === mail('bob'));
  await into('owner', [['UpdateRecord', SHARES_TABLE, bobOnA.id, { Right: 'aucun' }]]);
  check('« aucun accès » donné à bob sur A : il ne lit plus les versions de A ni n\'en ajoute', (await seen('bob')).every(note => !note.startsWith('A ')) && !ok(await addTo('bob', 'KA', idA)), await seen('bob'));
}

// ---- Mise à niveau : la table des versions est posée avant l'estampille (l'app y écrit son auteur, « Nom <adresse> »), puis l'app rend l'auteur à Grist.
{
  say('\n===== Mise à niveau : une table des versions d\'avant, dont l\'auteur devient la formule de Grist =====');
  const app = APPS[0];
  const manifest = JSON.parse(readFileSync(new URL('../manifestes/publipostage.json', import.meta.url), 'utf8'));
  manifest.fichiers[0].partage.liees[0].estampille = { auteur: 'Author', date: 'Date' };
  const docId = await newDocument(P.owner, `Versions mise à niveau ${new Date().toISOString()}`);
  const into = (who, actions) => applyAs(P[who], docId, actions);
  await share(P.owner, docId, Object.fromEntries(people.slice(1).map(name => [mail(name), name === 'zoe' ? 'viewers' : 'editors'])));
  const existing = async () => {
    const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(P.owner, docId, name)));
    return { resources, rules, tables, columns };
  };
  const target = targetsOf([manifest]).at(-1);
  await into('owner', app.tables.map(([name, cols]) => ['AddTable', name, cols]));
  const first = planSharing(await existing(), filesColumns(), [target]);
  check('le plan active le partage avec la table des versions d\'avant', first.ok && ok(await into('owner', first.actions)), first.reason);
  await into('owner', [['BulkAddRecord', app.files, [null], Object.fromEntries(Object.keys(app.file('x', 'y')).map(col => [col, [app.file('Fichier A', 'KA')[col]]]))]]);
  const idA = (await rowsOf(P.owner, docId, app.files))[0].id;
  await into('owner', [['AddRecord', SHARES_TABLE, null, shareRecord({ target: `publipostage:${idA}`, who: mail('bob'), right: 'ecriture' })]]);
  const whole = async () => (await rowsOf(P.owner, docId, '_grist_ACLRules')).filter(row => String(row.memo || '').startsWith('GFS : Partages') &&
    (row.resource === undefined || true));
  const rulesOnVersions = async () => {
    const state = await existing();
    const ids = new Set(state.resources.filter(res => res.tableId === app.versions).map(res => res.id));
    return state.rules.filter(rule => ids.has(rule.resource));
  };
  check('la table d\'avant n\'a pas de garde de l\'auteur : six règles', (await rulesOnVersions()).length === 6, (await rulesOnVersions()).length);
  check('bob ajoute une version avec l\'auteur que l\'app écrit (« Nom <adresse> ») : accepté', ok(await into('bob', [['AddRecord', app.versions, null,
    { ...app.version('KA', idA, 'avant'), Author: 'Bob <bob@example.com>' }]])));
  check('l\'app rend la colonne d\'auteur à Grist (formule déclenchée `user.Email`)', ok(await into('owner', [['ModifyColumn', app.versions, 'Author',
    { isFormula: false, formula: 'user.Email', recalcWhen: 0, recalcDeps: null }]])));
  const second = planSharing(await existing(), filesColumns(), [target]);
  check('le plan voit la colonne estampillée : la table n\'est plus à jour', second.ok && second.extends === true, second.reason);
  check('« Compléter le partage… » repose les règles de la table en une liasse', ok(await into('owner', second.actions)));
  const after = await rulesOnVersions();
  check('un seul jeu de règles : sept sur la table, une sur l\'auteur et l\'heure', after.length === 8, after.length);
  check('une fois posé, le plan n\'a plus rien à faire', planSharing(await existing(), filesColumns(), [target]).reason === 'already');
  check('bob n\'écrit plus l\'auteur de sa main : « Nom <adresse> » est refusé', !ok(await into('bob', [['AddRecord', app.versions, null,
    { ...app.version('KA', idA, 'après'), Author: 'Bob <bob@example.com>' }]])));
  const bare = note => { const { Author, Date, ...rest } = app.version('KA', idA, note); return rest; };
  check('bob n\'a rien à donner : Grist écrit son adresse', ok(await into('bob', [['AddRecord', app.versions, null, bare('sans auteur')]])) &&
    (await rowsOf(P.owner, docId, app.versions)).find(row => row.Data === 'sans auteur').Author === mail('bob'));
  const old = (await rowsOf(P.owner, docId, app.versions)).find(row => row.Data === 'avant');
  check('la version d\'avant garde son auteur, et bob ne la change pas', old.Author === 'Bob <bob@example.com>' && !ok(await into('bob', [['UpdateRecord', app.versions, old.id, { Author: 'x' }]])), old.Author);
}
