// Le glissé à la main de l'organigramme de l'annuaire ne doit pas se déclencher sur ses barres de défilement (retour du porteur du 22/12 : « le glisser-déposer
// de la barre de défilement est inversé »). La zone qui défile EST l'élément qui écoute `pointerdown` : ses barres en font partie, le navigateur envoie le clic
// sur une barre à l'élément lui-même, et le glissé de la main se lançait en même temps que la barre se tirait. Les deux sens s'opposent (la main fait suivre le
// dessin, la barre fait défiler : tirer la barre vers le bas faisait remonter le dessin).

// La largeur du bord où se pose une barre « discrète » (celle qui recouvre le dessin au lieu de lui prendre de la place : Windows 11, macOS, GTK), qu'aucune
// mesure de l'élément ne dit.
const EDGE = 16;

// Le clic `event`, sur la zone qui défile `scroll`, tombe-t-il sur l'une de ses barres ? Un clic sur une carte, un trait ou le fond du dessin n'a pas la zone
// pour cible : jamais une barre.
export function onScrollbar(scroll, event) {
  if (event.target !== scroll) return false;
  const box = scroll.getBoundingClientRect();
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  // Une barre qui prend sa place : hors du rectangle intérieur de la zone (hors de ses bordures et de ses barres).
  const left = scroll.clientLeft;
  const top = scroll.clientTop;
  if (x < left || x >= left + scroll.clientWidth || y < top || y >= top + scroll.clientHeight) return true;
  // Une barre posée sur le dessin : le bord de la zone, de l'axe qui défile seulement, et seulement si aucune barre ne prend déjà sa place sur cet axe.
  const flatX = Math.abs(box.width - scroll.clientWidth - 2 * left) < 1;
  const flatY = Math.abs(box.height - scroll.clientHeight - 2 * top) < 1;
  return (flatX && scroll.scrollHeight > scroll.clientHeight && x >= box.width - EDGE) ||
    (flatY && scroll.scrollWidth > scroll.clientWidth && y >= box.height - EDGE);
}
