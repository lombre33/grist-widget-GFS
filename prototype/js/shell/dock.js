// La barre de GFS au-dessus d'une app (cahier 6.3, contrats 5.2 point 7). Depuis le 23/12 elle porte les modules de la barre de l'explorateur
// (js/explorer/explorer-view.js `buildShell`), dans le même ordre et avec les mêmes icônes, sans leur nom (l'info-bulle le dit) : se déplacer (« Précédent »,
// « Suivant ») ; ce document (« Fichiers », « Fichiers ouverts » avec son nombre, la ligne de travail, contrats 4.5) ; les modules (« Apps », l'annuaire, le
// guide, l'Atelier PDF) ; puis « LanguageTool », que la personne ajoute par les réglages (contrats 5.2, point 13), et « Réglages », le même menu que dans
// l'explorateur : « Position de la barre » s'y range. Les boutons sont posés par-dessus le cadre de l'app, au bord que la personne choisit, centrés sur ce
// bord. Le cadre de l'app reste plein : la barre ne prend de place à personne, et dit à l'app ce qu'elle recouvre (`dock-state.js`). Le bord est retenu dans le
// `localStorage` de GFS (clé `gfs.barre`), comme la langue : jamais dans le document.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openMenu } from '../ui/menu.js';
import { StoredChoice, keyStore, watchKey } from './stored-choice.js';
import { paintStep } from './place-steps.js';
import { DockState, EDGES, DEFAULT_EDGE, STORAGE_KEY, barHandlers } from './dock-state.js';
import { markRisk } from './risk-mark.js';

// L'icône de chaque bord : un cadre dont le trait montre de quel côté est la barre.
const EDGE_ICONS = Object.freeze({ gauche: 'dock-left', haut: 'dock-top', droite: 'dock-right', bas: 'dock-bottom' });
// Où s'ouvrent les menus de la barre, pour ne pas la recouvrir : à côté d'une barre verticale, au-dessous ou au-dessus d'une barre horizontale.
const MENU_SIDE = Object.freeze({ gauche: 'right', droite: 'left', haut: 'below', bas: 'above' });

export class Dock {
  #root;
  #stage;
  #back;
  #forward;
  #files;
  #opened;
  #openedCount = 0;
  #apps;
  #work;
  #annuaire;
  #guide;
  #atelier;
  #console;
  #settings;
  #settingsItems;
  #risk = 0;
  #workTip = null;
  #lt;
  #ltState = { shown: false, coupes: false };
  #state;
  #t = key => key;
  #onNotKept;

