// Tab dans les fenêtres de la base commune (js/ui/modal.js), au vrai clavier, dans un vrai navigateur (audit du 15/12, défaut n° 2 : « Tab n'atteint pas les zones de texte » : le guide
// (Étapes, Détails) et le groupe (plusieurs adresses) ne laissaient au clavier qu'une saisie sur une ligne ; ni une zone de texte, ni une liste à choisir, ni un lien n'était un arrêt de Tab). Les deux
// façons de tenir Tab y passent : `openModal` (les petites fenêtres) et `trapTab` (les fenêtres à classe, « Annuler », « Annuaire », « Guide »). Ce qu'il faut tenir : les arrêts sont les liens,
// les boutons, les champs, les zones de texte et les listes, dans l'ordre de la page ; jamais ce qui est grisé, caché (`hidden`, `display: none`, `type="hidden"`) ou mis hors du clavier
// (`tabindex="-1"`) ; Tab tourne, Maj+Tab aussi. Le champ des adresses est le vrai (js/sharing/address-field.js) : sa zone « plusieurs adresses » n'existe qu'une fois la case cochée.
// Navigateur absent (Playwright et Chromium, ceux du cloud) : l'essai est SAUTÉ, et le dit.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ROOT } from './helpers.mjs';
import { serveSite } from './firefox.mjs';

const require = createRequire(import.meta.url);
const playwright = (() => {
  for (const path of ['playwright', '/opt/node22/lib/node_modules/playwright']) { try { return require(path); } catch (error) { /* le suivant */ } }
  return null;
})();

const PAGE = '/essai-tab.html';
const page = `<!doctype html><meta charset="utf-8"><title>Tab</title><body><div id="stage"><button id="behind" type="button">derrière</button></div>
<script type="module">
import { openModal, trapTab } from '/js/ui/modal.js';
import { h } from '/js/ui/dom.js';
import { addressField } from '/js/sharing/address-field.js';

const stage = document.getElementById('stage');
// Tout ce qui peut tenter Tab, dans l'ordre : les arrêts sont #name, #steps, #kind, #help, #ok ; le reste n'en est pas un.
function content(extra) {
  const field = (tag, id, attrs, ...kids) => h(tag, { id, 'aria-label': id, ...attrs }, ...kids);
  const gone = field('textarea', 'gone', {});
  gone.style.display = 'none';
  return [field('input', 'name', { type: 'text' }), field('textarea', 'steps', { rows: '3' }), field('select', 'kind', {}, h('option', null, 'a')), h('a', { id: 'help', href: '#aide' }, 'aide'),
    field('textarea', 'grey', { disabled: true }), field('input', 'secret', { type: 'hidden' }), field('textarea', 'off', { tabindex: '-1' }), field('textarea', 'later', { hidden: true }), gone,
    ...extra, h('button', { id: 'ok', type: 'button' }, 'OK')];
}
const shell = children => h('section', { class: 'mod', role: 'dialog' }, ...children);
// Un « détail » fermé au départ, comme « détail par fonction » de la fiche d'une app : son titre est un arrêt, ce qu'il cache n'en est pas un (Tab restait sur le
// titre) ; un second détail, dans le premier, l'est aussi. inner, innerText et deep sont des arrêts seulement quand le détail qui les tient est ouvert.
const folded = () => h('details', { id: 'folded' }, h('summary', { id: 'sum' }, 'Détail'), h('button', { id: 'inner', type: 'button' }, 'Dedans'),
  h('textarea', { id: 'innerText', 'aria-label': 'innerText' }), h('details', { id: 'nested' }, h('summary', { id: 'sum2' }, 'Plus'),
    h('button', { id: 'deep', type: 'button' }, 'Au fond')));

// « Annuler » : openModal. « Fenêtre à classe » : un fond bâti, Tab tenu par trapTab sur le document, comme mountWindow.
window.__open = (kind, withDetail) => {
  const extra = withDetail ? [folded()] : [];
  if (kind === 'modal') {
    const section = shell(content(extra));
    openModal({ container: stage, section, inertTargets: () => [], first: section.querySelector('#name') });
  } else if (kind === 'field') {
    const field = addressField({ t: key => key, value: '' });
    const section = shell([h('input', { id: 'title', type: 'text', 'aria-label': 'title' }), field.node, h('button', { id: 'create', type: 'button' }, 'Créer')]);
    openModal({ container: stage, section, inertTargets: () => [], first: section.querySelector('#title') });
  } else {
    const root = h('div', { class: 'mod-scrim' }, shell(content(extra)));
    stage.append(root);
    document.addEventListener('keydown', event => { if (event.key === 'Tab') trapTab(event, root, root.querySelector('#name')); }, true);
    root.querySelector('#name').focus();
  }
};
window.__at = () => { const node = document.activeElement; return node && node.id ? node.id : (node && node.dataset && node.dataset.fk) || node.tagName; };
window.__ready = true;
</script>`;

