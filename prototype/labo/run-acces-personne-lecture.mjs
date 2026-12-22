// « Accès d'une personne » (22/12, étude validée : lots 1 à 3), MESURE du lot 1 dans un VRAI Grist (l'image officielle, `GRIST_MULTI=1 bash vrai-serveur.sh`) : ce que lit chaque
// personne qui pourrait ouvrir l'écran, sans que GFS élargisse un droit. L'étude disait « lu dans les règles, pas encore mesuré » ; ceci le mesure, par l'API REST de Grist avec le
// compte de chacun (lab-multi.mjs).
//   Les personnes : owner (propriétaire), co (second propriétaire), doc (éditeur nommé administrateur de TOUT le document : une ligne `*` admin), esp (éditeur nommé administrateur
//   de l'espace « Direction »), ed (éditeur sans rôle), cam (la personne qu'on regarde), lea (une lectrice).
//   Le document : un espace « Direction » (le groupe « Equipe » en écriture, cam directe sur « Budget »), un espace « Achats » (cam directe), un partage de dossier de « Direction »,
//   un fichier donné à cam, un dossier de « Moi » de cam.
//   Deuxième partie : la VRAIE fenêtre (`ManageControl.load()` et `people.read()`) sous chaque compte : ce que l'onglet « Personnes » montre à chacun.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-acces-personne-lecture.mjs
import { say, check, constat } from './lab-common.mjs';
import { login, newDocument, share, applyAs, rowsOf, columnar } from './lab-multi.mjs';
import { planSharing, targetsOf, SHARES_TABLE, SPACES_TABLE, PLACE_TABLE, GROUPS_TABLE, shareRecord, spaceTarget, groupRecord } from '../js/sharing/sharing-model.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { createI18n } from '../js/i18n/i18n.js';
import { ManageControl } from '../js/sharing/manage-control.js';

const FILES = 'Essai_Fichiers';
const FILING = 'GFS_Filing';
const mail = name => `${name}@example.com`;
const names = ['owner', 'co', 'doc', 'esp', 'ed', 'cam', 'lea'];
const P = Object.fromEntries(await Promise.all(names.map(async name => [name, await login(mail(name))])));
const docId = await newDocument(P.owner, `Accès d'une personne, lecture ${new Date().toISOString()}`);
const ok = answer => answer.status === 200;
const into = (who, actions) => applyAs(P[who], docId, actions);
check('le document est créé', typeof docId === 'string' && docId.length > 10, docId);
check('les accès Grist sont donnés', ok(await share(P.owner, docId, { [mail('co')]: 'owners', [mail('doc')]: 'editors', [mail('esp')]: 'editors', [mail('ed')]: 'editors',
  [mail('cam')]: 'editors', [mail('lea')]: 'viewers' })));

await into('owner', [['AddTable', FILES, [{ id: 'Name', type: 'Text' }]]]);
const existing = async () => {
  const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(P.owner, docId, name)));
  return { resources, rules, tables, columns };
};
const [, , target] = targetsOf([{ id: 'essai', fichiers: [{ table: FILES, colonnes: { id: 'id', nom: 'Name' } }] }]);
const plan = planSharing(await existing(), filesColumns(), [target]);
check('le partage s\'active (une liasse)', plan.ok && ok(await into('owner', plan.actions)), plan.reason);

// Le décor : le propriétaire écrit tout (c'est le geste de GFS), les autres écrivent ce que leur rôle permet.
const add = (who, table, record) => into(who, [['AddRecord', table, null, record]]);
await into('owner', [['BulkAddRecord', FILES, [null, null, null], { Name: ['Budget', 'Contrat', 'Note'] }]]);
const [f1, f2, f3] = (await rowsOf(P.owner, docId, FILES)).map(row => row.id);
check('le groupe « Equipe » (cam et esp) est écrit', ok(await add('owner', GROUPS_TABLE, groupRecord({ name: 'Equipe', people: `${mail('cam')}\n${mail('esp')}` }))));
check('l\'espace « Direction » est écrit', ok(await add('owner', SPACES_TABLE, { Key: 'direction', Name: 'Direction' })));
check('l\'espace « Achats » est écrit', ok(await add('owner', SPACES_TABLE, { Key: 'achats', Name: 'Achats' })));
const lines = [
  [spaceTarget('direction'), '#Equipe', 'ecriture'], [spaceTarget('direction'), mail('esp'), 'admin'], [spaceTarget('achats'), mail('cam'), 'lecture'],
  ['dossier:direction/Budget', mail('cam'), 'lecture'], [`essai:${f2}`, mail('cam'), 'lecture'], ['*', mail('doc'), 'admin'], [spaceTarget('direction'), mail('lea'), 'lecture'],
];
for (const [t, who, right] of lines) check(`ligne ${t} → ${who} (${right})`, ok(await add('owner', SHARES_TABLE, shareRecord({ target: t, who, right }))));
check('« Budget » est rangé dans « Direction »', ok(await add('owner', PLACE_TABLE, { Target: `essai:${f1}`, Space: 'direction', Folder: '' })));
check('un dossier de « Moi » de cam est partagé à lea', ok(await add('owner', SHARES_TABLE, shareRecord({ target: `dossier:moi:${mail('cam')}/Perso`, who: mail('lea'), right: 'lecture' }))));
// Les lignes écrites par un administrateur d'espace puis un administrateur du document : pour voir ce que la validité en fait.
check('esp (admin de « Direction ») écrit une ligne sur « Direction »', ok(await add('esp', SHARES_TABLE, shareRecord({ target: spaceTarget('direction'), who: mail('ed'), right: 'lecture' }))));
check('doc (admin du document) écrit une ligne sur « Achats »', ok(await add('doc', SHARES_TABLE, shareRecord({ target: spaceTarget('achats'), who: mail('ed'), right: 'lecture' }))));

