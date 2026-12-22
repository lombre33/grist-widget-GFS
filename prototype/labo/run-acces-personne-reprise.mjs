// « Accès d'une personne », lot 3 (22/12 ; contrats 11.7, point 13.s) : MESURE de « Tout transférer à… », « Retirer tous ses accès… » et du retour en arrière dans un VRAI Grist
// (`GRIST_MULTI=1 bash vrai-serveur.sh`, sept comptes : labo/lab-personnes.mjs). Le vrai `ManageControl` (donc le vrai `TransferControl`, le vrai plan) sous le compte du propriétaire,
// sur l'API REST ; les fenêtres sont des doublures qui jouent ce que la personne ferait (l'aperçu, « Écrire »). Ce qu'on mesure, c'est l'effet dans Grist :
//   1. l'écriture est UNE application (un lot : tout passe ou rien) et l'auteur des fichiers passe à l'autre (un propriétaire écrit `GFS_Author`) ;
//   2. les dossiers de « Moi » partagés SUIVENT : ceux qui y lisaient (par chemin et par numéro de ligne) lisent encore, l'ancienne propriétaire ne lit plus ses fichiers ;
//   3. un partage écrit par un éditeur et repris au nom du propriétaire (`Author`, `AuthorAccess`) reste valide ; la ligne gardée dans `GFS_Filing` (`@reprise`) se relit ;
//   4. le retour en arrière remet les lignes retirées sous leur numéro et leur auteur d'origine (fait 55) et le document revient exactement comme avant ;
//   5. un retour partiel : ce qui a changé depuis reste tel qu'on l'a laissé ; 6. « Retirer tous ses accès » ; 7. un lot qui échoue n'écrit rien ; 8. le coût sur 1 500 fichiers.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-acces-personne-reprise.mjs
import { say, check, constat } from './lab-common.mjs';
import { rowsOf } from './lab-multi.mjs';
import { SHARES_TABLE, GROUPS_TABLE, shareRecord } from '../js/sharing/sharing-model.js';
import { buildDecor, controlFor, FILES, FILING, mail } from './lab-personnes.mjs';

const decor = await buildDecor('Accès d\'une personne, reprise');
const { P, docId, ok, add } = decor;
let applied = 0;
const realInto = decor.into;
decor.into = (who, actions) => { applied += 1; return realInto(who, actions); };
const FROM = mail('cam');
const TO = mail('ed');
let script = null;
const asked = [];
const extra = { ask: async options => { asked.push(options); return true; }, pick: async () => TO, openTransferWindow: async options => script(options), openRepriseWindow: async options => script(options) };
const control = () => controlFor(decor, 'owner', true, extra);
const seen = async who => ((await rowsOf(P[who], docId, FILES)) || []).map(row => row.Name).sort().join(',');
const shares = async () => rowsOf(P.owner, docId, SHARES_TABLE);
const filing = async () => ((await rowsOf(P.owner, docId, FILING)) || []);
const CHOICES = { files: true, given: 'keep' };
// L'état d'avant, pour dire « exactement comme avant » : les colonnes que la reprise touche, sans les lignes de reprise ni les colonnes que Grist calcule.
async function snapshot() {
  const pick = (rows, columns) => rows.map(row => Object.fromEntries(columns.map(column => [column, row[column] ?? null]))).sort((a, b) => a.id - b.id);
  return JSON.stringify({ shares: pick(await shares(), ['id', 'Target', 'Person', 'Right', 'Download', 'End', 'Author', 'AuthorAccess']),
    groups: pick(await rowsOf(P.owner, docId, GROUPS_TABLE), ['id', 'Name', 'People']), files: pick(await rowsOf(P.owner, docId, FILES), ['id', 'Name', 'GFS_Author']),
    filing: pick((await filing()).filter(row => row.User !== '@reprise'), ['id', 'User', 'App', 'File', 'Folder', 'Favorite']) });
}
async function run(mode, after) {
  const c = control();
  const state = await c.load();
  const view = await c.people.read(state, FROM);
  const outcome = {};
  script = async window => {
    outcome.plan = window.plan(CHOICES);
    outcome.answer = await window.commit(outcome.plan, CHOICES);
    if (after) await after(window, outcome);
    return true;
  };
  outcome.result = await c.transfer.run(state, view, mode);
  return { c, outcome };
}

