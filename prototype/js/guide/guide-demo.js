// Le guide de démonstration (« Nouveau > Depuis un modèle », demande du porteur du 10/12 : « un template de guide permettant de démontrer la feature, qui
// créera ses tables »). Du code sans effet de bord, essayé sous Node : ce que la démonstration contient (un annuaire inventé, un guide de quatorze démarches)
// et la façon dont elle se lit, sans rien écrire dans Grist ; l'écriture est à js/guide/guide-demo-run.js, les mots à js/i18n/i18n-guide-demo.js.
//
// Ce que la démonstration montre, démarche par démarche : un contact **personne** (la colonne de contact vise l'annuaire), un contact **service** (son ou sa
// responsable, retrouvé dans l'annuaire), un contact **poste** (celles et ceux qui le tiennent), l'**héritage** (un thème dit ses contacts, les démarches du
// dessous les reprennent, certaines en choisissent d'autres), le repli **« À défaut »** (un poste vacant), un **parcours** rangé par jour relatif, et « À
// vérifier » (un poste vacant, une démarche pas relue depuis plus d'un an, un brouillon sans contact). Les personnes sont inventées, leurs adresses sont en
// `@demo.example` (un domaine réservé : aucun message ne peut partir vers une vraie personne).

// Les tables que la démonstration crée, avec le nom qu'elles voudraient ; un nom pris reçoit un numéro (`freeName`).
export const DEMO_TABLES = Object.freeze({ services: 'Demo_Services', people: 'Demo_People', procedures: 'Demo_Procedures' });
// Les colonnes de la table des démarches propres à la démonstration : un rôle de contact chacune, la case brouillon et la date de relecture.
export const DEMO_COLUMNS = Object.freeze({ ask: 'Contact', validate: 'Validator', problem: 'Escalation', fallback: 'Fallback', draft: 'Draft',
  verified: 'Verified' });
export const DEMO_DOMAIN = 'demo.example';

// Les services (leur nom : `gd.demo.svc.<id>`) et leur pôle (`gd.demo.pole.<id>`).
export const DEMO_SERVICES = Object.freeze([
  { id: 'hr', pole: 'resources' }, { id: 'general', pole: 'resources' }, { id: 'it', pole: 'digital' }, { id: 'security', pole: 'digital' },
  { id: 'reception', pole: 'welcome' }, { id: 'prevention', pole: 'welcome' },
]);

// Les personnes (leur poste : `gd.demo.title.<id>`) ; `lead` : responsable de son service. Le service « Sécurité numérique » n'en a pas : c'est ce qui fait
// un contact de service introuvable.
export const DEMO_PEOPLE = Object.freeze([
  { id: 'hrHead', name: 'Camille Durand', service: 'hr', lead: true }, { id: 'hrOfficer', name: 'Sam Lefèvre', service: 'hr', lead: false },
  { id: 'generalHead', name: 'Alex Moreau', service: 'general', lead: true }, { id: 'fleetOfficer', name: 'Noa Bernard', service: 'general', lead: false },
  { id: 'itHead', name: 'Jordan Petit', service: 'it', lead: true }, { id: 'itTech', name: 'Robin Girard', service: 'it', lead: false },
  { id: 'secOfficer', name: 'Maxime Roux', service: 'security', lead: false },
  { id: 'receptionHead', name: 'Charlie Fontaine', service: 'reception', lead: true },
    { id: 'receptionAgent', name: 'Morgan Lambert', service: 'reception', lead: false },
  { id: 'preventionHead', name: 'Dominique Faure', service: 'prevention', lead: true },
]);

export const DEMO_ROLES = Object.freeze(['ask', 'validate', 'problem', 'fallback']); // dans l'ordre où la fiche les montre