const count = list => (Array.isArray(list) ? list.length : 'refus');
const targets = list => (Array.isArray(list) ? [...new Set(list.map(row => row.Target))].sort().join(' · ') : 'refus');
say('--- ce que chacun lit des tables de GFS ---');
const report = {};
for (const who of ['owner', 'co', 'doc', 'esp', 'ed', 'cam']) {
  const [shares, groups, spaces, places, filing] = await Promise.all([SHARES_TABLE, GROUPS_TABLE, SPACES_TABLE, PLACE_TABLE, FILING].map(table => rowsOf(P[who], docId, table)));
  report[who] = { shares, groups, spaces, places, filing };
  say(`${who} : partages ${count(shares)} [${targets(shares)}] · groupes ${count(groups)} · espaces ${count(spaces)} · placements ${count(places)} · rangement ${count(filing)}`);
}
const camLines = who => (report[who].shares || []).filter(row => String(row.Person).toLowerCase() === mail('cam'));
check('le propriétaire lit les 10 lignes de partage et les adresses des groupes', count(report.owner.shares) === lines.length + 3 && report.owner.groups[0].Members.length > 1, count(report.owner.shares));
check('le second propriétaire lit autant', count(report.co.shares) === count(report.owner.shares));
check('l\'administrateur du document lit toutes les lignes de partage', count(report.doc.shares) === count(report.owner.shares), `${count(report.doc.shares)} / ${count(report.owner.shares)}`);
constat('l\'administrateur du document lit les lignes de « Moi » de cam', (report.doc.shares || []).some(row => String(row.Target).startsWith('dossier:moi:')), 'il ne les lit pas');
constat('l\'administrateur de l\'espace lit les lignes de dossier de « Direction »', (report.esp.shares || []).some(row => row.Target === 'dossier:direction/Budget'), 'il ne lit pas les lignes `dossier:direction/…` (administration par cible exacte)');
check('l\'administrateur de l\'espace lit les lignes qui visent exactement « Direction »', (report.esp.shares || []).some(row => row.Target === spaceTarget('direction') && row.Person === '#Equipe'));
check('l\'administrateur de l\'espace ne lit pas les lignes de « Achats » (sauf s\'il y est cité)', !(report.esp.shares || []).some(row => row.Target === spaceTarget('achats')));
check('l\'éditeur sans rôle ne lit que les lignes qui le concernent', (report.ed.shares || []).every(row => String(row.Person).toLowerCase() === mail('ed')), targets(report.ed.shares));
say('--- les groupes ---');
check('un éditeur lit le nom et le nombre d\'un groupe, jamais ses adresses', Array.isArray(report.ed.groups) && report.ed.groups[0] && report.ed.groups[0].Name === 'Equipe' && report.ed.groups[0].People === undefined, JSON.stringify(report.ed.groups));
check('l\'administrateur de l\'espace lit le nom des groupes (éditeur)', Array.isArray(report.esp.groups) && report.esp.groups[0].Name === 'Equipe');
constat('l\'administrateur de l\'espace lit les adresses des groupes', Array.isArray(report.esp.groups) && report.esp.groups[0].Members !== undefined && report.esp.groups[0].People !== undefined, 'il ne les lit pas');
say('--- les espaces et les placements ---');
const sees = who => ((report[who].spaces || []).find(row => row.Key === 'direction') || {}).Sees;
const seeList = who => (Array.isArray(sees(who)) ? sees(who).filter(item => typeof item === 'string' && item !== 'L').sort().join(', ') : `(${JSON.stringify(sees(who))})`);
say(`qui voit « Direction » : owner → ${seeList('owner')} · esp → ${seeList('esp')} · ed → ${seeList('ed')} · cam → ${seeList('cam')}`);
check('l\'administrateur de l\'espace lit « Sees » de son espace, avec cam', seeList('esp').includes(mail('cam')), seeList('esp'));
constat('un éditeur sans rôle lit « Sees »', seeList('ed').includes(mail('cam')), 'il ne le lit pas');
say(`placements : owner ${count(report.owner.places)}, esp ${count(report.esp.places)}, ed ${count(report.ed.places)}, doc ${count(report.doc.places)}`);
say('--- les fichiers : l\'auteur et les colonnes d\'aide ---');
for (const who of ['owner', 'doc', 'esp', 'ed']) {
  const rows = await rowsOf(P[who], docId, FILES);
  say(`${who} : fichiers ${count(rows)} · colonnes ${Array.isArray(rows) && rows[0] ? Object.keys(rows[0]).join(',') : '—'}`);
}
say('--- écrire : ce qu\'un administrateur peut poser ---');
check('esp écrit une ligne « Aucun accès » à cam sur « Direction »', ok(await add('esp', SHARES_TABLE, shareRecord({ target: spaceTarget('direction'), who: mail('cam'), right: 'aucun' }))));
check('doc écrit une ligne « Aucun accès » à cam sur « Achats »', ok(await add('doc', SHARES_TABLE, shareRecord({ target: spaceTarget('achats'), who: mail('cam'), right: 'aucun' }))));
const fresh = await rowsOf(P.owner, docId, SHARES_TABLE);
const cam = fresh.filter(row => row.Person === mail('cam') && row.Right === 'aucun');
check('les deux exceptions sont valides (écrites par des administrateurs)', cam.length === 2 && cam.every(row => row.Valid === true), JSON.stringify(cam.map(row => [row.Target, row.Valid, row.Author])));
check('esp retire sa propre exception (ligne qu\'il a écrite)', ok(await into('esp', [['RemoveRecord', SHARES_TABLE, cam.find(row => row.Target === spaceTarget('direction')).id]])));
const other = fresh.find(row => row.Target === spaceTarget('achats') && row.Person === mail('ed'));
const cross = await into('esp', [['RemoveRecord', SHARES_TABLE, other.id]]);
check('esp ne retire pas une ligne d\'un autre espace', !ok(cross), `${cross.status}`);
check('doc retire la ligne de l\'espace « Direction » écrite par esp (administre tout le document)', ok(await into('doc', [['RemoveRecord', SHARES_TABLE, fresh.find(row => row.Target === spaceTarget('direction') && row.Person === mail('ed')).id]])));
check('doc ne lit pas, donc ne modifie pas, l\'auteur d\'un fichier', !ok(await into('doc', [['UpdateRecord', FILES, f1, { GFS_Author: mail('doc') }]])));
check('ed (éditeur) n\'écrit pas dans la table des groupes', !ok(await into('ed', [['UpdateRecord', GROUPS_TABLE, report.owner.groups[0].id, { People: 'x@y.fr' }]])));
check('esp n\'écrit pas dans la table des groupes', !ok(await into('esp', [['UpdateRecord', GROUPS_TABLE, report.owner.groups[0].id, { People: 'x@y.fr' }]])));
check('une ligne @reprise du rangement : écrite par le propriétaire', ok(await add('owner', FILING, { User: '@reprise', App: 'gfs', File: 'essai', Value: '{"x":1}' })));
const filingBy = async who => (await rowsOf(P[who], docId, FILING)) || [];
check('… lue par le propriétaire', (await filingBy('owner')).some(row => row.User === '@reprise'));
for (const who of ['ed', 'doc', 'esp']) check(`… non lue par ${who}`, !(await filingBy(who)).some(row => row.User === '@reprise'), `${(await filingBy(who)).length} lignes lues`);
check('… non écrite par un éditeur', !ok(await add('ed', FILING, { User: '@reprise', App: 'gfs', File: 'x', Value: '{}' })));
check('… non écrite par l\'administrateur du document', !ok(await add('doc', FILING, { User: '@reprise', App: 'gfs', File: 'x', Value: '{}' })));