say('--- 0. le décor de la reprise : cam crée des fichiers, les range dans « Perso » et partage ce dossier ---');
check('cam (éditrice) écrit trois fichiers : Perso 1, Perso 2 et Mémo', ok(await decor.into('cam', [['BulkAddRecord', FILES, [null, null, null], { Name: ['Perso 1', 'Perso 2', 'Mémo'] }]])));
const mine = (await rowsOf(P.owner, docId, FILES)).filter(row => ['Perso 1', 'Perso 2', 'Mémo'].includes(row.Name));
check('Grist a écrit l\'auteur d\'après le compte de cam (`GFS_Author`)', mine.length === 3 && mine.every(row => row.GFS_Author === FROM), JSON.stringify(mine.map(row => row.GFS_Author)));
const [p1, p2, note] = mine.map(row => row.id);
check('le dossier « Perso » de cam : une ligne d\'état et deux fichiers rangés', ok(await add('owner', FILING, { User: FROM, App: '', File: '', Folder: 'Perso', Favorite: false }))
  && ok(await add('owner', FILING, { User: FROM, App: 'essai', File: String(p1), Folder: 'Perso', Favorite: false })) && ok(await add('owner', FILING, { User: FROM, App: 'essai', File: String(p2), Folder: 'Perso', Favorite: false })));
const stateRow = (await filing()).find(row => row.User === FROM && row.App === '' && row.File === '' && row.Folder === 'Perso');
check('un partage du même dossier par son numéro de ligne, donné à esp', ok(await add('owner', SHARES_TABLE, shareRecord({ target: `dossier:moi:${FROM}//${stateRow.id}`, who: mail('esp'), right: 'lecture' }))));
const byEditor = await decor.into('cam', [['AddRecord', SHARES_TABLE, null, shareRecord({ target: `dossier:moi:${FROM}/Perso`, who: mail('co'), right: 'lecture' })]]);
constat('cam (éditrice) peut écrire un partage de son dossier de « Moi » (celui que la reprise devra reprendre au nom du propriétaire)', ok(byEditor), JSON.stringify(byEditor.text || byEditor.status));
const editorLine = (await shares()).find(row => row.Target === `dossier:moi:${FROM}/Perso` && row.Person === mail('co'));
say('  ligne de cam : auteur', editorLine && editorLine.Author, 'accès', editorLine && editorLine.AuthorAccess, 'valide', editorLine && editorLine.Valid);
const readers = { lea: await seen('lea'), esp: await seen('esp'), cam: await seen('cam'), ed: await seen('ed') };
check('avant : lea lit le dossier « Perso » (par le chemin), esp aussi (par le numéro)', readers.lea.includes('Perso 1') && readers.lea.includes('Perso 2') && readers.esp.includes('Perso 1') && readers.esp.includes('Perso 2'), JSON.stringify(readers));
check('avant : cam lit ses fichiers, ed ne lit pas ceux de cam', readers.cam.includes('Mémo') && !readers.ed.includes('Perso 1') && !readers.ed.includes('Mémo'), JSON.stringify(readers));
const before = await snapshot();
const reprisesBefore = (await filing()).filter(row => row.User === '@reprise').length;

say('--- 1. tout transférer de cam à ed : une seule écriture ---');
applied = 0;
const first = await run('transfer', async (window, outcome) => {
  outcome.sections = outcome.plan.sections;
});
const { outcome } = first;
check('le geste rend { ok: true } et le plan a des lignes', outcome.result && outcome.result.ok === true && outcome.plan.ok && outcome.plan.total > 5, JSON.stringify(outcome.plan.sections.files));
check('l\'écriture est acceptée par Grist, la reprise est gardée', outcome.answer.ok === true && outcome.answer.kept === true, JSON.stringify(outcome.answer.message || outcome.answer.kept));
check('UNE application dans Grist pour tout le lot (hors les lectures)', applied === 1, String(applied));
const afterRows = await rowsOf(P.owner, docId, FILES);
check('l\'auteur des trois fichiers est ed (un propriétaire écrit `GFS_Author`)', ['Perso 1', 'Perso 2', 'Mémo'].every(name => afterRows.find(row => row.Name === name).GFS_Author === TO), JSON.stringify(afterRows.map(row => row.GFS_Author)));
const filed = await filing();
check('le rangement de « Perso » est à ed (ligne d\'état et fichiers)', filed.filter(row => row.User === TO).length === 3 && filed.filter(row => row.User === FROM).length === 0, JSON.stringify(filed.map(row => [row.User, row.App, row.Folder])));
const afterShares = await shares();
check('les partages de « Perso » ont changé d\'adresse (le chemin) ; celui par numéro garde son numéro', afterShares.some(row => row.Target === `dossier:moi:${TO}/Perso` && row.Person === mail('lea'))
  && afterShares.some(row => row.Target === `dossier:moi:${TO}//${stateRow.id}` && row.Person === mail('esp')), JSON.stringify(afterShares.filter(row => String(row.Target).startsWith('dossier:moi')).map(row => [row.Target, row.Person])));