// Un contact se dit par un jeton : `p:<personne>` (la colonne de contact d'une personne), `s:<service>` (un service), `t:<clé>` (un texte de poste : la clé
// d'un
// texte de `gd.demo.`, soit le poste d'une personne `title.<id>`, soit un poste que personne ne tient `post.<id>`).
// Une démarche : { id, parent (l'id de la mère, ou null), kind (le type, vide : aucun), parts (ce qu'elle porte : t titre, k mots-clés, s étapes, d détails,
// x.<champ> un champ du type), roles ({ rôle : jeton }, seulement ceux qu'elle dit elle-même), verified ('' jamais relue, sinon 'recent' ou 'old'), draft }.
// Les mères viennent avant leurs filles. Un thème n'a pas de type : sa fiche montre tous ses rôles, que ses filles reprennent.
export const DEMO_PROCEDURES = Object.freeze([
  { id: 'hr', parent: null, kind: '', parts: ['t', 'k', 'd'], roles: { ask: 'p:hrOfficer', validate: 's:hr', fallback: 'p:hrHead' }, verified: 'recent' },
  { id: 'leave', parent: 'hr', kind: 'request', parts: ['t', 'k', 's', 'x.pieces', 'x.delay', 'x.audience', 'x.form'], roles: {}, verified: 'recent' },
  { id: 'arrive', parent: 'hr', kind: 'route', parts: ['t', 'k', 'd'], roles: {}, verified: 'recent' },
  { id: 'arrive-prep', parent: 'arrive', kind: 'route', parts: ['t', 'x.when', 's'], roles: {}, verified: 'recent' },
  { id: 'arrive-badge', parent: 'arrive', kind: 'route', parts: ['t', 'x.when', 's'], roles: { ask: 'p:receptionAgent' }, verified: 'recent' },
  { id: 'arrive-day', parent: 'arrive', kind: 'route', parts: ['t', 'x.when', 's'], roles: { ask: 'p:itTech' }, verified: 'recent' },
  { id: 'arrive-month', parent: 'arrive', kind: 'route', parts: ['t', 'x.when', 's'], roles: {}, verified: 'recent' },
  { id: 'general', parent: null, kind: '', parts: ['t', 'k', 'd'], roles: { ask: 'p:fleetOfficer', fallback: 'p:generalHead' }, verified: 'recent' },
  { id: 'car', parent: 'general', kind: 'meeting', parts: ['t', 'k', 's', 'x.where', 'x.hours', 'x.bring', 'x.booking'], roles: {}, verified: 'old' },
  { id: 'danger', parent: null, kind: 'report', parts: ['t', 'k', 's', 'x.phone', 'x.hours', 'x.say'],
    roles: { ask: 'p:preventionHead', problem: 't:title.receptionHead', fallback: 'p:receptionHead' }, verified: 'recent', draft: true },
  { id: 'it', parent: null, kind: '', parts: ['t', 'k', 'd'], roles: { ask: 'p:itTech', fallback: 'p:itHead' }, verified: 'recent' },
  { id: 'it-help', parent: 'it', kind: 'contact', parts: ['t', 'k', 'd'], roles: {}, verified: 'recent' },
  { id: 'it-security', parent: 'it', kind: 'report', parts: ['t', 'k', 's', 'x.phone', 'x.hours', 'x.say'],
    roles: { ask: 'p:secOfficer', problem: 't:post.rssi' }, verified: 'recent' },
  { id: 'telework', parent: null, kind: 'info', parts: ['t', 'k', 'x.answer'], roles: {}, verified: '', draft: true },
]);

const text = value => String(value ?? '');
const ascii = value => text(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '');

// L'adresse d'une personne inventée : « camille.durand@demo.example ».
export const emailOf = person => `${ascii(person.name)}@${DEMO_DOMAIN}`;

// Le jour « aaaa-mm-jj » qu'il y a `months` mois avant `today` (UTC).
export function monthsBefore(today, months) {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - months);
  return date.toISOString().slice(0, 10);
}

// Quand une démarche a été relue pour la dernière fois : « recent » (le mois dernier : sous le seuil de « À vérifier »), « old » (14 mois : au-delà), ''
// jamais.
export const reviewedOn = (today, when) => (when === 'recent' ? monthsBefore(today, 1) : when === 'old' ? monthsBefore(today, 14) : '');

// Ce que la démonstration écrit, dans la langue de `t` : { services: [{ id, name, pole }], people: [{ id, name, email, title, service, lead }], procedures:
// [{ id, parent, kind, draft, verified (« aaaa-mm-jj » ou ''), parts: { t, k, s, d, x.<champ> }, roles: { rôle : jeton } }] }. Les identifiants sont ceux
// du plan ci-dessus : l'écriture les remplace par les numéros de ligne que Grist donne.
export function demoPlan(t, today) {
  return {
    services: DEMO_SERVICES.map(service => ({ id: service.id, name: t(`gd.demo.svc.${service.id}`), pole: t(`gd.demo.pole.${service.pole}`) })),
    people: DEMO_PEOPLE.map(person => ({ id: person.id, name: person.name, email: emailOf(person), title: t(`gd.demo.title.${person.id}`),
      service: person.service, lead: person.lead })),
    procedures: DEMO_PROCEDURES.map(proc => ({ id: proc.id, parent: proc.parent, kind: proc.kind, draft: proc.draft === true,
      verified: reviewedOn(today, proc.verified), roles: { ...proc.roles },
      parts: Object.fromEntries(proc.parts.map(part => [part, t(`gd.demo.${proc.id}.${part}`)])) })),
  };
}

// Ce qu'un jeton de contact désigne : { kind: 'person' | 'service' | 'text', value (l'id de la personne ou du service, ou le texte du poste) }.
export function tokenOf(token, t) {
  const [kind, value] = text(token).split(/:(.*)/s);
  if (kind === 'p') return { kind: 'person', value };
  if (kind === 's') return { kind: 'service', value };
  return { kind: 'text', value: t(`gd.demo.${value}`) };
}

