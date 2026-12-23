// Le montage du contrôleur, par pièces (`js/controller.js` passait les 600 lignes de code ; coupe du 17/12, audit du 15/12 défaut n° 23, sans changement de
// comportement) : les notifications et la liste vivante, la galerie des modèles, les lectures légères, le partage entre documents, les droits, le poids et les
//   liens entre apps. Chaque fonction reçoit le contrôleur (`c`) et pose sur lui ce que le constructeur posait ; ce que le contrôleur garde pour lui
//   (`#reading`, `#docApi()`) n'est lu qu'à travers `inner`, deux accesseurs en lecture, jamais un champ ouvert. Même esprit que `dock-assembly.js` et
//   `redirect-assembly.js` ; les corps sont ceux d'avant (`this` y est devenu `c`).
import { keyStore } from './stored-choice.js';
import { TemplatesControl } from '../apps/templates-control.js';
import { DocNames } from '../apps/doc-names.js';
import { countRows } from '../apps/row-count.js';
import { createSqlGate } from '../broker/sql-gate.js';
import { createLightReader } from '../explorer/explorer-sql.js';
import { createIndexOffer } from '../explorer/index-offer.js';
import { LiveList } from '../explorer/live-list.js';
import { NoticeStore, noticeStorage } from '../sharing/notice-store.js';
import { createOtherDocuments } from '../sharing/share-other.js';
import { createFollower } from '../sharing/share-follow.js';
import { RightsControl } from '../rights/rights-control.js';
import { WeightControl } from '../weight/weight-control.js';
import { skipMemory } from '../weight/weight-guard.js';
import { AppLinks } from '../broker/links.js';
import { createLinkDoor } from './link-door.js';
import { loadAttachments, loadFiles } from '../explorer/explorer-data.js';
import { createOrgGroup, posteSource, savePosteGroup, openGroupLevel, pickPerson, namePerson, cancelPick, directories, places, createDirectory,
  createPlaces } from './annuaire-entry.js';

// `inner` : { reading: () => FilesReading, docApi: () => le moteur de partage } : ce que le contrôleur ne montre pas.

// Ce qu'on a donné à la personne dans le document, et « lu » : la table `GFS_Notifications`, ou le navigateur (js/sharing/notice-store.js) ; et la liste qui
// se tient à jour toute seule, doucement, sans lire un contenu (js/explorer/live-list.js).
export function buildLive(c, docId, inner) {
  c.notices = new NoticeStore({ doc: c.port.doc, identity: () => c.identity, canWrite: () => c.fullAccess && !c.readonly,
    owner: () => c.transfer.isOwner(), onChange: state => { if (c.explorer) c.explorer.setNotices(state); },
    storage: async () => noticeStorage(await docId(), c.identity, key => keyStore(window, key)) });
  c.liveList = new LiveList({ doc: c.doc, refresh: opts => c.refreshFiles(opts), isOpen: () => Boolean(c.explorer && c.explorer.isOpen),
    canRead: () => c.fullAccess, loading: () => inner.reading().loading || c.pending.size > 0 });
  // La proposition de l'index des noms quand le serveur refuse la lecture légère et que la liste se lit en entier (js/explorer/index-offer.js)
  c.indexOffer = createIndexOffer({ t: c.t, possible: () => c.rights.index.possible(), open: () => c.rights.index.open(), repaint: () => inner.reading().show(),
    docId, store: key => keyStore(window, key, 'sessionStorage') });
}

// La galerie commune des modèles de départ des apps (contrats 5.4, point 13) : ses catalogues se lisent à l'ouverture de la fenêtre, pas au démarrage.
export function buildTemplates(c, entries, readJson) {
  return new TemplatesControl({
    container: c.$('stage'), i18n: c.i18n, inertTargets: c.inertTargets, manifests: entries.templateSources, entries: entries.templates, readJson,
    unlock: lock => c.unlock(lock), onCreate: entry => c.openings.openTemplate(entry),
  });
}

// Les lectures SQL que GFS fait sans geste de la personne, avec le jeton en lecture seule : le nombre de lignes d'une table que le document porte sous deux
// noms, et la lecture des fichiers sans leurs cellules lourdes (js/explorer/explorer-sql.js : d'abord, et tant que le document n'est pas connu léger). Le
// premier refus du serveur les ferme toutes les deux, sur la page et sur l'onglet (js/broker/sql-gate.js) : la console de la personne ne reçoit pas la
// même requête refusée à chaque affichage, et l'explorateur relit les tables en entier.
export function buildLightReads(c, docId) {
  c.sqlGate = createSqlGate({ sql: (statement, writable) => c.transfer.sql(statement, { writable }), docId,
    store: key => keyStore(window, key, 'sessionStorage') });
  // Les noms que le document donne aux tables et aux colonnes des apps (js/apps/doc-names.js) : lus avant chaque lecture des fichiers ; le nombre de lignes
  // d'une table n'est lu que si le document la porte sous deux noms.
  c.names = new DocNames({ doc: c.port.doc, count: table => countRows(table, { sql: statement => c.sqlGate.read(statement), doc: c.port.doc }) });
  c.fileReader = createLightReader({ sql: statement => c.sqlGate.read(statement), refusal: () => c.sqlGate.refused(),
    warn: error => console.warn('GFS : la lecture légère des fichiers est éteinte pour cette session, l\'explorateur relit les tables en entier', error) });
}

