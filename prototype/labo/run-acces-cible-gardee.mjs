// La cible d'une ligne de partage que des propriétaires ont écrite ne change que par un propriétaire (23/12 ; contrats 11.7 point 13.t, fait 354). MESURE dans un VRAI Grist
// (`GRIST_MULTI=1 bash vrai-serveur.sh`, sept comptes : labo/lab-personnes.mjs). Avant la règle, un administrateur d'espace déplaçait une ligne sur `*` et se donnait
// l'administration du document ; la ligne restait valable parce que son auteur est un propriétaire.
//   1. AVANT : sans la règle (retirée du document comme dans un partage d'avant le 23/12), le déplacement réussit ;
//   2. LA REPRISE : le vrai plan du partage, lu sur le vrai document, ne trouve que la règle de la cible (`hardening: ['target']`), le propriétaire l'écrit ;
//   3. APRÈS : le déplacement est refusé (403) sur une ligne de l'espace et sur une ligne de dossier ; le geste normal (changer la personne) passe toujours ;
//      la ligne qu'un administrateur a écrite lui-même se déplace (elle ne vaut plus hors de son périmètre) ; un propriétaire déplace toujours ;
//   4. ce que GFS fait lui-même : une personne (éditrice) fait passer la ligne de partage de son dossier de « Moi » de son chemin à son numéro de ligne
//      (`folder-identity.js`), et l'administrateur du document ne se donne rien non plus.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-acces-cible-gardee.mjs
import { say, check } from './lab-common.mjs';
import { rowsOf } from './lab-multi.mjs';
import { SHARES_TABLE, shareRecord, spaceTarget, planSharing } from '../js/sharing/sharing-model.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { buildDecor, controlFor, mail } from './lab-personnes.mjs';

const decor = await buildDecor('Cible d\'une ligne de partage gardée');
const { P, docId, ok, into, add, target } = decor;
const shares = async () => rowsOf(P.owner, docId, SHARES_TABLE);
const lineOf = async (to, who) => (await shares()).find(row => row.Target === to && row.Person === mail(who));
const budget = await lineOf('dossier:direction/Budget', 'cam');
const onSpace = await lineOf(spaceTarget('direction'), 'lea');
check('les deux lignes sont écrites par le propriétaire, valides', budget && onSpace && [budget, onSpace].every(row => row.Author === mail('owner') && row.Valid === true));
const read = async () => {
  const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(P.owner, docId, name)));
  return { resources, rules, tables, columns };
};
const escalate = line => into('esp', [['UpdateRecord', SHARES_TABLE, line.id, { Target: '*', Person: mail('esp'), Right: 'admin' }]]);
const scopeOf = async () => (await controlFor(decor, 'esp', false).load()).admin;
const restore = async (line, values) => into('owner', [['UpdateRecord', SHARES_TABLE, line.id, values]]);

say('--- 1. AVANT : le document sans la règle de la cible ---');
const before = await read();
const resource = before.resources.find(row => row.tableId === 'GFS_Shares' && row.colIds === 'Target');
check('la règle de la cible est posée avec le partage (un partage neuf l\'a d\'emblée)', Boolean(resource) && before.rules.some(row => row.resource === resource.id && row.permissionsText === '-U'),
  JSON.stringify(resource));
check('(décor d\'avant le 23/12) le propriétaire la retire', ok(await into('owner', [['BulkRemoveRecord', '_grist_ACLRules', before.rules.filter(row => row.resource === resource.id).map(row => row.id)],
  ['RemoveRecord', '_grist_ACLResources', resource.id]])));
const old = await escalate(onSpace);
check('esp déplace la ligne de l\'espace sur `*`, administrateur, à son adresse : réussi (le défaut)', ok(old), `${old.status}`);
check('… et il est administrateur du document', (await scopeOf()) && (await scopeOf()).kind === 'document', JSON.stringify(await scopeOf()));
check('(décor rétabli par le propriétaire)', ok(await restore(onSpace, { Target: spaceTarget('direction'), Person: mail('lea'), Right: 'lecture' })));
check('… il n\'est plus que l\'administrateur de « Direction »', (await scopeOf()).kind === 'spaces');

say('--- 2. LA REPRISE ---');
const plan = planSharing(await read(), filesColumns(), [target]);
check('le plan ne trouve que « target » à reprendre', plan.ok === true && JSON.stringify(plan.hardening) === '["target"]' && plan.onlyHardening === true, JSON.stringify([plan.ok, plan.hardening, plan.reason]));
check('il écrit la ressource et la règle, rien d\'autre', plan.actions.length === 2 && plan.actions.every(action => action[0] === 'AddRecord'), JSON.stringify(plan.actions.map(action => action.slice(0, 2))));
check('le propriétaire l\'écrit', ok(await into('owner', plan.actions)));
const again = planSharing(await read(), filesColumns(), [target]);
check('un second passage ne trouve plus rien', again.ok === false && again.reason === 'already', JSON.stringify([again.ok, again.reason, again.hardening]));

