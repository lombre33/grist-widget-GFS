// Le moteur de partage entre deux documents (kit/js/synchro/, repris de Sync+), chargé au premier besoin et démarré une seule fois par page (son port est
// global) : ni lui ni le port de GFS ne pèsent sur la page de quelqu'un qui ne partage rien. Rend les seules fonctions que les parcours de GFS appellent, dans
// un objet que leurs essais remplacent (js/sharing/share-other-flow.js).
// deps : { docApi (grist.docApi, qui décode les valeurs), transfer (js/broker/transfer.js), language () → 'fr' | 'en', busy () → booléen }.

let loading = null;

async function load(deps) {
  const [{ startSyncEngine }, exporting, inviting, resending, acting, filing, failing, tabling, sourcing, enginePort, { linksFrom },
    renaming] = await Promise.all([
    import('./sync-port.js'), import('../../kit/js/synchro/source/export.js'), import('../../kit/js/synchro/source/invite.js'),
      import('../../kit/js/synchro/source/resend.js'),
    import('../../kit/js/synchro/source/actions.js'), import('../../kit/js/synchro/source/files.js'), import('../../kit/js/synchro/errors.js'),
    import('../../kit/js/synchro/logic/exports.js'), import('../../kit/js/synchro/source/synchro.js'), import('../../kit/js/synchro/port.js'),
      import('./share-links.js'), import('../../kit/js/synchro/source/renames.js'),
  ]);
  startSyncEngine(deps);
  // Le rattrapage du moteur (il envoie le contenu des fichiers, et reprend un envoi que la page a laissé en route) tourne tant que la page est ouverte ; sans
  // la table technique, il ne fait presque rien. Une table dont une colonne envoyée a été renommée ou supprimée dans Grist attend, au lieu d'envoyer une
  // colonne vide : `repairFrozen` remet l'export d'accord sans qu'aucun écran ne l'appelle (moteur 5.11.0).
  resending.startAutoCatchUp(() => {}, { frozen: renaming.repairFrozen });
  // Les documents reliés : ce que la table technique, ses webhooks et leur état disent (js/sharing/share-links.js). Sans droit sur les webhooks (pas
  // propriétaire), la liste est vide : rien n'est dit de ce qu'on ne lit pas.
  const readLinks = async () => {
    const schema = await enginePort.readSchema();
    let hooks = null;
    try { hooks = await sourcing.readHooks(); } catch (error) { hooks = null; }
    return linksFrom({ note: sourcing.readSourceNote(schema), rows: await sourcing.syncRows(schema), hooks, tablesOf: tabling.exportTables,
      emailOf: tabling.exportEmail, statusOf: hook => tabling.hookStatus(hook)[0] });
  };
  return Object.freeze({
    readLinks,
    finishEdit: exporting.finishEdit,
    saveChosenExport: exporting.saveChosenExport,
    startInvitation: inviting.startInvitation,
    invitationCode: inviting.invitationCode,
    checkReply: inviting.checkReply,
    approveReply: inviting.approveReply,
    sendExisting: inviting.sendExisting,
    catchUp: resending.catchUp,
    catchState: resending.catchState,
    endExport: acting.endExport,
    cancelPendingInvitation: acting.cancelPendingInvitation,
    filesPending: filing.filesPending,
    errorText: failing.errorText,
  });
}

// Le moteur prêt (une seule fois ; un échec de chargement est retenté au prochain appel).
export function loadSharingEngine(deps) {
  loading ||= load(deps).catch(error => { loading = null; throw error; });
  return loading;
}

// Le côté qui reçoit : le moteur et, en plus, les fonctions d'une réception (kit/js/synchro/target/receive.js), que seul celui qui reçoit charge
// (js/sharing/share-receive-flow.js).
export async function loadReceiveEngine(deps) {
  const [engine, receive, enginePort, marks, journals, received, protect] = await Promise.all(
    [loadSharingEngine(deps), import('../../kit/js/synchro/target/receive.js'),
    import('../../kit/js/synchro/port.js'), import('./received-marks.js'), import('../../kit/js/synchro/target/journals.js'),
    import('../../kit/js/synchro/logic/received.js'), import('./received-protect.js')]);
  return Object.freeze({
    ...engine,
    // Une table de ce nom existe déjà dans ce document (Grist ne distingue pas les majuscules).
    tableTaken: async name => (await enginePort.readSchema()).resolve(name) !== null,
    // Les colonnes « accepté » et « refusé » de la table reçue, posées d'emblée (js/sharing/received-marks.js).
    ensureMarks: table => marks.ensureMarks(deps.docApi, [table]),
    // Les règles de la table reçue (js/sharing/received-protect.js) : posées dès la réception, avant que la première arrivée n'y soit écrite.
    protectReceived: () => protect.protectReceived(deps.docApi),
    // L'instance Grist de CE document (« https://grist.exemple.fr ») : un partage ne passe qu'entre deux documents d'une même instance.
    ownOrigin: async () => (await enginePort.docIdentity()).origin,
    readInvitation: receive.readInvitation,
    knownReception: receive.knownReception,
    relinkReception: receive.relinkReception,
    checkDestinations: receive.checkDestinations,
    createReception: receive.createReception,
    receptionReply: receive.receptionReply,
    undoReception: receive.undoReception,
    // La réception qui attend le lien du formulaire (js/sharing/share-receive-flow.js) : Grist recharge la page quand la personne publie le formulaire, et la
    // fenêtre disparaît. Un mot dans la note du journal (`gfsAwaiting`, ajouté, jamais retiré d'un champ du moteur) dit que la réponse n'est pas rendue ; la
    // fenêtre revient à l'étape du lien à l'ouverture suivante. `info` : { relinked, created } (ce que `abort` a besoin de savoir).
    markAwaiting: (journal, info) => journals.updateJournalNote(journal, note => ({ ...note, gfsAwaiting: info })),
    clearAwaiting: journal => journals.updateJournalNote(journal, ({ gfsAwaiting, ...note }) => note),
    awaitingReceptions: async () => received.receivedJournals(await enginePort.readSchema()).filter(each => each.note.gfsAwaiting),
  });
}

let receiving = null;
let onArrival = () => {};

// Ce que GFS fait quand un passage de la boucle qui reçoit a changé quelque chose (un fichier arrive, un nom change, son contenu s'attache) : la liste
// « Partagés avec moi » et la cloche se relisent (js/controller.js). Un seul écouteur, celui de la page ; une erreur de l'écouteur ne touche pas la boucle.
export function whenReceived(listener) { onArrival = listener; }

// Le côté qui reçoit : la boucle du moteur qui recopie les journaux reçus dans leur table et attache le contenu des fichiers quand il arrive. Lancée une seule
// fois par page, et seulement quand ce document a déjà reçu un partage (js/sharing/sync-resume.js) : un document qui ne reçoit rien ne la paie pas.
export function startReceiving(deps) {
  receiving ||= loadSharingEngine(deps).then(() => import('../../kit/js/synchro/target/loop.js')).then(loop =>
    { loop.startAutoConsolidation(() => { try { onArrival(); } catch (error) { console.warn('GFS : la mise à jour des arrivées a échoué', error); } });
    return true; }).catch(error => { receiving = null; throw error; });
  return receiving;
}
