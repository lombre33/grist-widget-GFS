// Ce que la demande d'une action à une autre app lit sans effet de bord (contrats 5.4, point 30 ; décision du porteur du 23/12, « Calendar+ crée l'événement
// ») : la forme de la demande `demander { app, action, valeurs }` et celle de la réponse de l'app qui reçoit. Sorti de js/broker/fabrication.js pour s'essayer
// en code pur. Une forme hors règle est refusée (GFS_REFUSE) avec sa raison en mots, avant que rien ne démarre : la liste des actions est fermée, comme celle
// des formats de `fabriquer` ; une action de plus s'ajoute par un avenant au contrat, avec sa forme.

import { ERR, Refus } from './filter.js';
import { DEMAND_ACTIONS } from '../apps/manifest-fabrication.js';

export const EVENTS_MAX = 200;
const TITLE_MAX = 200;
const CALENDAR_MAX = 120;
const PLACE_MAX = 200;
const NOTE_MAX = 2000;
const ID_MAX = 64;
const REASON_MAX = 300;
const CODE = /^GFS_[A-Z_]{1,40}$/;
const EVENT_KEYS = ['titre', 'debut', 'fin', 'agenda', 'lieu', 'note'];

const refuse = message => new Refus(ERR.REFUSE, message);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function text(value, max, what) {
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) throw refuse(`demander : ${what} doit être un texte de 1 à ${max} signes.`);
  return value;
}

// Un jour `AAAA-MM-JJ` qui existe au calendrier, ou un jour et une heure `AAAA-MM-JJTHH:MM` (heure de la personne, sans fuseau : Calendar+ l'entend comme
// ses propres saisies). Rend `{ day, time }` (`time` : null pour une journée entière), ou null.
function moment(value) {
  const found = typeof value === 'string' ? /^(\d{4}-\d{2}-\d{2})(?:T([01]\d|2[0-3]):([0-5]\d))?$/.exec(value) : null;
  const date = found ? new Date(`${found[1]}T00:00:00Z`) : null;
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== found[1]) return null; // 2026-02-30 et 2026-13-01 n'existent pas
  return { day: found[1], time: found[2] === undefined ? null : `${found[2]}:${found[3]}` };
}

// `debut` et `fin` : la même forme (deux jours, ou deux jours et heures), `fin` pas avant `debut`. Pour une journée entière, `fin` est le dernier jour compris.
function span(event, where) {
  const start = moment(event.debut);
  if (!start) throw refuse(`demander : ${where}.debut doit être un jour AAAA-MM-JJ, ou un jour et une heure AAAA-MM-JJTHH:MM, qui existent.`);
  if (event.fin === undefined) return;
  const end = moment(event.fin);
  if (!end) throw refuse(`demander : ${where}.fin doit être un jour AAAA-MM-JJ, ou un jour et une heure AAAA-MM-JJTHH:MM, qui existent.`);
  if ((start.time === null) !== (end.time === null)) throw refuse(
    `demander : ${where}.debut et ${where}.fin doivent avoir la même forme (deux jours, ou deux jours et heures).`);
  if (event.fin < event.debut) throw refuse(`demander : ${where}.fin ne peut pas être avant ${where}.debut.`);
}

// Un événement : titre et début, le reste en option ; aucune clé que le contrat ne nomme (une de plus s'ajoute par un avenant).
function event(raw, at) {
  const where = `evenements[${at}]`;
  if (!isObject(raw)) throw refuse(`demander : ${where} doit être un objet { titre, debut, fin?, agenda?, lieu?, note? }.`);
  const unknown = Object.keys(raw).find(key => !EVENT_KEYS.includes(key));
  if (unknown !== undefined) throw refuse(`demander : ${where}.${unknown.slice(0, 40)} n'est pas une clé de l'événement (${EVENT_KEYS.join(', ')}).`);
  const made = { titre: text(raw.titre, TITLE_MAX, `${where}.titre`) };
  span(raw, where);
  made.debut = raw.debut;
  if (raw.fin !== undefined) made.fin = raw.fin;
  if (raw.agenda !== undefined) made.agenda = text(raw.agenda, CALENDAR_MAX, `${where}.agenda`);
  if (raw.lieu !== undefined) made.lieu = text(raw.lieu, PLACE_MAX, `${where}.lieu`);
  if (raw.note !== undefined) made.note = text(raw.note, NOTE_MAX, `${where}.note`);
  return made;
}