say('--- 3. APRÈS ---');
const blocked = await escalate(onSpace);
check('esp ne déplace plus une ligne de l\'espace sur `*` (403)', !ok(blocked), `${blocked.status}`);
check('… ni une ligne de dossier de son espace', !ok(await escalate(budget)));
check('… ni la cible seule, sur un autre espace', !ok(await into('esp', [['UpdateRecord', SHARES_TABLE, budget.id, { Target: spaceTarget('achats') }]])));
check('… il reste l\'administrateur de « Direction » et rien d\'autre', (await scopeOf()).kind === 'spaces' && (await scopeOf()).keys.join() === 'direction', JSON.stringify(await scopeOf()));
check('le geste normal passe toujours : esp change la personne d\'une ligne de son espace', ok(await into('esp', [['UpdateRecord', SHARES_TABLE, onSpace.id, { Person: mail('ed') }]])));
await restore(onSpace, { Person: mail('lea') });
check('… et le droit d\'une ligne de dossier', ok(await into('esp', [['UpdateRecord', SHARES_TABLE, budget.id, { Right: 'ecriture' }]])));
await restore(budget, { Right: 'lecture' });
check('doc (administrateur du document) ne déplace pas non plus la ligne d\'un propriétaire', !ok(await into('doc', [['UpdateRecord', SHARES_TABLE, budget.id, { Target: '*' }]])));
check('le propriétaire déplace toujours une ligne (le geste de GFS d\'un propriétaire)', ok(await into('owner', [['UpdateRecord', SHARES_TABLE, budget.id, { Target: 'dossier:direction/Budget2' }]])) &&
  ok(await restore(budget, { Target: 'dossier:direction/Budget' })));
check('esp pose une ligne sur un dossier de son espace (le geste de la pose passe toujours)', ok(await into('esp', [['AddRecord', SHARES_TABLE, null,
  shareRecord({ target: 'dossier:direction/Notes', who: mail('ed'), right: 'lecture' })]])));
const posed = await lineOf('dossier:direction/Notes', 'ed');
check('esp déplace la ligne qu\'il a posée lui-même (auteur : lui)', ok(await into('esp', [['UpdateRecord', SHARES_TABLE, posed.id, { Target: 'dossier:direction/Notes2' }]])));
const moved = (await shares()).find(row => row.id === posed.id);
check('… elle reste valide (son espace)', moved.Target === 'dossier:direction/Notes2' && moved.Valid === true, JSON.stringify([moved.Target, moved.Valid]));
check('… et sur `*` elle ne vaut plus rien (`Valid`) : esp n\'y gagne rien', ok(await into('esp', [['UpdateRecord', SHARES_TABLE, posed.id, { Target: '*', Person: mail('esp'), Right: 'admin' }]])) &&
  (await shares()).find(row => row.id === posed.id).Valid === false && (await scopeOf()).kind === 'spaces');
await into('owner', [['RemoveRecord', SHARES_TABLE, posed.id]]);

say('--- 4. ce que GFS fait lui-même : le dossier de « Moi » de cam passe de son chemin à son numéro ---');
const byPath = `dossier:moi:${mail('cam')}/Projets`;
check('cam partage son dossier « Projets » à lea, par son chemin (l\'ancienne façon)', ok(await add('cam', SHARES_TABLE, shareRecord({ target: byPath, who: mail('lea'), right: 'lecture' }))));
const own = await lineOf(byPath, 'lea');
check('la ligne est de cam (éditrice), valide', own && own.Author === mail('cam') && own.Valid === true, JSON.stringify(own && [own.Author, own.Valid]));
const byId = `dossier:moi:${mail('cam')}//7`;
check('cam la fait passer à son numéro de ligne : permis (`folder-identity.js`)', ok(await into('cam', [['UpdateRecord', SHARES_TABLE, own.id, { Target: byId }]])));
const after = (await shares()).find(row => row.id === own.id);
check('… elle reste valide, au numéro', after.Target === byId && after.Valid === true, JSON.stringify([after.Target, after.Valid]));
check('cam ne peut pas changer la cible de la ligne d\'un propriétaire (elle ne l\'écrit même pas)', !ok(await into('cam', [['UpdateRecord', SHARES_TABLE, budget.id, { Target: '*' }]])));
