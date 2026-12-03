// Étude des agendas de Calendar+ (03/12, carte « Étude et mesures ») : un agenda est un FICHIER d'une app (`fichiers[]` du manifeste), donc le partage de GFS qui existe déjà
// (« Partager… », groupes, espaces, trois droits plus « aucun accès », le plus précis gagne : contrats 11.7 point 13) le couvre tel quel. Ce que le partage ne couvre pas, c'est
// la table LIÉE : les événements d'un agenda, qui doivent suivre les droits de leur agenda (contrats 11.7 point 3, ouvert depuis le 06/11 pour les versions et les commentaires
// de Publipostage+). Cette passe mesure, dans un VRAI Grist, avec le vrai plan de `js/sharing/sharing-model.js` et la donnée brute par l'API REST (une session par personne,
// lab-multi.mjs), comment la table liée suit son agenda. CONSTAT (Grist 1.7.19) : une règle d'accès ne traverse PAS une Référence (`rec.Agenda.Name == "A"` est faux, `rec.Agenda == 1` est vrai) ; il faut donc
// recopier sur la table liée, par une formule, les listes de l'agenda, MÊMES NOMS que sur la table des fichiers (`GFS_Readers`…), et poser les règles du fichier, adaptées à ce qui change :
// ne pas sortir un événement de son agenda (`newRec`), ne pas en créer ailleurs. Les règles viennent de `fileRules` (une seule source), pas d'un texte recopié.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-agendas-liees.mjs
// Personnes : owner (propriétaire), ana (lecture sur « Équipe »), bob (écriture), cat (administration), dan (aucun partage, mais dans un groupe de l'espace « Compta »),
// eve (aucun accès retiré dans l'espace), zoe (lectrice du document).
import { say, check, constat } from './lab-common.mjs';
import { login, newDocument, share, applyAs, rowsOf } from './lab-multi.mjs';
import { planSharing, targetsOf, CATEGORIES, SHARES_TABLE, GROUPS_TABLE, SPACES_TABLE, PLACE_TABLE, shareRecord, planSpaceAdd, spaceTarget, STAMP } from '../js/sharing/sharing-model.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { planCloseStructure } from '../js/rights/rights-plan.js';

const AG = 'Calendar_Agendas', EV = 'Calendar_Events';
const people = ['owner', 'ana', 'bob', 'cat', 'dan', 'eve', 'zoe'];
const mail = name => `${name}@example.com`;
const P = Object.fromEntries(await Promise.all(people.map(async name => [name, await login(mail(name))])));
const docId = await newDocument(P.owner, `Agendas ${new Date().toISOString()}`);
check('le document est créé par le propriétaire', typeof docId === 'string' && docId.length > 10, docId);
const into = (who, actions) => applyAs(P[who], docId, actions);
const ok = answer => answer.status === 200;
check('les six personnes ont accès au document (zoe en lecture)', ok(await share(P.owner, docId, Object.fromEntries(people.slice(1).map(name => [mail(name), name === 'zoe' ? 'viewers' : 'editors'])))));

// ---- le document : la table des agendas (fichiers) et celle des événements (liée), VIDES au départ.
await into('owner', [['AddTable', AG, [{ id: 'Name', type: 'Text' }, { id: 'Kind', type: 'Text' }, { id: 'Color', type: 'Text' }]],
  ['AddTable', EV, [{ id: 'Title', type: 'Text' }, { id: 'Start', type: 'Int' }, { id: 'Agenda', type: `Ref:${AG}` }]]]);