describe('Tab dans les fenêtres de la base commune', { skip: playwright ? false : 'Playwright absent : essai sauté (le cloud l\'a, la machine du porteur peut l\'installer)' }, () => {
  let site;
  let browser;
  before(async () => {
    site = await serveSite(ROOT, { [PAGE]: page });
    try { browser = await playwright.chromium.launch(); } catch (error) { browser = null; }
  });
  after(async () => {
    if (browser) await browser.close();
    if (site) await site.close();
  });

  async function opened(kind, withDetail) {
    const tab = await browser.newPage();
    const errors = [];
    tab.on('pageerror', error => errors.push(error.message));
    await tab.goto(`${site.url}${PAGE}`);
    await tab.waitForFunction(() => window.__ready === true);
    await tab.evaluate(([open, detail]) => window.__open(open, detail), [kind, withDetail === true]);
    return { tab, errors, at: () => tab.evaluate(() => window.__at()) };
  }

  // Les arrêts qu'un tour de Tab rencontre en partant de `#name` : on appuie `count` fois.
  async function walk(win, key, count) {
    const seen = [];
    for (let i = 0; i < count; i += 1) { await win.tab.keyboard.press(key); seen.push(await win.at()); }
    return seen;
  }

  for (const kind of ['modal', 'window']) {
    const label = kind === 'modal' ? 'openModal' : 'trapTab';
    test(`${label} : Tab s'arrête sur la zone de texte, la liste et le lien, et tourne`, async t => {
      if (!browser) { t.skip('Chromium absent'); return; }
      const win = await opened(kind);
      assert.equal(await win.at(), 'name', 'le clavier est mis dans la fenêtre');
      assert.deepEqual(await walk(win, 'Tab', 6), ['steps', 'kind', 'help', 'ok', 'name', 'steps'], 'ni le champ grisé, caché, hors clavier ou sans place n\'est un arrêt ; la fin revient au début');
      assert.deepEqual(win.errors, []);
      await win.tab.close();
    });

    test(`${label} : Maj+Tab fait le tour dans l'autre sens, la zone de texte comprise`, async t => {
      if (!browser) { t.skip('Chromium absent'); return; }
      const win = await opened(kind);
      assert.deepEqual(await walk(win, 'Shift+Tab', 6), ['ok', 'help', 'kind', 'steps', 'name', 'ok']);
      await win.tab.close();
    });
  }

  for (const kind of ['modal', 'window']) {
    const label = kind === 'modal' ? 'openModal' : 'trapTab';
    test(`${label} : un détail fermé n'a que son titre pour arrêt, dans les deux sens (ce qu'il cache garde une place, mais le clavier n'y entre pas)`, async t => {
      if (!browser) { t.skip('Chromium absent'); return; }
      const win = await opened(kind, true);
      assert.deepEqual(await walk(win, 'Tab', 7), ['steps', 'kind', 'help', 'sum', 'ok', 'name', 'steps'], 'le titre est un arrêt ; le bouton, la zone de texte et le détail emboîté non');
      assert.deepEqual(await walk(win, 'Shift+Tab', 7), ['name', 'ok', 'sum', 'help', 'kind', 'steps', 'name'], 'Maj+Tab ne reste pas sur le bouton d\'après');
      assert.deepEqual(win.errors, []);
      await win.tab.close();
    });

    test(`${label} : un détail ouvert (Entrée sur son titre) rend ses boutons et ses zones de texte au clavier, et le détail emboîté fermé reste fermé`, async t => {
      if (!browser) { t.skip('Chromium absent'); return; }
      const win = await opened(kind, true);
      assert.deepEqual(await walk(win, 'Tab', 4), ['steps', 'kind', 'help', 'sum']);
      await win.tab.keyboard.press('Enter'); // le vrai clavier ouvre le détail
      assert.equal(await win.tab.evaluate(() => document.getElementById('folded').open), true, 'Entrée sur le titre ouvre le détail');
      assert.deepEqual(await walk(win, 'Tab', 5), ['inner', 'innerText', 'sum2', 'ok', 'name'], 'ses arrêts, le titre du détail emboîté (fermé : rien de plus), puis la suite');
      assert.deepEqual(await walk(win, 'Shift+Tab', 5), ['ok', 'sum2', 'innerText', 'inner', 'sum'], 'et dans l\'autre sens');
      await win.tab.keyboard.press('Enter'); // il se referme : on revient à ses arrêts de départ
      assert.deepEqual(await walk(win, 'Tab', 2), ['ok', 'name']);
      await win.tab.close();
    });
  }

  test('le groupe : la zone « plusieurs adresses » est un arrêt de Tab dans les deux sens (la case la met au clavier, Tab doit y revenir)', async t => {
    if (!browser) { t.skip('Chromium absent'); return; }
    const win = await opened('field');
    assert.equal(await win.at(), 'title');
    assert.deepEqual(await walk(win, 'Tab', 2), ['manage-group-people', 'manage-group-bulk-toggle'], 'avant la case : la ligne de saisie des adresses, puis la case');
    await win.tab.keyboard.press('Space'); // la case se coche, le clavier passe à la zone de texte
    assert.equal(await win.at(), 'manage-group-bulk', 'cocher la case met le clavier dans la zone de texte');
    assert.equal(await win.tab.evaluate(() => document.getElementById('stage').querySelector('[data-fk="manage-group-bulk"]').offsetParent !== null), true, 'la zone est visible');
    assert.deepEqual(await walk(win, 'Tab', 3), ['manage-group-bulk-toggle', 'create', 'title'], 'de la zone, Tab va à la case puis au bouton, et la fin revient au titre');
    assert.deepEqual(await walk(win, 'Shift+Tab', 3), ['create', 'manage-group-bulk-toggle', 'manage-group-bulk'], 'Maj+Tab revient dans la zone de texte');
    await win.tab.close();
  });

});
