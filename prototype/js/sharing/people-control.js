// Ce que le contrôleur fait de l'onglet « Personnes » de « Gérer les partages » (22/12 ; js/sharing/people-model.js dit ce qu'on lit,
// js/sharing/people-window.js le
// dessine) : choisir la personne (la liste avec recherche des adresses connues, ou l'annuaire), lire ses accès avec ce que la personne qui ouvre l'écran a le
//   droit de lire (rien n'est élargi : un administrateur d'espace lit les lignes de ses espaces, un administrateur du document toutes les lignes de partage, un
//   propriétaire tout, groupes compris), les fichiers qu'elle a créés (l'auteur que Grist écrit, `GFS_Author`). Les écritures sont dans
//   js/sharing/people-plan.js.

import { pickFrom } from '../ui/pick-window.js';
import { aliased } from './helper-names.js';
import { STAMP } from './sharing-model.js';
import { authorTargets } from './authorless.js';
import { TABLE as FILING_TABLE } from '../files/rangement.js';
import { addressesIn, knownAddresses, suggestionsFor } from './group-suggest.js';
import { accessOf, labelOf } from './people-model.js';
import { readReprises } from './transfer-undo.js';

const lower = value => String(value ?? '').trim().toLowerCase();
const ADDRESS = /^[^\s@,;<>()"'[\]]+@[^\s@,;<>()"'[\]]+\.[^\s@,;<>()"'[\]]+$/;

// Les fichiers d'une table lue dont `person` est l'auteur : { key, space, folder }. `places` : clé du fichier → clé de l'espace où il est rangé.
function authoredIn(target, data, me, places) {
  const view = aliased(data);
  if (!view || !Array.isArray(view.id) || !Array.isArray(view[STAMP])) return [];
  const skipped = (target.exclude || []).filter(([column]) => Array.isArray(view[column]));
  const out = [];
  view.id.forEach((rowId, i) => {
    if (lower(view[STAMP][i]) !== me || skipped.some(([column, values]) => values.includes(String(view[column][i])))) return;
    const key = `${target.prefix}${target.id && Array.isArray(view[target.id]) ? view[target.id][i] : rowId}`;
    out.push({ key, table: target.table, row: rowId, space: places.get(key) || '',
      folder: Array.isArray(view.GFS_Folder) ? String(view.GFS_Folder[i] || '') : '' });
  });
  return out;
}

export class PeopleControl {
  #o;

