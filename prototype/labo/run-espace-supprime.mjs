// « Supprimer l'espace » et les partages posés entre-temps (audit du 15/12, chantier « droits » du 17/12), dans un VRAI Grist (l'image officielle, `GRIST_MULTI=1 bash vrai-serveur.sh`),
// sans navigateur : chaque personne a sa session (lab-multi.mjs) et écrit la donnée brute par l'API REST ; le propriétaire passe par le VRAI `ManageControl` (js/sharing/manage-control.js),
// dont la table et le document sont l'API REST (fetchTable rend les colonnes comme le widget, applyUserActions écrit en un lot). La fenêtre « Gérer les partages » n'est pas dessinée :
// elle garde l'état que `load()` a rendu à son ouverture, et c'est cet état que « Supprimer l'espace » reçoit.
//   Le défaut : la suppression retire les lignes de `GFS_Shares` et de `GFS_Placement` d'après l'état de la fenêtre. Un partage posé entre-temps (un autre propriétaire, un autre onglet,
//   un administrateur de l'espace) n'y est pas : il reste, sans espace. `Valid` ne dépend pas de l'existence de la cible, et la clé d'un espace recréé sous le même nom est la même : les
//   restes valent pour le nouvel espace (`Sees`), et pour les fichiers que le placement d'avant garde encore dans la clé.
//   1. un autre propriétaire pose des partages (espace, dossier) et range un fichier dans l'espace pendant que la fenêtre est ouverte ; le premier supprime l'espace ; on lit les restes,
//      ce que Dan lit encore, puis qui voit l'espace recréé ;
//   2. même chose avec un éditeur nommé administrateur de l'espace (il n'écrit que des partages) ;
//   3. les restes d'avant la correction (des lignes qui visent la clé d'un espace qui n'existe plus) : ce que fait la création du même nom.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-espace-supprime.mjs
import { say, check } from './lab-common.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { login, newDocument, share, applyAs, rowsOf, columnar } from './lab-multi.mjs';
import { planSharing, targetsOf, SHARES_TABLE, SPACES_TABLE, PLACE_TABLE, shareRecord, spaceTarget } from '../js/sharing/sharing-model.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { ManageControl } from '../js/sharing/manage-control.js';

const { t } = createI18n('fr');
const FILES = 'Essai_Fichiers';
const mail = name => `${name}@example.com`;
const people = ['owner', 'co', 'bea', 'ana', 'dan'];
const P = Object.fromEntries(await Promise.all(people.map(async name => [name, await login(mail(name))])));
const docId = await newDocument(P.owner, `Espace supprimé ${new Date().toISOString()}`);
check('le document est créé par le propriétaire', typeof docId === 'string' && docId.length > 10, docId);
const into = (who, actions) => applyAs(P[who], docId, actions);
const ok = answer => answer.status === 200;
check('co est un second propriétaire, bea, ana et dan des éditeurs', ok(await share(P.owner, docId, { [mail('co')]: 'owners', [mail('bea')]: 'editors', [mail('ana')]: 'editors', [mail('dan')]: 'editors' })));

await into('owner', [['AddTable', FILES, [{ id: 'Name', type: 'Text' }]]]);
const existing = async () => {
  const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(P.owner, docId, name)));
  return { resources, rules, tables, columns };
};
const [, , target] = targetsOf([{ id: 'essai', fichiers: [{ table: FILES, colonnes: { id: 'id', nom: 'Name' } }] }]);
const plan = planSharing(await existing(), filesColumns(), [target]);
check('le plan de GFS active le partage pour la table des fichiers d\'essai (une liasse)', plan.ok && ok(await into('owner', plan.actions)), plan.reason);
await into('owner', [['BulkAddRecord', FILES, [null, null, null], { Name: ['Contrat', 'Devis', 'Facture'] }]]);
const [f1, f2, f3] = (await rowsOf(P.owner, docId, FILES)).map(row => row.id);
const key = id => `essai:${id}`;

// Le propriétaire passe par le vrai contrôleur : la table et l'écriture sont celles de l'API REST de Grist (une erreur de Grist lève, comme dans le widget).
let nextName = '';
const stubs = { plans: { close: { ok: true }, open: { ok: false, reason: 'none' }, shared: { ok: false }, 'remove-level': { ok: false }, sharing: { ok: false, reason: 'already' }, unsharing: { ok: true } } };
const control = new ManageControl({ t, fullAccess: () => true, writeBlock: () => null, container: null, inertTargets: () => [],
  reader: { owner: async () => true, raw: async () => ({ tables: [], columns: [] }) }, writer: { plansFrom: () => stubs.plans, plans: async () => stubs.plans },
  ask: async () => true, askName: async () => nextName, identity: () => mail('owner'),
  port: { doc: {
    fetchTable: async table => columnar(await rowsOf(P.owner, docId, table)),
    applyUserActions: async actions => { const answer = await into('owner', actions); if (!ok(answer)) throw new Error(answer.text); } } } });

