// « Accès d'une personne » (23/12 ; contrats 11.7, point 13.t) : un administrateur d'ESPACE lit et change aussi les lignes de partage des DOSSIERS de son espace
// (`dossier:<clé>/…`), pas seulement la ligne `espace:<clé>`. MESURE dans un VRAI Grist (`GRIST_MULTI=1 bash vrai-serveur.sh`, sept comptes : labo/lab-personnes.mjs).
//   1. AVANT : avec les formules d'avant (`AdminsBase`, `AdminsTarget` : la cible n'était comparée qu'à elle-même et à `*`), l'administrateur de « Direction » ne lit ni
//      n'écrit aucune ligne `dossier:direction/…` (le défaut, mesuré les 22/12, faits 348 et 351) ;
//   2. LA REPRISE : le vrai plan du partage, lu sur le vrai document (comme « Renforcer le partage… » le lit), ne trouve que cela (`hardening: ['admins']`), le propriétaire
//      l'écrit, et le plan ne trouve plus rien ;
//   3. APRÈS : il lit les lignes de dossier de « Direction » (et ses sous-dossiers), jamais celles d'« Achats », ni les dossiers de « Moi » ; il les remplace et les retire ;
//      il en pose une, valide ; il n'en pose pas sur « Achats » ; un éditeur sans rôle et les autres rôles ne changent pas ;
//   4. la vraie fenêtre (`ManageControl`) : l'onglet « Personnes » lui montre la ligne de dossier de cam, et ses gestes « Retirer » et « Remplacer par… » l'écrivent ;
//   5. on retire l'administration de esp : il ne lit plus rien du dossier, et ce qu'il y avait posé cesse de valoir (`Valid`).
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-acces-dossiers-espace.mjs
import { say, check, constat } from './lab-common.mjs';
import { rowsOf } from './lab-multi.mjs';
import { SHARES_TABLE, shareRecord, spaceTarget, planSharing, shareColumns, PERSONAL_PREFIX } from '../js/sharing/sharing-model.js';
import { adminKeysLines } from '../js/sharing/admins-step.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { buildDecor, controlFor, mail } from './lab-personnes.mjs';

const decor = await buildDecor('Accès aux dossiers d\'un espace');
const { P, docId, ok, into, add, target } = decor;
const shares = async () => rowsOf(P.owner, docId, SHARES_TABLE);
const lineOf = async (target, who) => (await shares()).find(row => row.Target === target && row.Person === mail(who));
const targetsRead = async who => { const rows = await rowsOf(P[who], docId, SHARES_TABLE); return Array.isArray(rows) ? rows.map(row => row.Target) : null; };
const folderLines = list => (list || []).filter(one => one.startsWith('dossier:'));

check('un dossier de « Achats » est partagé à cam (pour s\'assurer que esp ne le lit pas)', ok(await add('owner', SHARES_TABLE, shareRecord({ target: 'dossier:achats/Factures', who: mail('cam'), right: 'lecture' }))));
check('un sous-dossier de « Direction » est partagé à lea', ok(await add('owner', SHARES_TABLE, shareRecord({ target: 'dossier:direction/Budget/2027', who: mail('lea'), right: 'lecture' }))));
const budget = await lineOf('dossier:direction/Budget', 'cam');
const sub = await lineOf('dossier:direction/Budget/2027', 'lea');
const achats = await lineOf('dossier:achats/Factures', 'cam');
check('les trois lignes de dossier sont là, écrites par le propriétaire', budget && sub && achats && [budget, sub, achats].every(row => row.Valid === true && row.Author === mail('owner')));

