// L'export « pour My Maps » de la carte des lieux (module Annuaire, demande du porteur du 01/01/2027 : « inventorier des lieux à la fois sur une carte et dans
// un tableur » ; choix du même jour : « Carte, puis export My Maps »). La liste que l'annuaire montre (la recherche et les filtres l'ont déjà réduite), un lieu
// par ligne, en CSV que Google My Maps importe sur un calque : le nom, l'adresse, la latitude, la longitude, puis les champs que la liste montre (genre, usage,
// places…). Du code sans effet de bord, essayé sous Node (test/annuaire-places-export.test.mjs) ; le bouton est à js/annuaire/annuaire-places-map.js,
// l'enregistrement du fichier à js/annuaire/annuaire-control.js.
//
// Ce que My Maps demande, et que le CSV de la fenêtre « Écrire » (point-virgule, BOM) ne donne pas : des virgules, de l'UTF-8 ; la latitude et la longitude en
// nombres avec un point (« -0.55 » : jamais l'apostrophe que `formulaSafe` met devant un texte qui commence par « - »). Un lieu sans coordonnées garde ses
// cases vides (jamais 0 : ce serait un repère au large de l'Afrique) et son adresse, que My Maps sait placer d'après le texte.

import { fieldLabel } from './annuaire-config.js';
import { fieldGenres } from './annuaire-model.js';
import { shown as shownValue } from './annuaire-panes.js';
import { formulaSafe, fileName } from './annuaire-mail.js';
import { coordsOf } from './annuaire-plan.js';

export const MYMAPS_MAX = 2000; // les lignes qu'une importation de My Maps lit au plus

// Les noms de colonnes que My Maps reconnaît d'eux-mêmes pour la position : les mêmes mots dans toutes les langues, donc pas dans les textes traduits.
export const LAT_LABEL = 'Latitude';
export const LNG_LABEL = 'Longitude';
const FILE_WORD = 'My Maps'; // le mot qui dit, dans le nom du fichier, pour qui il est fait

const OWN = Object.freeze(['Name', 'Address', 'Lat', 'Lng']); // les colonnes du lieu que le fichier écrit déjà à part : jamais deux fois

// Un champ de CSV : entre guillemets quand il en a besoin (virgule, guillemet, retour à la ligne).
const csvField = text => (/[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

// Les colonnes du fichier. `read` : l'annuaire lu (`config`, `schema`, `annuaire.table`, `places.plan`) aux mots des lieux ; `words` : { name, address, lat,
// lng }.
// Chacune : { label, of(personne, lieu) -> texte, number }.
export function myMapsColumns(read, { t, locale, words }) {
  const genres = fieldGenres(read.config, read.annuaire.table, read.schema);
  const show = (value, genre) => shownValue(value, genre, { t, locale });
  const columns = [{ label: words.name, of: (person, place) => place.name || person.name },
    { label: words.address, of: (person, place) => place.address || '' },
    { label: words.lat, number: true, of: (person, place) => (coordsOf(place) ? String(coordsOf(place).lat) : '') },
    { label: words.lng, number: true, of: (person, place) => (coordsOf(place) ? String(coordsOf(place).lng) : '') }];
  for (const field of read.config.fields.filter(each => (each.list || each.column) && !OWN.includes(each.col))) {
    columns.push({ label: fieldLabel(field), of: person => (person.fields[field.col] || []).map(value => show(value, genres[field.col])).join(', ') });
  }
  return columns;
}

// Le CSV : la ligne des noms de colonnes, puis un lieu par ligne (une seule fois chacun, dans l'ordre de la liste). Rend { text, count, missing (les lieux sans
// coordonnées) }.
export function myMapsCsv(columns, people, plan) {
  const lines = [columns.map(column => csvField(formulaSafe(column.label)))];
  const seen = new Set();
  let missing = 0;
  for (const person of people) {
    const place = plan && plan.byId.get(person.row);
    if (!place || seen.has(place.id)) continue;
    seen.add(place.id);
    if (!coordsOf(place)) missing += 1;
    lines.push(columns.map(column => { const text = column.of(person, place); return csvField(column.number ? text : formulaSafe(text)); }));
  }
  return { text: `${lines.map(line => line.join(',')).join('\r\n')}\r\n`, count: lines.length - 1, missing };
}

// Le fichier d'un geste « Exporter pour My Maps » : { name, text, count, missing }.
export function myMapsFile({ read, people, t, locale, day }) {
  const words = { name: t('an.col.name'), address: t('an.pl.f.address'), lat: LAT_LABEL, lng: LNG_LABEL };
  const file = myMapsCsv(myMapsColumns(read, { t, locale, words }), people, read.places.plan);
  return { ...file, name: fileName(`${read.annuaire.name} ${FILE_WORD}`, day) };
}

// Ce que l'annuaire dit une fois le fichier enregistré : son nom et le nombre de lieux, puis, au besoin, les lieux sans coordonnées et la limite de My Maps.
export function myMapsNotice(file, t) {
  const parts = [t('an.pm.exported', { name: file.name, n: file.count })];
  if (file.missing) parts.push(t('an.pm.exportedMissing', { n: file.missing }));
  if (file.count > MYMAPS_MAX) parts.push(t('an.pm.exportedMax', { max: MYMAPS_MAX }));
  return parts.join(' ');
}
