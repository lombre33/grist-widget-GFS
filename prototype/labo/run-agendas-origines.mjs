// Ce que GFS dit à Calendrier+ de chaque agenda (contrats 5.4, point 18 ; choix du porteur du 03/12, « Groupes et droits ») : d'où il vient pour la personne (le sien, partagé avec elle, d'un
// Espace) et ce que « Partager… » lui y donne (lecture, écriture, administration). Mesuré dans un VRAI Grist 1.7.19 à sept comptes, par le vrai plan de partage de GFS et le vrai code de lecture
// (`readFiles`, `applyPlacement`, `applyDirect`, `applyAccess`, `originsAnswer`) sur la donnée brute que chaque personne reçoit de l'API REST (lab-multi.mjs) : pour chaque personne et chaque agenda
// qu'elle lit, la réponse de GFS est celle que le tableau attend ET s'accorde avec ce que Grist accepte vraiment (écrire la ligne ; gérer les partages de l'agenda).
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-agendas-origines.mjs
// Personnes : owner (propriétaire), ana (éditrice du document, lecture sur « Équipe »), bob (écriture), cat (administration de « Équipe », auteure de « Perso de cat »), dan (membre du groupe de
// l'espace « Compta »), zoe (lectrice du document).
import { say, check } from './lab-common.mjs';
import { login, newDocument, share, applyAs, rowsOf, columnar } from './lab-multi.mjs';
import { planSharing, targetsOf, CATEGORIES, SHARES_TABLE, GROUPS_TABLE, SPACES_TABLE, PLACE_TABLE, shareRecord, planSpaceAdd, spaceTarget } from '../js/sharing/sharing-model.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { readFiles } from '../js/explorer/explorer-model.js';
import { readSpaces, applyPlacement } from '../js/sharing/spaces-filing.js';
import { applyDirect } from '../js/sharing/direct-shares.js';
import { applyAccess, originsAnswer } from '../js/sharing/file-access.js';
import { aliased } from '../js/sharing/helper-names.js';

const AG = 'Calendar_Agendas', EV = 'Calendar_Events';
const people = ['owner', 'ana', 'bob', 'cat', 'dan', 'zoe'];
const mail = name => `${name}@example.com`;
const P = Object.fromEntries(await Promise.all(people.map(async name => [name, await login(mail(name))])));
const docId = await newDocument(P.owner, `Origines ${new Date().toISOString()}`);
const into = (who, actions) => applyAs(P[who], docId, actions);
const ok = answer => answer.status === 200;
check('les cinq personnes ont accès au document (zoe en lecture)', ok(await share(P.owner, docId, Object.fromEntries(people.slice(1).map(name => [mail(name), name === 'zoe' ? 'viewers' : 'editors'])))));

await into('owner', [['AddTable', AG, [{ id: 'Name', type: 'Text' }, { id: 'Kind', type: 'Text' }, { id: 'Probe', type: 'Text' }]], ['AddTable', EV, [{ id: 'Title', type: 'Text' }, { id: 'Agenda', type: `Ref:${AG}` }]]]);
const existing = async () => {
  const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(P.owner, docId, name)));
  return { resources, rules, tables, columns };
};
// Le manifeste que GFS déclare pour Calendrier+ (prototype/manifestes/calendrier.json), réduit à ce que la lecture utilise.
const spec = { table: AG, colonnes: { id: 'id', nom: 'Name', type: 'Kind' }, typeParDefaut: 'agenda', types: [{ valeur: 'agenda', nom: { fr: 'Agenda', en: 'Calendar' }, icone: 'calendar' }],
  partage: { liees: [{ table: EV, colonne: 'Agenda' }] } };
const manifest = { id: 'calendrier', fichiers: [spec] };
const [, , target] = targetsOf([manifest]);
const plan = planSharing(await existing(), filesColumns(), [target]);
check('GFS active le partage des agendas et de leurs événements (une liasse)', plan.ok && ok(await into('owner', plan.actions)), plan.reason);