const rows = (table, who = 'owner') => rowsOf(P[who], docId, table);
const aim = (rowsList, spaceKey) => (rowsList || []).filter(row => row.Target === spaceTarget(spaceKey) || String(row.Target).startsWith(`dossier:${spaceKey}/`));
const placed = async spaceKey => (await rows(PLACE_TABLE)).filter(row => row.Space === spaceKey);
const readNames = async who => { const list = await rowsOf(P[who], docId, FILES); return Array.isArray(list) ? list.map(row => row.Name).sort().join(' | ') : `refus`; };
const seesOf = async spaceKey => ((await rows(SPACES_TABLE)).find(row => row.Key === spaceKey) || {}).Sees;
// Grist rend une liste avec l'étiquette « L » en tête (faits : labo-groupes) : les adresses seules.
const people_ = list => (Array.isArray(list) ? list.filter(item => typeof item === 'string' && item !== 'L').sort().join(', ') : String(list));

// Crée l'espace `name` par le geste de la fenêtre (le propriétaire y entre) et rend sa clé.
async function createSpace(name) {
  nextName = name;
  const state = await control.load();
  const answer = await control.addSpace(state);
  check(`« Nouvel espace » ${name} s'écrit`, answer && answer.ok, answer);
  return (await rows(SPACES_TABLE)).find(row => row.Name === name).Key;
}
const addShare = (who, spaceTarget_, person, right) => into(who, [['AddRecord', SHARES_TABLE, null, shareRecord({ target: spaceTarget_, who: person, right })]]);
const placeFile = (id, spaceKey, folder = '') => into('owner', [['AddRecord', PLACE_TABLE, null, { Target: key(id), Space: spaceKey, Folder: folder }]]);

// L'état que la fenêtre garde, puis ce que « Supprimer l'espace » fait de lui ; rend ce que la suppression a rendu.
async function removeFromStale(snapshot, spaceKey) {
  const space = snapshot.spaces.find(item => item.key === spaceKey);
  return control.removeSpace(snapshot, space);
}

// ---------- 1. un autre propriétaire pose des partages et un rangement pendant que la fenêtre est ouverte ----------
say('--- 1. un autre propriétaire (co) agit pendant que la fenêtre du propriétaire est ouverte ---');
const achats = await createSpace('Achats');
check('la clé de l\'espace est « achats »', achats === 'achats', achats);
check('ana lit l\'espace (lecture, posée par le propriétaire avant l\'ouverture de la fenêtre)', ok(await addShare('owner', spaceTarget(achats), mail('ana'), 'lecture')));
check('« Contrat » est rangé dans l\'espace par le propriétaire', ok(await placeFile(f1, achats)));
check('ana lit « Contrat », dan ne lit rien', (await readNames('ana')) === 'Contrat' && (await readNames('dan')) === '', `${await readNames('ana')} / ${await readNames('dan')}`);
const window1 = await control.load();
check('la fenêtre voit l\'espace, le partage d\'ana et le rangement de « Contrat »', window1.spaces.some(item => item.key === achats) && window1.placeRows.some(row => row.Space === achats), window1.spaces.map(item => item.key));
// … pendant que la fenêtre est ouverte, co (propriétaire, dans un autre onglet) donne la lecture de l'espace à dan, l'écriture d'un dossier, et range « Devis » dans le dossier.
check('co donne la lecture de l\'espace à dan', ok(await addShare('co', spaceTarget(achats), mail('dan'), 'lecture')));
check('co donne l\'écriture du dossier « Contrats » de l\'espace à dan', ok(await addShare('co', `dossier:${achats}/Contrats`, mail('dan'), 'ecriture')));
check('co range « Devis » dans le dossier « Contrats » de l\'espace', ok(await placeFile(f2, achats, 'Contrats')));
check('dan lit « Devis » (la lecture de l\'espace) avant la suppression', (await readNames('dan')).includes('Devis'), await readNames('dan'));
const removed1 = await removeFromStale(window1, achats);
check('« Supprimer l\'espace » écrit sans erreur', removed1 && removed1.ok, removed1);
check('la ligne de l\'espace est partie', !(await rows(SPACES_TABLE)).some(row => row.Key === achats));
const left1 = aim(await rows(SHARES_TABLE), achats);
check('aucun partage ne vise plus l\'espace ou ses dossiers (ceux de co sont partis avec lui)', left1.length === 0, left1.map(row => [row.Target, row.Person, row.Right]));
const leftPlaced1 = await placed(achats);
check('aucun rangement ne vise plus l\'espace (« Devis », rangé par co, est sorti de l\'espace)', leftPlaced1.length === 0, leftPlaced1.map(row => [row.Target, row.Folder]));
check('dan ne lit plus rien : l\'espace n\'existe plus', (await readNames('dan')) === '', await readNames('dan'));
nextName = 'Achats';
const again1 = await control.addSpace(await control.load());
check('« Achats » se recrée sous la même clé', again1 && again1.ok && (await rows(SPACES_TABLE)).some(row => row.Key === achats));
check('dans l\'espace recréé, seul le propriétaire entre (dan n\'y est pas)', people_(await seesOf(achats)) === mail('owner'), people_(await seesOf(achats)));
check('dan ne lit toujours rien', (await readNames('dan')) === '', await readNames('dan'));

