// Les gestes de l'onglet « Personnes » (« Accès d'une personne », lot 2, 22/12 ; contrats 11.7, point 13.q) : « Retirer », « Remplacer par… », « Retirer du
// groupe », « Comment retirer ? », « Exception : aucun accès ici », « Demander à un propriétaire… ». Un geste qu'on n'a pas le droit de faire est GRISÉ avec sa
// raison (un clic la dit dans le pied de la fenêtre), jamais masqué. Ce que chaque geste écrit est dans js/sharing/people-plan.js et
// js/sharing/people-actions.js.
// `ctx` : celui de la fenêtre (js/sharing/manage-window.js) : `t`, `state`, `person`, `view`, `say`, `act(geste)`, `toggleHow(clé)`, `howOpen`.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { canEditGroup, canWriteLine } from './people-plan.js';
import { askOwners } from './people-ask.js';

const lower = value => String(value ?? '').trim().toLowerCase();

// Un bouton de ligne : libre, ou grisé (`why` : la phrase qui dit pourquoi).
export function gesture(ctx, fk, label, { run, why = null, glyph = null, extra = {} }) {
  const node = h('button', { type: 'button', class: 'btn xs', 'aria-disabled': why ? 'true' : null, title: why || null, dataset: { fk }, ...extra },
    glyph ? icon(glyph) : null, label);
  node.addEventListener('click', () => { if (why) ctx.say(why); else void run(); });
  return node;
}

const denied = (ctx, line) => (canWriteLine(ctx.state, line) ? null : ctx.t('people.why.denied'));

// Retirer et remplacer une ligne de partage (celle d'un partage reçu, d'un espace donné à l'adresse, d'un dossier de l'espace).
export function lineButtons(ctx, line, label, fk) {
  const { t } = ctx;
  const why = denied(ctx, line);
  return [gesture(ctx, `${fk}-remove`, t('people.btn.remove'), { why, run: () => ctx.act({ kind: 'remove', line, label }) }),
    gesture(ctx, `${fk}-replace`, t('people.btn.replace'), { why, run: () => ctx.act({ kind: 'replace', line, label }) })];
}

// Pourquoi un groupe ne se change pas ici (null : il se change) : réservé aux propriétaires, lu d'une table, ou suit un poste (le poste est sur la fiche de la
// personne).
export function groupWhy(ctx, group, name = '') {
  const { t, state } = ctx;
  if (group && canEditGroup(state, group)) return null;
  if (state.owner !== true) return t('people.why.owners');
  if (group && group.origin === 'poste') return t('people.group.why.poste', { table: group.source });
  return t('people.group.why.table', { table: group ? group.source : name });
}

// Un groupe : tapé dans GFS, un propriétaire le change ; lu d'une table, grisé (il se change dans la table) ; de l'organigramme, l'annuaire sur son niveau.
export function groupButtons(ctx, group) {
  const { t } = ctx;
  const fk = `people-group-${group.name}`;
  if (group.origin === 'org') {
    const where = gesture(ctx, `people-where-${group.name}`, t('people.group.open'), { glyph: 'annuaire', run: () => ctx.openDirectory({ org: group.org }) });
    return [where];
  }
  const why = groupWhy(ctx, group);
  const buttons = [gesture(ctx, `${fk}-remove`, t('people.btn.removeGroup'), { why, run: () => ctx.act({ kind: 'group-remove', group }) })];
  if (group.origin === 'typed') buttons.push(gesture(ctx, `${fk}-replace`, t('people.btn.replace'),
    { why, run: () => ctx.act({ kind: 'group-replace', group }) }));
  return buttons;
}

// Pourquoi « Exception : aucun accès ici » est grisé : une exception existe déjà (elle se retire), ou le rôle ne permet pas d'écrire la ligne.
function exceptionWhy(ctx, space) {
  if (space.exception) return ctx.t('people.why.exceptionExists');
  return canWriteLine(ctx.state, { kind: 'space', space: space.key }) ? null : ctx.t('people.why.denied');
}

