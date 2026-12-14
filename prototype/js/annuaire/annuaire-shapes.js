// La fiche se lit (14/12, première version du répertoire : « un texte long doit se lire, un lien doit se cliquer ») : ce qui, dans une valeur de la fiche, est
// un texte long ou une adresse. Du code sans effet de bord, essayé sous Node (test/annuaire-shapes.test.mjs) ; les nœuds sont à
// js/annuaire/annuaire-shapes-view.js.
//
// Aucune clé de réglage de plus : la forme se déduit de ce que la personne a déjà réglé dans Grist (« Retour à la ligne » : texte long ; widget « Lien
// hypertexte » : lien, `js/annuaire/annuaire-schema.js` `textLook`) et de la valeur elle-même (des sauts de ligne, un texte de plus de `LONG_AT` caractères,
// une adresse en http ou https). Une valeur qui ne se lit pas ainsi reste en pastilles, comme avant.

// Au-delà de ce nombre de caractères, un texte n'est plus une pastille mais un paragraphe.
export const LONG_AT = 80;

// Le texte long d'une cellule de texte, saut de ligne gardés (ceux de Windows et de Mac ramenés à un seul), ou '' quand la valeur reste une pastille. `col` :
// la colonne du schéma (`long` : « Retour à la ligne » réglé dans Grist).
export function longText(col, cell) {
  if (!col || col.genre !== 'text' || typeof cell !== 'string') return '';
  const text = cell.replace(/\r\n?/g, '\n').trim();
  return text && (col.long === true || text.includes('\n') || text.length > LONG_AT) ? text : '';
}

// Les paragraphes d'un texte long : séparés par une ligne vide ; un saut de ligne simple reste dans son paragraphe (le style le garde).
export const paragraphsOf = text => String(text).split(/\n{2,}/).map(part => part.trim()).filter(Boolean);

// Les adresses d'un texte : seules « http: » et « https: » se cliquent (jamais « javascript: » ni « data: »). Une ponctuation de fin de phrase n'en fait pas
// partie.
const URL_AT = /https?:\/\/[^\s<>"']+/gi;
const TRAILING = /[.,;:!?)\]»”]+$/;

// Un texte découpé en morceaux : [{ text }] et [{ text, url }] dans l'ordre, pour que l'écran pose un lien sur chaque adresse.
export function partsOf(text) {
  const parts = [];
  let from = 0;
  for (const found of String(text).matchAll(URL_AT)) {
    const url = found[0].replace(TRAILING, '');
    if (found.index > from) parts.push({ text: text.slice(from, found.index) });
    parts.push({ text: url, url });
    from = found.index + url.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}

// Ce qu'on lit d'une adresse : sans le début « https:// » ni le « / » de fin, pour un lien court ; l'adresse entière reste celle du lien.
export const shortUrl = url => String(url).replace(/^https?:\/\//i, '').replace(/\/$/, '');

// Une valeur d'un champ qui est une adresse, seule ou précédée de son libellé (« Site du projet https://exemple.fr », la forme du widget « Lien hypertexte » de
// Grist) : { label, url } ; null sinon.
export function linkOf(value) {
  const found = /^(?:(.*?)\s+)?(https?:\/\/\S+)$/i.exec(String(value).trim());
  if (!found) return null;
  const url = found[2].replace(TRAILING, '');
  return url === found[2] ? { label: found[1] || shortUrl(url), url } : null;
}