say('--- 1. AVANT : les formules d\'avant ---');
// Les formules d'avant : celles d'aujourd'hui sans les lignes des cibles (`keys`), la comparaison d'origine à la place.
const oldOf = column => {
  const drop = [...adminKeysLines(PERSONAL_PREFIX), ...(column.id === 'AdminsTarget' ? ['cible = str($Target)'] : [])];
  return column.formula.split('\n').filter(line => !drop.includes(line)).join('\n')
    .replace('p.Target in keys', column.id === 'AdminsBase' ? 'p.Target in (cible, "*")' : 'p.Target in (str($Target), "*")');
};
const before = Object.fromEntries(shareColumns([target]).filter(column => ['AdminsBase', 'AdminsTarget'].includes(column.id)).map(column => [column.id, oldOf(column)]));
check('les deux formules d\'avant sont posées', ok(await into('owner', Object.entries(before).map(([id, formula]) => ['ModifyColumn', SHARES_TABLE, id, { formula }]))));
check('esp lit la ligne de l\'espace « Direction » mais aucune ligne de dossier', (await targetsRead('esp')).includes(spaceTarget('direction')) && folderLines(await targetsRead('esp')).length === 0,
  JSON.stringify(await targetsRead('esp')));
check('esp ne change pas la personne d\'une ligne de dossier de son espace (403)', !ok(await into('esp', [['UpdateRecord', SHARES_TABLE, budget.id, { Person: mail('ed') }]])));
check('esp ne retire pas une ligne de dossier de son espace (403)', !ok(await into('esp', [['RemoveRecord', SHARES_TABLE, budget.id]])));
const refused = await into('esp', [['AddRecord', SHARES_TABLE, null, shareRecord({ target: 'dossier:direction/Notes', who: mail('ed'), right: 'lecture' })]]);
check('esp ne pose pas une ligne de dossier dans son espace (la ligne ne vaudrait rien : refusée)', !ok(refused), `${refused.status}`);

say('--- 2. LA REPRISE : le plan du partage, lu sur le vrai document ---');
const read = async () => {
  const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(P.owner, docId, name)));
  return { resources, rules, tables, columns };
};
const catchUp = planSharing(await read(), filesColumns(), [target]);
check('le plan ne trouve que « admins » à reprendre', catchUp.ok === true && JSON.stringify(catchUp.hardening) === '["admins"]' && catchUp.onlyHardening === true,
  JSON.stringify([catchUp.ok, catchUp.hardening, catchUp.reason]));
check('il écrit deux formules, rien d\'autre', catchUp.actions.length === 2 && catchUp.actions.every(action => action[0] === 'ModifyColumn' && action[1] === SHARES_TABLE),
  JSON.stringify(catchUp.actions.map(action => action.slice(0, 3))));
check('le propriétaire l\'écrit', ok(await into('owner', catchUp.actions)));
const again = planSharing(await read(), filesColumns(), [target]);
check('un second passage ne trouve plus rien', again.ok === false && again.reason === 'already', JSON.stringify([again.ok, again.reason, again.hardening]));

say('--- 3. APRÈS : ce que chacun lit et écrit ---');
const espReads = await targetsRead('esp');
say(`esp lit : ${espReads.join(' · ')}`);
check('esp lit la ligne de « Direction », celle de « Budget » et celle de « Budget/2027 »', ['dossier:direction/Budget', 'dossier:direction/Budget/2027', spaceTarget('direction')].every(one => espReads.includes(one)));
check('… ni le dossier d\'« Achats », ni sa ligne d\'espace, ni celles de « Moi », ni la racine', !espReads.includes('dossier:achats/Factures') && !espReads.includes(spaceTarget('achats')) &&
  !espReads.some(one => one.startsWith(PERSONAL_PREFIX)) && !espReads.includes('*'), JSON.stringify(espReads));
