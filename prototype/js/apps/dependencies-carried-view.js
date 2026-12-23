// Ce que le détail d'une bibliothèque déclarée par une app montre (fenêtre « Sécurité », js/apps/security-library.js ; demande du porteur, 18/11 : « Oui,
// déclaré par chaque app ») : la version, l'adresse contactée, le moment du chargement, ce qu'elle contient et ce que GFS en a retrouvé. Tout y est noté
// « déclarée par l'app » : GFS ne la sert pas et n'a rien à en choisir ; la version reste la parole de l'app, mais depuis le contrôle de sécurité (cahier
// 3.2.2) GFS dit aussi, par ligne, si l'adresse est écrite dans la page ou le code de l'app, la dernière version stable et les avis du registre, et les
// empreintes relevées chez le CDN. Lecture seule : aucun geste n'écrit ici, et aucune adresse n'est offerte en lien (elle vient de l'app, pas du relevé de
// GFS).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { fact } from './dependencies-detail.js';
import { formatDate } from './dependencies-model.js';

// Ce que GFS a retrouvé de la ligne au dernier contrôle (js/apps/dependencies-security.js, `carriedCheck`) : des phrases, une par fait. `check` null : pas de
// contrôle de cette app.
function verifiedLines(t, check, locale) {
  if (!check) return [t('dep.c.verified.none')];
  const lines = [check.read.page ? t(check.found ? 'dep.c.verified.found' : 'dep.c.verified.notfound') : t('dep.c.verified.unread')];
  if (check.read.page && !check.read.code) lines.push(t('dep.c.verified.pageonly'));
  const { library, prints } = check;
  if (library && !library.erreur) {
    const list = library.avis.map(advisory => `${advisory.niveau} ${advisory.id}`).join(', ');
    lines.push(t('dep.c.verified.library', { latest: library.derniere || '—', avis: library.avis.length ?
      t('dep.c.verified.advisories', { n: library.avis.length, list }) : t('dep.c.verified.noadvisory') }));
  }
  if (check.read.page) lines.push(prints.n ? t('dep.c.verified.prints', { n: prints.n, last: formatDate(check.printsLe, locale),
    since: formatDate(prints.since, locale) }) : t('dep.c.verified.noprints'));
  return lines;
}

// Ce que le détail montre : d'où vient la ligne, puis ce que l'app en dit, puis ce que GFS en a retrouvé quand il y a un contrôle. `check` : ce que
// `carriedCheck` rend ; `checked` : un contrôle a été lu. Rend les faits.
export function carriedFacts({ t, entry, check, checked, locale }) {
  return [
    fact(t('dep.c.origin'), h('span', { class: 'dp-chip dp-muted' }, icon('info'), t('dep.c.chip')),
      h('p', { class: 'dp-sub' }, t(checked ? 'dep.c.origin.text.checked' : 'dep.c.origin.text'))),
    fact(t('dep.c.version'), entry.version || t('dep.c.version.none')),
    entry.contains.length ? fact(t('dep.c.contains'), h('ul', { class: 'dp-lines' }, ...entry.contains.map(name => h('li', null, name)))) : null,
    fact(t('dep.c.address'), h('code', { class: 'dp-fp' }, entry.address)),
    fact(t('dep.c.when'), t(`dep.c.when.${entry.when}.long`)),
    entry.note ? fact(t('dep.c.note'), entry.note) : null,
    entry.gfs ? fact(t('dep.c.gfs'), t('dep.c.gfs.text', { version: entry.gfs.version, name: entry.paquet })) : null,
    checked ? fact(t('dep.c.verified.title'), h('ul', { class: 'dp-lines' }, ...verifiedLines(t, check, locale).map(text => h('li', null, text)))) : null,
  ].filter(Boolean);
}
