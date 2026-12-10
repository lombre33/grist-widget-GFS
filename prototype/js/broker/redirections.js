// Les gestes « jamais d'impasse » (contrats 5.4, points 23 à 27 ; règle du porteur du 04/12, « toujours un bouton pour le rediriger entre les apps », puis son
// « Tous, d'affilée » du 10/12) : une phrase de l'app qui renvoie la personne vers GFS (« changez la langue dans GFS », « déplacez le document depuis la liste
// », « ouvrez Calendrier+ dans ce document », « rechargez la page ») a son bouton, et ce bouton appelle GFS. Ce module lit les cinq demandes (sans effet de
// bord pour la forme) et mène les appels ; le contrôleur lui prête ce qu'il sait faire (ses fenêtres, l'explorateur, l'ouverture et la réouverture d'une app)
// par l'objet `host` : ni lui ni ce module ne connaît le code d'une app. Le sixième geste, `creerLieux`, vit avec `creerAnnuaire` (js/broker/links.js).
//
// Aucune de ces demandes ne lit ni n'écrit rien dans Grist : elles ouvrent une fenêtre ou un endroit de GFS, que la personne mène elle-même. Aucune ne demande
// de déclaration à l'app (comme `installer`) ; celles qui montrent des fichiers demandent l'accès complet, comme `ouvrir`.

import { ERR, Refus } from './filter.js';
import { readOpen } from './links.js';

export const SECTIONS = Object.freeze(['langue', 'theme']);
const NAME_MAX = 64;

const refuse = message => new Refus(ERR.REFUSE, message);

// `reglages { section }` (5.4, point 23) -> 'langue' | 'theme'. Une autre section : GFS_REFUSE, avec la liste.
export function readSection(args) {
  const section = args && typeof args === 'object' ? args.section : undefined;
  if (!SECTIONS.includes(section)) throw refuse(`reglages : section doit valoir ${SECTIONS.map(name => `« ${name} »`).join(' ou ')}.`);
  return section;
}

// `ouvrirApp { app }` (5.4, point 25) -> l'identifiant de l'app.
export function readApp(args) {
  const app = args && typeof args === 'object' ? args.app : undefined;
  if (typeof app !== 'string' || app.trim() === '' || app.length > NAME_MAX) throw refuse('ouvrirApp : { app } est attendu (l\'identifiant d\'une app).');
  return app.trim();
}

export class Redirections {
  #host;
  #asking = false; // une fenêtre de GFS est ouverte pour une app (« Langue », « Thème », « Apps et extensions »)

