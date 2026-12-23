// Les ouvertures (contrats 5.4) : ouvrir un fichier, en créer un vierge (« Nouveau »), en créer un d'après un fichier (« Importer ») ou un modèle de départ
// (« Depuis un modèle »), lire un fichier que GFS garde, et quitter l'app active pour une autre. Sorties du contrôleur (js/controller.js) pour qu'il reste sous
// les 600 lignes de code de l'outil d'audit. Le contrôleur (`c`) garde l'app active et ses cadres : ce module lui demande `activate`, `isOpen`, `openable`,
// `unlock` et `ask`, lit `session`, `opening` et `contextServed`, et n'écrit que `opening` (le fichier part une seule fois).

import { importOpening, templateOpening, personOpening, reservationOpening, openingKind, acceptsOpening, carriesFile, pickFile,
  wordEntryOf } from '../files/import-file.js';
import { readOpening, pieceReadingId } from './reading.js';
import { judgePicked, legacyText, pickerAccept } from '../files/legacy-formats.js';
import { redirect } from '../ui/redirect.js';
import { CreatedFiles } from './created-files.js';
import { QuietImport } from './quiet-import.js';
import { leaveApp, leaveQuestion } from './leave.js';
import { FILES_APP } from '../files/gfs-files.js';
import { ANNUAIRES_APP } from '../files/annuaire-files.js';
import { openAnnuaire, newAnnuaire, newRepertoire } from '../shell/annuaire-entry.js';
import { GUIDES_APP } from '../files/guide-files.js';
import { SCRIPTS_APP } from '../files/script-files.js';
import { openGuide, newGuide, newGuideDemo } from '../shell/guide-entry.js';
import { openScript, newScript } from '../shell/script-entry.js';
import { fileKey } from '../explorer/explorer-model.js';
import { ERR } from './filter.js';

export class Openings {
  #leaveRun = 0; // le numéro de la dernière demande « fermer » : une réponse qui arrive après un autre geste de la personne n'ouvre plus rien

  constructor(c) {
    this.c = c;
    // Le fichier que l'app crée après « Nouveau », « Importer » ou « Depuis un modèle » va dans le dossier où la personne était (js/broker/created-files.js).
    this.created = new CreatedFiles({ manifestOf: id => c.manifestOf(id), place: entries => c.filing.rangeNew(entries),
      done: () => { if (c.explorer && c.explorer.isOpen) void c.refreshFiles({ quiet: true }); },
      adopt: (app, id, session) => this.#adopt(app, id, session) });
    // Un fichier d'app déposé dans l'explorateur devient un modèle enregistré, sans rien ouvrir (js/broker/quiet-import.js).
    this.quiet = new QuietImport({ c, created: this.created, leave: (reason, target) => this.leave(reason, target) });
  }

  // Le fichier que l'app vient de créer est celui qu'elle montre : il entre dans « Ouverts », et la reprise après un rechargement (js/broker/resume.js) le
  // rouvre. La liste est relue d'abord (la reprise nomme le fichier d'après elle) ; la personne qui est partie ailleurs entre-temps n'y gagne rien.
  async #adopt(appId, id, session) {
    const { c } = this;
    if (c.session !== session) return;
    await c.refreshFiles({ quiet: true });
    if (c.session === session) c.opened.add(fileKey(appId, id), session);
  }

  // Le dossier où naît un fichier neuf : le dossier ouvert, la racine quand la vue n'en est pas un (« Récents », « Favoris », la corbeille), comme « Nouveau
  // dossier ».
  #here() {
    const { state } = this.c.explorer;
    return state.view === 'folder' ? state.path : '';
  }