// Les démarches rangées par profondeur (les racines d'abord) : [[démarches de la profondeur 0], [de la 1], …] : on écrit chaque profondeur d'un seul geste, ses
// mères déjà écrites.
export function byDepth(procedures) {
  const depth = new Map();
  const of = proc => {
    if (!depth.has(proc.id)) depth.set(proc.id, proc.parent ? of(procedures.find(each => each.id === proc.parent)) + 1 : 0);
    return depth.get(proc.id);
  };
  const levels = [];
  for (const proc of procedures) (levels[of(proc)] ||= []).push(proc);
  return levels;
}

// Un nom libre : `base`, puis `base_2`, `base_3`… (`glue` : le signe entre le nom et le numéro) tant que `taken` le porte (casse ignorée).
export function freeName(taken, base, glue = '_') {
  const used = new Set([...taken].map(name => text(name).toLowerCase()));
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${base}${glue}${n}`;
  return name;
}

// Les noms que la démonstration prendrait dans ce document : les trois tables (`schema` : les tables du document) et, avec `t`, le guide et l'annuaire
// (`guides`, `directories` : les noms déjà pris).
export function demoNames(schema, t, guides = [], directories = []) {
  const tables = Object.keys(schema);
  return { services: freeName(tables, DEMO_TABLES.services), people: freeName(tables, DEMO_TABLES.people), procedures: freeName(tables, DEMO_TABLES.procedures),
    guide: freeName(guides, t('gd.demo.name'), ' '), directory: freeName(directories, t('gd.demo.directoryName'), ' ') };
}

// Ce que dit la question qui précède l'écriture : combien de services, de personnes et de démarches.
export const demoCounts = () => ({ s: DEMO_SERVICES.length, p: DEMO_PEOPLE.length, n: DEMO_PROCEDURES.length });

// La ligne que la table des démarches reçoit pour `proc` (un élément de `demoPlan(…).procedures`) : seules les colonnes que la démarche dit s'écrivent.
// `ctx` : { config (le guide : colonnes du titre, de la mère, des champs, du type, des rôles, du brouillon et de la relecture), rows ({ people, services,
//   procs : des Map de l'identifiant du plan au numéro de ligne de Grist }), t }. La colonne de relecture de la démonstration est une colonne de date : des
//   secondes depuis 1970.
export function procedureRecord(proc, ctx) {
  const { config, rows, t } = ctx;
  const record = {};
  const put = (col, value) => { if (col && value !== undefined && value !== '') record[col] = value; };
  put(config.title, proc.parts.t);
  put(config.keywords, proc.parts.k);
  put(config.steps, proc.parts.s);
  put(config.details, proc.parts.d);
  put(config.kind, proc.kind);
  for (const field of config.fields) put(field.col, proc.parts[`x.${field.id}`]);
  if (config.parent) record[config.parent] = proc.parent ? rows.procs.get(proc.parent) || 0 : 0;
  for (const role of config.roles) {
    if (!proc.roles[role.preset]) continue;
    const found = tokenOf(proc.roles[role.preset], t);
    put(role.col, found.kind === 'person' ? rows.people.get(found.value) : found.kind === 'service' ? rows.services.get(found.value) : found.value);
  }
  if (proc.draft && config.draft) record[config.draft] = true;
  if (proc.verified && config.verified) record[config.verified] = Math.floor(Date.parse(`${proc.verified}T00:00:00Z`) / 1000);
  return record;
}

// Ce que l'annuaire inventé règle (js/annuaire/annuaire-config.js) : `cols` : { name, email, title, lead, service (la référence de la personne à son service),
// pole (la colonne du pôle dans la table des services) } ; deux niveaux, le pôle (lu par le service) et le service ; « responsable » est la case `lead`.
export const directoryConfig = (cols, t) => ({ v: 1, name: cols.name, email: cols.email, title: cols.title, lead: cols.lead, hierarchy: true,
  columns: ['email'],
  levels: [{ label: t('gd.demo.level.pole'), path: [cols.service, cols.pole] }, { label: t('gd.demo.level.service'), path: [cols.service] }] });

// Ce que le guide règle avant ses types (js/guide/guide-config.js) : `cols` : les colonnes de la table des démarches (`title`, `parent`, `keywords`, `steps`,
// `details`, un rôle par colonne : `ask`, `validate`, `problem`, `fallback`, puis `draft` et `verified`), `directory` : la ligne de l'annuaire inventé.
export const guideBase = (cols, directory, t) => ({ title: cols.title, parent: cols.parent, keywords: cols.keywords, steps: cols.steps, details: cols.details,
  directory: String(directory), draft: cols.draft, verified: cols.verified,
  roles: DEMO_ROLES.map(preset => ({ col: cols[preset], label: t(`gd.preset.${preset}`), preset })) });
