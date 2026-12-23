// Le détail d'un point à régler (vue « Aperçu » de la fenêtre « Sécurité ») : ce qui se passe, qui peut le corriger, les gestes possibles (enregistrer un
// signalement à transmettre, ouvrir la fiche de l'app), puis les détails techniques repliés, qui sont les mêmes lignes que « Toutes les vérifications ». Les
// failles d'une bibliothèque n'ont pas de vue ici : « Voir » mène à sa ligne dans l'onglet « Bibliothèques ». Le signalement est un fichier texte que la
// personne enregistre et transmet : rien n'est envoyé.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { formatDate } from './dependencies-model.js';
import { pointText } from './security-overview.js';
import { ruleRow, alertRow, catalogueRows, reasonText } from './dependencies-security-view.js';

// La phrase du détail, et « rien à régler chez vous » : à qui revient la correction.
function words(t, point) {
  const app = point.app ? point.app.name : '';
  if (point.kind === 'network') return { why: t('secw.d.network', { app }), who: t('secw.d.who.app', { app }) };
  if (point.kind === 'rules') return { why: t('secw.d.rules', { app, n: point.rules.length }), who: t('secw.d.who.app', { app }) };
  if (point.kind === 'alert') return { why: t('secw.d.alert', { app }), who: t('secw.d.who.alert', { app }) };
  return { why: t('secw.d.catalogue'), who: null };
}

// Le détail technique : les règles, les appels ou les écarts, avec les mots des vérifications.
function technical(t, point, locale) {
  if (point.kind === 'alert') return h('ul', { class: 'dp-sec-alerts' }, ...point.alerts.map(alert => alertRow(t, alert, locale)));
  if (point.kind === 'catalogue') return h('ul', { class: 'dp-sec-alerts' }, ...catalogueRows(t, point.catalogue));
  return h('ul', { class: 'dp-sec-rules' }, ...point.rules.map(rule => ruleRow(t, point.app, rule, locale)));
}

// Le texte du signalement : ce qui se passe, la date et la référence du contrôle, puis chaque règle ou appel, en texte.
export function reportText({ t, point, controle, locale }) {
  const head = [t('secw.r.head', { app: point.app.name }),
    controle ? t('secw.r.date', { date: formatDate(controle, locale), ref: point.app.reference || '—' }) : ''];
  const { title } = pointText(t, point);
  const lines = [...head.filter(Boolean), '', title, words(t, point).why, ''];
  if (point.kind === 'alert') {
    lines.push(t('secw.r.calls'), ...point.alerts.map(alert => `- ${alert.directive} : ${alert.cible} (${alert.times})`));
  } else if (point.rules) {
    lines.push(t('secw.r.rules'),
      ...point.rules.map(rule => `- ${rule.id} ${t(`sec.rule.${rule.id}`)} : ${rule.motifs.map(motif => reasonText(t, motif)).join(' ')}`));
  }
  return `${lines.join('\n')}\n`;
}

export const reportName = (point, generated) => `signalement-${point.app.id}-${generated.slice(0, 10)}.txt`;

// Le repli des détails : un bouton qui dit s'il est ouvert.
function fold(t, body) {
  const button = h('button', { type: 'button', class: 'dp-more-btn', 'aria-expanded': 'false', dataset: { fk: 'sc-tech' } }, icon('chev-down'),
    t('secw.d.tech'));
  const region = h('div', { class: 'sc-fold', hidden: true }, body);
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    region.hidden = !open;
  });
  return h('div', { class: 'dp-more sc-more' }, button, region);
}

// opts : { t, locale, point, onSave(point) (enregistre le signalement), onSheet(app) (ferme la fenêtre et ouvre la fiche), canSheet (la fiche s'ouvre) }.
export function buildPoint({ t, locale, point, onSave, onSheet, canSheet = true }) {
  const { why, who } = words(t, point);
  const { title } = pointText(t, point);
  const app = point.app && canSheet ? point.app : null;
  const actions = point.kind === 'catalogue' ? [] : [
    h('button', { type: 'button', class: 'btn sm primary', dataset: { fk: 'sc-save' }, on: { click: () => onSave(point) } }, icon('download'),
      t('secw.d.save')),
    app ? h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'sc-sheet' }, on: { click: () => onSheet(app.id) } }, t('secw.d.sheet')) : null];
  return h('section', { class: 'sc-view sc-point-view', 'aria-labelledby': 'sc-point-title', dataset: { point: point.key } },
    h('h3', { id: 'sc-point-title', tabindex: '-1' }, title),
    h('p', { class: 'sc-why' }, why),
    who || actions.length ? h('div', { class: 'sc-card' }, who ? h('p', null, who) : null, h('div', { class: 'sc-actions' }, ...actions)) : null,
    fold(t, technical(t, point, locale)));
}