// Les `valeurs` de `evenement.creer` : `{ evenements: [ … ] }`, de 1 à 200 événements, rendues dans des objets neufs.
function eventValues(raw) {
  if (!isObject(raw) || Object.keys(raw).some(key => key !== 'evenements')) throw refuse(
    'demander : valeurs doit être { evenements: [ … ] } pour evenement.creer.');
  if (!Array.isArray(raw.evenements) || raw.evenements.length < 1 || raw.evenements.length > EVENTS_MAX) throw refuse(
    `demander : valeurs.evenements doit être une liste de 1 à ${EVENTS_MAX} événements.`);
  return { evenements: raw.evenements.map(event) };
}

const READERS = Object.freeze({ 'evenement.creer': eventValues });

// `demander { app, action, valeurs }` -> la même demande, lue.
export function readDemand(args) {
  const given = isObject(args) ? args : {};
  const request = { app: text(given.app, ID_MAX, 'app') };
  if (typeof given.action !== 'string' || !DEMAND_ACTIONS.includes(given.action)) throw refuse(
    `demander : action doit valoir l'une de : ${DEMAND_ACTIONS.join(', ')}.`);
  request.action = given.action;
  request.valeurs = READERS[given.action](given.valeurs);
  return request;
}

// Combien de choses la demande porte (les événements d'`evenement.creer`) : le nombre que dit la ligne d'état.
export const demandCount = request => request.valeurs.evenements.length;

// Un élément de la réponse : `{ index, … }` dont l'index est celui d'un événement demandé, pas déjà répondu. Rend l'élément lu, ou null.
function entry(raw, count, seen, read) {
  if (!isObject(raw) || !Number.isInteger(raw.index) || raw.index < 0 || raw.index >= count || seen.has(raw.index)) return null;
  const made = read(raw);
  if (made) seen.add(raw.index);
  return made;
}

const short = (value, max) => typeof value === 'string' && value.trim() !== '' && value.length <= max;
const readCreated = raw => {
  const id = typeof raw.id === 'string' || typeof raw.id === 'number' ? String(raw.id).trim() : '';
  if (!id || id.length > ID_MAX || (raw.agenda !== undefined && !short(raw.agenda, CALENDAR_MAX))) return null;
  return { index: raw.index, id, ...(raw.agenda !== undefined ? { agenda: raw.agenda } : {}) };
};
// Un refus garde le code de l'app s'il est de la forme `GFS_…`, sinon `GFS_ECHEC` ; sa raison est bornée à 300 signes.
const readRefused = raw => (typeof raw.raison === 'string' && raw.raison.trim() !== ''
  ? { index: raw.index, code: typeof raw.code === 'string' && CODE.test(raw.code) ? raw.code : ERR.ECHEC, raison: raw.raison.slice(0, REASON_MAX) } : null);

// La réponse de l'app qui reçoit : `{ crees: [ { index, id, agenda? } ], refuses: [ { index, code, raison } ] }`, un élément par événement demandé au plus,
// chaque index celui de la demande. Rend la réponse lue, avec les événements sans réponse dits refusés (`gap` est leur raison : GFS ne les devine pas créés),
// ou null quand la forme est mauvaise (`GFS_ECHEC` chez l'appelant).
export function readAnswer(raw, count, gap) {
  if (!isObject(raw) || !Array.isArray(raw.crees ?? []) || !Array.isArray(raw.refuses ?? [])) return null;
  const created = raw.crees ?? [];
  const refused = raw.refuses ?? [];
  if (created.length + refused.length > count) return null;
  const seen = new Set();
  const answer = { crees: created.map(item => entry(item, count, seen, readCreated)), refuses: refused.map(item => entry(item, count, seen, readRefused)) };
  if ([...answer.crees, ...answer.refuses].includes(null)) return null;
  for (let index = 0; index < count; index += 1) if (!seen.has(index)) answer.refuses.push({ index, code: ERR.ECHEC, raison: gap });
  return answer;
}
