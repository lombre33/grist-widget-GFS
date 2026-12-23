// « Nouveau > Répertoire… » (14/12, première version du répertoire) : ce que la personne décrit (le nom du répertoire, ses champs, leur forme) et ce que GFS en
// écrit : les colonnes de la table à créer et la définition du répertoire (`config`). Du code sans effet de bord, essayé sous Node
// (test/repertoire-spec.test.mjs) ; la fenêtre est à js/annuaire/repertoire-window.js, la création à js/annuaire/repertoire-create.js.
//
// Un champ est { id (local), label, shape, filter, card, rank (0 : non rangé, sinon son rang), values (les choix proposés, pour un choix) }. Le premier champ
// est le titre de la fiche (`config.name`) : il se dit en texte court, il ne se retire pas.

// Les formes d'un champ : le type de colonne que Grist écrit et ce que la fiche en fait (`annuaire-shapes.js` : un texte long se lit en paragraphes, un lien se
// clique). `rank` : peut ranger les fiches (un seul choix par fiche) ; `filter` : peut se filtrer (`FILTER_GENRES`, js/annuaire/annuaire-model.js).
export const SHAPES = Object.freeze({
  short: { type: 'Text', rank: true, filter: false },
  long: { type: 'Text', options: { wrap: true }, rank: false, filter: false },
  choice: { type: 'Choice', rank: true, filter: true, values: true },
  tags: { type: 'ChoiceList', rank: false, filter: true, values: true },
  number: { type: 'Numeric', rank: false, filter: false },
  date: { type: 'Date', rank: false, filter: false },
  bool: { type: 'Bool', rank: true, filter: true },
  link: { type: 'Text', options: { widget: 'HyperLink' }, rank: false, filter: false },
});
export const SHAPE_IDS = Object.freeze(Object.keys(SHAPES));

// Les modèles de départ d'« Autre chose » : le nom proposé, les champs (le premier est le titre), chacun avec son nom en français et en anglais. Rien n'y est
// propre à un usage : ce sont des exemples de champs que la personne change, retire ou complète avant de créer quoi que ce soit.
const f = (label, shape, extra = {}) => ({ label, shape, filter: false, card: false, rank: 0, values: [], ...extra });
export const MODELS = Object.freeze({
  blank: { name: ['Mon répertoire', 'My catalogue'], fields: [f(['Intitulé', 'Title'], 'short'), f(['Description', 'Description'], 'long')] },
  actions: { name: ['Actions', 'Actions'], fields: [f(['Intitulé', 'Title'], 'short'), f(['Porteur', 'Owner'], 'choice', { filter: true, card: true }),
    f(['Objectif', 'Objective'], 'choice', { filter: true, card: true, rank: 1 }), f(['Thématique', 'Theme'], 'tags', { filter: true, card: true }),
    f(['Raisons', 'Reasons'], 'long'), f(['Résultats attendus', 'Expected results'], 'long'), f(['Déploiement', 'Deployment'], 'long'),
      f(['Budget', 'Budget'], 'number'),
    f(['Retour d’expérience', 'Lessons learned'], 'long'), f(['Ressources', 'Resources'], 'link'), f(['Responsable', 'Manager'], 'short'),
      f(['Référent', 'Referent'], 'short')] },
  tools: { name: ['Outils', 'Tools'], fields: [f(['Intitulé', 'Title'], 'short'), f(['Catégorie', 'Category'], 'choice', { filter: true, card: true, rank: 1 }),
    f(['Description', 'Description'], 'long'), f(['Lien', 'Link'], 'link'), f(['Responsable', 'Manager'], 'short'), f(['Coût', 'Cost'], 'number')] },
});
export const MODEL_IDS = Object.freeze(Object.keys(MODELS));

// Le mot d'un modèle dans la langue de la personne (`lang` : 'fr' ou 'en').
const word = (pair, lang) => pair[lang === 'en' ? 1 : 0];
export const modelName = (modelId, lang = 'fr') => word((MODELS[modelId] || MODELS.blank).name, lang);

// Un brouillon d'après un modèle (jamais le modèle lui-même : la personne le modifie). Chaque champ reçoit un numéro local.
export function draftOf(modelId, name = '', lang = 'fr') {
  const model = MODELS[modelId] || MODELS.blank;
  return { name: name || word(model.name, lang), fields: model.fields.map((field, at) =>
    ({ ...field, label: word(field.label, lang), values: [...field.values], id: `f${at + 1}` })) };
}

// Un nouveau champ vide (texte court), numéroté après les autres.
export function newField(draft, label = '') {
  const used = draft.fields.map(field => Number(String(field.id).slice(1))).filter(Number.isFinite);
  return { id: `f${Math.max(0, ...used) + 1}`, label, shape: 'short', filter: false, card: false, rank: 0, values: [] };
}

// Ce qu'une forme permet : « Ranger par ce champ » et « Filtre » ne s'allument que là où ils ont un sens (un champ qui n'en a pas les garde grisés, avec sa
// raison).
export const canRank = field => SHAPES[field.shape].rank === true;
export const canFilter = field => SHAPES[field.shape].filter === true;
export const hasValues = field => SHAPES[field.shape].values === true;