// ---- des agendas, écrits par leur auteur (GFS_Author est écrit par Grist) ; puis leurs partages.
await into('owner', [['BulkAddRecord', AG, [null, null, null, null], { Name: ['Équipe', 'Compta', 'Ouvert', 'Éditeurs'], Kind: ['agenda', 'agenda', 'agenda', 'agenda'] }]]);
await into('cat', [['AddRecord', AG, null, { Name: 'Perso de cat', Kind: 'agenda' }]]);
const agendas = await rowsOf(P.owner, docId, AG);
const nameOf = new Map(agendas.map(row => [String(row.id), row.Name]));
const id = name => agendas.find(row => row.Name === name).id;
const share_ = (name, who, right) => ['AddRecord', SHARES_TABLE, null, shareRecord({ target: `calendrier:${id(name)}`, who, right })];
await into('owner', [share_('Équipe', mail('ana'), 'lecture'), share_('Équipe', mail('bob'), 'ecriture'), share_('Équipe', mail('cat'), 'admin'),
  share_('Ouvert', CATEGORIES.tous, 'lecture'), share_('Éditeurs', CATEGORIES.editeurs, 'ecriture')]);
// un Espace « Compta » : un groupe (dan) en écriture, l'agenda « Compta » placé dedans
const added = planSpaceAdd((await rowsOf(P.owner, docId, SPACES_TABLE)) || [], 'Compta', mail('owner'));
await into('owner', added.actions);
await into('owner', [['AddRecord', GROUPS_TABLE, null, { Name: 'Service compta', People: mail('dan'), Source: '', SourceEmail: '', SourceGroup: '' }],
  ['AddRecord', SHARES_TABLE, null, shareRecord({ target: spaceTarget(added.key), who: '#Service compta', right: 'ecriture' })],
  ['AddRecord', PLACE_TABLE, null, { Target: `calendrier:${id('Compta')}`, Space: added.key, Folder: '' }]]);

// ---- ce que GFS lit pour chaque personne : la table des agendas telle que `fetchTable` la rend (colonnes → listes), les espaces et leurs placements, puis le code de l'explorateur.
const asTable = rows => (Array.isArray(rows) ? columnar(rows) : null);
const answerFor = async who => {
  const [agendasData, spacesData, placeData] = await Promise.all([AG, SPACES_TABLE, PLACE_TABLE].map(async table => asTable(await rowsOf(P[who], docId, table))));
  const data = aliased(agendasData);
  const spaces = readSpaces(spacesData, placeData);
  const files = readFiles(manifest, spec, data);
  applyPlacement(files, spaces);
  applyDirect(files, data, mail(who));
  applyAccess(files, data, mail(who));
  const answer = originsAnswer(files, { spaces, owner: who === 'owner', readonly: who === 'zoe' });
  return { ...answer, vus: Object.fromEntries(answer.fichiers.map(file => [nameOf.get(file.id), [file.origine, file.droit, file.espace || ''].join('/')])) };
};
// Ce que le tableau attend : « nom de l'agenda » -> « origine/droit/espace ».
const expected = {
  owner: { Équipe: 'moi/admin/', Compta: 'espace/admin/Compta', Ouvert: 'moi/admin/', Éditeurs: 'moi/admin/', 'Perso de cat': 'partage/admin/' },
  ana: { Équipe: 'partage/lecture/', Ouvert: 'partage/lecture/', Éditeurs: 'partage/ecriture/' },
  bob: { Équipe: 'partage/ecriture/', Ouvert: 'partage/lecture/', Éditeurs: 'partage/ecriture/' },
  cat: { Équipe: 'partage/admin/', Ouvert: 'partage/lecture/', Éditeurs: 'partage/ecriture/', 'Perso de cat': 'moi/admin/' },
  dan: { Compta: 'espace/ecriture/Compta', Ouvert: 'partage/lecture/', Éditeurs: 'partage/ecriture/' },
  zoe: { Ouvert: 'partage/lecture/' },
};
const actual = {};
for (const who of people) {
  const answer = await answerFor(who);
  actual[who] = answer.vus;
  say(' ', who, ':', JSON.stringify(answer.vus), answer.partage ? '' : '(partage faux)');
  check(`${who} : ce que GFS dit des agendas qu'elle ou il lit est celui du tableau (origine, droit, Espace)`, answer.partage === true && JSON.stringify(Object.entries(answer.vus).sort()) === JSON.stringify(Object.entries(expected[who]).sort()), answer.vus);
}

