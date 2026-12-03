// Les couleurs de type de chaque ambiance (décision du porteur, 04/11 : « adapter les icônes des types de fichier aussi au thème », et une icône colorée pour
// le PDF ; 24/11 : un violet pour l'e-mail ; 25/11 : un turquoise pour l'annuaire, scène 11 de la maquette retenue). Dix familles (27/11 : un magenta pour le
// guide ; 03/12 : un rose framboise pour le formulaire, un or pour le rapport BI, un indigo pour l'agenda, « une couleur pour tous les types »), chacune en
// quatre jetons : l'icône (`--t-doc`), le texte de sa pastille (`-ink`), le fond doux de la pastille (`-soft`) et son trait (`-line`), en clair et en sombre.
// Les familles gardent leur teinte d'une ambiance à l'autre (document : bleu, grille : vert, présentation : orange, PDF : rouge carmin,
// e-mail : violet, annuaire : turquoise, guide : magenta, formulaire : rose framboise, rapport BI : or, agenda : indigo) : un type se reconnaît partout ;
//   l'ambiance
// en règle la clarté, la vivacité et la nuance. La palette est pleine (l'écart de deux types y est d'au moins 0,1 dans OKLab) : les trois derniers jouent donc
// aussi sur la
// clarté (framboise et indigo profonds en clair, rose et bleu pâles en sombre) ; le vert reste celui de la grille seule (cahier 6.5). Le
// macro-modèle n'a pas de jetons à lui : ses trois feuilles prennent ceux du document, de la grille et de la présentation (css/explorer.css). Des DONNÉES,
// comme ORIGIN (js/theme/ambiance.js) : GFS les pose avec l'ambiance (js/theme/theme-apply.js), sur la page et sur chaque vignette de la fenêtre « Thème » ;
// elles ne vont pas aux apps, car les couleurs par type ne vivent que dans l'explorateur (cahier 6.5 ; contrats 5.2, point 10). La couleur libre de la personne
// ne les change pas : elle ne change que l'accent. L'ambiance d'origine dit ce que css/gfs.css dit, et « Comme Grist » aussi (`SAME_AS`).
// Le contraste (texte 4,5:1, icône 3:1, avec toute couleur
// libre) et l'accord avec css/gfs.css sont mesurés par test/ambiance.test.mjs ; les teintes et l'écart entre les types, par test/ambiance-types.test.mjs.

export const TYPES = Object.freeze(['doc', 'grid', 'slides', 'pdf', 'email', 'annuaire', 'guide', 'form', 'bi', 'agenda']);
const PARTS = Object.freeze(['', '-ink', '-soft', '-line']);

// Tous les jetons de type : de quoi les retirer d'un coup quand on change d'ambiance (js/theme/theme-apply.js).
export const TYPE_TOKENS = Object.freeze(TYPES.flatMap(type => PARTS.map(part => `--t-${type}${part}`)));