const readersAfter = { lea: await seen('lea'), esp: await seen('esp'), cam: await seen('cam'), ed: await seen('ed') };
check('après : lea et esp lisent encore le dossier, ed lit ses fichiers, cam ne lit plus ceux qu\'elle avait', readersAfter.lea.includes('Perso 1') && readersAfter.esp.includes('Perso 2') && readersAfter.ed.includes('Mémo')
  && !readersAfter.cam.includes('Mémo') && !readersAfter.cam.includes('Perso 1'), JSON.stringify(readersAfter));
const adopted = (await shares()).find(row => row.Target === `dossier:moi:${TO}/Perso` && row.Person === mail('co'));
if (editorLine) check('le partage écrit par un éditeur est repris au nom du propriétaire (`Author`, `AuthorAccess`) et reste valide', adopted && adopted.Author === mail('owner') && adopted.Valid === true, JSON.stringify(adopted && [adopted.Author, adopted.AuthorAccess, adopted.Valid]));
else say('  (pas de ligne d\'éditeur à reprendre)');
check('cam n\'a plus de partage direct, sauf son exception s\'il y en avait', !(await shares()).some(row => String(row.Person).toLowerCase() === FROM && row.Right !== 'aucun'), JSON.stringify((await shares()).filter(row => row.Person === FROM).map(row => row.Target)));
const equipe = (await rowsOf(P.owner, docId, GROUPS_TABLE)).find(row => row.Name === 'Equipe');
check('le groupe « Equipe » : cam y est remplacée par ed (la liste tapée)', equipe.People.includes(TO) && !equipe.People.includes(FROM), JSON.stringify(equipe.People));
const kept = (await filing()).filter(row => row.User === '@reprise');
check('une ligne `@reprise` est gardée, lisible du propriétaire, avec l\'état d\'avant', kept.length === reprisesBefore + 1 && JSON.parse(kept.at(-1).Value).steps.length > 5, String(kept.length));
check('compte rendu relu : cam n\'a plus de partage direct ni de fichiers, ed les a', outcome.answer.after && outcome.answer.after.from.files === 0 && outcome.answer.after.to.files >= 3, JSON.stringify(outcome.answer.after));

say('--- 2. revenir en arrière : exactement comme avant ---');
const c2 = control();
const saved = (await c2.transfer.reprises())[0];
check('la reprise se relit (la plus récente en tête)', saved && saved.from === FROM && saved.to === TO && saved.mode === 'transfer', JSON.stringify(saved && [saved.from, saved.to, saved.mode]));
applied = 0;
const back = await c2.transfer.undo(saved);
check('le retour est accepté', back && back.ok === true && back.skipped === 0, JSON.stringify(back));
check('une seule application, la ligne `@reprise` s\'efface', applied === 1 && (await filing()).filter(row => row.User === '@reprise').length === reprisesBefore, String(applied));
const restored = await snapshot();
check('le document est EXACTEMENT celui d\'avant (lignes de partage avec leur numéro, leur auteur et leur accès ; fichiers ; rangement ; groupes)', restored === before, restored === before ? '' : 'différent');
if (restored !== before) { const a = JSON.parse(before); const b = JSON.parse(restored); for (const key of Object.keys(a)) if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) say('  différence dans', key, JSON.stringify(a[key]).slice(0, 400), '≠', JSON.stringify(b[key]).slice(0, 400)); }
const readersBack = { lea: await seen('lea'), esp: await seen('esp'), cam: await seen('cam'), ed: await seen('ed') };
check('les accès sont ceux d\'avant (lea, esp, cam lisent ; ed non)', JSON.stringify(readersBack) === JSON.stringify(readers), JSON.stringify(readersBack));
const readded = (await shares()).find(row => row.Target === 'espace:achats' && row.Person === FROM);
check('la ligne retirée d\'« Achats » est revenue avec son auteur d\'origine et son accès (Valid)', readded && readded.Author && readded.Valid === true, JSON.stringify(readded && [readded.id, readded.Author, readded.AuthorAccess, readded.Valid]));

