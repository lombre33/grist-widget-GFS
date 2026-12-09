// La fenêtre « Enregistrer le PDF » de l'atelier (demande du porteur du 08/12) : le nom du fichier, et deux choix qui disent chacun ce qu'ils gardent et ce que
// cela pèse, « Travail temporaire » (conseillé : seule la version finale reste) et « Tout conserver » (l'original, chaque étape, la version finale), avec le
// détail du poids. Elle ne fabrique ni n'écrit rien : `run` (js/atelier/atelier-save.js) le fait ; la fenêtre reste ouverte pendant le travail (Échap ne la
// ferme pas alors), dit où il en est, et si quelque chose échoue elle reste là avec ce qui a échoué et ses boutons (réessayer, télécharger une copie,
// annuler) : jamais d'impasse.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { formatBytes } from '../weight/weight.js';
import { KEEP } from './atelier-save-jobs.js';

// opts : { container, inertTargets(), t, locale (le code de langue), name (le nom proposé), taken(nom, choix) -> vrai quand un autre fichier le porte,
//   summary(nom, choix) ->
//   { count, bytes, rows } (js/atelier/atelier-save-jobs.js), redacted (le nombre de pages caviardées, qui deviennent des images ; 0 : rien à dire), filled (le
//   nombre de champs de formulaire remplis, que l'enregistrement aplatit ; 0 : rien à dire), run({
//   name, keep, copy, progress(texte) }) -> Promise<{ ok, text }> }.
// Rend 'saved' (le PDF est enregistré), 'copy' (une copie est téléchargée) ou null (la personne renonce).
export function openSaveWindow(opts) {
  const { t, locale } = opts;
  const size = bytes => formatBytes(bytes, locale, t);
  const input = h('input', { type: 'text', class: 'at-save-name', value: opts.name, spellcheck: 'false', autocomplete: 'off', id: 'at-save-name-input',
    'aria-describedby': 'at-save-hint',
    dataset: { fk: 'at-save-name' } });
  const hint = h('p', { class: 'mod-note at-save-hint', id: 'at-save-hint', 'aria-live': 'polite' });
  const status = h('p', { class: 'mod-note at-save-status', 'aria-live': 'polite' });
  const choice = (keep, title, text, advised) => {
    const radio = h('input', { type: 'radio', name: 'at-keep', value: keep, checked: keep === KEEP.temp, dataset: { fk: `at-keep-${keep}` } });
    const line = h('span', { class: 'at-opt-w' });
    const node = h('label', { class: 'at-opt' }, radio, h('span', { class: 'at-opt-b' }, h('span', { class: 'at-opt-h' }, h('b', {}, t(title)),
      advised ? h('span', { class: 'at-badge' }, t('at.save.tempAdvised')) : null), h('span', { class: 'at-opt-t' }, t(text)), line));
    return { keep, radio, line, node };
  };
  const temp = choice(KEEP.temp, 'at.save.temp', 'at.save.tempText', true);
  const all = choice(KEEP.all, 'at.save.all', 'at.save.allText', false);
  const detail = h('ul', { class: 'at-detail-list' });
  const note = h('p', { class: 'mod-note at-detail-note' }, t('at.save.detailNote'));
  const cancel = h('button', { type: 'button', class: 'btn', dataset: { fk: 'at-save-cancel' } }, t('table.cancel'));
  const copy = h('button', { type: 'button', class: 'btn', dataset: { fk: 'at-save-copy' } }, icon('download'), t('at.save.download'));
  const confirm = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'at-save-confirm' } }, icon('check'), t('at.save.confirmTemp'));
  const section = h('section', { class: 'mod at-save', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'at-save-title' },
    h('header', { class: 'mod-head' }, h('h2', { id: 'at-save-title' }, t('at.save.title'))),
    h('div', { class: 'mod-body at-save-body' },
      h('label', { class: 'at-save-label', for: 'at-save-name-input' }, t('at.save.name')), input, hint,
      opts.redacted > 0 ? h('p', { class: 'mod-note at-save-redacted', dataset: { fk: 'at-save-redacted' } }, t('at.save.redacted', { n: opts.redacted })) :
        null,
      opts.filled > 0 ? h('p', { class: 'mod-note at-save-redacted', dataset: { fk: 'at-save-filled' } }, t('at.save.filled', { n: opts.filled })) : null,
      h('fieldset', { class: 'at-keeps' }, h('legend', {}, t('at.save.keep')), temp.node, all.node),
      h('details', { class: 'at-detail' }, h('summary', {}, t('at.save.detail')), detail, note), status),
    h('footer', { class: 'mod-foot' }, cancel, copy, confirm));
  let busy = false;
  const keepNow = () => (all.radio.checked ? KEEP.all : KEEP.temp);
  const paint = () => {
    const keep = keepNow();
    const one = opts.summary(input.value, KEEP.temp);
    const many = opts.summary(input.value, KEEP.all);
    temp.line.textContent = t('at.save.tempLine', { name: input.value.trim() || t('at.save.noName'), size: size(one.bytes) });
    all.line.textContent = t('at.save.allLine', { n: many.count, size: size(many.bytes) });
    detail.replaceChildren(...many.rows.map(row => h('li', {}, h('span', {}, row.label), h('span', { class: 'at-detail-w' },
      row.here ? t('at.save.detailHere', { size: size(row.bytes) }) : `≈ ${size(row.bytes)}`))));
    confirm.replaceChildren(icon('check'), t(keep === KEEP.all ? 'at.save.confirmAll' : 'at.save.confirmTemp'));
    hint.textContent = !input.value.trim() ? t('at.save.nameEmpty') : (opts.taken(input.value, keep) ? t('at.save.nameTaken') : '');
  };
  const lock = on => {
    busy = on;
    for (const node of [input, temp.radio, all.radio, cancel, copy, confirm]) node.disabled = on;
  };
  const { done, result } = openModal({ container: opts.container, section, inertTargets: opts.inertTargets, first: input, cancel: null, keepOpen: () => busy });
  const go = async asCopy => {
    if (!input.value.trim()) { status.textContent = t('at.save.nameEmpty'); input.focus(); return; }
    lock(true);
    status.classList.remove('is-error');
    status.textContent = t('at.save.working');
    const outcome = await opts.run({ name: input.value, keep: keepNow(), copy: asCopy, progress: text => { status.textContent = text; } });
    lock(false);
    status.classList.toggle('is-error', !outcome.ok);
    status.textContent = outcome.text || '';
    if (outcome.ok) done(asCopy ? 'copy' : 'saved'); else (outcome.retry ? confirm : input).focus();
  };
  input.addEventListener('input', paint);
  temp.radio.addEventListener('change', paint);
  all.radio.addEventListener('change', paint);
  cancel.addEventListener('click', () => done(null));
  copy.addEventListener('click', () => void go(true));
  confirm.addEventListener('click', () => void go(false));
  input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); void go(false); } });
  paint();
  input.select();
  return result;
}
