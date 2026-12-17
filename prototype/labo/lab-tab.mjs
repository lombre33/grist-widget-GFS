// Le tour de Tab d'une fenêtre, au vrai clavier, comparé à un ORACLE écrit à part de la liste de GFS (js/ui/tab-stops.js) : les arrêts que le navigateur donne à Tab dans la fenêtre
// (un lien, un bouton, un champ, une zone de texte, une liste, un `summary`, ce qui a un `tabindex` de 0 ou plus ; ni le grisé, ni le caché, ni `type="hidden"`, ni
// ce qui est inerte, ni ce que cache un détail fermé ; un groupe de boutons radio n'a qu'un arrêt). Si la liste de GFS oublie un arrêt (c'était le cas des zones de texte), le tour le saute et la
// comparaison le dit. Utilisé par run-tab-fenetres.mjs (audit du 15/12, défaut n° 2, faits vérifiés 326).
import { check } from './lab-common.mjs';

// S'exécute DANS la page : rend { labels, at, active, areas, values } pour la fenêtre `scope` (un sélecteur) ; `focus` (un numéro) met d'abord le clavier sur cet arrêt.
export function probe([scope, focus]) {
  const root = document.querySelector(scope);
  if (!root) return null;
  // `checkVisibility()` : l'avis du navigateur sur un « détail » fermé (ce qu'il cache garde une place pour `getClientRects`, mais le clavier n'y entre pas).
  const shown = node => node.getClientRects().length > 0 && !node.closest('[hidden], [inert]') && getComputedStyle(node).visibility !== 'hidden' && node.checkVisibility();
  const natural = node => ['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY'].includes(node.tagName) || (node.tagName === 'A' && node.hasAttribute('href'));
  const all = [...root.querySelectorAll('a, button, input, select, textarea, summary, [tabindex]')]
    .filter(node => (natural(node) || node.hasAttribute('tabindex')) && node.tabIndex >= 0 && !node.disabled && node.type !== 'hidden' && shown(node));
  const sameGroup = (node, other) => other.type === 'radio' && other.name === node.name && other.form === node.form;
  const stops = all.filter(node => node.type !== 'radio' || !node.name
    || node === (all.filter(other => sameGroup(node, other)).find(other => other.checked) || all.find(other => sameGroup(node, other))));
  const label = node => `${node.tagName.toLowerCase()}[${node.dataset.fk || node.id || node.getAttribute('aria-label') || String(node.className).split(' ')[0]}]`;
  if (typeof focus === 'number') stops[focus].focus();
  const active = document.activeElement;
  return { labels: stops.map(label), at: stops.indexOf(active), active: active ? label(active) : null, areas: stops.filter(node => node.tagName === 'TEXTAREA').map(label),
    values: [...root.querySelectorAll('textarea')].map(node => node.value) };
}

// Tab puis Maj+Tab font le tour complet de la fenêtre `scope`, depuis le premier arrêt : chaque arrêt de l'oracle une fois, dans l'ordre de la page, la fin revient au
// début ; aucune zone de texte ne reçoit de tabulation. `frame` : le cadre de GFS, `page` : sa page (le clavier). Rend { stops, areas } (ce qu'il a compté).
export async function tabTour(page, frame, scope, what) {
  const start = await frame.evaluate(probe, [scope, 0]);
  if (!start) { check(`${what} : la fenêtre est là`, false, scope); return { stops: [], areas: [] }; }
  const n = start.labels.length;
  const forward = [];
  for (let i = 0; i < n; i += 1) { await page.keyboard.press('Tab'); forward.push((await frame.evaluate(probe, [scope])).at); }
  const wantForward = Array.from({ length: n }, (_, i) => (i + 1) % n);
  check(`${what} : Tab fait le tour des ${n} arrêts, dans l'ordre, ${start.areas.length} zone(s) de texte comprise(s)`, JSON.stringify(forward) === JSON.stringify(wantForward),
    { forward, wantForward, labels: start.labels });
  await frame.evaluate(probe, [scope, 0]);
  const backward = [];
  for (let i = 0; i < n; i += 1) { await page.keyboard.press('Shift+Tab'); backward.push((await frame.evaluate(probe, [scope])).at); }
  const wantBackward = Array.from({ length: n }, (_, i) => (n - 1 - i + n) % n);
  check(`${what} : Maj+Tab fait le même tour à l'envers`, JSON.stringify(backward) === JSON.stringify(wantBackward), { backward, wantBackward, labels: start.labels });
  const end = await frame.evaluate(probe, [scope]);
  check(`${what} : les arrêts n'ont pas changé pendant le tour, et Tab n'a rien écrit dans les zones de texte`,
    JSON.stringify(end.labels) === JSON.stringify(start.labels) && JSON.stringify(end.values) === JSON.stringify(start.values), { before: start.labels, after: end.labels, values: end.values });
  return { stops: start.labels, areas: start.areas };
}

// Le même contrôle pour une fenêtre dont la liste d'arrêts BOUGE pendant le tour (la fiche d'une app : une barre réduite y paraît dès qu'on a défilé) : à chaque appui, le
// prochain arrêt attendu est lu dans l'oracle AVANT l'appui (l'arrêt qui suit celui où est le clavier, la liste d'alors), et comparé à celui où le clavier arrive. `steps` appuis
// dans chaque sens. Rend les écarts ({ key, from, want, got }).
export async function tabWalk(page, frame, scope, what, steps) {
  const gaps = [];
  for (const [key, delta] of [['Tab', 1], ['Shift+Tab', -1]]) {
    await frame.evaluate(probe, [scope, 0]);
    for (let i = 0; i < steps; i += 1) {
      const before = await frame.evaluate(probe, [scope]);
      const n = before.labels.length;
      const want = before.at < 0 ? before.labels[delta > 0 ? 0 : n - 1] : before.labels[(before.at + delta + n) % n];
      await page.keyboard.press(key);
      const after = await frame.evaluate(probe, [scope]);
      if (after.active !== want) { gaps.push({ key, from: before.active, want, got: after.active }); break; }
    }
  }
  check(`${what} : Tab et Maj+Tab vont à l'arrêt que le navigateur donne, ${steps} fois chacun`, gaps.length === 0, gaps);
  return gaps;
}