  // root : l'élément de la barre, avec ses boutons ; stage : la scène (sa taille est celle du cadre de l'app) ; onFiles, onOpened, onApps, onWork, onAnnuaire,
  //   onGuide, onAtelier et onLt : les boutons qui font quelque chose ; settings() : les articles du menu « Réglages » (js/shell/settings-menu.js) ;
  //   onNotKept : le navigateur refuse de retenir le bord choisi (il vaut alors pour la page).
  constructor({ root, stage, onFiles, onOpened, onApps, onWork, onAnnuaire, onGuide, onAtelier, onConsole, onLt, settings, onNotKept, win = window }) {
    this.#root = root;
    this.#stage = stage;
    this.#back = root.querySelector('#floater-back');
    this.#forward = root.querySelector('#floater-forward');
    this.#files = root.querySelector('#floater-files');
    this.#opened = root.querySelector('#floater-opened');
    this.#apps = root.querySelector('#floater-apps');
    this.#work = root.querySelector('#floater-work');
    this.#annuaire = root.querySelector('#floater-annuaire');
    this.#guide = root.querySelector('#floater-guide');
    this.#atelier = root.querySelector('#floater-atelier');
    this.#console = root.querySelector('#floater-console');
    this.#lt = root.querySelector('#floater-lt');
    this.#settings = root.querySelector('#floater-settings');
    this.#settingsItems = settings;
    this.#onNotKept = onNotKept;
    const setting = new StoredChoice({ choices: EDGES, fallback: DEFAULT_EDGE, store: keyStore(win, STORAGE_KEY) });
    this.#state = new DockState({ setting, measure: () => this.#measure(), render: view => this.#render(view) });
    this.#files.addEventListener('click', onFiles);
    this.#opened.addEventListener('click', onOpened);
    this.#apps.addEventListener('click', onApps);
    this.#work.addEventListener('click', onWork);
    this.#annuaire.addEventListener('click', onAnnuaire);
    this.#guide.addEventListener('click', onGuide);
    this.#atelier.addEventListener('click', onAtelier);
    this.#console.addEventListener('click', onConsole);
    this.#lt.addEventListener('click', onLt);
    this.#settings.addEventListener('click', () => this.#openSettings());
    watchKey(setting, STORAGE_KEY, win);
    // La barre est centrée sur son bord : un cadre qui change de taille la déplace ; et la zone qu'elle dit à l'app est sa taille : l'accessibilité renforcée
    // (cibles de 36 px, css/acces.css) l'agrandit sans que le cadre bouge, la zone se relit donc aussi quand c'est la barre qui change de taille.
    if (win.ResizeObserver) {
      const observer = new win.ResizeObserver(() => { this.#paintSeparators(); this.#state.refresh(); });
      observer.observe(stage);
      observer.observe(root);
    }
  }

  get edge() { return this.#state.edge; }

  // Le côté où la barre ouvre ses menus (à côté d'un bouton, jamais dessus).
  get menuSide() { return MENU_SIDE[this.edge]; }
  barre() { return this.#state.barre(); }
  setPresent(present) { this.#state.setPresent(present); }
  mask(masked) { this.#state.mask(masked); }
  onChange(listener) { return this.#state.onChange(listener); }
  // Les appels de l'app pour la barre (contrats 5.1) : `barre.masquer`.
  handlers(appId) { return barHandlers(this.#state, appId); }

  // Les noms des boutons (l'info-bulle et le nom accessible : il n'y a pas d'autre texte) suivent la langue.
  relabel(t) {
    this.#t = t;
    this.#root.setAttribute('aria-label', t('gfs.title'));
    this.#name(this.#back, 'chev-left', t('pl.backTip'));
    this.#name(this.#forward, 'chev-right', t('pl.forwardTip'));
    this.#name(this.#files, 'folder', t('gfs.filesTip'));
    this.#paintOpened();
    this.#name(this.#work, 'work-row', this.#workTip || t('work.title'));
    this.#name(this.#apps, 'modules', t('gfs.appsTip'));
    this.#name(this.#annuaire, 'annuaire', t('an.tip'));
    this.#name(this.#guide, 'guide', t('gd.tip'));
    this.#name(this.#atelier, 'atelier', t('at.tip'));
    this.#name(this.#console, 'terminal', t('cs.tip'));
    this.#paintLt();
    this.#paintSettings();
  }

  // Les points de sécurité à régler : le point rouge de « Réglages », que le nom du bouton dit aussi (js/shell/risk-mark.js).
  setRisk(count) {
    this.#risk = count;
    this.#paintSettings();
  }

  #paintSettings() {
    this.#name(this.#settings, 'sliders', this.#t('set.tip'));
    markRisk(this.#settings, this.#risk, this.#t);
  }

  // Les flèches « précédent / suivant » (js/shell/place-steps.js) : grisées quand il n'y a rien avant ou après, jamais masquées.
  setSteps(canBack, canForward) {
    paintStep(this.#back, canBack);
    paintStep(this.#forward, canForward);
  }

  // La table de travail choisie, dite par l'info-bulle du bouton ; `active` : une table est choisie (le bouton est enfoncé), sinon la page décide.
  setWork(text, active) {
    this.#workTip = text;
    this.#name(this.#work, 'work-row', text);
    this.#work.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  // Le bouton « LanguageTool » : dans la barre seulement quand la personne l'a voulu (`shown`, grisé ou caché n'a pas de sens ici : le réglage le montre ou
  // non) ; enfoncé tant que LanguageTool travaille dans les apps, relevé quand il est coupé. Le nom dit l'état, l'info-bulle ce qu'un clic fait.
  setLt(state) {
    this.#ltState = state;
    this.#paintLt();
  }

  #paintLt() {
    const { shown, coupes } = this.#ltState;
    this.#lt.hidden = !shown;
    this.#name(this.#lt, 'spell', this.#t(coupes ? 'dock.ltOff' : 'dock.ltOn'));
    this.#lt.setAttribute('aria-pressed', coupes ? 'false' : 'true');
  }

  // Le nombre de fichiers ouverts, sur le bouton « Fichiers ouverts » : une pastille (pas d'elle seule : le nombre est aussi dans le nom du bouton) ; sans
  // fichier ouvert le bouton est grisé et reste là.
  setOpened(count) {
    this.#openedCount = count;
    this.#paintOpened();
  }

  #paintOpened() {
    const count = this.#openedCount;
    this.#name(this.#opened, 'stack', count > 0 ? this.#t('dock.openedCount', { n: count }) : this.#t('dock.opened'));
    if (count > 0) this.#opened.append(h('span', { class: 'badge', 'aria-hidden': 'true' }, String(count)));
    this.#opened.dataset.empty = String(count === 0);
  }

  // Le menu des fichiers ouverts, à côté du bouton ou au-dessous / au-dessus selon le bord (js/explorer/opened-bar.js fournit les articles).
  showOpened(items, start = null) {
    openMenu(this.#opened, items, { host: this.#stage, side: MENU_SIDE[this.edge], label: this.#t('dock.opened'), className: 'menu-opened', start,
      clear: this.#root });
  }

  #name(button, iconName, text) {
    button.replaceChildren(icon(iconName));
    button.title = text;
    button.setAttribute('aria-label', text);
  }

  // Le bord choisi et l'affichage, avant que l'état mesure la barre.
  #render({ edge, visible }) {
    this.#root.dataset.edge = edge;
    this.#root.hidden = !visible;
    this.#paintSeparators();
  }

  // Les traits entre les groupes (`data-sep`, css/gfs.css). Sur un bord trop court pour tous ses boutons la barre prend une deuxième rangée : le trait d'un
  // bouton qui finit sa rangée n'a plus rien à séparer (`data-sep="end"`).
  #paintSeparators() {
    const { edge } = this.#root.dataset; // lu sur la barre : l'état la dessine dès sa construction
    const along = edge === 'gauche' || edge === 'droite' ? 'offsetLeft' : 'offsetTop';
    const shown = [...this.#root.children].filter(button => !button.hidden);
    shown.forEach((button, i) => {
      if (button.dataset.sep !== undefined) button.dataset.sep = shown[i + 1] && shown[i + 1][along] === button[along] ? '' : 'end';
    });
  }

  // La barre dans le cadre de l'app, telle qu'elle est posée.
  #measure() {
    const box = this.#root.getBoundingClientRect();
    const stage = this.#stage.getBoundingClientRect();
    return { rect: { x: box.left - stage.left, y: box.top - stage.top, largeur: box.width, hauteur: box.height },
      frame: { largeur: stage.width, hauteur: stage.height } };
  }

  // Les quatre bords, un article chacun : celui qui vaut est coché.
  #edgeItems() {
    return EDGES.map(edge => ({ label: this.#t(`dock.${edge}`), icon: EDGE_ICONS[edge], check: edge === this.edge, run: () => this.#choose(edge) }));
  }

  // Le menu « Réglages », à côté de la barre : les mêmes lignes que dans l'explorateur.
  #openSettings() {
    openMenu(this.#settings, this.#settingsItems(), { host: this.#stage, side: MENU_SIDE[this.edge], label: this.#t('set.menu'), clear: this.#root });
  }

  // La ligne « Position de la barre » du menu « Réglages » (js/shell/settings-menu.js) : les quatre bords en sous-menu, celui qui vaut est coché.
  placeRow() {
    return { label: this.#t('dock.place'), icon: EDGE_ICONS[this.edge], submenu: this.#edgeItems() };
  }

  #choose(edge) {
    if (!this.#state.choose(edge)) this.#onNotKept();
  }
}