// ---------- 2. la vraie fenêtre sous chaque compte : ce que l'onglet « Personnes » lit et montre de cam ----------
say('--- 2. ManageControl.load() et people.read() sous chaque compte ---');
const { t } = createI18n('fr');
const stubs = { close: { ok: true }, open: { ok: false, reason: 'none' }, shared: { ok: false }, 'remove-level': { ok: false }, sharing: { ok: false, reason: 'already' }, unsharing: { ok: true } };
const asOwner = async () => { const [resources, rules] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules'].map(name => rowsOf(P.owner, docId, name))); return { tables: [], columns: [], resources, rules }; };
const windowOf = (who, owner) => new ManageControl({ t, fullAccess: () => true, writeBlock: () => null, container: null, inertTargets: () => [], identity: () => mail(who), targets: () => [target],
  files: () => [{ key: `essai:${f2}`, name: 'Contrat' }], reader: { owner: async () => owner, raw: async () => (owner ? asOwner() : null) },
  writer: { plansFrom: () => stubs, plans: async () => stubs },
  port: { doc: { fetchTable: async name => { const rows = await rowsOf(P[who], docId, name); if (!rows) throw new Error(`refus de ${name}`); return columnar(rows); },
    applyUserActions: async actions => { const answer = await into(who, actions); if (!ok(answer)) throw new Error(answer.text); } } } });
const views = {};
for (const [who, owner] of [['owner', true], ['co', true], ['doc', false], ['esp', false], ['ed', false]]) {
  const control = windowOf(who, owner);
  const state = await control.load();
  views[who] = { state, view: owner || state.admin ? await control.people.read(state, mail('cam')) : null };
  say(`${who} : propriétaire ${state.owner} · rôle ${JSON.stringify(state.admin || null)} · espaces ${views[who].view ? views[who].view.spaces.map(space => `${space.key}(${space.right || '—'}${space.unknownVia ? ', via un groupe inconnu' : ''})`).join(' ') : '—'}`);
}
const brief = who => views[who].view;
const spaceOf = (who, key) => brief(who).spaces.find(space => space.key === key);
check('le propriétaire voit les groupes de cam', brief('owner').groups.map(group => group.name).join() === 'Equipe');
check('… ses espaces : « Direction » (écriture, par « Equipe », dossier « Budget ») et « Achats » (lecture, directe, avec l\'exception posée par doc)',
  spaceOf('owner', 'direction').right === 'ecriture' && spaceOf('owner', 'direction').through.length === 1 && spaceOf('owner', 'direction').folders.length === 1 &&
  spaceOf('owner', 'achats').right === 'lecture' && Boolean(spaceOf('owner', 'achats').direct) && Boolean(spaceOf('owner', 'achats').exception), JSON.stringify(brief('owner').spaces.map(space => [space.key, space.right, space.exception && space.exception.id])));
check('… le fichier qu\'on lui a donné, avec le nom de l\'explorateur', brief('owner').received.length === 1 && brief('owner').received[0].name === 'Contrat', JSON.stringify(brief('owner').received.map(item => item.name)));
check('le second propriétaire lit la même chose', brief('co').spaces.length === brief('owner').spaces.length && brief('co').groups.length === 1);
check('l\'administrateur du document est reconnu (une ligne `*` en administration), sans les groupes', views.doc.state.admin.kind === 'document' && brief('doc').groups.length === 0 && !brief('doc').membersKnown);
check('… il voit les lignes à l\'adresse de cam (le fichier donné, « Achats » directe) et la ligne qu\'il a posée', brief('doc').received.length === 1 && spaceOf('doc', 'achats') && Boolean(spaceOf('doc', 'achats').exception));
check('l\'administrateur du document ne sait pas par où cam entre dans « Direction » (il ne lit ni les adresses des groupes ni Sees) : le dossier donné y figure, aucun droit d\'espace', Boolean(spaceOf('doc', 'direction')) && !spaceOf('doc', 'direction').direct && spaceOf('doc', 'direction').through.length === 0 && spaceOf('doc', 'direction').right === '');
check('l\'administrateur d\'espace : seulement « Direction », par un groupe qu\'il ne peut pas nommer (candidat « Equipe »)', views.esp.state.admin.keys.join() === 'direction' &&
  brief('esp').spaces.length === 1 && spaceOf('esp', 'direction').unknownVia && spaceOf('esp', 'direction').candidates.join() === 'Equipe', JSON.stringify(brief('esp').spaces.map(space => [space.key, space.unknownVia, space.candidates])));
check('… sans partage reçu, sans ce que cam a donné, ni dossier de l\'espace', brief('esp').received.length === 0 && brief('esp').given.length === 0 && spaceOf('esp', 'direction').folders.length === 0);
check('l\'éditeur sans rôle n\'a pas d\'onglet : « à qui s\'adresser »', views.ed.state.owner === false && views.ed.state.admin === null && views.ed.view === null);
