// Une app ouverte : son sous-cadre, sa conversation, ce que Grist lui dit. Une seule à la fois est reliée à Grist (contrats 1.4).

import { AppPeer } from './rpc.js';
import { EnvelopePeer, isEnvelope } from './envelope.js';
import { makePolicy, lowestAccess, levelOf } from './filter.js';
import { optionsFor, contentChanged } from './options-slice.js';
import { makeCallHandler } from './broker.js';
import { frameUrl, buildFrame, sandboxFor } from './frames.js';
import { label } from '../apps/manifest.js';

const READY_TIMEOUT_MS = 15000;
const REVEAL_TIMEOUT_MS = 4000;

export class AppSession {
  #frame = null;
  #peer = null;
  #envelope = null;
  #savedCount = 0; // les événements `reglages` envoyés : une annonce d'ouverture qui arrive après l'un d'eux est dépassée
  #unsubscribe = null;
  #timers = [];
  #leavers = [];
  #shown = true;
  #lastContent;
  #pinnedUrl = null; // la copie figée de l'app, tant que le site vivant n'a pas répondu : c'est là qu'on se replie
  #gaveUp = false; // l'app n'a rien dit après le délai, copie figée comprise : « ne répond pas »
  #behind = false; // voir `behind`

  // ctx : { entry, manifest, catalogue, state, port, router, container, readonly, preferences, base, live, lang, onStatus, envelopeHandlers(session),
  //   authorize(manifest, opens), agreeTables(session, noms) (l'import en coulisse : js/broker/quiet-import.js), viewOptions, onApplied(session, actions,
  //   result) (un lot que l'app a écrit est appliqué : js/broker/created-files.js) }
  constructor(ctx) {
    this.ctx = ctx;
    this.manifest = ctx.manifest;
    this.id = ctx.manifest.id;
    this.source = ctx.live && ctx.entry.site ? 'live' : 'pinned'; // où l'app est servie : son site en ligne, ou la copie figée de GFS
    this.access = lowestAccess(ctx.manifest.permissions.acces, ctx.state.grantedAccess);
    this.policy = makePolicy(ctx.manifest, ctx.catalogue);
    this.hasCustomOptions = false;
    this.visible = false;
  }

