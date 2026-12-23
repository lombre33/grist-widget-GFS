// La barre de GFS au-dessus de l'app ouverte, et ce qui en dépend, montés pour le contrôleur (js/controller.js) : la barre (js/shell/dock.js), le bouton
// « LanguageTool », la ligne de travail (contrats 4.5) et la liste des fichiers ouverts. Sortis du contrôleur pour qu'il reste sous les 600 lignes de code de
// l'outil d'audit. Comme js/broker/entries.js, ce module reçoit le contrôleur et lui pose ce qu'il monte (`correcteurs`, `dock`, `langtool`, `workControl`,
// `openedBar`).

import { Dock } from './dock.js';
import { Correcteurs } from './correcteurs.js';
import { WorkControl } from '../apps/work-control.js';
import { OpenedBar } from '../explorer/opened-bar.js';
import { openAnnuaire } from './annuaire-entry.js';
import { openGuide } from './guide-entry.js';
import { openAtelier } from './atelier-entry.js';
import { openConsole } from './console-entry.js';
import { bindSteps, followSteps, paintStep } from './place-steps.js';
import { NewTab } from '../broker/new-tab.js';
import { setInert } from '../ui/modal.js';
import { reopenApp } from './redirect-assembly.js';

// Les cadres des apps ne reçoivent ni clic ni clavier tant que l'explorateur les recouvre. Une fenêtre ouverte depuis l'explorateur (l'annuaire des lieux) les
// tient aussi : `setInert` laisse la fenêtre garder le fond inerte et lui fait reprendre l'état donné ici à sa fermeture (« Réserver » ouvre l'app pendant que
// la fenêtre est ouverte).
export const coverFrames = (frames, covered) => setInert(frames, covered);

// Le bouton « LanguageTool » (contrats 5.2, point 13) : le bouton de la barre coupe ou rallume ; la ligne du menu « Réglages » le met dans la barre ou l'en
// retire. Un navigateur qui refuse de retenir le choix le garde pour la page, et GFS le dit. Quand ce que les apps doivent faire change, l'app ouverte le sait
// (événement `correcteurs`).
//
// x : { correcteurs (js/shell/correcteurs.js), dock, session() (l'app ouverte, ou null), notice(texte), t }
export class LangtoolBar {
  #x;

  constructor(x) { this.#x = x; }

  toggle() {
    const x = this.#x;
    if (!x.correcteurs.toggleCut()) x.notice(x.t('lang.notKept'));
  }

  choose() {
    const x = this.#x;
    if (!x.correcteurs.setShown(!x.correcteurs.state.shown)) x.notice(x.t('lang.notKept'));
  }

  // L'état a changé (un geste, ou un autre onglet de la personne) : la barre le montre, et l'app ouverte n'est prévenue que si ce qu'elle doit faire a changé.
  sync(state, before) {
    const x = this.#x;
    x.dock.setLt(state);
    const session = x.session();
    if (state.coupes !== before.coupes && session) session.sendCorrecteurs({ coupes: state.coupes });
  }
}

// Les flèches « précédent / suivant » (js/shell/place-steps.js) : celles de la barre et celles de l'explorateur suivent le même historique des endroits
// (js/broker/place-moves.js, tenu par la reprise).
function buildSteps(c) {
  const moves = c.resume.places;
  const [back, forward] = c.explorer.root.querySelectorAll('.ex-steps .tb');
  const shared = { moves, t: c.t, files: () => (c.explorer ? c.explorer.files : []), appName: c.appName, notice: text => c.notice(text), host: c.$('stage') };
  bindSteps({ back: c.$('floater-back'), forward: c.$('floater-forward'), side: () => c.dock.menuSide, ...shared });
  bindSteps({ back, forward, ...shared });
  followSteps(moves, [(canBack, canForward) => c.dock.setSteps(canBack, canForward),
    (canBack, canForward) => { paintStep(back, canBack); paintStep(forward, canForward); }]);
}

// Les points de sécurité à régler (js/controller.js `countSecurity`) : le point rouge de « Réglages », sur la barre des modules de l'explorateur et sur la
// barre posée sur une app.
export function showRisk(c) {
  c.dock.setRisk(c.securityCount);
  if (c.explorer) c.explorer.setRisk(c.securityCount);
}

// La barre au-dessus de l'app ouverte : ses boutons ouvrent l'explorateur, les modules et le menu « Réglages » ; quand ce qu'elle recouvre change, l'app
// ouverte le sait (événement `barre`, contrats 5.2, point 7).
export function buildDock(c) {
  c.correcteurs = new Correcteurs({ win: window }); // deux choix retenus sur ce navigateur, dits aux apps (js/shell/correcteurs.js, contrats 5.2, point 13)
  c.dock = new Dock({
    root: c.$('floaters'), stage: c.$('stage'), onFiles: () => c.showExplorer(), onOpened: () => c.openedBar.show(),
      onApps: () => void c.openModules(), onWork: () => void c.workControl.open(), onAnnuaire: () => void openAnnuaire(c), onGuide: () => void openGuide(c),
        onAtelier: () => void openAtelier(c), onConsole: () => void openConsole(c), onLt: () => c.langtool.toggle(), settings: () => c.settingsMenu(),
    onNotKept: () => c.notice(c.t('lang.notKept')),
  });
  c.langtool = new LangtoolBar({ correcteurs: c.correcteurs, dock: c.dock, session: () => c.session, notice: text => c.notice(text), t: c.t });
  c.dock.setLt(c.correcteurs.state);
  c.correcteurs.onChange((state, before) => c.langtool.sync(state, before));
  // La ligne de travail (contrats 4.5) : une autre table rouvre l'app active, qui la reçoit dès son démarrage.
  c.workControl = new WorkControl({
    port: c.port, state: c.state, dock: c.dock, container: c.$('stage'), t: c.t, appName: c.appName, manifests: c.manifests,
    session: () => c.session, inertTargets: c.inertTargets, notice: text => c.notice(text),
    reopen: id => reopenApp(c, id), hidden: () => c.doc.hidden,
  });
  // Le 5e bouton : les fichiers ouverts (js/explorer/opened-bar.js), qu'on retrouve d'un clic sans repasser par l'explorateur.
  c.newTab = new NewTab(c); // un fichier ou un dossier dans un nouvel onglet du navigateur (js/broker/new-tab.js), pour l'explorateur et la barre
  c.openedBar = new OpenedBar({
    opened: c.opened, files: () => (c.explorer ? c.explorer.files : []), session: () => c.session, dock: c.dock, t: c.t,
      appName: c.appName,
    open: file => c.openings.openFile(file), newTab: file => c.newTab.openFile(file), showExplorer: () => c.showExplorer(), notice: text => c.notice(text),
    container: () => c.$('stage'), inertTargets: c.inertTargets,
  });
  c.dock.relabel(c.t);
  c.workControl.relabel();
  c.dock.onChange(barre => { if (c.session) c.session.sendBar(barre); });
  buildSteps(c);
}
