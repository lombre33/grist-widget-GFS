// Ce que la fabrication d'un fichier pour une autre app lit sans effet de bord (contrats 5.4, point 20) : la forme de la demande, le nom du fichier rendu et
// sa vérification (taille, premiers octets). Sorti de js/broker/fabrication.js pour s'essayer en code pur.

import { ERR, Refus } from './filter.js';

export const FORMATS = Object.freeze({
  png: { mime: 'image/png', head: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  pdf: { mime: 'application/pdf', head: [0x25, 0x50, 0x44, 0x46, 0x2d] },
});
// Ce que l'explorateur de GFS demande à une app pour son « Télécharger en ZIP » (contrats 5.4, point 29) : le document dans son format naturel. Les trois
// formats d'Office sont des archives ZIP (`PK\x03\x04`) ; un e-mail (`eml`) commence par un en-tête (`Nom: valeur`), vérifié par `looksLikeMessage` ; un `json`
// (23/12, le tableau de Board+ que l'app rouvre) commence par `{` ou `[` (`looksLikeJson`) ; le `pdf` est celui de FORMATS.
const ZIP_HEAD = [0x50, 0x4b, 0x03, 0x04];
export const EXPORT_FORMATS = Object.freeze({
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', head: ZIP_HEAD },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', head: ZIP_HEAD },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', head: ZIP_HEAD },
  eml: { mime: 'message/rfc822', head: null },
  json: { mime: 'application/json', head: null },
  pdf: FORMATS.pdf,
});
const KNOWN = Object.freeze({ ...FORMATS, ...EXPORT_FORMATS });
export const BYTES_MAX = 50 * 1024 * 1024;
export const LINES_MAX = 5000;
const MODEL_MAX = 200;
const TABLE_MAX = 100;
const NAME_MAX = 120;
const LABEL_MAX = 120;
const FILE_NAME_MAX = 200;
export const VALUES_MAX = 200;
const VALUE_NAME_MAX = 100;
const VALUE_MAX = 2000;

const refuse = message => new Refus(ERR.REFUSE, message);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export const mimeOf = format => KNOWN[format].mime;

// Un jour `AAAA-MM-JJ` qui existe au calendrier.
const isDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

function text(value, max, what, call = 'fabriquer') {
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) throw refuse(`${call} : ${what} doit être un texte de 1 à ${max} signes.`);
  return value;
}

function period(raw) {
  if (!isObject(raw) || !isDay(raw.du) || !isDay(raw.au) || raw.au < raw.du) throw refuse(
    'fabriquer : periode doit être { du, au, libelle } : deux jours AAAA-MM-JJ qui existent (le second pas avant le premier) et un libellé.');
  return { du: raw.du, au: raw.au, libelle: text(raw.libelle, LABEL_MAX, 'periode.libelle') };
}

// Les `valeurs` d'une demande (contrats 5.4, point 20) : des textes (nom -> valeur) que l'app qui demande envoie à celle qui fabrique, indépendants des
// colonnes. GFS n'en lit pas le sens : il vérifie la forme (au plus 200 noms de 1 à 100 signes, des textes de 2 000 signes au plus) et les rend tels quels,
// dans un objet neuf (un nom « __proto__ » reste une valeur comme les autres).
function values(raw) {
  if (!isObject(raw)) throw refuse('fabriquer : valeurs doit être un objet de textes (nom -> valeur).');
  const entries = Object.entries(raw);
  if (entries.length > VALUES_MAX) throw refuse(`fabriquer : valeurs porte ${VALUES_MAX} noms au plus.`);
  for (const [name, value] of entries) {
    if (name === '' || name.length > VALUE_NAME_MAX) throw refuse(`fabriquer : chaque nom de valeur doit faire de 1 à ${VALUE_NAME_MAX} signes.`);
    if (typeof value !== 'string') throw refuse(`fabriquer : la valeur « ${name.slice(0, 40)} » doit être un texte (valeurs : des textes seulement).`);
    if (value.length > VALUE_MAX) throw refuse(`fabriquer : la valeur « ${name.slice(0, 40)} » dépasse ${VALUE_MAX} signes.`);
  }
  return Object.fromEntries(entries);
}