const edReads = await rowsOf(P.ed, docId, SHARES_TABLE);
check('un éditeur sans rôle ne lit toujours que les lignes qui le concernent', edReads.every(row => String(row.Person).toLowerCase() === mail('ed')), JSON.stringify(edReads.map(row => row.Target)));
check('doc (administrateur du document) et owner lisent toujours tout', (await targetsRead('doc')).length === (await shares()).length && (await targetsRead('co')).length === (await shares()).length);
check('lea (lectrice) ne lit que ses lignes', (await targetsRead('lea')).every(one => one.length > 0) && (await rowsOf(P.lea, docId, SHARES_TABLE)).every(row => String(row.Person).toLowerCase() === mail('lea')));

check('esp remplace la personne de la ligne « Budget » (cam → ed)', ok(await into('esp', [['UpdateRecord', SHARES_TABLE, budget.id, { Person: mail('ed') }]])));
const changed = (await shares()).find(row => row.id === budget.id);
check('… l\'auteur reste le propriétaire, la ligne reste valide', changed.Person === mail('ed') && changed.Author === mail('owner') && changed.Valid === true, JSON.stringify([changed.Person, changed.Author, changed.Valid]));
await into('owner', [['UpdateRecord', SHARES_TABLE, budget.id, { Person: mail('cam') }]]);
check('esp pose une ligne sur un nouveau dossier de son espace', ok(await into('esp', [['AddRecord', SHARES_TABLE, null, shareRecord({ target: 'dossier:direction/Notes', who: mail('ed'), right: 'lecture' })]])));
const posed = await lineOf('dossier:direction/Notes', 'ed');
check('… elle est écrite par esp, valide', posed && posed.Author === mail('esp') && posed.Valid === true, JSON.stringify(posed && [posed.Author, posed.Valid]));
const toAchats = await into('esp', [['AddRecord', SHARES_TABLE, null, shareRecord({ target: 'dossier:achats/Notes', who: mail('ed'), right: 'lecture' })]]);
check('esp ne pose pas une ligne sur un dossier d\'« Achats » (refusée)', !ok(toAchats), `${toAchats.status}`);
const toMoi = await into('esp', [['AddRecord', SHARES_TABLE, null, shareRecord({ target: `${PERSONAL_PREFIX}${mail('cam')}/Perso`, who: mail('ed'), right: 'lecture' })]]);
check('… ni sur un dossier de « Moi » (refusée)', !ok(toMoi), `${toMoi.status}`);
check('esp ne change pas une ligne de dossier d\'« Achats » (403)', !ok(await into('esp', [['UpdateRecord', SHARES_TABLE, achats.id, { Person: mail('ed') }]])));
check('… ne la retire pas (403)', !ok(await into('esp', [['RemoveRecord', SHARES_TABLE, achats.id]])));
check('ed (éditeur sans rôle) ne change aucune ligne de dossier', !ok(await into('ed', [['UpdateRecord', SHARES_TABLE, budget.id, { Person: mail('lea') }]])) &&
  !ok(await into('ed', [['RemoveRecord', SHARES_TABLE, sub.id]])));
check('esp retire la ligne « Budget/2027 » (écrite par le propriétaire)', ok(await into('esp', [['RemoveRecord', SHARES_TABLE, sub.id]])));
const retarget = await into('esp', [['UpdateRecord', SHARES_TABLE, budget.id, { Target: '*' }]]);
constat('esp ne change pas la CIBLE d\'une ligne de son espace pour `*` (la ligne passerait au document entier)', !ok(retarget), 'il la change : la ligne devient celle du document entier');
if (ok(retarget)) await into('owner', [['UpdateRecord', SHARES_TABLE, budget.id, { Target: 'dossier:direction/Budget' }]]);
// Mesuré au passage : le même geste sur la ligne de l'ESPACE, que esp écrivait déjà avant cette correction. Un défaut plus ancien, qu'on dit sans le corriger ici.
const spaceLine = await lineOf(spaceTarget('direction'), 'lea');
const viaSpace = await into('esp', [['UpdateRecord', SHARES_TABLE, spaceLine.id, { Target: '*', Person: mail('esp'), Right: 'admin' }]]);
constat('(défaut plus ancien) esp ne se donne pas l\'administration du document en déplaçant une ligne de son espace sur `*`', !ok(viaSpace), 'il le fait : la ligne devient « esp, administrateur, tout le document »');
if (ok(viaSpace)) await into('owner', [['UpdateRecord', SHARES_TABLE, spaceLine.id, { Target: spaceTarget('direction'), Person: mail('lea'), Right: 'lecture' }]]);

