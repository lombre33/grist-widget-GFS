// « Accès d'une personne », lot 2 (22/12 ; contrats 11.7, point 13.q) : MESURE des gestes d'écriture dans un VRAI Grist (`GRIST_MULTI=1 bash vrai-serveur.sh`, sept comptes :
// labo/lab-personnes.mjs). Le vrai `ManageControl` et ses vrais gestes (`peopleActions.run`) sous le compte de chacun, sur l'API REST ; la personne qu'on regarde est `cam`.
// Ce qu'on mesure, c'est l'effet : ce que `cam` lit des fichiers (les règles d'accès de Grist cachent les lignes qu'elle n'a plus le droit de voir) avant et après chaque geste.
//   1. l'exception « Aucun accès ici » d'un administrateur d'espace : `cam` perd le fichier de l'espace, garde celui qu'on lui a donné ; on la retire, il revient ;
//   2. retirer `cam` du groupe tapé (un propriétaire) ; 3. remplacer sa ligne de fichier par `lea` ; 4. ce que chaque rôle écrit (Person d'une ligne d'un autre) ;
//   5. retirer l'administration de `esp` rend sans effet ce qu'il avait donné (`Valid`) : la question le compte.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-acces-personne-ecriture.mjs
import { say, check, constat } from './lab-common.mjs';
import { rowsOf } from './lab-multi.mjs';
import { SHARES_TABLE, GROUPS_TABLE } from '../js/sharing/sharing-model.js';
import { buildDecor, controlFor, FILES, mail } from './lab-personnes.mjs';

const decor = await buildDecor('Accès d\'une personne, écriture');
const { P, docId, ok, into, f1, f2 } = decor;
const asked = [];
let pick = mail('lea');
const extra = { ask: async options => { asked.push(options); return true; }, pick: async () => pick };
const control = (who, owner) => controlFor(decor, who, owner, extra);
const seen = async who => ((await rowsOf(P[who], docId, FILES)) || []).map(row => row.Name).sort().join(',');
const shares = async () => rowsOf(P.owner, docId, SHARES_TABLE);
// Un geste du vrai contrôleur : l'état et les accès de `cam` d'à présent, puis le geste.
async function act(who, owner, make) {
  const c = control(who, owner);
  const state = await c.load();
  const view = await c.people.read(state, mail('cam'));
  return c.peopleActions.run(state, view, make(view, state));
}

say('--- 0. le départ : ce que cam lit ---');
check('cam lit « Budget » (l\'espace « Direction », par le groupe « Equipe ») et « Contrat » (le fichier donné)', await seen('cam') === 'Budget,Contrat', await seen('cam'));

say('--- 1. l\'exception « Aucun accès ici », écrite par l\'administrateur de l\'espace ---');
const exc = await act('esp', false, view => ({ kind: 'exception', space: view.spaces.find(space => space.key === 'direction') }));
check('esp écrit l\'exception (par le vrai geste)', exc && exc.ok === true, JSON.stringify(exc));
check('la question a dit la ligne « Aucun accès » et qu\'elle se défait', /se défait en la retirant/.test(asked.at(-1).message), asked.at(-1).message);
const line = (await shares()).find(row => row.Target === 'espace:direction' && row.Person === mail('cam') && row.Right === 'aucun');
check('la ligne est là, valide, écrite par esp', line && line.Valid === true && line.Author === mail('esp'), JSON.stringify(line && [line.Valid, line.Author]));
check('cam ne lit plus « Budget » ; elle garde « Contrat »', await seen('cam') === 'Contrat', await seen('cam'));
const again = await act('esp', false, view => ({ kind: 'exception', space: view.spaces.find(space => space.key === 'direction') }));
check('une seconde exception est refusée, rien n\'est écrit', again && again.ok === false, JSON.stringify(again));
const removed = await act('esp', false, view => ({ kind: 'exception-remove', space: view.spaces.find(space => space.key === 'direction') }));
check('esp retire l\'exception (la ligne a été écrite par lui)', removed && removed.ok === true, JSON.stringify(removed));
check('cam relit « Budget »', await seen('cam') === 'Budget,Contrat', await seen('cam'));

say('--- 2. retirer cam du groupe tapé (un propriétaire) ---');
const group = (await rowsOf(P.owner, docId, GROUPS_TABLE))[0];
const left = await act('owner', true, view => ({ kind: 'group-remove', group: view.groups[0] }));
check('le propriétaire retire cam d\'« Equipe »', left && left.ok === true, JSON.stringify(left));
check('la liste du groupe ne garde que esp', (await rowsOf(P.owner, docId, GROUPS_TABLE))[0].People === mail('esp'), JSON.stringify((await rowsOf(P.owner, docId, GROUPS_TABLE))[0].People));
check('cam ne lit plus « Budget » (le groupe ne la compte plus)', await seen('cam') === 'Contrat', await seen('cam'));
check('esp, resté dans le groupe, lit toujours « Budget »', (await seen('esp')).includes('Budget'));
const adminGroup = await act('doc', false, () => ({ kind: 'group-remove', group: { id: group.id, name: 'Equipe', origin: 'typed', opens: 1 } }));
check('un administrateur du document ne touche pas aux groupes : refusé avant d\'écrire', adminGroup && adminGroup.ok === false, JSON.stringify(adminGroup));
check('… et Grist le refuse aussi (essai direct)', !ok(await into('doc', [['UpdateRecord', GROUPS_TABLE, group.id, { People: 'x@y.fr' }]])));
await into('owner', [['UpdateRecord', GROUPS_TABLE, group.id, { People: `${mail('cam')}\n${mail('esp')}` }]]);
check('(décor rétabli) cam relit « Budget »', await seen('cam') === 'Budget,Contrat', await seen('cam'));

