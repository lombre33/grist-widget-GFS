// De ce que SQLite rend à ce que Grist garde (contrats 6.4 point 46). `GET /sql` rend les valeurs de la base : un booléen vaut 0 ou 1, une liste est un texte
// JSON (`["a","b"]`), une date des secondes (mesuré le 23/12, faits vérifiés 365). Une modification faite d'ici écrit des actions Grist, qui veulent d'autres
// formes : `true` ou `false`, une liste `['L', 'a', 'b']`. Ce module traduit une valeur selon le type de sa colonne, dans les deux sens de la modification (ce
// qu'on écrit, et ce qu'on remet quand on annule). Il ne devine rien d'autre : une valeur qui n'a pas la forme du type reste telle quelle, et Grist la montre
// en rouge dans son tableau, comme il le fait pour toute saisie qui ne va pas.

const NUMERIC = /^(?:Int|Numeric|Date|DateTime|Ref)(?::|$)/;
const LIST = /^(?:ChoiceList|RefList|Attachments)$/;
const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;

// Un nombre écrit en texte (`'3'`, `strftime('%s', …)` rend du texte) devient un nombre quand la colonne en veut un.
function number(value) {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  return NUMBER.test(text) ? Number(text) : value;
}

function bool(value) {
  if (value === 0 || value === '0') return false;
  if (value === 1 || value === '1') return true;
  if (typeof value === 'string' && /^(?:true|false)$/i.test(value.trim())) return value.trim().toLowerCase() === 'true';
  return value;
}

// Une liste : le texte JSON d'un tableau devient `['L', …]` ; un texte vide, une valeur vide ; un tableau déjà fait reste un tableau Grist.
function list(value) {
  if (typeof value === 'string') {
    const text = value.trim();
    if (text === '') return null;
    if (!text.startsWith('[')) return value;
    try {
      const parsed = JSON.parse(text);
      return Array.isArray(parsed) ? ['L', ...parsed] : value;
    } catch (error) { return value; }
  }
  return Array.isArray(value) && value[0] !== 'L' ? ['L', ...value] : value;
}

// `type` : le type de la colonne dans Grist (« Text », « Bool », « Ref:Personnes », « DateTime:Europe/Paris »…) ; `value` : ce que SQLite a rendu.
export function toCell(type, value) {
  if (value === null || value === undefined) return null;
  if (type === 'Bool') return bool(value);
  if (NUMERIC.test(type)) return number(value);
  if (LIST.test(type.replace(/:.*$/, ''))) return list(value);
  return value;
}

// Les valeurs de deux cellules sont les mêmes (pour reconnaître qu'une ligne n'a pas changé, ou qu'elle a changé depuis l'aperçu).
export function sameCell(a, b) {
  return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
}