// Le partage entre documents, les droits et le poids : ce que les fenêtres du widget lisent du document (js/sharing/, js/rights/, js/weight/).
export function buildSharing(c, inner) {
  // Le partage de fichiers avec d'autres documents Grist (js/sharing/share-other.js) : le moteur du kit, son port et les fenêtres ne se chargent qu'au
  // premier besoin.
  c.otherDocuments = createOtherDocuments({
    t: c.t, container: c.$('stage'), inertTargets: c.inertTargets, docApi: () => inner.docApi(), transfer: c.transfer,
    language: () => c.lang, notice: text => c.notice(text), writeBlock: () => c.writeBlock(),
      files: () => (c.explorer ? c.explorer.files : []),
    following: { follow: (link, path, ids) => c.rangement.follow(link, path, ids), unfollow: (link, path) => c.rangement.unfollow(link, path) },
  });
  // Les dossiers partagés « à jour » (js/share-follow.js) : à chaque lecture des fichiers, la condition du lien suit le contenu du dossier.
  c.followFolders = createFollower({
    rangement: c.rangement, writeBlock: () => c.writeBlock(), isOwner: () => c.transfer.isOwner(), engine: () => c.otherDocuments.engine(),
      docApi: () => inner.docApi(),
  });
  c.rights = new RightsControl({
    port: c.port, transfer: c.transfer, manifests: c.manifests, now: () => Date.now(), container: c.$('stage'),
    inertTargets: c.inertTargets, t: c.t, fullAccess: () => c.fullAccess, rangement: c.rangement,
    locale: () => c.locale, identity: () => c.identity, writeBlock: () => c.writeBlock(), appName: c.appName, spaces: () => c.spaces,
    tableRole: c.appTableRole, pageLink: () => c.doc.referrer || '',
    other: (file, state) => c.otherDocuments.tab(file, state), otherLinks: () => c.otherDocuments.links(),
      otherStop: link => c.otherDocuments.stop(link), otherNew: () => c.otherDocuments.link(), refresh: () => c.refreshFiles(),
    notice: text => c.notice(text), files: () => c.explorer.files, tidy: () => c.pageTree.tidy(),
    orgGroup: () => createOrgGroup(c), posteSource: () => posteSource(c), savePoste: payload => savePosteGroup(c, payload),
      openDirectory: group => openGroupLevel(c, group),
    pickPerson: options => pickPerson(c, options), namePerson: address => namePerson(c, address),
    sql: statement => c.sqlGate.read(statement),
  });
  c.weight = new WeightControl({ transfer: c.transfer, container: c.$('stage'), inertTargets: c.inertTargets, t: c.t,
    locale: () => c.locale, canRead: () => c.fullAccess, repaint: () => inner.reading().show(), notice: text => c.notice(text),
    explorerOpen: () => Boolean(c.explorer && c.explorer.isOpen), suite: (c.params.get('suite') || '').split(',').filter(Boolean),
    deniedBefore: () => c.sqlGate.denied(), attachmentsTable: () => loadAttachments(c.port),
      skip: skipMemory({ docId: c.docId, store: key => keyStore(window, key, 'sessionStorage') }) });
}

// Les liens entre apps (js/broker/links.js, contrats 5.4) : ce que le contrôleur prête à `choisir` et `ouvrir`, appelés par une app.
export function buildLinks(c) {
  c.linkDoor = createLinkDoor(c); // la porte « ouvrir le lien » (js/shell/link-door.js, contrats 5.4 point 31)
  return new AppLinks({
    explorer: () => c.explorer, session: () => c.session, manifests: c.manifests, appById: id => c.appById(id), appName: c.appName,
    fullAccess: () => c.fullAccess, t: c.t, notice: text => c.notice(text), lockOf: c.lockOf, unlock: lock => c.unlock(lock),
    showExplorer: () => c.showExplorer(), hideExplorer: () => c.hideExplorer(),
      loadFiles: async apps => {
        await c.names.refresh(c.apps.filter(item => item.ok));
        return loadFiles(c.port, apps.map(item => c.appById(item.app.id) || item), c.rangement.learning, c.fileReader);
      },
    openIn: (appId, opening) => c.openings.openIn(appId, opening, 'ex.notice.open'), manifestOf: id => c.manifestOf(id),
    pickPerson: opts => pickPerson(c, opts), cancelPick: () => cancelPick(c), directories: () => directories(c),
    places: () => places(c), createDirectory: () => createDirectory(c), createPlaces: () => createPlaces(c),
    askLink: opts => c.linkDoor.ask(opts), cancelLink: () => c.linkDoor.cancel(),
  });
}