// ---------- 2. un éditeur, administrateur de l'espace, pose un partage pendant que la fenêtre est ouverte ----------
say('--- 2. un administrateur de l\'espace (bea, éditrice du document) agit pendant que la fenêtre est ouverte ---');
const rh = await createSpace('RH');
check('bea est nommée administratrice de l\'espace RH par le propriétaire', ok(await addShare('owner', spaceTarget(rh), mail('bea'), 'admin')));
const window2 = await control.load();
check('bea donne la lecture de l\'espace à dan (une ligne valide : elle l\'administre)', ok(await addShare('bea', spaceTarget(rh), mail('dan'), 'lecture')));
check('l\'espace RH voit dan (la ligne de bea compte)', people_(await seesOf(rh)).includes(mail('dan')), people_(await seesOf(rh)));
const removed2 = await removeFromStale(window2, rh);
check('« Supprimer l\'espace » écrit sans erreur', removed2 && removed2.ok, removed2);
const left2 = aim(await rows(SHARES_TABLE), rh);
check('aucun partage ne vise plus l\'espace RH (celui de bea est parti avec lui)', left2.length === 0, left2.map(row => [row.Target, row.Person, row.Right, row.Author]));
nextName = 'RH';
await control.addSpace(await control.load());
check('dans l\'espace RH recréé, dan n\'entre pas', !people_(await seesOf(rh)).includes(mail('dan')), people_(await seesOf(rh)));

// ---------- 3. les restes d'avant la correction : des lignes qui visent la clé d'un espace qui n'existe pas ----------
say('--- 3. des restes visant la clé d\'un espace qui n\'existe pas (suppressions d\'avant la correction) ---');
check('un partage de dan sur l\'espace « vieux » et sur son dossier existent sans espace', ok(await addShare('owner', spaceTarget('vieux'), mail('dan'), 'lecture')) && ok(await addShare('owner', 'dossier:vieux/Papiers', mail('ana'), 'ecriture')));
check('« Facture » est rangée dans « vieux », qui n\'existe pas', ok(await placeFile(f3, 'vieux', 'Papiers')));
const orphanReads = await readNames('dan');
say('ce que dan lit sans que l\'espace « vieux » existe :', orphanReads);
check('(constat) dan lit « Facture » par le partage d\'un espace qui n\'existe pas', orphanReads.includes('Facture'), orphanReads);
nextName = 'Vieux';
const born = await control.addSpace(await control.load());
check('« Vieux » se crée', born && born.ok);
check('la création a retiré les partages qui visaient déjà la clé « vieux »', aim(await rows(SHARES_TABLE), 'vieux').length === 1, aim(await rows(SHARES_TABLE), 'vieux').map(row => [row.Target, row.Person]));
check('… ne reste que celui du créateur (écriture sur l\'espace)', aim(await rows(SHARES_TABLE), 'vieux').every(row => row.Target === spaceTarget('vieux') && row.Person === mail('owner')));
check('la création a retiré les rangements qui visaient déjà la clé', (await placed('vieux')).length === 0, (await placed('vieux')).map(row => [row.Target, row.Folder]));
check('dans l\'espace neuf, seul le créateur entre', people_(await seesOf('vieux')) === mail('owner'), people_(await seesOf('vieux')));
check('dan et ana ne lisent rien', (await readNames('dan')) === '' && (await readNames('ana')) === '', `${await readNames('dan')} / ${await readNames('ana')}`);
