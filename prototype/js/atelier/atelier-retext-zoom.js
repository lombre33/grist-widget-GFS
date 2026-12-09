// « Modifier le texte » directement dans la page (lot 4d-3, retour du porteur du 09/12 : « le curseur dans le texte que l'on veut modifier, comme un document
// modifiable classiquement, sans le volet à droite »). Du code sans écran : ce qui décide, quand on clique dans la page, de quel texte il s'agit (les boîtes
// sont minuscules quand la page est montrée entière : un clic près d'un texte vaut un clic dessus) et de combien la page s'agrandit sur lui pour que ses
// lettres se lisent. Les points sont ceux de la page vue, en points, origine en haut à gauche (js/atelier/atelier-retext-stage.js les met à l'échelle). Et de
// quelle couleur est le fond sous un texte : le champ qu'on pose dessus le recouvre, il doit être de la même couleur (une page sombre, des lettres claires).

export const TARGET_PX = 15; // la taille à l'écran qu'on vise pour les lettres du texte qu'on retouche
export const MIN_PX = 10; // en deçà, la page s'agrandit
export const MAX_FACTOR = 6;
export const HIT_PX = 6; // un clic à moins de six pixels d'une boîte vaut un clic dans la boîte

// Le texte de `units` ([{ key, box: { x, y, w, h } | null }]) sous le point (x, y), ou null : celui dont la boîte, élargie de `slack` points, contient le
// point, le plus proche d'abord (à égalité, le plus bas : une ligne plutôt que le paragraphe qui l'entoure).
export function unitAt(units, x, y, slack) {
  let best = null;
  for (const unit of units || []) {
    const box = unit.box;
    if (!box) continue;
    const dx = Math.max(box.x - x, 0, x - (box.x + box.w));
    const dy = Math.max(box.y - y, 0, y - (box.y + box.h));
    if (dx > slack || dy > slack) continue;
    const d = Math.hypot(dx, dy);
    if (!best || d < best.d || (d === best.d && box.h < best.h)) best = { unit, d, h: box.h };
  }
  return best ? best.unit : null;
}

// De combien la page doit être agrandie (1 = entière dans la scène) pour retoucher un texte de taille `size` (points) et de largeur `boxW` (points), quand
// `kFit` est le nombre de pixels par point de la page entière et `stageW` la largeur de la scène : on ne touche à rien quand les lettres se lisent déjà et que
// le texte tient dans la scène ; sinon on vise des lettres de TARGET_PX, sans que le texte sorte de la scène.
export function factorFor({ current, size, boxW, kFit, stageW }) {
  const room = Math.max(1, stageW);
  const readable = size * kFit * current >= MIN_PX;
  const fits = boxW * kFit * current <= room;
  if (readable && fits) return current;
  const want = TARGET_PX / (Math.max(size, 1) * kFit);
  const wide = room / (Math.max(boxW, 1) * kFit);
  return Math.max(1, Math.min(MAX_FACTOR, want, wide));
}

// Le zoom suivant (`step` = 1) ou précédent (`step` = -1) parmi `steps`, à partir d'un agrandissement quelconque `factor` ; le même quand il n'y en a plus.
export function stepFrom(steps, factor, step) {
  const eps = 1e-6;
  if (step > 0) return steps.find(value => value > factor + eps) || Math.max(factor, steps[steps.length - 1]);
  const lower = steps.filter(value => value < factor - eps);
  return lower.length ? lower[lower.length - 1] : steps[0];
}

// La couleur du fond sous un texte : la plus fréquente des pixels `data` (RGBA, comme `getImageData`), à 16 niveaux par canal près ; « rgb(r, g, b) », ou ''
// quand aucun pixel n'est opaque.
export function dominantColor(data) {
  const counts = new Map();
  let best = -1;
  let top = 0;
  for (let at = 0; at + 3 < data.length; at += 4) {
    if (data[at + 3] < 200) continue;
    const bucket = ((data[at] >> 4) << 8) | ((data[at + 1] >> 4) << 4) | (data[at + 2] >> 4);
    const n = (counts.get(bucket) || 0) + 1;
    counts.set(bucket, n);
    if (n > top) { top = n; best = at; }
  }
  return best < 0 ? '' : `rgb(${data[best]}, ${data[best + 1]}, ${data[best + 2]})`;
}