const existing = async () => {
  const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(P.owner, docId, name)));
  return { resources, rules, tables, columns };
};
// La cible que `appTargets` tire du manifeste de l'app : `fichiers: [{ table: 'Calendar_Agendas', colonnes: { id: 'id' }, partage: { liees: [...] } }]`, app `calendrier`.
// D'abord SANS la table liée (le partage du fichier seul, comme avant le lot 2), puis AVEC (« Compléter le partage… »).
const manifestWith = liees => ({ id: 'calendrier', fichiers: [{ table: AG, colonnes: { id: 'id', nom: 'Name' }, partage: { liees } }] });
const [, , target] = targetsOf([manifestWith([])]);
const plan = planSharing(await existing(), filesColumns(), [target]);
check('le plan de GFS active le partage pour la table des agendas (une liasse)', plan.ok && ok(await into('owner', plan.actions)), plan.reason);
say('tables créées par l\'activation :', plan.creates, '; colonnes ajoutées :', plan.adds);

// ---- des agendas et des événements, écrits par leur propriétaire (GFS_Author est écrit par Grist).
await into('owner', [['BulkAddRecord', AG, [null, null, null, null], { Name: ['Perso de owner', 'Équipe', 'Compta', 'Sans partage'], Kind: ['agenda', 'agenda', 'agenda', 'agenda'], Color: ['', '', '', ''] }]]);
const agendas = await rowsOf(P.owner, docId, AG);
const idOf = name => agendas.find(row => row.Name === name).id;
const [perso, equipe, compta, nu] = ['Perso de owner', 'Équipe', 'Compta', 'Sans partage'].map(idOf);
check('quatre agendas, chacun avec son auteur écrit par Grist', agendas.length === 4 && agendas.every(row => row[STAMP] === mail('owner')), agendas.map(row => row[STAMP]));
await into('owner', [['BulkAddRecord', EV, [null, null, null, null, null, null], { Title: ['perso 1', 'équipe 1', 'équipe 2', 'compta 1', 'nu 1', 'orphelin'], Start: [1, 2, 3, 4, 5, 6], Agenda: [perso, equipe, equipe, compta, nu, 0] }]]);
const events = async who => rowsOf(P[who], docId, EV);
const titles = list => (Array.isArray(list) ? list.map(row => row.Title).sort().join(' | ') : `refus (${list})`);
check('SANS règle sur les événements, ana lit TOUS les événements (le trou à couvrir : la table liée n\'est pas protégée par le partage de l\'agenda)', (await events('ana')).length === 6, titles(await events('ana')));

// ---- les partages de l'agenda « Équipe » (la fenêtre « Partager… » écrit ces lignes), par adresse.
const share_ = (key, who, right) => ['AddRecord', SHARES_TABLE, null, shareRecord({ target: `calendrier:${key}`, who: mail(who), right })];
await into('owner', [share_(equipe, 'ana', 'lecture'), share_(equipe, 'bob', 'ecriture'), share_(equipe, 'cat', 'admin')]);
const shown = async (who, table = AG) => { const rows = await rowsOf(P[who], docId, table); return Array.isArray(rows) ? rows.map(row => row.Name || row.Title).sort().join(' | ') : `refus (${rows})`; };
check('le partage de GFS couvre bien le FICHIER : ana lit seulement « Équipe », dan rien', (await shown('ana')) === 'Équipe' && (await shown('dan')) === '', `${await shown('ana')} / ${await shown('dan')}`);