say('--- 4. la vraie fenêtre : l\'onglet « Personnes » de esp ---');
const asked = [];
let pick = mail('lea');
const control = controlFor(decor, 'esp', false, { ask: async options => { asked.push(options); return true; }, pick: async () => pick });
const state = await control.load();
const view = await control.people.read(state, mail('cam'));
const direction = view.spaces.find(space => space.key === 'direction');
check('esp est reconnu administrateur de « Direction »', state.admin && state.admin.kind === 'spaces' && state.admin.keys.join() === 'direction', JSON.stringify(state.admin));
check('… il voit le dossier « Budget » de cam dans « Direction »', direction && direction.folders.map(line => line.target).join() === 'dossier:direction/Budget',
  JSON.stringify(direction && direction.folders.map(line => line.target)));
check('… et pas le dossier d\'« Achats »', !view.spaces.some(space => space.key === 'achats'), JSON.stringify(view.spaces.map(space => space.key)));
const replaced = await control.peopleActions.run(state, view, { kind: 'replace', line: direction.folders[0], label: 'Budget' });
check('le geste « Remplacer par… » écrit la ligne de dossier (cam → lea)', replaced && replaced.ok === true, JSON.stringify(replaced));
const moved = (await shares()).find(row => row.id === budget.id);
check('… la même ligne, à l\'adresse de lea, l\'auteur gardé', moved && moved.Person === mail('lea') && moved.Author === mail('owner') && moved.Valid === true, JSON.stringify(moved && [moved.Person, moved.Author, moved.Valid]));
const state2 = await control.load();
const view2 = await control.people.read(state2, mail('lea'));
const folder2 = view2.spaces.find(space => space.key === 'direction').folders.find(line => line.target === 'dossier:direction/Budget');
const removed = await control.peopleActions.run(state2, view2, { kind: 'remove', line: folder2, label: 'Budget' });
check('le geste « Retirer » retire la ligne de dossier', removed && removed.ok === true && !(await shares()).some(row => row.id === budget.id), JSON.stringify(removed));

say('--- 5. retirer l\'administration de esp ---');
check('(décor) la ligne « Budget » de cam est remise par le propriétaire', ok(await add('owner', SHARES_TABLE, shareRecord({ target: 'dossier:direction/Budget', who: mail('cam'), right: 'lecture' }))));
check('esp la lit encore (il administre « Direction »)', (await targetsRead('esp')).includes('dossier:direction/Budget'));
const espAdmin = await lineOf(spaceTarget('direction'), 'esp');
check('le propriétaire retire l\'administration de esp sur « Direction »', ok(await into('owner', [['RemoveRecord', SHARES_TABLE, espAdmin.id]])));
const afterRows = await rowsOf(P.esp, docId, SHARES_TABLE);
check('esp ne lit plus que ses propres lignes (celles qui le visent ou qu\'il a écrites) : plus la ligne « Budget » de cam, plus celles de « Direction » des autres',
  afterRows.every(row => String(row.Person).toLowerCase() === mail('esp') || String(row.Author).toLowerCase() === mail('esp')) && !afterRows.some(row => row.Target === 'dossier:direction/Budget'),
  JSON.stringify(afterRows.map(row => [row.Target, row.Person, row.Author])));
const lost = await lineOf('dossier:direction/Notes', 'ed');
check('la ligne qu\'il avait posée sur « Notes » ne vaut plus (`Valid`)', lost && lost.Valid === false, JSON.stringify(lost && lost.Valid));