  // Un appel refusé est dit dans la console (avertissement) : c'est ce que lit l'auteur d'une app pour compléter son manifeste.
  #reporting(handler) {
    return async call => {
      try {
        return await handler(call);
      } catch (error) {
        if (error && /^GFS_/.test(error.code || '')) console.warn(`GFS : ${this.id} : ${call.iface}.${call.meth} refusé (${error.code}) : ${error.message}`);
        throw error;
      }
    };
  }

  get frameWindow() { return this.#frame && this.#frame.contentWindow; }
  get frameElement() { return this.#frame; }
  // Ce qui doit disparaître quand l'app se cache derrière l'explorateur ou se ferme (le lecteur de vidéos, contrats 5.2 point 11).
  onLeave(listener) { this.#leavers.push(listener); }
  get isReady() { return Boolean(this.#peer && this.#peer.isReady); }
  // Vrai tant qu'une app muette n'a pas fini par répondre : la rouvrir la relance (le cadre muet ne se réutilise pas), au lieu de laisser la personne devant
  // « ne répond pas ».
  get gaveUp() { return this.#gaveUp && !this.isReady; }

  open() {
    const { ctx } = this;
    const env = {
      policy: this.policy, port: ctx.port, level: this.access, readonly: ctx.readonly,
      declared: this.policy.reglages, onConfigure: settings => { this.hasCustomOptions = Boolean(settings.hasCustomOptions); },
      authorize: ctx.authorize ? opens => ctx.authorize(this.manifest, opens) : undefined,
      agreeTables: ctx.agreeTables ? names => ctx.agreeTables(this, names) : undefined,
      viewOptions: ctx.viewOptions, onSaved: saved => this.sendSaved(saved),
      onApplied: (actions, result) => { if (ctx.onApplied) ctx.onApplied(this, actions, result); },
    };
    this.#peer = new AppPeer({
      send: msg => this.frameWindow.postMessage(msg, '*'),
      onCall: this.#reporting(makeCallHandler(env)),
      onMessage: data => this.#onAppMessage(data),
      onReady: () => this.#onReady(),
    });
    const where = { entry: ctx.entry, manifest: this.manifest, access: this.access, readonly: ctx.readonly, preferences: ctx.preferences, base: ctx.base,
      copies: ctx.copies, whiteLabel: ctx.whiteLabel };
    const live = this.source === 'live';
    const url = frameUrl({ ...where, live });
    if (live) this.#pinnedUrl = frameUrl({ ...where, live: false });
    // Les messages propres à GFS (contrats 5.1) passent par le même canal, mais jamais par la même file : ils n'attendent pas le `ready` de l'app.
    this.#envelope = new EnvelopePeer({ send: msg => this.frameWindow.postMessage(msg, '*'), handlers: ctx.envelopeHandlers(this) });
    this.#frame = buildFrame(url, label(this.manifest.nom, ctx.lang), sandboxFor(ctx.entry));
    this.#frame.classList.add('app-frame--hidden');
    ctx.container.append(this.#frame);
    // Le routeur reconnaît la fenêtre dès que l'élément est dans la page : avant le premier message de l'app.
    ctx.router.setActive(this.frameWindow, data => this.#fromApp(data));
    this.#unsubscribe = ctx.state.subscribe((kind, message) => this.#fromGrist(kind, message));
    ctx.onStatus('loading', this);
    this.#timers.push(setTimeout(() => this.#onSlow(), READY_TIMEOUT_MS));
  }

  // Le site vivant n'a pas dit `ready` à temps (pas en ligne, ou injoignable) : GFS ouvre la copie figée de l'app, dans le même cadre, et le dit. Sans copie à
  // ouvrir, ou si la copie tarde aussi, c'est le « ne répond pas » de toujours (contrats 1.4, point 2).
  #onSlow() {
    if (this.isReady || !this.#frame) return;
    // La cause est dans la console du cadre de l'app (une politique de sécurité qui refuse le script de Grist, un fichier qui manque) : GFS dit seulement où il
    // a attendu.
    console.warn(
      `GFS : ${this.id} : pas de « prête » en ${READY_TIMEOUT_MS / 1000} s sur ${this.source === 'live' ? 'le site en ligne' : 'la copie figée'} (${this.#frame.src.replace(/\?.*/, '')})`);
    if (!this.#pinnedUrl) { this.#gaveUp = true; this.ctx.onStatus('timeout', this); return; }
    const url = this.#pinnedUrl;
    this.#pinnedUrl = null;
    this.source = 'pinned';
    this.#frame.src = url;
    this.ctx.onStatus('fallback', this);
    this.#timers.push(setTimeout(() => this.#onSlow(), READY_TIMEOUT_MS));
  }

  // Un message de l'app, déjà attribué à son cadre par le routeur : l'enveloppe de GFS (sans `mtype`) ou le protocole des widgets.
  #fromApp(data) {
    if (isEnvelope(data)) this.#envelope.receive(data);
    else this.#peer.receive(data);
  }

  // L'événement `extensions` (contrats 5.2, point 2) : l'app le reçoit sans l'avoir demandé.
  sendExtensions({ extensions, bibliotheques, natives, secours }) {
    if (this.#envelope) this.#envelope.event('extensions', { extensions, bibliotheques, natives, secours });
  }

  // L'événement `barre` (contrats 5.2, points 2 et 7) : la barre de GFS a changé de bord, de taille, d'état (montrée, cachée) ; `null` quand rien ne recouvre
  // plus le cadre.
  sendBar(barre) {
    if (this.#envelope) this.#envelope.event('barre', { barre });
  }

  // L'événement `reglages` (contrats 7.3, point 5) : un réglage de l'app vient d'être écrit. `enregistres` vrai : il est dans la vue, rien à enregistrer dans
  // Grist ; faux : brouillon.
  sendSaved(saved) {
    this.#savedCount++;
    if (this.#envelope) this.#envelope.event('reglages', { enregistres: Boolean(saved) });
  }

  // La même annonce, d'avance, quand l'app demande son contexte (contrats 7.3, point 5) : une app qui rappelle « Enregistrer » ne sait rien avant son premier
  // réglage, et le dirait à tort au départ. GFS lit sa section (rien n'est écrit) et dit ce qu'il en attend ; une écriture qui passe avant la réponse dit mieux
  // (`#savedCount`), et quand GFS ne sait pas, il ne dit rien. Seulement pour une app qui a des réglages de vue à écrire, et jamais en lecture seule (rien ne
  // s'y écrit, ni dans la vue ni en brouillon).
  announceSaved() {
    const { viewOptions, readonly } = this.ctx;
    if (!viewOptions || readonly || !this.policy.reglages.size) return;
    const sent = this.#savedCount;
    viewOptions.expect().then(expected => { if (expected !== null && this.#savedCount === sent) this.sendSaved(expected); });
  }

  // L'événement `identite` (contrats 5.2, points 2 et 9) : GFS vient d'apprendre l'adresse e-mail de la personne après le `contexte` de l'app, qui l'avait
  // déclarée ; `null` quand elle ne vaut plus.
  sendIdentity(identite) {
    if (this.#envelope) this.#envelope.event('identite', { identite });
  }

  // L'événement `langue` (contrats 5.2, points 2 et 6) : la personne a changé la langue de GFS ; l'app le reçoit sans l'avoir demandé et décide comment suivre.
  // Le titre du cadre (ce que lit un lecteur d'écran) suit tout de suite ; le cadre lui-même n'est jamais rechargé par GFS.
  sendLanguage(language) {
    this.ctx.lang = language;
    if (this.#frame) this.#frame.title = label(this.manifest.nom, language);
    if (this.#envelope) this.#envelope.event('langue', { langue: language });
  }

  // L'événement `ambiance` (contrats 5.2, points 2 et 9) : la personne a changé l'ambiance ou la couleur de GFS, ou le mode (clair, sombre) a changé ; l'app le
  // reçoit sans l'avoir demandé et décide comment suivre. `null` : rien n'est choisi, l'app reprend ses propres couleurs. (Le `theme` de Grist, lui, est celui
  // du clair et du sombre de Grist : `#sendTheme`.)
  sendAmbiance(ambiance) {
    if (this.#envelope) this.#envelope.event('ambiance', { ambiance });
  }

  // L'événement `correcteurs` (contrats 5.2, points 2 et 13) : la personne a coupé ou rallumé LanguageTool par le bouton de la barre (ou l'a retiré de la
  // barre) ; l'app le reçoit sans l'avoir demandé et pose ou retire la marque sur ses zones de texte, sans que son cadre soit touché.
  sendCorrecteurs(correcteurs) {
    if (this.#envelope) this.#envelope.event('correcteurs', { correcteurs });
  }

  // L'app n'a pas dit `themeInitialized` : on la montre quand même après un délai (Grist fait de même avec un cadre qui tarde).
  #reveal() {
    if (this.visible || !this.#frame) return;
    this.visible = true;
    this.#frame.classList.remove('app-frame--hidden');
  }

  #onAppMessage(data) {
    if (data && data.message === 'themeInitialized') this.#reveal();
  }

  // Le rejeu de l'état à l'app qui devient prête (contrats 4.2, point 2) : réglages, thème, état de la table avec la ligne courante d'à présent.
  #onReady() {
    const { state } = this.ctx;
    if (state.options) this.#sendOptions(state.options, true);
    if (state.theme) this.#sendTheme(state.theme, true);
    if (state.table) this.#sendTable(state.tableNow(), true);
    this.ctx.onStatus('ready', this);
    this.#timers.push(setTimeout(() => this.#reveal(), REVEAL_TIMEOUT_MS));
  }

  #fromGrist(kind, message) {
    if (!this.isReady) return;
    if (kind === 'options') this.#sendOptions(message, false);
    else if (kind === 'theme') this.#sendTheme(message, false);
    else if (kind === 'table') this.#sendTable(message, false);
    else if (kind === 'record' && levelOf(this.access) >= levelOf('read table')) {
      this.#peer.postMessage({ tableId: message.tableId, rowId: message.rowId, dataChange: false });
    }
  }

  // La tranche de l'app et le lien « Select by » de la section : un changement de l'un ou de l'autre est transmis, le reste des réglages jamais (contrats 4.2,
  // point 3).
  #sendOptions(message, fromReady) {
    const content = optionsFor(message, this.policy.reglages);
    if (!fromReady && !contentChanged(this.#lastContent, content)) return;
    this.#lastContent = content;
    this.#peer.postMessage({ options: content.options, settings: { accessLevel: this.access, linking: content.linking }, fromReady: fromReady || undefined });
  }

  #sendTheme(message, fromReady) {
    this.#peer.postMessage({ theme: message.theme, fromReady: fromReady || undefined });
  }

  #sendTable(message, replay) {
    if (levelOf(this.access) < levelOf('read table')) return;
    this.#peer.postMessage({ tableId: message.tableId, rowId: message.rowId, dataChange: true, mappingsChange: replay ? true : message.mappingsChange });
  }

  // GFS appelle une fonction que l'app a enregistrée (`print`, `editOptions`).
  callApp(name, args, timeoutMs) { return this.#peer.callApp(name, args, timeoutMs); }

  // L'app est déjà ouverte : GFS lui demande d'ouvrir ce fichier (contrats 5.4, point 1). Elle pose sa propre question d'enregistrement avant ; la réponse
  // `{ ouvert: true | false }` vient quand la personne a répondu, sans délai. Rejetée avec le code de l'app si elle ne connaît pas l'appel.
  openFile(opening) { return this.#envelope.call('ouvrir', opening); }

  // GFS va quitter l'app pour une autre : elle enregistre ou pose sa question, puis répond `{ ferme: true | false }` (contrats 5.4, point 3). Rejetée avec
  // `GFS_INCONNU` si l'app ne connaît pas l'appel.
  closeApp(reason) { return this.#envelope.call('fermer', { raison: reason }); }

  // L'app avait répondu `{ ferme: true }` et GFS ne la remplace finalement pas (la personne est revenue) : « tu restes », elle reprend ce que `fermer` avait
  // arrêté et répond `{ repris: true | false }` (contrats 5.4, point 3). Rejetée avec `GFS_INCONNU` si l'app ne connaît pas l'appel.
  stayApp(reason) { return this.#envelope.call('rester', { raison: reason }); }

  // Un fichier de l'app tient à plus qu'une ligne (contrats 2.4, `appel`) : GFS lui demande de fermer ce qui y est lié avant de le mettre à la corbeille
  // (`supprimer`, contrats 5.4, point 10), ou de le copier en entier (`dupliquer`, point 11). La réponse vient quand l'app a fini ; rejetée avec le code de
  // l'app, `GFS_INCONNU` si elle ne connaît pas l'appel, `GFS_INACTIF` si elle part avant de répondre.
  deleteFile(args) { return this.#envelope.call('supprimer', args); }

  copyFile(args) { return this.#envelope.call('dupliquer', args); }

  // L'app fabrique un fichier pour une autre app (`fabriquer`, contrats 5.4, point 20) : la réponse `{ fichier, nom?, modele? }` vient quand elle a fini, sans
  // délai ici (js/broker/fabrication.js pose les siens). Rejetée avec le code de l'app, `GFS_INCONNU` si elle ne connaît pas l'appel, `GFS_INACTIF` si son
  // cadre est détruit avant sa réponse.
  fabricate(args) { return this.#envelope.call('fabriquer', args); }

  // L'app reçoit une action qu'une autre lui demande d'écrire chez elle (`demande`, contrats 5.4, point 30) : la réponse `{ crees, refuses }` vient quand elle
  // a fini, sans délai ici (js/broker/fabrication.js pose les siens). Rejetée avec le code de l'app, `GFS_INCONNU` si elle ne connaît pas l'appel,
  // `GFS_INACTIF` si son cadre est détruit avant sa réponse.
  demand(args) { return this.#envelope.call('demande', args); }

  // L'app est-elle sous les yeux de la personne ? Faux tant que l'explorateur la cache (un appel du lecteur de vidéos qui arrive alors est ignoré).
  get shown() { return this.#shown; }

  // Démarrée derrière l'explorateur sans que la personne l'ait demandée (l'import en coulisse, js/broker/quiet-import.js) : vrai jusqu'à ce qu'on la montre.
  get behind() { return this.#behind; }

  markBehind() { this.#behind = true; }

  show(visible) {
    this.#shown = Boolean(visible);
    if (visible) this.#behind = false;
    if (this.#frame) this.#frame.classList.toggle('app-frame--behind', !visible);
    if (!visible) this.#leavers.forEach(listener => listener());
  }

  // Rend le clavier à l'app (au retour de l'explorateur) : `focus()` est permis sur une fenêtre d'une autre origine.
  focus() { try { this.frameWindow.focus(); } catch (e) { /* cadre disparu */ } }

  close() {
    this.#leavers.forEach(listener => listener());
    this.#timers.forEach(clearTimeout);
    this.#timers = [];
    if (this.#unsubscribe) this.#unsubscribe();
    if (this.#peer) this.#peer.close();
    if (this.#envelope) this.#envelope.close();
    this.ctx.router.clearActive();
    if (this.#frame) this.#frame.remove();
    this.#frame = null;
    this.#peer = null;
    this.#envelope = null;
  }
}