// `fabriquer { app, modele, format, table, lignes, periode?, nom?, valeurs? }` -> la même demande, lue. Une forme hors règle est refusée (GFS_REFUSE), avec sa
// raison en mots, avant que rien ne démarre.
export function readRequest(args) {
  const given = isObject(args) ? args : {};
  const request = { app: text(given.app, 64, 'app'), modele: text(given.modele, MODEL_MAX, 'modele') };
  if (!Object.hasOwn(FORMATS, given.format)) throw refuse('fabriquer : format doit valoir « png » ou « pdf ».');
  request.format = given.format;
  request.table = text(given.table, TABLE_MAX, 'table');
  if (!Array.isArray(given.lignes) || given.lignes.length > LINES_MAX || !given.lignes.every(line => Number.isInteger(line) && line >= 1)) throw refuse(
    `fabriquer : lignes doit être une liste de 0 à ${LINES_MAX} numéros de ligne (des entiers d'au moins 1).`);
  request.lignes = given.lignes.slice();
  if (given.periode !== undefined) request.periode = period(given.periode);
  if (given.nom !== undefined) request.nom = text(given.nom, NAME_MAX, 'nom');
  if (given.valeurs !== undefined) request.valeurs = values(given.valeurs);
  return request;
}

// `exporter { app, type, id, nom?, format? }` (l'explorateur de GFS) -> la même demande, lue : le fichier de l'app (`id`, la ligne de sa table, en texte) et
// son type. Une forme hors règle est refusée (GFS_REFUSE) avant que rien ne démarre.
export function readExport(args) {
  const given = isObject(args) ? args : {};
  const ask = (value, max, what) => text(value, max, what, 'exporter');
  const request = { app: ask(given.app, 64, 'app'), type: ask(given.type, 80, 'type'), modele: ask(String(given.id ?? ''), MODEL_MAX, 'id') };
  if (given.nom !== undefined) request.nom = ask(given.nom, NAME_MAX, 'nom');
  if (given.format !== undefined) request.format = ask(given.format, 10, 'format'); // l'un des formats que l'app déclare pour ce type (`exportFile` le vérifie)
  return request;
}

// Le nom du fichier rendu : GFS retire les retours à la ligne et les barres, le borne à 200 signes et lui pose la terminaison du format. `raw` : le nom que
// l'app a rendu ; `fallback` : le nom de la demande, quand l'app n'en a pas dit.
export function fileName(raw, format, fallback) {
  const clean = value => String(typeof value === 'string' ? value : '').replace(/[\u0000-\u001f\u007f/\\]+/g, ' ').replace(/\s+/g, ' ').trim();
  const ending = `.${format}`;
  let base = clean(raw) || clean(fallback) || format;
  if (base.toLowerCase().endsWith(ending)) base = base.slice(0, -ending.length).trim();
  return `${base.slice(0, FILE_NAME_MAX - ending.length).trim() || format}${ending}`;
}

// Un e-mail commence par une ligne d'en-tête : un nom de champ (signes imprimables sauf « : »), deux-points, la valeur.
const looksLikeMessage = bytes => /^[\x21-\x39\x3b-\x7e]+:/.test(new TextDecoder('utf-8').decode(bytes));

// Un fichier JSON commence, passé l'éventuelle marque d'ordre des octets et les blancs, par une accolade ou un crochet.
const looksLikeJson = bytes => /^\uFEFF?\s*[{[]/.test(new TextDecoder('utf-8').decode(bytes));
const LOOKS = Object.freeze({ eml: looksLikeMessage, json: looksLikeJson });

// Un fichier de 1 octet à 50 Mo qui commence comme le format annoncé.
export async function checkFile(file, format) {
  if (!(file instanceof Blob) || file.size < 1 || file.size > BYTES_MAX) return false;
  const { head } = KNOWN[format];
  if (!head) return LOOKS[format](new Uint8Array(await file.slice(0, 256).arrayBuffer()));
  const bytes = new Uint8Array(await file.slice(0, head.length).arrayBuffer());
  return head.every((byte, index) => bytes[index] === byte);
}