say('--- 3. remplacer une ligne : le fichier donné à cam passe à lea ---');
const lea0 = await seen('lea');
pick = mail('lea');
const swapped = await act('owner', true, view => ({ kind: 'replace', line: view.received[0].line, label: 'Contrat' }));
check('le propriétaire remplace cam par lea sur « Contrat »', swapped && swapped.ok === true, JSON.stringify(swapped));
const moved = (await shares()).find(row => row.Target === `essai:${f2}`);
check('la ligne est la même (même numéro, même auteur, même droit) à l\'adresse de lea', moved && moved.Person === mail('lea') && moved.Author === mail('owner') && moved.Right === 'lecture', JSON.stringify(moved && [moved.id, moved.Person, moved.Author, moved.Right]));
check('lea lit « Contrat » ; cam ne le lit plus', (await seen('lea')).includes('Contrat') && !(await seen('cam')).includes('Contrat'), `${lea0} → ${await seen('lea')} ; cam : ${await seen('cam')}`);
await into('owner', [['UpdateRecord', SHARES_TABLE, moved.id, { Person: mail('cam') }]]);

say('--- 4. ce que chaque rôle écrit de la ligne d\'un autre : changer `Person` ---');
const lineOnAchats = (await shares()).find(row => row.Target === 'espace:achats' && row.Person === mail('cam'));
const lineOnDirection = (await shares()).find(row => row.Target === 'espace:direction' && row.Person === mail('lea'));
check('doc (administrateur du document) change la personne d\'une ligne de l\'espace « Achats » écrite par un propriétaire', ok(await into('doc', [['UpdateRecord', SHARES_TABLE, lineOnAchats.id, { Person: mail('lea') }]])));
await into('owner', [['UpdateRecord', SHARES_TABLE, lineOnAchats.id, { Person: mail('cam') }]]);
check('esp (administrateur de « Direction ») change la personne d\'une ligne de « Direction » écrite par un propriétaire', ok(await into('esp', [['UpdateRecord', SHARES_TABLE, lineOnDirection.id, { Person: mail('ed') }]])));
const after = (await shares()).find(row => row.id === lineOnDirection.id);
check('… l\'auteur reste le propriétaire (jamais réécrit), la ligne reste valide', after.Author === mail('owner') && after.Valid === true, JSON.stringify([after.Author, after.Valid]));
await into('owner', [['UpdateRecord', SHARES_TABLE, lineOnDirection.id, { Person: mail('lea') }]]);
check('esp ne change pas la personne d\'une ligne de « Achats » (403)', !ok(await into('esp', [['UpdateRecord', SHARES_TABLE, lineOnAchats.id, { Person: mail('lea') }]])));
check('ed (éditeur sans rôle) ne change aucune ligne', !ok(await into('ed', [['UpdateRecord', SHARES_TABLE, lineOnAchats.id, { Person: mail('lea') }]])));
const seenByEsp = await act('esp', false, view => { asked.view = view.spaces.find(space => space.key === 'direction'); return { kind: 'nothing' }; });
check('esp ne lit pas les adresses des groupes : « Direction » n\'a pour lui ni accès « par un groupe » ni bouton de retrait, seulement l\'exception', seenByEsp && seenByEsp.ok === false
  && asked.view && asked.view.through.length === 0 && asked.view.unknownVia === true, JSON.stringify(asked.view && [asked.view.through.length, asked.view.unknownVia]));
const stale = await act('owner', true, view => ({ kind: 'remove', line: { id: 9999, target: 'espace:direction', whoL: mail('cam') }, label: 'Direction' }));
check('une ligne qui n\'existe plus : « la ligne a changé », rien n\'est écrit', stale && stale.ok === false, JSON.stringify(stale));

say('--- 5. retirer une administration : ce que la personne a donné cesse de valoir ---');
const espAdmin = (await shares()).find(row => row.Target === 'espace:direction' && row.Person === mail('esp') && row.Right === 'admin');
const givenByEsp = (await shares()).find(row => row.Author === mail('esp') && row.Person === mail('ed'));
check('esp avait donné une ligne à ed, valide tant qu\'il administre', givenByEsp && givenByEsp.Valid === true, JSON.stringify(givenByEsp && [givenByEsp.Target, givenByEsp.Valid]));
asked.length = 0;
const c = control('owner', true);
const st = await c.load();
const viewEsp = await c.people.read(st, mail('esp'));
const gone = await c.peopleActions.run(st, viewEsp, { kind: 'remove', line: viewEsp.spaces.find(space => space.key === 'direction').direct, label: 'Direction' });
check('le propriétaire retire l\'administration d\'esp (le vrai geste)', gone && gone.ok === true, JSON.stringify(gone));
check('la question a compté ce qui cesse de valoir (1 partage)', /\(1 partage\) cesse de valoir/.test(asked.at(-1).message), asked.at(-1).message);
const lost = (await shares()).find(row => row.id === givenByEsp.id);
constat('la ligne donnée par esp ne vaut plus (`Valid`)', lost && lost.Valid === false, `elle reste valide : ${JSON.stringify(lost && lost.Valid)}`);
check('la ligne de départ est partie', !(await shares()).some(row => row.id === espAdmin.id));
