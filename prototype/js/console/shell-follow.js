// Le dossier de la console de fichiers : celui de l'explorateur, ou le sien (retour du porteur du 23/12 : « une option pour que son dossier se mette à jour, ou
// pas, en fonction d'où on est dans l'explorateur »). Allumée (au départ, comme avant) la console et l'explorateur n'ont qu'un dossier : `cd` déplace
// l'explorateur et la console suit chaque dossier que l'explorateur ouvre. Éteinte, la console garde le sien : `cd` ne bouge pas l'explorateur et l'explorateur
// ne bouge pas la console ; les fichiers, eux, restent les mêmes (un `mv` ou un `rm` agit sur les vrais fichiers de l'explorateur, comme avec la souris). Ce
// module ne dessine rien.

// `place` : { follow (vrai : celui de l'explorateur), own (le dossier de la console quand elle ne suit pas) }, que le contrôleur tient. Rend la porte que les
// commandes voient : celle de l'explorateur (js/explorer/explorer-door.js), avec `cwd` et `goTo` en plus.
export function followDoor(door, place) {
  // Un dossier gardé qui n'existe plus (renommé ou supprimé depuis, par la souris) : la console revient à la racine plutôt que de lister un dossier fantôme.
  const known = path => path === '' || door.folders().includes(path) || door.files().some(file => file.folder === path || file.folder.startsWith(`${path}/`));
  return {
    ...door,
    cwd: () => {
      if (place.follow) return door.cwd();
      if (!known(place.own)) place.own = '';
      return place.own;
    },
    goTo: path => {
      if (place.follow) door.goTo(path);
      else place.own = path;
    },
  };
}

// Le réglage s'allume ou s'éteint. Éteindre garde le dossier où l'on est (rien ne saute) ; allumer reprend celui de l'explorateur.
export function setFollow(place, door, on) {
  if (place.follow === on) return;
  if (!on) place.own = door.cwd();
  place.follow = on;
}
