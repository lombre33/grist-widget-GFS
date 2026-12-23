// L'aperçu en direct de « Nouveau > Répertoire… » (14/12 : « le faire vraiment, avec le panneau à gauche, les filtres en haut et la carte au centre ») : la
// VRAIE fenêtre de l'annuaire (`AnnuaireWindow`), posée sans voile ni focus dans un cadre de 700 × 380 px qu'on réduit à la largeur disponible, devant quatre
// fiches inventées (js/annuaire/repertoire-sample.js). Rien ne s'y clique (le cadre est `inert`) ; elle se redessine à chaque changement du brouillon, dans la
// vue choisie.

import { h } from '../ui/dom.js';
import { AnnuaireWindow } from './annuaire-window.js';
import { sampleRead } from './repertoire-sample.js';

export const SCREEN = Object.freeze({ width: 700, height: 380 }); // la taille de l'écran qu'on réduit : celle du panneau de référence, à peu de chose près

// La pose d'un aperçu : la fenêtre s'ajoute au cadre, sans écouter les touches du document ni retenir le fond ni garder le focus.
const mountEmbedded = ({ container, root }) => { container.append(root); return { opener: null, framed: true, back: () => null,
  unmount() { root.remove(); } }; };

const none = () => {};
const handlers = Object.fromEntries(['onSwitch', 'onGroup', 'onLevels', 'onConfigure', 'onMergePick', 'onNew', 'onEdit', 'onAdd', 'onPlan', 'onCheck', 'onMail',
  'onPresence', 'onFilterMore', 'onSlot', 'onSortPick', 'onClose'].map(name => [name, none]));

// L'aperçu dans `host` (un nœud) : { show(brouillon), view(vue), scale(largeur), destroy() }. `ctx` : { t, locale(), words } (`words` : voir `sampleRead`).
export function createPreview(host, ctx) {
  const screen = h('div', { class: 'rp-screen', 'aria-hidden': 'true' });
  const frame = h('div', { class: 'rp-frame', inert: true }, screen);
  host.append(frame);
  const win = new AnnuaireWindow({ ...handlers, container: screen, mount: mountEmbedded, t: ctx.t, locale: ctx.locale, inertTargets: () => [],
    writeBlock: () => 'preview' });
  let shown = false;
  return {
    show(draft) {
      const read = sampleRead(draft, ctx.words());
      win.show({ state: 'ready', annuaires: [read.annuaire], current: read.annuaire, data: read, error: '' });
      if (!shown) { win.open(); shown = true; }
    },
    view(id) { win.setView(id); },
    // réduit l'écran à `width` px de large : l'échelle va dans une variable de la feuille de style (aucun attribut `style`)
    scale(width) {
      const k = Math.min(1, Math.max(0.2, width / SCREEN.width));
      frame.style.setProperty('--k', String(k));
      frame.style.setProperty('--w', `${Math.round(SCREEN.width * k)}px`);
      frame.style.setProperty('--h', `${Math.round(SCREEN.height * k)}px`);
    },
    destroy() { win.close(); frame.remove(); },
  };
}