  // host : { session(), fullAccess(), t(clé, vars), notice(texte), appById(id), appName(id), lockOf(fichier), unlock(grisé) -> Promise, openTheme() -> Promise
  //   (la
  //   fenêtre « Thème », réglée à sa fermeture), openLanguage() -> Promise (« Langue »), openModules() -> Promise (« Apps et extensions »), openApp(id) ->
  //   Promise<booléen> (l'app s'ouvre sans consigne : celle d'avant s'enregistre d'abord), showExplorer(), refreshFiles() -> Promise, files() (ceux que
  //   l'explorateur montre), showFile(fichier) (l'explorateur va au dossier du fichier et choisit sa ligne), leaveToReload() -> Promise<booléen> (l'app active
  //   est priée de se fermer pour se rouvrir : vrai quand elle part), reopen(id) (le
  //   cadre est refait, avec de quoi retrouver le document : raison `rechargement`) }
  constructor(host) { this.#host = host; }

  // Les appels de l'app à GFS, pour la table des poignées de l'enveloppe (5.1).
  handlers(session) {
    return { reglages: args => this.settings(session, args), ouvrirApps: () => this.openApps(session), ouvrirApp: args => this.openApp(session, args),
      montrer: args => this.show(session, args), recharger: () => this.reload(session) };
  }

  // L'app qui a demandé a été fermée ou remplacée pendant l'attente : rien ne se fait (sa réponse n'a plus de destinataire).
  #stillActive(session) {
    if (session !== this.#host.session()) throw new Refus(ERR.INACTIF, 'L\'app n\'est plus active.');
  }

  // Une fenêtre de GFS par-dessus l'app, la promesse tenue jusqu'à sa fermeture ; une seule à la fois pour les apps (deux clics ne posent qu'une demande côté
  // kit, mais deux apps ou deux gestes se refusent).
  async #window(name, open) {
    if (this.#asking) throw refuse(`${name} : une fenêtre de GFS est déjà ouverte pour une app.`);
    this.#asking = true;
    try { await open(); } finally { this.#asking = false; }
  }

  // ---------- reglages ----------

  // `reglages { section }` (5.4, point 23) -> { ferme: true } : « Langue » ou « Thème » s'ouvre par-dessus l'app, qui reste en place ; la promesse se tient
  // jusqu'à la fermeture de la fenêtre. Ce que la personne y choisit arrive à l'app par ses événements (`langue`, `ambiance`).
  async settings(session, args) {
    const section = readSection(args);
    await this.#window('reglages', () => (section === 'theme' ? this.#host.openTheme() : this.#host.openLanguage()));
    this.#stillActive(session);
    return { ferme: true };
  }

  // `ouvrirApps {}` (5.4, point 24) -> { ferme: true } : la fenêtre « Apps et extensions » s'ouvre, sans ligne choisie (l'appel `installer` s'ouvre sur celle
  // d'une extension : point 4).
  async openApps(session) {
    await this.#window('ouvrirApps', () => this.#host.openModules());
    this.#stillActive(session);
    return { ferme: true };
  }

  // ---------- ouvrirApp ----------

  // `ouvrirApp { app }` (5.4, point 25) -> { ouvert } : l'app du catalogue s'ouvre dans ce document, sans fichier, sur son accueil (son ordre habituel,
  // contrats 5.2, point 3) ; celle qui demandait s'enregistre d'abord et s'en va (une seule app à la fois, 1.4). Une app non installée, ou dont l'extension est
  // éteinte, ouvre la fenêtre des apps sur sa ligne (comme `ouvrir`, point 7), et l'appel attend. Les refus ont leur code : GFS_REFUSE (forme), GFS_ACCES,
  // GFS_INTROUVABLE (GFS ne connaît pas l'app), GFS_ANNULE (la personne ne l'a pas débloquée). `{ ouvert: false }` : la personne a annulé dans l'app.
  async openApp(session, args) {
    const id = readApp(args);
    const host = this.#host;
    if (!host.appById(id)) throw new Refus(ERR.INTROUVABLE, `GFS ne connaît pas l'app « ${id} ».`);
    if (!host.fullAccess()) throw new Refus(ERR.ACCES, host.t('gfs.needsFullAccess'));
    if (id === session.id) return { ouvert: true }; // elle est déjà là : rien à ouvrir, rien à refuser
    const target = { app: id, known: true, typeInfo: { extension: null } };
    if (host.lockOf(target)) {
      await host.unlock(host.lockOf(target));
      this.#stillActive(session);
      const still = host.lockOf(target);
      if (still) throw new Refus(ERR.ANNULE, still.text);
    }
    return { ouvert: await host.openApp(id) };
  }

  // ---------- montrer ----------

  // `montrer { app, fichier: { id, type } }` (5.4, point 26) -> { montre: true } : l'explorateur s'ouvre sur le dossier du fichier, la ligne choisie ; l'app
  // reste en place derrière lui. Un fichier qui n'est plus dans la liste est dit à la personne (GFS_INTROUVABLE), comme pour `ouvrir`.
  async show(session, args) {
    const want = readOpen(args, 'montrer');
    const host = this.#host;
    if (!host.fullAccess()) throw new Refus(ERR.ACCES, host.t('gfs.needsFullAccess'));
    host.showExplorer();
    await host.refreshFiles(); // la liste que l'explorateur montre est celle d'à l'instant : le fichier qu'on vient d'écrire y est
    this.#stillActive(session);
    const file = host.files().find(item => item.app === want.app && item.id === want.id && item.type === want.type);
    if (!file) {
      host.notice(host.t('link.gone', { app: host.appName(want.app) }));
      throw new Refus(ERR.INTROUVABLE, `Le fichier ${want.id} (${want.type}) n'est pas dans la liste de l'explorateur.`);
    }
    host.showFile(file);
    return { montre: true };
  }

  // ---------- recharger ----------

  // `recharger {}` (5.4, point 27) -> { recharge: false } quand la personne reste ; sinon le cadre de l'app est refait et la réponse ne revient pas (comme
  // `ouvrir` vers une autre app). L'app s'enregistre d'abord par l'appel `fermer` (raison `rechargement`, point 3) : GFS ne ferme rien sans son oui. L'app qui
  // déclare `ouverture.rechargement` retrouve le document qu'elle montrait (5.2, point 3) ; les autres, ce que `c.opening` valait à leur première ouverture.
  async reload(session) {
    const host = this.#host;
    this.#stillActive(session);
    if (!(await host.leaveToReload())) return { recharge: false };
    this.#stillActive(session);
    host.reopen(session.id);
    return { recharge: true };
  }
}
