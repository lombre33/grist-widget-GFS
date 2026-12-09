// Les gestes de la fiche qui ouvrent une app avec ce qu'elle montre : « Insérer dans… » (une personne, contrats 5.4, point 16) et « Réserver » (une salle et un
// créneau, point 22). La fenêtre (js/annuaire/annuaire-window.js) ne garde qu'une ligne par geste ; ici, ce qu'elle sait lui est passé en `env` :
// { show: { current, data }, root, o (ses rappels), say(texte), filters }.

import { openInsertMenu } from './annuaire-insert-menu.js';
import { reserveFlow } from './annuaire-reserve.js';
import { AVAILABLE_KEY, slotsIn } from './annuaire-occupation.js';

const personOf = (env, row) => env.show.data && env.show.data.people.find(each => each.row === row);

// « Insérer dans… » : le menu des apps qui reçoivent une personne ; l'app choisie s'ouvre avec elle (le contrôle ouvre, puis ferme la fenêtre).
export function insertFrom(env, row, anchor) {
  const person = personOf(env, row);
  if (person && anchor) openInsertMenu({ anchor, host: env.root, t: env.o.t, person, current: env.show.current, hooks: env.o, say: env.say });
}

// « Réserver » : le créneau du filtre « Libre … » est proposé d'abord ; l'app choisie s'ouvre avec la salle et le créneau.
export function reserveFrom(env, row, anchor) {
  const person = personOf(env, row);
  const { places } = env.show.data || {};
  if (!person || !places || !anchor) return;
  void reserveFlow({ person, places, slot: slotsIn(env.filters[AVAILABLE_KEY])[0] || null, t: env.o.t, locale: env.o.locale(), host: env.root, anchor,
    say: env.say, hooks: env.o });
}
