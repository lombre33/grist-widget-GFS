// Le tag d'une personne dans un texte (contrats 11.18, point 7 ; demande du porteur le 01/12 : « il s'agit des tags d'annuaire ») : `@[Nom](adresse)`. C'est ce
// que l'app écrit dans le texte d'un commentaire quand la personne en tague une (la personne vient de l'annuaire du document par `choisirPersonne`, contrats
// 5.4 point 16) ; GFS ne fait que le lire. Code pur : rien ne touche Grist ici.

const NAME_MAX = 80;
// `@[Nom](adresse)` : le nom sans `]` ni retour à la ligne, l'adresse sans espace, sans parenthèse ni `@` de plus.
const TAG = /@\[([^\]\r\n]{0,80})\]\(([^()\s@]+@[^()\s@]+)\)/g;

const lower = value => String(value ?? '').trim().toLowerCase();

// Les adresses taguées dans `text`, en minuscules, sans doublon : ['anne@exemple.fr']. Un texte sans tag, ou qui n'est pas un texte, n'en cite aucune.
export function tagsIn(text) {
  if (typeof text !== 'string' || !text.includes('@[')) return [];
  return [...new Set([...text.matchAll(TAG)].map(match => lower(match[2])))];
}

// Le texte du commentaire sans la mécanique des tags : `@[Anne Martin](anne@exemple.fr)` devient `@Anne Martin` (pour dire en quelques mots ce que dit le
// commentaire).
export const plain = text => (typeof text === 'string' ? text.replace(TAG, (all, name, address) => `@${name.trim() || address}`) : '');

// Le tag à écrire pour une personne `{ nom, email }` (celle que rend `choisirPersonne`), ou '' quand elle n'a pas d'adresse : le nom perd ce qui ferait
// déborder le tag (`]`, retours à la ligne) et se coupe à 80 signes ; l'adresse à défaut.
export function tagFor(person) {
  const address = lower(person && person.email);
  if (!/^[^()\s@]+@[^()\s@]+$/.test(address)) return '';
  const name = String((person && person.nom) || '').replace(/[\]\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) || address;
  return `@[${name}](${address})`;
}