  // La personne repart explorer (ou fait autre chose) : une app qui répondrait « fermer » plus tard ne change plus rien.
  moved() { this.#leaveRun++; }

  // Rend la promesse de `true` quand le fichier s'est ouvert, `false` quand il ne s'ouvre pas (grisé, app absente, annulé dans l'app) : la recherche de la
  // barre (js/explorer/opened-bar.js) en a besoin pour remplacer le fichier affiché seulement quand le nouveau est bien là.
  openFile(file) {
    const { c } = this;
    const lock = c.lockOf(file);
    if (lock) { void c.unlock(lock); return Promise.resolve(false); }
    if (c.kept.has(file)) return this.#openKept(file);
    if (file.app === GUIDES_APP) return this.#openGuide(file); // un guide : le module de GFS le montre, aucune app n'est ouverte
    if (file.app === SCRIPTS_APP) return this.#openScript(file); // un script : la console de GFS le montre, aucune app n'est ouverte
    if (file.app === ANNUAIRES_APP) return this.#openAnnuaire(file); // un annuaire : le module de GFS le montre, aucune app n'est ouverte
    if (!c.appById(file.app)) { c.notice(c.t('ex.notice.noApp')); return Promise.resolve(false); }
    return this.openIn(file.app, { fichier: { id: file.id, type: file.type }, type: file.type, dossier: c.explorer.state.path, raison: 'explorateur' },
      'ex.notice.open');
  }

  openNew(entry) {
    const { c } = this;
    if (entry.greyed) { void c.unlock({ text: entry.reason || entry.hint, focus: entry.focus }); return; }
    if (entry.kind === 'script') { void newScript(c); return; } // le script : la console de GFS, aucune app n'est ouverte
    if (entry.kind === 'guide') { void newGuide(c); return; } // le guide : le module de GFS, aucune app n'est ouverte
    if (entry.kind === 'annuaire') { void newAnnuaire(c); return; } // l'annuaire : le module de GFS, aucune app n'est ouverte
    if (entry.kind === 'repertoire') { void newRepertoire(c); return; } // le répertoire : la fenêtre « Répertoire… » (js/annuaire/repertoire-window.js)
    void this.openIn(entry.app, { fichier: null, type: entry.type, dossier: this.#here(), raison: 'nouveau' }, 'ex.notice.new');
  }

  // « Depuis un modèle » (contrats 5.4, point 13) : l'app ouvre un modèle non enregistré fait d'après le modèle du catalogue qu'elle a déclaré ; un modèle
  // grisé dit pourquoi (accès, app à installer, extension, app qui ne sait pas encore le faire).
  openTemplate(entry) {
    const { c } = this;
    if (entry.greyed) { void c.unlock({ text: entry.reason, focus: entry.focus }); return; }
    if (entry.app === GUIDES_APP) { void newGuideDemo(c); return; } // un modèle du guide : le module de GFS l'écrit, aucune app n'est ouverte
    void this.openIn(entry.app, templateOpening(entry, this.#here()), 'ex.notice.template');
  }

  // « Insérer dans… » de la fiche d'une personne (contrats 5.4, point 16) : l'app s'ouvre avec la personne (`person` : { nom, email, titre, telephone, annuaire
  // }) ; une app qui ne sait pas encore la recevoir s'ouvre sur son modèle habituel et le dit. Rend vrai quand l'ouverture est partie vers l'app.
  openPerson(appId, person) {
    return this.openIn(appId, personOpening(person), 'ex.notice.person');
  }

  // « Réserver » de la fiche d'une salle libre (contrats 5.4, point 22) : l'app s'ouvre avec la salle et le créneau (`reservation` : { lieu: { nom, table,
  // ligne }, debut, fin }) ; une app qui ne sait pas encore les recevoir s'ouvre sur son modèle habituel et le dit. Rend vrai quand l'ouverture est partie vers
  // l'app.
  openReservation(appId, reservation) {
    return this.openIn(appId, reservationOpening(reservation), 'ex.notice.reservation');
  }

  // « Importer » (contrats 5.4, point 1) : la personne choisit le fichier dans le sélecteur de GFS (ouvert ici, dans son geste), puis l'app le reçoit avec
  // l'ouverture et en fait un modèle vierge. Annuler le sélecteur ne change rien ; un fichier qui n'est pas du format est dit sans ouvrir l'app.
  async importFile(entry) {
    const { c } = this;
    if (entry.action === 'receive') { await c.otherDocuments.receive(); return; } // « D'un autre document Grist… » : recevoir un partage
    if (entry.app === FILES_APP) { await c.kept.importFile(entry); return; } // GFS garde ce format lui-même : aucune app n'est ouverte
    if (entry.greyed) { void c.unlock({ text: entry.reason || entry.hint, focus: entry.focus }); return; }
    // les anciens formats du même logiciel y figurent : la personne voit son `.doc` et sa fenêtre lui dit quoi faire
    const file = await pickFile(c.doc, pickerAccept(entry));
    if (!file) return;
    const verdict = await judgePicked(file, entry);
    if (verdict.kind !== 'ok') { await this.#refusePicked(entry, file, verdict); return; }
    void this.openIn(entry.app, importOpening(entry, file, this.#here()), 'ex.notice.import');
  }

  // « Ouvrir comme document » (js/shell/document-entry.js) : le PDF converti en fichier Word s'ouvre dans l'app qui reçoit le Word, comme si la personne
  // l'avait choisi dans « Importer » (le même appel `ouvrir`, le même fichier du navigateur) ; GFS n'écrit rien dans le document Grist (c'est l'app qui range
  // ce qu'elle a reçu : Publipostage+ le nomme d'après le fichier et l'enregistre aussitôt). Rend vrai quand le document s'est ouvert, faux quand l'app ne le
  // reçoit pas (absente, grisée) ou que la personne a annulé dans l'app.
  openDocumentFile(file) {
    const { c } = this;
    const entry = wordEntryOf(c.importTypes());
    if (!entry) { c.notice(c.t('pdoc.noApp')); return Promise.resolve(false); }
    if (entry.greyed) { void c.unlock({ text: entry.reason || entry.hint, focus: entry.focus }); return Promise.resolve(false); }
    return this.openIn(entry.app, importOpening(entry, file, this.#here()), 'ex.notice.import');
  }

  // Un fichier choisi qui n'est pas du format (« Tous les fichiers » du sélecteur), ou un ancien format d'Office (`.doc`) : « jamais d'impasse » (décision du
  // porteur du 04/12) : la fenêtre dit pourquoi et son bouton rouvre le sélecteur ; « Annuler » laisse la personne où elle était.
  async #refusePicked(entry, file, verdict) {
    const { c } = this;
    const legacy = verdict.kind === 'legacy';
    await redirect({ ask: opts => c.ask(opts), t: c.t, go: () => this.importFile(entry),
      title: c.t(legacy ? 'ex.import.legacyTitle' : 'ex.import.wrongTitle'),
      message: legacy ? legacyText(c.t, file.name, verdict.legacy) : c.t('ex.import.wrong',
        { name: file.name, format: entry.label, extensions: entry.extensions.join(', ') }),
      label: c.t(legacy ? 'ex.imp.pickConverted' : 'ex.imp.pickOther') });
  }

  // Rend `true` quand l'ouverture est partie vers l'app (ou qu'elle l'a faite), `false` quand l'app n'a pu être activée ou que la personne a annulé dans l'app
  // (l'appel `ouvrir` d'une app attend ce résultat).
  async openIn(appId, opening, noticeKey) {
    // Les états de passage d'une ouverture (l'explorateur qui se ferme alors que l'app montre encore l'ancien fichier) ne sont pas des endroits pour les
    // flèches « précédent / suivant » : l'endroit se note une fois, à la fin (js/broker/place-moves.js).
    const release = this.c.resume ? this.c.resume.places.hold() : () => {};
    try { return await this.#openIn(appId, opening, noticeKey); } finally { release(); }
  }

  async #openIn(appId, opening, noticeKey) {
    const { c } = this;
    // une autre app : la première s'enregistre ou pose sa question avant de partir
    if (!(await this.leave((opening && opening.raison) || 'ouvrir', appId))) return false;
    // L'app déjà ouverte a lu son contexte : elle n'y relira pas l'ouverture, GFS la lui dit par l'appel `ouvrir` (contrats 5.4, point 1).
    // Sinon (une autre app, ou celle-ci qui démarre) l'ouverture part dans le contexte qu'elle va demander.
    const running = c.isOpen(appId) && c.contextServed;
    if (!c.activate(appId, opening)) return false;
    c.hideExplorer();
    // ouvrir un fichier précis, en créer un vierge (« Nouveau »), en créer un d'après un fichier (« Importer ») ou un modèle de départ, ou le lire
    const knows = acceptsOpening(c.manifestOf(appId), openingKind(opening));
    if (!knows) c.notice(c.t(noticeKey, { app: c.appName(appId) }));
    const session = c.session;
    const asked = running && knows ? this.#askToOpen(session, opening, noticeKey) : true;
    // une création (« Nouveau », un modèle de départ, « Importer ») retient le dossier où l'app rangera son fichier neuf ; tout autre geste l'oublie. Elle se
    // retient AVANT la réponse de l'app : une app déjà ouverte ne répond à `ouvrir` qu'une fois son fichier écrit quand elle demande d'abord un nom
    // (Calendrier+ : « Nouvel agenda »), et ce fichier-là serait resté à la racine.
    const waiting = this.created.opened(appId, knows ? opening : null, session, asked);
    // le fichier part une seule fois, avec l'appel : une réouverture de l'app (`activate` avec l'ouverture gardée) ne le reprend pas
    if (running && carriesFile(opening)) c.opening = null;
    const opened = await asked;
    // « Ouverts » n'apprend que ce que l'app a ouvert (pas un refus de la personne, ni une app qui ne connaît pas l'appel)
    if (opened && knows) this.#remember(appId, opening, session);
    if (!opened) this.created.abandon(waiting); // la personne a annulé dans l'app : aucun fichier n'est attendu
    return opened;
  }

  // La vue « Ouverts » (js/explorer/opened-files.js) : un fichier précis ouvert dans l'app entre dans la liste et c'est lui qu'elle affiche ; un fichier vierge
  // (« Nouveau ») ou d'après un autre (« Importer ») n'en est pas un, et l'app n'affiche plus aucun fichier de la liste. Un fichier que GFS garde et fait lire
  // a sa propre entrée (`#openKept`).
  #remember(appId, opening, session) {
    const file = opening && opening.fichier;
    if (file && file.id !== undefined && file.id !== null) this.c.opened.add(fileKey(appId, file.id), session);
    else this.c.opened.none();
  }

  // Quitter l'app active pour une autre (contrats 5.4, point 3) : GFS lui demande de se fermer ; elle enregistre ou pose sa question, derrière l'explorateur
  // qu'on referme pour qu'elle se voie.
  // `false` : la personne reste (elle a annulé dans l'app, ou n'a pas voulu fermer) ou a fait autre chose entre-temps. Une app qui n'a pas demandé son contexte
  //   n'a encore rien à enregistrer. Rien à demander quand la même app reste ou que l'app visée ne peut être activée (l'app active resterait alors en place :
  //   elle n'a rien arrêté). Une app qui a dit oui puis reste (la personne est revenue à l'explorateur) reçoit « rester ».
  async leave(reason, target) {
    const { c } = this;
    if (!c.session || c.session.id === target || !c.contextServed || !c.openable(target)) return true;
    return this.#askToLeave(reason);
  }

  // Recharger l'app active (contrats 5.4, point 27) : la même demande de fermeture, sans qu'une autre app la remplace ; vrai quand l'app s'en va et que GFS
  // peut la rouvrir.
  leaveToReload() {
    const { c } = this;
    return !c.session || !c.contextServed ? Promise.resolve(true) : this.#askToLeave('rechargement');
  }

  async #askToLeave(reason) {
    const { c } = this;
    const session = c.session;
    const run = ++this.#leaveRun;
    c.hideExplorer();
    const app = c.appName(session.id);
    const where = () => (session !== c.session ? 'gone' : run === this.#leaveRun ? 'now' : 'moved');
    return leaveApp(session, reason, { offer: fault => c.ask(leaveQuestion({ t: c.t, app, fault })), where });
  }

  // Un annuaire du document (js/annuaire/) : sa fenêtre s'ouvre sur lui, par-dessus l'explorateur ; elle ne change pas l'app active.
  async #openAnnuaire(file) {
    await openAnnuaire(this.c, Number(file.id));
    return true;
  }

  // Un guide du document (js/guide/) : sa fenêtre s'ouvre sur lui, par-dessus l'explorateur ; elle ne change pas l'app active.
  async #openScript(file) {
    await openScript(this.c, Number(file.id));
    return true;
  }

  async #openGuide(file) {
    await openGuide(this.c, Number(file.id));
    return true;
  }

  // Un fichier que GFS garde (contrats 5.4, point 8) : lu dans l'app qui sait le lire, une fois ses octets chargés ; l'app pas prête dit ce qui la débloque ;
  // aucune app qui le lise, il se télécharge.
  async #openKept(file) {
    const { c } = this;
    const reader = c.readerOf(file);
    if (!reader) { await c.kept.open(file); return false; }
    if (reader.lock) { await c.unlock(reader.lock); return false; }
    const bytes = await c.kept.load(file);
    const opened = Boolean(bytes) && (await this.openIn(reader.app, readOpening(file, bytes, c.explorer.state.path), 'ex.notice.read'));
    if (opened) c.opened.add(file.key, c.session);
    return opened;
  }

  // Une pièce jointe PDF de Grist (dossier « Pièces jointes de Grist ») lue dans l'app qui lit les PDF : même ouverture qu'un PDF que GFS garde (contrats 5.4,
  // point 8), avec la clé de lecture négative de la pièce (js/broker/reading.js). `file` : le `File` des octets, que le dossier a téléchargé. Le dossier de
  // l'ouverture est la racine : le dossier « Table/Colonne » de la vue n'est pas un dossier de GFS. Rien n'entre dans « Ouverts » : la pièce n'est pas une
  // ligne.
  readPiece(reader, attachment, file) {
    return this.openIn(reader.app, readOpening({ id: pieceReadingId(attachment), type: 'pdf' }, file, ''), 'ex.notice.read');
  }

  // L'app ouvre le fichier elle-même, après sa propre question d'enregistrement : `{ ouvert: false }` veut dire que la personne a annulé, GFS n'ajoute rien.
  // Une app qui ne connaît pas l'appel (GFS_INCONNU) reçoit la phrase provisoire ; une autre erreur est dite avec son texte.
  async #askToOpen(session, opening, noticeKey) {
    const { c } = this;
    try {
      const answer = await session.openFile(opening);
      return Boolean(answer && answer.ouvert);
    } catch (error) {
      if (session !== c.session) return false; // l'app a été fermée ou remplacée pendant l'attente : plus rien à dire
      const app = c.appName(session.id);
      if (error && error.code === ERR.INCONNU) c.notice(c.t(noticeKey, { app }));
      else c.notice(c.t('ex.notice.openFailed', { app, reason: String((error && error.message) || '').slice(0, 120) }));
      return false;
    }
  }
}