// Les gestes d'un espace : sa ligne directe se retire ou se remplace ; un accès par un groupe se retire de trois façons (la fenêtre les dit) ; un
// administrateur d'espace, qui ne lit pas les groupes, écrit l'exception ou demande à un propriétaire ; une exception posée se retire.
export function spaceButtons(ctx, space) {
  const { t } = ctx;
  const fk = `people-space-${space.key}`;
  const buttons = [];
  if (space.direct) buttons.push(...lineButtons(ctx, space.direct, space.name, fk));
  if (space.through.length) buttons.push(gesture(ctx, `${fk}-how`, t('people.btn.how'), { extra: { 'aria-expanded': String(ctx.howOpen.has(space.key)) },
    run: () => ctx.toggleHow(space.key) }));
  if (space.unknownVia) {
    buttons.push(gesture(ctx, `${fk}-exception`, t('people.btn.exception'), { why: exceptionWhy(ctx, space),
      run: () => ctx.act({ kind: 'exception', space }) }));
    buttons.push(askLink(ctx, space, `${fk}-ask`));
  }
  if (space.exception) buttons.push(gesture(ctx, `${fk}-exception-remove`, t('people.btn.exceptionRemove'),
    { why: denied(ctx, { kind: 'space', space: space.key }),
    run: () => ctx.act({ kind: 'exception-remove', space }) }));
  return buttons;
}

// « Demander à un propriétaire… » : un message prêt dans la messagerie de la personne (rien n'est envoyé d'ici).
function askLink(ctx, space, fk) {
  const { t, state, person } = ctx;
  const plan = askOwners({ t, rows: state.shareRows, person, what: t('people.ask.space', { name: space.name }) });
  const node = h('a', { class: 'btn xs', href: plan.href || null, target: '_blank', rel: 'noopener', 'aria-disabled': plan.href ? null : 'true',
    title: plan.href ? t('people.ask.tip', { n: plan.owners.length }) : t(plan.why), dataset: { fk } }, icon('mail'), t('people.btn.ask'));
  node.addEventListener('click', event => { if (!plan.href) { event.preventDefault(); ctx.say(t(plan.why)); } });
  return node;
}

// Les trois façons de retirer un accès qui vient d'un groupe, sous la ligne de l'espace (déplié par « Comment retirer ? »).
export function howPanel(ctx, space, view) {
  const { t } = ctx;
  const fk = `people-space-${space.key}`;
  const way = (key, button, text) => h('div', { class: 'pp-way', dataset: { fk: `${fk}-way-${key}` } }, button, h('span', null, text));
  const groups = space.through.map(line => line.who.slice(1));
  const ways = groups.map(name => {
    const group = view.groups.find(item => lower(item.name) === lower(name));
    const why = groupWhy(ctx, group, name);
    return way(`group-${name}`, gesture(ctx, `${fk}-group-${name}`, t('people.how.group', { name }),
      { why, run: () => ctx.act({ kind: 'group-remove', group }) }),
      t('people.how.group.text', { name, n: group ? group.opens : 0 }));
  });
  const exception = way('exception', gesture(ctx, `${fk}-how-exception`, t('people.btn.exception'), {
    why: exceptionWhy(ctx, space), run: () => ctx.act({ kind: 'exception', space }) }),
  t('people.how.exception.text', { name: space.name }));
  const keep = way('keep', gesture(ctx, `${fk}-how-keep`, t('people.btn.keep'), { run: () => ctx.toggleHow(space.key) }), t('people.how.keep.text'));
  return h('li', { class: 'pp-how', dataset: { fk: `${fk}-how-panel` } }, h('p', { class: 'fine' }, t('people.how.intro', { groups: groups.join(', ') })),
    ...ways, exception, keep);
}