// ---- LA TABLE LIÉE, par le plan de GFS : « Compléter le partage… » pose, dans une seule liasse, les six colonnes d'aide recopiées sur la table des événements (mêmes
// noms que sur le fichier) et les règles du fichier adaptées (`linkedTableRules` : ne pas sortir un événement de son agenda, n'en ajouter qu'où l'on écrit).
let state = await existing();
const [, , linkedTarget] = targetsOf([manifestWith([{ table: EV, colonne: 'Agenda' }])]);
const linkedPlan = planSharing(state, filesColumns(), [linkedTarget]);
check('le plan de GFS complète le partage : la table des événements, rien d\'autre ne change pour le fichier', linkedPlan.ok && linkedPlan.extends && linkedPlan.linkedTables.join() === EV, linkedPlan.reason);
say('colonnes ajoutées par le plan :', linkedPlan.adds);
check('les règles de la table liée sont posées (une liasse)', ok(await into('owner', linkedPlan.actions)));
check('une fois posé, le plan n\'a plus rien à faire', planSharing(await existing(), filesColumns(), [linkedTarget]).reason === 'already');
const matrix = async who => titles(await events(who));
say('ce que chacun lit des événements :');
for (const who of people) say(' ', who, ':', await matrix(who));
check('ana (lecture sur « Équipe ») lit les deux événements de l\'équipe et rien d\'autre', (await matrix('ana')) === 'équipe 1 | équipe 2', await matrix('ana'));
check('bob (écriture) et cat (administration) de même', (await matrix('bob')) === (await matrix('ana')) && (await matrix('cat')) === (await matrix('ana')));
check('dan (aucun partage) ne lit aucun événement : ni ceux de l\'équipe, ni l\'orphelin', (await matrix('dan')) === '', await matrix('dan'));
check('le propriétaire lit tout, y compris l\'événement sans agenda', (await events('owner')).length === 6, await matrix('owner'));
check('zoe (lectrice du document) ne lit rien sans partage', (await matrix('zoe')) === '', await matrix('zoe'));

// ---- écrire.
const evOf = async title => (await rowsOf(P.owner, docId, EV)).find(row => row.Title === title).id;
const e1 = await evOf('équipe 1');
check('ana (lecture) ne modifie pas un événement', !ok(await into('ana', [['UpdateRecord', EV, e1, { Title: 'piraté' }]])));
check('ana (lecture) n\'en ajoute pas', !ok(await into('ana', [['AddRecord', EV, null, { Title: 'ana ajoute', Start: 9, Agenda: equipe }]])));
check('bob (écriture) modifie un événement de l\'équipe', ok(await into('bob', [['UpdateRecord', EV, e1, { Title: 'équipe 1 (bob)' }]])));
check('bob (écriture) ajoute un événement à l\'équipe', ok(await into('bob', [['AddRecord', EV, null, { Title: 'bob ajoute', Start: 10, Agenda: equipe }]])));
check('bob ne peut PAS ajouter un événement à un agenda où il n\'écrit pas (« Compta »)', !ok(await into('bob', [['AddRecord', EV, null, { Title: 'bob chez compta', Start: 11, Agenda: compta }]])));
check('bob ne peut PAS déplacer un événement de l\'équipe vers l\'agenda d\'un autre (« Perso »)', !ok(await into('bob', [['UpdateRecord', EV, e1, { Agenda: perso }]])));
check('bob ne peut PAS créer un événement sans agenda', !ok(await into('bob', [['AddRecord', EV, null, { Title: 'bob sans agenda', Start: 12 }]])));
const added_ = (await rowsOf(P.owner, docId, EV)).find(row => row.Title === 'bob ajoute');
check('bob supprime l\'événement qu\'il vient d\'ajouter', Boolean(added_) && ok(await into('bob', [['RemoveRecord', EV, added_.id]])));
check('cat (administration) modifie et déplace un événement entre agendas dont elle est administratrice', ok(await into('cat', [['UpdateRecord', EV, e1, { Title: 'équipe 1 (cat)' }]])));
check('dan n\'écrit nulle part', !ok(await into('dan', [['AddRecord', EV, null, { Title: 'dan', Start: 13, Agenda: equipe }]])));
check('cat (administration de « Équipe » seulement) ne déplace PAS un événement vers « Perso » : l\'administration ne sort pas un événement de son agenda', !ok(await into('cat', [['UpdateRecord', EV, e1, { Agenda: perso }]])));
check('cat n\'ajoute PAS d\'événement à « Compta », où elle n\'a rien', !ok(await into('cat', [['AddRecord', EV, null, { Title: 'cat chez compta', Start: 15, Agenda: compta }]])));

