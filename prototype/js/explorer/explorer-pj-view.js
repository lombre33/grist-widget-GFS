// Le dessin de la vue « Pièces jointes de Grist » (js/explorer/pj-folder.js) : son fil d'Ariane, ce que dit un dossier ou un fichier, la barre qui dit qu'une
// lecture a échoué (avec « Réessayer »), le message d'une liste vide. Le reste du dessin est celui de js/explorer/explorer-view.js : les lignes sont celles de
// tout fichier et de tout dossier. Sorti de ce fichier pour qu'il reste sous les 600 lignes de code de l'outil d'audit.
//
// ctx : { t, state ({ view: 'pj', path }), pjf (js/explorer/pj-folder.js, `facts()`) }

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { searchesHere } from './explorer-model.js';

const parts = path => String(path || '').split('/').filter(Boolean);

// Devant le nom d'une vue : « Moi › », dans une vue étroite seulement (css/explorer.css, `.cr-narrow`), où le volet replié ne montre plus « Moi ».
export const homeCrumb = t => h('span', { class: 'cr-narrow' }, h('button', { type: 'button', dataset: { path: '' } }, t('ex.me')),
  h('span', { class: 'sp' }, icon('chev-right')));

// Le fil d'Ariane : « Moi › Pièces jointes de Grist › Table › Colonne » ; chaque étage ramène à son dossier. Pendant une recherche, « Résultats » suit le
// dossier cherché (js/explorer/explorer-scope.js) ; « Partout », il suit la vue entière.
export function pjCrumbs(ctx) {
  const { t, state } = ctx;
  const results = ctx.filtering;
  const names = results && !searchesHere(state) ? [] : parts(state.path);
  const sep = () => h('span', { class: 'sp' }, icon('chev-right'));
  const root = names.length || results ? h('button', { type: 'button', dataset: { view: 'pj' } }, icon('paperclip'), t('pj.view'))
    : h('span', { class: 'here' }, icon('paperclip'), t('pj.view'));
  const last = names.length - 1;
  const steps = names.map((name, i) => (i === last && !results ? h('span', { class: 'here' }, icon('folder'), name)
    : h('button', { type: 'button', dataset: { pj: names.slice(0, i + 1).join('/') } }, name)));
  const tail = results ? [sep(), h('span', { class: 'here' }, t('ex.results'))] : [];
  return [homeCrumb(t), root, ...steps.flatMap(step => [sep(), step]), ...tail];
}

// Ce que dit la ligne d'un dossier à la place de « n fichiers » : rien de faux tant que sa table n'est pas lue (un tiret), « Lecture… » pendant, « Illisible »
// quand Grist a refusé.
export function pjCaption(ctx, folder) {
  const status = ctx.pjf.of(folder.path);
  if (status.phase === 'reading') return ctx.t('pj.reading');
  if (status.phase === 'failed') return ctx.t('pj.unreadable');
  return status.count === null ? '—' : ctx.t('ex.fileCount', { n: status.count });
}

// Le poids d'un dossier de cette vue ne vaut que lu : un tiret avant.
export const pjUnread = (ctx, folder) => ctx.pjf.of(folder.path).count === null;

// Ce que dit la barre d'information d'un fichier : où il est dans le document, et ce que fait « Ouvrir ».
export function pjFacts(ctx, file) {
  const { t } = ctx;
  const { table, column, label } = file.pj;
  return [t('pj.where', { table, column, row: label }), ctx.opensIn(file)];
}

// La barre sous le fil d'Ariane quand une lecture a échoué : la phrase, et « Réessayer » (jamais d'impasse).
export function pjBar(ctx) {
  const { t, state, pjf } = ctx;
  const status = pjf.of(state.path);
  let text = '';
  if (pjf.phase === 'failed') text = t('pj.failed', { reason: pjf.reason });
  else if (status.phase === 'failed') text = t('pj.tableFailed', { table: parts(state.path)[0], reason: status.reason });
  if (!text) return [];
  return [h('div', { class: 'trash-bar', role: 'alert' }, icon('warning'), h('span', { class: 'tb-text', title: text }, text),
    h('button', { type: 'button', class: 'btn', dataset: { pjRetry: '' } }, t('pj.retry')))];
}

// Ce que dit une liste vide de cette vue (la forme de js/explorer/explorer-empty.js), jamais une page blanche ; `null` : une lecture qui a échoué le dit par sa
// barre.
export function pjEmpty(ctx) {
  const { t, state, pjf } = ctx;
  const reading = { glyph: 'clock', title: t('pj.reading') };
  if (pjf.phase === 'restricted') return { glyph: 'lock', title: t('ex.emptyNoAccess'), text: t('gfs.needsFullAccess') };
  if (pjf.phase === 'reading' || pjf.phase === 'idle') return reading;
  if (pjf.phase === 'failed') return null;
  if (pjf.none) return { glyph: 'paperclip', title: t('pj.none'), text: t('pj.none.text') };
  const status = pjf.of(state.path);
  if (status.phase === 'reading' || status.phase === 'unread') return reading;
  return status.phase === 'failed' ? null : { glyph: 'paperclip', title: t('pj.emptyColumn'), text: t('pj.emptyColumn.text') };
}