// [icône, texte, fond doux, trait] de chaque type, par ambiance et par mode (les clés `clair` et `sombre` sont celles du message aux apps).
const COLORS = Object.freeze({
  // L'origine : les trois couleurs d'avant (css/gfs.css, le bleu d'accent, un vert et un orange), et le rouge carmin du PDF dans le même esprit.
  defaut: {
    clair: {
      doc: ['#2f6fed', '#2558c4', '#e8f0fe', '#c7dbfd'],
      grid: ['#2e7d32', '#1f6a24', '#e7f4e8', '#bfe0c2'],
      slides: ['#c7600a', '#9a4a05', '#fff0e0', '#f6cc9d'],
      pdf: ['#d32c4d', '#af1a3c', '#ffebeb', '#f9cacb'],
      email: ['#8c57c9', '#7243a5', '#f3edfe', '#decef8'],
      annuaire: ['#0e8a8a', '#0a6666', '#e2f4f4', '#b5e2e1'],
      guide: ['#b0378b', '#8a276c', '#ffebf7', '#f9c6e4'],
      form: ['#a3004e', '#a3004e', '#ffeff2', '#ffd0da'],
      bi: ['#886b00', '#7a6000', '#fbf3dd', '#ecddb5'],
      agenda: ['#3f38c6', '#3f38c6', '#f0f3ff', '#d5dcff'],
    },
    sombre: {
      doc: ['#5b91f5', '#74a3f7', '#24324b', '#35507d'],
      grid: ['#6cc57a', '#8fd694', '#16301a', '#2c5a31'],
      slides: ['#f0933e', '#ffb06b', '#3a2412', '#6b4420'],
      pdf: ['#f37984', '#ff989f', '#422426', '#733e42'],
      email: ['#b68cf1', '#c8a5fb', '#312741', '#574473'],
      annuaire: ['#3dbbc7', '#66d2dd', '#12302f', '#24605e'],
      guide: ['#f178d2', '#f9a3e1', '#361c2f', '#6c385e'],
      form: ['#fda4d3', '#fda4d3', '#38202d', '#63374f'],
      bi: ['#bfb60d', '#bfb60d', '#2c2a0e', '#4d4a11'],
      agenda: ['#a4bbff', '#a4bbff', '#22283a', '#3b4668'],
    },
  },
  // Pop : des bonbons, vifs et un peu lumineux, loin du violet de l'ambiance ; le rouge du PDF y vire au rose framboise.
  pop: {
    clair: {
      doc: ['#007ed1', '#0066ac', '#e7f1fc', '#c2dbf3'],
      grid: ['#009466', '#007852', '#e8f3ed', '#c4dfd1'],
      slides: ['#d95c00', '#b04900', '#fcede6', '#f3cfbe'],
      pdf: ['#dc3174', '#b8215e', '#ffeaef', '#f9c9d4'],
      email: ['#9960cd', '#7c4ca9', '#f3edfa', '#dfd1f0'],
      annuaire: ['#0d6e6f', '#015556', '#e6f3f3', '#bedfdf'],
      guide: ['#a93085', '#832167', '#ffebf7', '#f9c6e4'],
      form: ['#8c264b', '#8c264b', '#ffeff2', '#ffd0da'],
      bi: ['#886b00', '#7e6300', '#fbf3dd', '#ecddb5'],
      agenda: ['#3f38c6', '#3f38c6', '#f0f3ff', '#d5dcff'],
    },
    sombre: {
      doc: ['#2da6fa', '#69bcff', '#173044', '#255479'],
      grid: ['#3fd59b', '#6eeab4', '#163527', '#205d43'],
      slides: ['#ffa566', '#ffc6a1', '#3d281a', '#6c452b'],
      pdf: ['#ff789d', '#ffa2b7', '#43232a', '#753b4a'],
      email: ['#c595fe', '#d5b4ff', '#332840', '#594572'],
      annuaire: ['#0cd5f1', '#74e8ff', '#0a3535', '#005c5d'],
      guide: ['#d867c5', '#e292d2', '#351d30', '#6a3961'],
      form: ['#f7a9cc', '#f7a9cc', '#36222b', '#613a4c'],
      bi: ['#ccb100', '#ccb100', '#2f290c', '#52480e'],
      agenda: ['#8c7aff', '#9e94ff', '#27253e', '#45416e'],
    },
  },
  // Papier : des encres, sourdes et chaudes ; le rouge du PDF est un vermillon d'imprimeur, plus clair et plus orangé que le bordeaux de l'ambiance.
  papier: {
    clair: {
      doc: ['#1d5b92', '#0b4574', '#e7eef5', '#c9daeb'],
      grid: ['#2f7346', '#1e5b34', '#e7efe9', '#cbddcf'],
      slides: ['#9e7112', '#825b00', '#f1ece4', '#e3d6c1'],
      pdf: ['#b63c2e', '#952a1f', '#f8e9e6', '#f3cec7'],
      email: ['#7a539f', '#614081', '#efebf4', '#ddd3e9'],
      annuaire: ['#4f8c8d', '#3e7474', '#e4efef', '#c4dddd'],
      guide: ['#b0378b', '#8a276c', '#ffebf7', '#f9c6e4'],
      form: ['#e0407a', '#c31f63', '#ffeff2', '#ffd0da'],
      bi: ['#735a00', '#735a00', '#fbf3de', '#ebddba'],
      agenda: ['#3f38c6', '#3f38c6', '#f0f3ff', '#d5dcff'],
    },
    sombre: {
      doc: ['#7fafe2', '#99c5f4', '#242f3b', '#3d5268'],
      grid: ['#7fc492', '#9bd9ab', '#223226', '#3a5842'],
      slides: ['#d9ba70', '#edd18f', '#342d1c', '#5b4e2f'],
      pdf: ['#f68861', '#ffa789', '#40261d', '#714130'],
      email: ['#b788d4', '#d8b7f6', '#32293a', '#584867'],
      annuaire: ['#a0dfdf', '#bbf5f5', '#1a3232', '#2a5959'],
      guide: ['#f676c6', '#fda2d8', '#371c2c', '#6e3759'],
      form: ['#ee4e86', '#ff6899', '#3b1f27', '#683544'],
      bi: ['#b2a900', '#b2a900', '#2c2a0d', '#4d4a11'],
      agenda: ['#9476ff', '#a28dff', '#29253e', '#47406d'],
    },
  },
  // Brut : des primaires franches, à plat.
  brut: {
    clair: {
      doc: ['#1d4ce9', '#1136c0', '#e9f0ff', '#c5d8ff'],
      grid: ['#00893d', '#006e2f', '#e9f3ea', '#c5e0c9'],
      slides: ['#cc6300', '#a95100', '#faede6', '#efd0be'],
      pdf: ['#d40033', '#ac0027', '#ffebea', '#fdc9c7'],
      email: ['#864ed0', '#6c3daa', '#f2edfb', '#dcd1f5'],
      annuaire: ['#01818b', '#006870', '#e4f3f3', '#b8e1e1'],
      guide: ['#b0378b', '#8a276c', '#ffebf7', '#f9c6e4'],
      form: ['#a3004e', '#a3004e', '#ffeff2', '#ffd0da'],
      bi: ['#787200', '#6c6600', '#f6f5de', '#e2e1b7'],
      agenda: ['#5529bc', '#5529bc', '#f2f2ff', '#dcd9ff'],
    },
    sombre: {
      doc: ['#679cff', '#8bb4ff', '#212e45', '#384f7b'],
      grid: ['#45e77a', '#75fc99', '#14361d', '#1c5f30'],
      slides: ['#ffa658', '#ffc79a', '#3d2917', '#6c4625'],
      pdf: ['#ff7074', '#ff9a99', '#452222', '#793a3b'],
      email: ['#bc9cff', '#cfbaff', '#312844', '#564578'],
      annuaire: ['#00e0e2', '#32f8fa', '#003636', '#005c5d'],
      guide: ['#df7fbd', '#eaa5cf', '#371c2d', '#6e375b'],
      form: ['#fda4d3', '#fda4d3', '#38202d', '#63374f'],
      bi: ['#bfb60d', '#bfb60d', '#2c2a0e', '#4d4a11'],
      agenda: ['#bac7ff', '#bac7ff', '#252837', '#404662'],
    },
  },
});

// « Comme Grist » (`grist`) n'a pas de jeux à elle : ses types sont ceux de l'origine (la charte garde le document bleu, la grille verte, la présentation
// orange).
const SAME_AS = Object.freeze({ grist: 'defaut' });

// Les jetons de type d'une ambiance dans un mode ({ '--t-doc': '#2f6fed', … }), ou `{}` pour une ambiance ou un mode inconnu : les feuilles de style disent
// alors l'aspect d'origine. Un objet neuf à chaque appel.
export function typeTokens(id, mode) {
  const key = Object.hasOwn(SAME_AS, id) ? SAME_AS[id] : id;
  const set = Object.hasOwn(COLORS, key) && Object.hasOwn(COLORS[key], mode) ? COLORS[key][mode] : null;
  const out = {};
  if (!set) return out;
  for (const type of TYPES) PARTS.forEach((part, i) => { out[`--t-${type}${part}`] = set[type][i]; });
  return out;
}