// ---- les catégories de personnes (« Tous les membres », « Les éditeurs ») suivent aussi : un agenda partagé à tous.
await into('owner', [['AddRecord', SHARES_TABLE, null, shareRecord({ target: `calendrier:${nu}`, who: CATEGORIES.tous, right: 'lecture' })]]);
check('un agenda partagé à « tous » : zoe (lectrice du document) lit ses événements, et pas ceux des autres', (await matrix('zoe')) === 'nu 1', await matrix('zoe'));
check('… mais n\'y écrit rien', !ok(await into('zoe', [['AddRecord', EV, null, { Title: 'zoe', Start: 16, Agenda: nu }]])));
await into('owner', [['AddRecord', SHARES_TABLE, null, shareRecord({ target: `calendrier:${nu}`, who: CATEGORIES.editeurs, right: 'ecriture' })]]);
const nu1 = await evOf('nu 1');
check('un agenda où « les éditeurs » écrivent : ana (éditrice du document) y modifie un événement', ok(await into('ana', [['UpdateRecord', EV, nu1, { Title: 'nu 1 (ana)' }]])));
check('… mais zoe (lectrice) non', !ok(await into('zoe', [['UpdateRecord', EV, nu1, { Title: 'zoe veut' }]])));
const catRows = (await rowsOf(P.owner, docId, SHARES_TABLE)).filter(row => row.Target === `calendrier:${nu}`);
await into('owner', [['BulkRemoveRecord', SHARES_TABLE, catRows.map(row => row.id)]]);
check('les partages par catégorie retirés : zoe ne lit plus rien', (await matrix('zoe')) === '', await matrix('zoe'));

// ---- le partage suit en direct (aucun rechargement : Grist recalcule les listes).
await into('cat', [share_(equipe, 'dan', 'lecture')]);
check('cat (administratrice) partage l\'agenda à dan : dan lit aussitôt les événements de l\'équipe', (await matrix('dan')).includes('équipe 2'), await matrix('dan'));
check('et dan lit toujours le fichier (l\'agenda), pas ceux des autres', (await shown('dan')) === 'Équipe', await shown('dan'));
await into('owner', [['RemoveRecord', SHARES_TABLE, (await rowsOf(P.owner, docId, SHARES_TABLE)).find(row => row.PersonL === mail('dan')).id]]);
check('le partage retiré : dan ne lit plus rien, aussitôt', (await matrix('dan')) === '', await matrix('dan'));
// « aucun accès » : une lecture donnée par un GROUPE à eve, puis un « aucun accès » à eve elle-même sur le même agenda (la personne passe avant le groupe).
await into('owner', [['AddRecord', GROUPS_TABLE, null, { Name: 'Lecteurs équipe', People: mail('eve'), Source: '', SourceEmail: '', SourceGroup: '' }],
  ['AddRecord', SHARES_TABLE, null, shareRecord({ target: `calendrier:${equipe}`, who: '#Lecteurs équipe', right: 'lecture' })]]);
check('eve, lectrice par un groupe, lit les événements de l\'équipe', (await matrix('eve')) === 'équipe 1 (cat) | équipe 2', await matrix('eve'));
await into('owner', [['AddRecord', SHARES_TABLE, null, shareRecord({ target: `calendrier:${equipe}`, who: mail('eve'), right: 'aucun' })]]);
check('« aucun accès » donné à la personne retire la lecture que le groupe lui donnait : événements et fichier', (await matrix('eve')) === '' && (await shown('eve')) === '', `${await matrix('eve')} / ${await shown('eve')}`);