  // opts : { port, targets() → les tables de fichiers, files() → les fichiers que l'explorateur montre (leurs noms), rows(table) → les lignes d'une
  //   table de GFS (ou null), identity(), t, container, inertTargets, pick?(options), pickPerson?(options) → la personne choisie dans l'annuaire ({ email }) }
  constructor(opts) { this.#o = opts; }

  // Ce que la personne qui ouvre l'écran y administre : null pour un propriétaire (tout), sinon `adminScope` (null : l'onglet n'est pas pour elle).
  scopeOf(state) { return state.owner === true ? null : (state.admin || null); }

  // Les fichiers dont `me` est l'auteur, lus dans les tables de fichiers (une table absente du document est laissée). Un administrateur d'espace ne garde que
  // ceux de ses espaces : les autres, Grist ne les lui laisse pas lire (et ce n'est pas à lui de les compter).
  async #created(state, me, scope) {
    const places = new Map((state.placeRows || []).filter(row => row.Target && row.Space).map(row => [String(row.Target), String(row.Space)]));
    const out = [];
    for (const target of authorTargets(this.#o.targets())) {
      let data = null;
      try { data = await this.#o.port.doc.fetchTable(target.table); } catch (error) { /* la table n'est pas dans le document */ }
      if (data) out.push(...authoredIn(target, data, me, places));
    }
    return scope && scope.kind === 'spaces' ? out.filter(file => scope.keys.includes(file.space)) : out;
  }

  // Les noms que GFS connaît : celui d'un fichier (l'explorateur), celui d'un dossier de « Moi » (le dernier mot de son chemin, ou la ligne d'état de
  // `GFS_Filing` quand le partage porte son numéro : un propriétaire seul lit ces lignes).
  #names(filing) {
    const byKey = new Map((this.#o.files ? this.#o.files() : []).map(file => [String(file.key), String(file.name || '')]));
    const folders = new Map((filing || []).map(row => [String(row.id), String(row.Folder || '')]));
    const last = path => String(path || '').split('/').filter(Boolean).pop() || '';
    return { file: key => byKey.get(key) || '', folder: (owner, line) => last(line.path) || last(folders.get(String(line.id))) };
  }

  // Les accès de `person` (une adresse) : le modèle d'écran de js/sharing/people-model.js. `state` : celui de la fenêtre (`ManageControl.load`).
  async read(state, person) {
    const me = lower(person);
    const scope = this.scopeOf(state);
    const owner = state.owner === true;
    const [created, filing] = await Promise.all([this.#created(state, me, scope), owner ? this.#o.rows(FILING_TABLE) : Promise.resolve([])]);
    const filingRows = filing || [];
    const view = accessOf({ person: me, shares: state.shareRows, groups: state.groups, membersKnown: owner, spaces: state.spaceRows, scope, created,
      names: this.#names(filingRows), raw: owner ? state.rules : null });
    return { ...view, filingRows: owner ? filingRows : [], reprises: owner ? readReprises(filingRows) : [] };
  }

  // Le nom d'une ligne de partage pour l'aperçu d'une reprise : l'espace, le dossier, le fichier tel que GFS le connaît (`filing` : les lignes du rangement).
  labeller(state, filing) {
    const names = this.#names(filing || []);
    const rows = new Map((state.spaceRows || []).filter(row => row.Key).map(row => [String(row.Key), row]));
    return line => labelOf(line, names, rows);
  }

  // Les adresses à proposer : celles de ce que la personne qui ouvre l'écran lit (partages, groupes qu'un propriétaire lit, rangements d'un propriétaire, et
  // pour un administrateur d'espace les personnes que voient ses espaces).
  async #known(state, scope) {
    const owner = state.owner === true;
    const filing = owner ? (await this.#o.rows(FILING_TABLE)) || [] : [];
    const sees = (state.spaceRows || []).filter(row => !scope || scope.kind !== 'spaces' || scope.keys.includes(String(row.Key))).flatMap(row =>
      (Array.isArray(row.Sees) ? row.Sees : []).filter(item => typeof item === 'string' && item !== 'L'));
    return [...new Set([...knownAddresses({ me: this.#o.identity ? this.#o.identity() : '', shares: state.shareRows,
      groups: owner ? state.rows : [], filing }), ...sees.map(lower)])].sort((a, b) => a.localeCompare(b));
  }

  // Choisir une personne : la liste avec recherche des adresses connues, « Depuis l'annuaire… » et une adresse tapée (jamais une impasse). `skip` : les
  // adresses qui ne sont pas à proposer (celle qu'on remplace). Rend l'adresse, ou null quand la personne renonce.
  async choose(state, { title, text, skip = [] } = {}) {
    const { t, container, inertTargets } = this.#o;
    const scope = this.scopeOf(state);
    const away = new Set(skip.map(lower));
    const known = (await this.#known(state, scope)).filter(address => !away.has(address));
    const items = [...(this.#o.pickPerson ? [{ value: '@annuaire', label: t('people.pick.annuaire'), glyph: 'annuaire', pinned: true, alt: false }] : []),
      ...suggestionsFor({ known })];
    const answer = await (this.#o.pick || pickFrom)({ container, inertTargets, t, title: title || t('people.pick.title'), text: text || t('people.pick.text'),
      items, none: t('people.pick.none'),
      create: { glyph: 'mail', label: typed => (typed ? t('people.pick.create', { address: typed }) : t('people.pick.new')), hint: () => t('people.pick.hint'),
        blank: t('people.pick.blank'), empty: t('people.pick.empty'),
        refuse: typed => (!ADDRESS.test(typed.toLowerCase()) ? t('people.pick.refuse') : (away.has(lower(typed)) ? t('people.pick.same') : null)) } });
    if (!answer) return null;
    if (typeof answer === 'object') return addressesIn(answer.create)[0] || null;
    if (answer === '@annuaire') return this.#fromDirectory(away);
    return answer;
  }

  async #fromDirectory(away) {
    const person = await this.#o.pickPerson({ title: this.#o.t('people.pick.title'), own: true });
    const address = person && lower(person.email);
    return address && ADDRESS.test(address) && !away.has(address) ? address : null;
  }
}