// ---- ce que Grist accepte vraiment. Une écriture qui ne change rien n'est pas contrôlée (Grist l'écarte) : la sonde écrit une valeur NEUVE à chaque essai, dans une colonne de réserve.
// « écriture » ou « administration » ⇔ Grist accepte l'écriture de la ligne ; « administration » ⇔ Grist accepte de modifier un partage de l'agenda (la règle des administrateurs, sur la table
// des partages : `shareRules`). La sonde des partages bascule `Download` d'une ligne de partage de l'agenda, que le propriétaire remet aussitôt.
const sharesOf = async name => (await rowsOf(P.owner, docId, SHARES_TABLE)).filter(row => row.Target === `calendrier:${id(name)}`);
let tries = 0, accepted = 0, refused = 0;
const mismatches = [], adminMismatches = [];
for (const who of people) {
  for (const [name, text] of Object.entries(actual[who])) {
    const [, right] = text.split('/');
    const wrote = ok(await into(who, [['UpdateRecord', AG, id(name), { Probe: `${who}-${++tries}` }]]));
    if (wrote !== (right === 'ecriture' || right === 'admin')) mismatches.push(`${who} / ${name} : droit ${right}, écriture ${wrote ? 'acceptée' : 'refusée'}`);
    wrote ? accepted++ : refused++;
    const [line] = await sharesOf(name);
    if (line) {
      const managed = ok(await into(who, [['UpdateRecord', SHARES_TABLE, line.id, { Download: !line.Download }]]));
      if (managed) await into('owner', [['UpdateRecord', SHARES_TABLE, line.id, { Download: line.Download }]]);
      if (managed !== (right === 'admin')) adminMismatches.push(`${who} / ${name} : droit ${right}, gestion des partages ${managed ? 'acceptée' : 'refusée'}`);
    }
  }
}
say('écritures acceptées :', accepted, '; refusées :', refused);
check('pour chaque personne et chaque agenda lu : « écriture » ou « administration » ⇔ Grist accepte d\'écrire la ligne ; « lecture » ⇔ il la refuse', mismatches.length === 0 && accepted > 0 && refused > 0, mismatches);
check('« administration » ⇔ Grist accepte de gérer les partages de l\'agenda (cat sur « Équipe », le propriétaire partout ; ni bob en écriture ni ana en lecture)', adminMismatches.length === 0, adminMismatches);
check('le propriétaire du document gère tout : il est « administration » partout, y compris sur l\'agenda d\'une autre personne', Object.values(actual.owner).every(text => text.split('/')[1] === 'admin') && ok(await into('owner', [['UpdateRecord', AG, id('Perso de cat'), { Probe: 'owner-sur-perso-de-cat' }]])));
check('zoe, lectrice du document, ne peut rien écrire : « lecture » partout (page en lecture seule)', Object.values(actual.zoe).every(text => text.split('/')[1] === 'lecture'));

// ---- ce que cela change quand un partage change : GFS relit, et la réponse suit (aucune mémoire).
await into('owner', [share_('Équipe', mail('dan'), 'ecriture')]);
const dan = await answerFor('dan');
check('un partage donné à dan, GFS le dit aussitôt : « Équipe » arrive chez dan, en écriture, « partagé avec moi »', dan.vus['Équipe'] === 'partage/ecriture/', dan.vus);
await into('owner', [['RemoveRecord', SHARES_TABLE, (await sharesOf('Équipe')).find(row => row.PersonL === mail('dan')).id]]);
check('le partage retiré, « Équipe » disparaît de la réponse de dan', !('Équipe' in (await answerFor('dan')).vus), (await answerFor('dan')).vus);
await into('owner', [share_('Ouvert', mail('ana'), 'ecriture')]);
check('« la personne avant la catégorie » : ana, lectrice par « tous », écrit sur « Ouvert » une fois nommée en écriture', (await answerFor('ana')).vus['Ouvert'] === 'partage/ecriture/', (await answerFor('ana')).vus);
