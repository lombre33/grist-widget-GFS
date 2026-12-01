// Lire le thème que Grist pose dans la page de GFS, pour « Comme Grist » (js/theme/ambiance-grist.js). Le script d'API de Grist met dans la page un `<style
// id="grist-theme">` (ses variables `--grist-theme-*`, dont certaines ne sont qu'une référence à une autre : `var(--grist-theme-white)`) et pose
// `data-grist-appearance` (`light` ou `dark`) et `data-grist-theme` (`GristLight`…) sur <html>. La politique de GFS (`style-src 'self'`) refuse d'appliquer
// cette feuille, mais son texte se lit (fait 217) : GFS ne l'applique jamais, il en LIT des valeurs. Du texte lu, rien n'est exécuté ni chargé : ce sont des
// couleurs, un arrondi et des noms de polices que js/theme/ambiance-grist.js vérifie une à une avant de s'en servir. Sans cet élément (la page n'est pas dans
// Grist, ou le script d'API n'a pas encore parlé), `readGristTheme` rend null et le thème prend les valeurs standard de Grist.

import { NATIVE_NAMES } from './ambiance-grist.js';

const DECLARATION = /--grist-theme-([a-z0-9-]+)\s*:\s*([^;}]*)/g;
const REFERENCE = /^var\(\s*--grist-theme-([a-z0-9-]+)\s*(?:,[^)]*)?\)$/;
const DEPTH = 8; // une référence qui en suit d'autres : au-delà, la valeur est tenue pour absente (une boucle ne bloque rien)

// Les déclarations de la feuille : Map(nom sans préfixe → valeur écrite).
export function parseSheet(text) {
  const found = new Map();
  for (const item of String(text ?? '').matchAll(DECLARATION)) found.set(item[1], item[2].replace(/\s+/g, ' ').trim());
  return found;
}

// La valeur d'une variable, ses références suivies, ou undefined.
export function resolveVariable(sheet, name) {
  let value = sheet.get(name);
  for (let depth = 0; depth < DEPTH && value !== undefined; depth++) {
    const reference = REFERENCE.exec(value);
    if (!reference) return value;
    value = sheet.get(reference[1]);
  }
  return undefined;
}

// { mode: 'clair' | 'sombre', theme, natives: { nom → valeur } } pour les variables que GFS lit, ou null quand la page ne porte pas le thème de Grist.
export function readGristTheme(doc) {
  const sheet = doc.getElementById('grist-theme');
  const root = doc.documentElement;
  const appearance = root.getAttribute('data-grist-appearance');
  if (!sheet || (appearance !== 'light' && appearance !== 'dark')) return null;
  const declared = parseSheet(sheet.textContent);
  const natives = {};
  for (const name of NATIVE_NAMES) {
    const value = resolveVariable(declared, name);
    if (value !== undefined) natives[name] = value;
  }
  if (!Object.keys(natives).length) return null;
  return { mode: appearance === 'dark' ? 'sombre' : 'clair', theme: root.getAttribute('data-grist-theme'), natives };
}

// Grist change son thème (la personne en choisit un autre, ou le système passe au sombre) : il remplace le texte de la feuille et change
// `data-grist-appearance`. `onChange()` est appelé une fois par changement, pour relire ; la fonction rendue arrête la surveillance. Seule l'en-tête de la page
// est surveillée, pas tout le document : l'interface de GFS bouge sans cesse.
export function watchGristTheme(win, onChange) {
  const doc = win.document;
  const signature = () => {
    const sheet = doc.getElementById('grist-theme');
    const root = doc.documentElement;
    return `${root.getAttribute('data-grist-appearance')}|${root.getAttribute('data-grist-theme')}|${sheet ? sheet.textContent : ''}`;
  };
  let last = signature();
  let queued = false;
  const check = () => {
    if (queued) return;
    queued = true;
    Promise.resolve().then(() => {
      queued = false;
      const now = signature();
      if (now === last) return;
      last = now;
      onChange();
    });
  };
  const observer = new win.MutationObserver(check);
  observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-grist-appearance', 'data-grist-theme'] });
  if (doc.head) observer.observe(doc.head, { childList: true, subtree: true, characterData: true });
  return () => observer.disconnect();
}
