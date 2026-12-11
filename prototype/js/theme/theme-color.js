// « La mienne » : choisir sa couleur d'accent avec le sélecteur de couleur des documents (décision du porteur, 03/11), celui du kit (sous-module `kit/`) : le
// menu de couleur sous le bouton de la fenêtre « Thème » (la palette, « Personnalisé… », « Celle de l'ambiance » qui rend la couleur à l'ambiance), et la
// fenêtre « Couleur personnalisée » (le carré, la teinte, le code) posée par-dessus la fenêtre « Thème », sur la base commune des fenêtres (js/ui/modal.js) :
// GFS en pose son contenu dans sa propre fenêtre, comme le kit le prévoit. Le chargement du sélecteur et ses deux fenêtres sont à js/ui/color-pick.js
// (l'atelier PDF s'en sert aussi) ; il ne se charge qu'à la première ouverture de la fenêtre « Thème », et GFS ne dépend pas de lui : s'il ne se charge pas (le
// sous-module n'est pas servi), `state` vaut 'missing', la fenêtre grise « La mienne » et le dit, et tout le reste marche.

import { loadPicker, openColorMenu } from '../ui/color-pick.js';
import { seedOf } from './ambiance.js';

export class ColorPicking {
  #opts;
  #kit = null;
  #state = 'loading'; // 'loading' | 'ready' | 'missing'
  #ready = Promise.resolve();
  #menu = null; // le menu de couleur (et sa fenêtre « Couleur personnalisée »)
  #open = false; // la palette est ouverte sous le bouton
  #last; // la dernière couleur à soi : « la mienne » la reprend quand on revient de « celle de l'ambiance »

  // opts : { setting (ThemeSetting), i18n() → { lang, t }, mode() → 'clair' | 'sombre', anchor() → le
  //   bouton, host() → le voile de la fenêtre « Thème » (le menu s'y pose), container, inertTargets() → [élément] (ce que la fenêtre de la couleur rend inerte,
  //   avec le voile de la fenêtre « Thème »), onState(), onChoice(retenu) }
  constructor(opts) {
    this.#opts = opts;
    this.#last = opts.setting.color;
  }

  get state() { return this.#state; }

  load() {
    this.#ready = loadPicker().then(kit => {
      this.#kit = kit;
      this.#state = kit ? 'ready' : 'missing';
      this.#opts.onState();
    });
    return this.#ready;
  }

  close() {
    if (this.#menu) this.#menu.close();
  }

  // Le bouton « Choisir ma couleur » : ouvre le menu de couleur sous lui, ou le referme. « Personnalisé… » ouvre la fenêtre du carré, de la teinte et du code
  // par-dessus la fenêtre « Thème » ; « Appliquer » pose la couleur, « Annuler » et Échap ne changent rien.
  async toggle() {
    await this.#ready;
    const anchor = this.#opts.anchor();
    if (this.#state !== 'ready' || !anchor) return;
    if (this.#open) { this.#menu.close(); return; }
    const { setting, i18n, host, container, inertTargets } = this.#opts;
    this.#open = true;
    // « Personnalisé… » part de la couleur choisie, à défaut de celle que l'ambiance donne à l'accent.
    // La fenêtre se redessine à la fermeture : « La mienne », cochée pour ouvrir le menu, redevient « Celle de l'ambiance » quand on le referme sans rien
    // choisir.
    this.#menu = openColorMenu(this.#kit, { anchor, host: host(), container, inertTargets, lang: i18n().lang, label: i18n().t('theme.color'),
      current: setting.color, initial: setting.color || seedOf(setting.ambiance, this.#opts.mode(), setting.grist), noneLabel: i18n().t('theme.color.amb'),
        onChoose: color => this.#choose(color),
      onClose: () => { this.#open = false; this.#opts.onState(); } });
  }

  // « La mienne » : la dernière couleur à soi, ou, faute de l'avoir, le menu de couleur.
  own() {
    if (this.#last) this.#choose(this.#last);
    else void this.toggle();
  }

  // « Celle de l'ambiance » : la couleur choisie est gardée de côté pour « la mienne ».
  release() { this.#choose(null); }

  #choose(color) {
    const { setting } = this.#opts;
    this.#last = color || setting.color || this.#last;
    this.#opts.onChoice(setting.chooseColor(color));
  }
}
