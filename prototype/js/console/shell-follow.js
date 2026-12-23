// Le dossier de la console de fichiers et celui de l'explorateur (retour du porteur du 23/12 : « une option pour que son dossier se mette à jour, ou pas, en
// fonction d'où on est dans l'explorateur », puis « un commutateur simple à trois positions : désactivé, la console suit l'explorateur, et vice versa »).
// Trois positions, une seule vraie à la fois :
//   `console`  (au départ) la console prend le dossier de l'explorateur chaque fois qu'il change ; `cd` ne déplace que la console, jusqu'au prochain dossier
//              que l'explorateur ouvre ;
//   `explorer` l'explorateur suit la console : `cd` déplace aussi l'explorateur ; ce que l'on fait à la souris dans l'explorateur ne déplace pas la console ;
//   `off`      désactivé : chacun garde son dossier.
// Les fichiers, eux, restent toujours les mêmes (un `mv` ou un `rm` agit sur les vrais fichiers de l'explorateur, comme avec la souris). Ce module ne dessine
// rien.

export const FOLLOW_MODES = ['off', 'console', 'explorer'];
export const FOLLOW_DEFAULT = 'console';

// `place` : { mode, own (le dossier de la console), seen (le dossier de l'explorateur que la console a vu en dernier) }, que le contrôleur tient. Rend la porte
// que les commandes voient : celle de l'explorateur (js/explorer/explorer-door.js), avec `cwd` et `goTo` en plus.
export function followDoor(door, place) {
  // Un dossier gardé qui n'existe plus (renommé ou supprimé depuis, par la souris) : la console revient à la racine plutôt que de lister un dossier fantôme.
  const known = path => path === '' || door.folders().includes(path) || door.files().some(file => file.folder === path || file.folder.startsWith(`${path}/`));
  return {
    ...door,
    cwd: () => {
      if (place.mode === 'console') {
        const there = door.cwd();
        if (there !== place.seen) { place.seen = there; place.own = there; }
      }
      if (!known(place.own)) place.own = '';
      return place.own;
    },
    goTo: path => {
      place.own = path;
      if (place.mode === 'explorer') door.goTo(path);
    },
  };
}

// Le commutateur change de position. Ce qui est vu ne saute jamais, sauf pour celui qui suit : `console` reprend le dossier de l'explorateur, `explorer`
// emmène l'explorateur dans le dossier de la console ; `off` garde le dossier où la console est.
export function setMode(place, door, mode) {
  if (place.mode === mode || !FOLLOW_MODES.includes(mode)) return;
  const here = followDoor(door, place).cwd();
  place.mode = mode;
  if (mode === 'console') { place.seen = door.cwd(); place.own = place.seen; }
  else place.own = here;
  if (mode === 'explorer' && door.cwd() !== here) door.goTo(here);
}

// La position gardée sur l'onglet : rien d'écrit = la position de départ ; `0` = désactivé (la valeur de l'interrupteur d'avant).
export function readMode(stored) {
  if (stored === '0') return 'off';
  return FOLLOW_MODES.includes(stored) ? stored : FOLLOW_DEFAULT;
}

export function writeMode(mode) {
  if (mode === FOLLOW_DEFAULT) return null;
  return mode === 'off' ? '0' : mode;
}