// Change la forme d'un champ : ce qu'elle ne permet pas s'éteint (un champ en texte long ne range plus, et son rang se referme).
export function reshape(draft, id, shape) {
  const fields = draft.fields.map(field => {
    if (field.id !== id) return field;
    const next = { ...field, shape };
    return { ...next, filter: canFilter(next) && field.filter, rank: canRank(next) ? field.rank : 0 };
  });
  return renumber({ ...draft, fields });
}

// Les rangs se suivent de 1 à n sans trou (retirer ou éteindre un rang referme les autres).
export function renumber(draft) {
  const ranked = draft.fields.filter(field => field.rank > 0).sort((a, b) => a.rank - b.rank);
  const rank = new Map(ranked.map((field, at) => [field.id, at + 1]));
  return { ...draft, fields: draft.fields.map(field => ({ ...field, rank: rank.get(field.id) || 0 })) };
}

// Range (ou ne range plus) par un champ : un champ rangé prend le rang suivant, un champ qui ne l'est plus referme les rangs.
export function toggleRank(draft, id) {
  const next = Math.max(0, ...draft.fields.map(field => field.rank)) + 1;
  return renumber({ ...draft, fields: draft.fields.map(field => (field.id !== id || !canRank(field) ? field : { ...field, rank: field.rank ? 0 : next })) });
}

// L'identifiant de colonne d'un nom : sans accent ni signe, une majuscule au début, jamais vide ni commençant par un chiffre (Grist les veut ainsi) ; un
// identifiant déjà pris (`taken`, un Set) prend « _2 », « _3 »…
export function columnIdOf(label, taken = new Set()) {
  const base = String(label).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const start = /^[A-Za-z]/.test(base) ? base : `F_${base}`.replace(/_$/, '');
  let id = start.charAt(0).toUpperCase() + start.slice(1);
  for (let n = 2; taken.has(id.toLowerCase()); n += 1) id = `${start.charAt(0).toUpperCase()}${start.slice(1)}_${n}`;
  taken.add(id.toLowerCase());
  return id;
}

// Les colonnes de la table à créer, dans l'ordre des champs : [{ id, label, type, widgetOptions? }] (le format d'`AddTable`).
export function columnsOf(draft) {
  const taken = new Set();
  return draft.fields.map(field => {
    const shape = SHAPES[field.shape];
    const options = { ...(shape.options || {}), ...(hasValues(field) && field.values.length ? { choices: field.values } : {}) };
    return { id: columnIdOf(field.label || 'Champ', taken), label: field.label.trim(), type: shape.type,
      ...(Object.keys(options).length ? { widgetOptions: JSON.stringify(options) } : {}) };
  });
}

// Pourquoi le brouillon ne peut pas encore se créer : la clé du texte, ou '' quand il le peut. Un nom vide, un champ sans nom ou deux champs qui portent le
// même nom (comparés sans accents ni casse) ne s'écrivent pas.
export function problemOf(draft) {
  const same = text => String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  if (!draft.name.trim()) return 'rp.err.name';
  if (draft.fields.some(field => !field.label.trim())) return 'rp.err.field';
  const names = draft.fields.map(field => same(field.label));
  return new Set(names).size === names.length ? '' : 'rp.err.dup';
}

// La définition du répertoire (`config`, js/annuaire/annuaire-config.js) d'après le brouillon et les colonnes que Grist a créées (`made` : [{ id }], dans
// l'ordre des champs ; l'identifiant réel peut différer de celui qu'on a demandé). Le premier champ est le titre ; les champs rangés deviennent les niveaux de
// la hiérarchie (dans l'ordre de leur rang, chacun avec son filtre) ; « Carte » met le champ sur la carte « Vitrine », qui ne s'allume que si un champ le
// demande.
export function configOf(draft, made) {
  const col = field => made[draft.fields.indexOf(field)].id;
  const [title, ...rest] = draft.fields;
  const levels = rest.filter(field => field.rank > 0).sort((a, b) => a.rank - b.rank).map(field => ({ label: field.label.trim(), path: [col(field)] }));
  // un champ rangé a déjà son filtre (un par niveau) et se lit dans « Rattachement » : il ne reste dans les champs que pour la carte
  const fields = rest.filter(field => !field.rank || field.card).map(field => ({ col: col(field), path: [], label: field.label.trim(),
    filter: canFilter(field) && field.filter && !field.rank, list: false, column: false, ...(field.card ? { card: true } : {}) }));
  const vitrine = rest.some(field => field.card);
  // les intitulés d'un répertoire sont des phrases : l'organigramme les écrit en entier (« Noms entiers », js/annuaire/annuaire-org-look.js)
  return { v: 1, kind: 'items', name: col(title), hierarchy: levels.length > 0, levels, filterMode: 'bar', fields,
    look: { ...(vitrine ? { style: 'vitrine' } : {}), org: { names: true } } };
}

// Ce que la fenêtre dit qu'elle va écrire, avant de le faire : le nombre de colonnes et les noms.
export const describe = draft => ({ table: draft.name.trim(), count: draft.fields.length, names: draft.fields.map(field => field.label.trim()) });