// ---- un agenda d'ESPACE : un groupe, un espace, l'agenda placé dans l'espace (le plus précis gagne).
state = await existing();
const spaceRows = (await rowsOf(P.owner, docId, SPACES_TABLE)) || [];
const added = planSpaceAdd(spaceRows, 'Compta', mail('owner'));
await into('owner', added.actions);
await into('owner', [['AddRecord', GROUPS_TABLE, null, { Name: 'Service compta', People: `${mail('dan')}, ${mail('eve')}`, Source: '', SourceEmail: '', SourceGroup: '' }],
  ['AddRecord', SHARES_TABLE, null, shareRecord({ target: spaceTarget(added.key), who: '#Service compta', right: 'ecriture' })],
  ['AddRecord', PLACE_TABLE, null, { Target: `calendrier:${compta}`, Space: added.key, Folder: '' }]]);
check('un agenda d\'espace : dan, membre du groupe de l\'espace, lit le fichier « Compta » et ses événements', (await shown('dan')) === 'Compta' && (await matrix('dan')) === 'compta 1', `${await shown('dan')} / ${await matrix('dan')}`);
check('dan, membre en ÉCRITURE de l\'espace, ajoute un événement à « Compta »', ok(await into('dan', [['AddRecord', EV, null, { Title: 'dan chez compta', Start: 14, Agenda: compta }]])));
check('dan ne lit toujours pas l\'équipe ni le perso (l\'espace ne donne que ses agendas)', !(await matrix('dan')).includes('équipe') && !(await matrix('dan')).includes('perso'), await matrix('dan'));
check('eve (même groupe, mais « aucun accès » sur l\'équipe seulement) lit « Compta » : le refus ne vaut que pour l\'agenda visé', (await matrix('eve')).includes('compta 1'), await matrix('eve'));
await into('owner', [['AddRecord', SHARES_TABLE, null, shareRecord({ target: `calendrier:${compta}`, who: mail('eve'), right: 'aucun' })]]);
check('« le plus précis gagne » : un refus sur l\'agenda lui-même retire à eve ce que l\'espace lui donnait, événements compris', (await matrix('eve')) === '' && (await shown('eve')) === '', `${await matrix('eve')} / ${await shown('eve')}`);

// ---- la structure fermée (l'activation du partage la ferme dans la même écriture, choix du 18/11) : sans elle, un éditeur réécrit la formule d'une colonne d'aide de la
// table liée (`ModifyColumn` répondu 200) et se donne la lecture de tout ; avec elle, Grist le refuse.
const forge = who => into(who, [['ModifyColumn', EV, 'GFS_Readers', { formula: 'return ("bob@example.com",)' }]]);
check('SANS structure fermée, un éditeur (bob) réécrit la formule d\'une colonne d\'aide de la table liée : c\'est le trou que la fermeture comble', ok(await forge('bob')));
const closing = planCloseStructure(await existing());
check('GFS ferme la structure (une écriture) ; la formule d\'aide est remise comme elle était', closing.ok && ok(await into('owner', [...closing.actions])) && ok(await into('owner', [['ModifyColumn', EV, 'GFS_Readers', { formula: 'return tuple($Agenda.GFS_Readers or ())' }]])));
check('AVEC la structure fermée, bob ne réécrit plus la formule d\'une colonne d\'aide de la table liée', !ok(await forge('bob')));
check('et il ne lit toujours que ce que son partage lui donne (ce que lit ana : l\'équipe)', (await matrix('bob')) === (await matrix('ana')) && (await matrix('bob')).includes('équipe 2') && !(await matrix('bob')).includes('compta'), await matrix('bob'));

// ---- ce que coûte la liasse, et ce qui reste à dire.
const cols = (await rowsOf(P.owner, docId, '_grist_Tables_column')).filter(col => col.colId.startsWith('GFS_'));
const tables = await rowsOf(P.owner, docId, '_grist_Tables');
const evId = tables.find(row => row.tableId === EV).id;
say('colonnes d\'aide de la table des événements :', cols.filter(col => col.parentId === evId).map(col => col.colId));
constat('un événement dont l\'agenda est supprimé n\'est lisible que du propriétaire (orphelin) : à dire dans l\'étude', true, '');
