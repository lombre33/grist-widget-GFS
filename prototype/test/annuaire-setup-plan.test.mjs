// La case « Fond de carte OpenStreetMap » de l'onglet « Lieux » du réglage de l'annuaire (lot 5 du plan des bâtiments ; choix du porteur du 01/12 : « une case dans le
// réglage de l'annuaire »). Éteinte par défaut ; grisée, avec sa raison, tant que la table des lieux n'est pas choisie ; cochée, elle s'écrit dans le brouillon (jamais
// avant l'enregistrement) et le texte qui l'accompagne dit ce qui sort du navigateur. Du code pur sur un faux hôte ; le vrai clic et l'enregistrement se mesurent
// dans le vrai Grist (labo/run-annuaire-plan.mjs, section 11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n } from '../js/i18n/i18n.js';

installFakeDocument();

const { readConfig } = await import('../js/annuaire/annuaire-config.js');
const { planTab, planAct } = await import('../js/annuaire/annuaire-setup-plan.js');

const walk = (node, found = []) => { found.push(node); for (const child of node.children || []) if (typeof child !== 'string') walk(child, found); return found; };
const text = node => (typeof node === 'string' ? node : node.textContent);
const toggle = node => walk(node).find(each => each.dataset && each.dataset.act === 'plan-map');

function host(plan, language = 'fr') {
  const calls = [];
  const { t } = createI18n(language);
  return { calls, t, schema: {}, draft: { config: readConfig({ name: 'Nom', plan }) }, repaint: () => calls.push('repaint'), changed: () => calls.push('changed'),
    focus: key => calls.push(`focus:${key}`), list: async () => null };
}

test('la case est dans l\'onglet « Lieux », éteinte par défaut : un interrupteur à rôle « switch », nommé, avec son texte de consentement', () => {
  const h = host({ table: 'Directory_Places', office: 'Bureau' });
  const panel = planTab(h);
  const button = toggle(panel);
  assert.ok(button, 'la case est là');
  assert.equal(button.attrs.role, 'switch');
  assert.equal(button.attrs['aria-checked'], 'false');
  assert.equal(button.dataset.fk, 'pl:map');
  assert.equal(button.attrs['aria-label'], h.t('an.geo.on'));
  const words = text(panel);
  assert.ok(words.includes(h.t('an.geo.block')) && words.includes(h.t('an.geo.onSub')) && words.includes(h.t('an.geo.consent')));
  assert.match(h.t('an.geo.consent'), /cdn\.jsdelivr\.net/, 'le texte nomme les deux adresses que le navigateur appelle');
  assert.match(h.t('an.geo.consent'), /tile\.openstreetmap\.org/);
});

test('sans table des lieux, la case est grisée avec sa raison, gardée à sa place ; le geste ne change rien', () => {
  const h = host({});
  const button = toggle(planTab(h));
  assert.equal(button.attrs['aria-disabled'], 'true');
  assert.equal(button.attrs.title, h.t('an.plan.needTable'));
  assert.equal(planAct(h, 'plan-map', {}), true, 'le geste est bien celui de cet onglet');
  assert.equal(h.draft.config.plan.map, false);
  assert.deepEqual(h.calls, []);
});

test('le geste coche puis décoche la case dans le brouillon, redessine et garde le clavier sur la case ; l\'état coché se voit (aria-checked)', () => {
  const h = host({ table: 'Directory_Places', office: 'Bureau' });
  planAct(h, 'plan-map', {});
  assert.equal(h.draft.config.plan.map, true);
  assert.deepEqual(h.calls, ['repaint', 'focus:pl:map']);
  const button = toggle(planTab(h));
  assert.equal(button.attrs['aria-checked'], 'true');
  assert.notEqual(button.attrs['aria-disabled'], 'true');
  planAct(h, 'plan-map', {});
  assert.equal(h.draft.config.plan.map, false);
  assert.equal(planAct(h, 'autre-geste', {}), false);
});

test('une case cochée se relit telle quelle quand le réglage s\'ouvre, et seule la valeur vraie vaut « cochée »', () => {
  assert.equal(host({ table: 'T', office: 'B', map: true }).draft.config.plan.map, true);
  assert.equal(toggle(planTab(host({ table: 'T', office: 'B', map: true }))).attrs['aria-checked'], 'true');
  assert.equal(host({ table: 'T', office: 'B', map: 'true' }).draft.config.plan.map, false);
});

test('les textes de la case sont en français et en anglais, avec les mêmes clés', async () => {
  const { ANNUAIRE_GEO_STRINGS } = await import('../js/i18n/i18n-annuaire-geo.js');
  assert.deepEqual(Object.keys(ANNUAIRE_GEO_STRINGS.fr).sort(), Object.keys(ANNUAIRE_GEO_STRINGS.en).sort());
  const english = createI18n('en').t;
  const french = createI18n('fr').t;
  for (const key of Object.keys(ANNUAIRE_GEO_STRINGS.fr)) {
    assert.notEqual(french(key, { n: 2 }), key, `${key} (français)`);
    assert.notEqual(english(key, { n: 2 }), key, `${key} (anglais)`);
    assert.notEqual(french(key, { n: 2 }), english(key, { n: 2 }), `${key} : les deux langues ne sont pas le même texte`);
  }
});