say('--- 3. un retour partiel : ce qui a changé depuis reste tel qu\'on l\'a laissé ---');
await run('transfer');
check('la reprise est écrite de nouveau', (await filing()).filter(row => row.User === '@reprise').length === reprisesBefore + 1);
const noteRow = (await rowsOf(P.owner, docId, FILES)).find(row => row.Name === 'Mémo');
check('quelqu\'un donne « Mémo » à co depuis (un propriétaire écrit `GFS_Author`)', ok(await realInto('owner', [['UpdateRecord', FILES, noteRow.id, { GFS_Author: mail('co') }]])));
const c3 = control();
const [saved3] = await c3.transfer.reprises();
const partial = await c3.transfer.undo(saved3);
check('le retour dit ce qu\'il laisse (1 cellule changée depuis) et défait le reste', partial && partial.ok === true && partial.skipped >= 1 && partial.restored > 5, JSON.stringify(partial));
check('« Mémo » reste à co ; les autres fichiers sont rendus à cam', (await rowsOf(P.owner, docId, FILES)).find(row => row.Name === 'Mémo').GFS_Author === mail('co')
  && (await rowsOf(P.owner, docId, FILES)).find(row => row.Name === 'Perso 1').GFS_Author === FROM);
await realInto('owner', [['UpdateRecord', FILES, noteRow.id, { GFS_Author: FROM }]]);

say('--- 4. « Retirer tous ses accès… » ---');
const removeRun = await run('remove');
check('le retrait s\'écrit', removeRun.outcome.answer && removeRun.outcome.answer.ok === true, JSON.stringify(removeRun.outcome.answer));
const left = (await shares()).filter(row => String(row.Person).toLowerCase() === FROM);
check('cam n\'a plus de ligne de partage (sauf une exception éventuelle) ; ses fichiers restent à elle', left.every(row => row.Right === 'aucun') && (await rowsOf(P.owner, docId, FILES)).find(row => row.Name === 'Perso 1').GFS_Author === FROM, JSON.stringify(left.map(row => row.Target)));
check('elle n\'est plus dans « Equipe »', !(await rowsOf(P.owner, docId, GROUPS_TABLE)).find(row => row.Name === 'Equipe').People.includes(FROM));
const [savedRemove] = await control().transfer.reprises();
check('le retrait est défait comme le reste', (await control().transfer.undo(savedRemove)).ok === true && await snapshot() === before);

say('--- 5. un lot qui échoue n\'écrit rien ---');
const probe = (await shares()).find(row => row.Person === FROM && row.Right !== 'aucun');
const refused = await realInto('owner', [['UpdateRecord', SHARES_TABLE, probe.id, { Person: TO }], ['UpdateRecord', SHARES_TABLE, probe.id, { Colonne_absente: 1 }]]);
check('Grist refuse le lot avec une colonne absente', !ok(refused), JSON.stringify(refused.status));
check('… et la première action n\'a pas été appliquée', (await shares()).find(row => row.id === probe.id).Person === FROM);

say('--- 6. le coût : 1 500 fichiers de cam ---');
const many = Array.from({ length: 1500 }, (_, i) => `Lot ${i}`);
const t0 = Date.now();
check('1 500 fichiers écrits par le propriétaire avec l\'auteur cam', ok(await realInto('owner', [['BulkAddRecord', FILES, many.map(() => null), { Name: many, GFS_Author: many.map(() => FROM) }]])));
say('  (écriture du décor :', Date.now() - t0, 'ms)');
const sizeBefore = await snapshot();
const t1 = Date.now();
const big = await run('transfer');
const t2 = Date.now();
check('la reprise s\'écrit', big.outcome.answer && big.outcome.answer.ok === true && big.outcome.answer.kept === true, JSON.stringify(big.outcome.answer && [big.outcome.answer.ok, big.outcome.answer.kept, big.outcome.answer.message]));
say('  aperçu + lecture + écriture + relecture :', t2 - t1, 'ms ;', big.outcome.plan.steps.length, 'étapes gardées');
const bigValue = (await filing()).filter(row => row.User === '@reprise').at(-1).Value;
say('  taille de la ligne gardée :', Math.round(bigValue.length / 1024), 'Ko');
check('l\'auteur des 1 500 fichiers a changé', (await rowsOf(P.owner, docId, FILES)).filter(row => String(row.Name).startsWith('Lot ')).every(row => row.GFS_Author === TO));
const t3 = Date.now();
const [savedBig] = await control().transfer.reprises();
const undoBig = await control().transfer.undo(savedBig);
say('  retour en arrière :', Date.now() - t3, 'ms');
check('le retour rend les 1 500 fichiers', undoBig.ok === true && await snapshot() === sizeBefore);
constat('le coût est sous les 10 secondes pour 1 500 fichiers', t2 - t1 < 10000, `${t2 - t1} ms`);
