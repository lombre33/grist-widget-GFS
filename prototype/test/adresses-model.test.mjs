// La fenêtre « Adresses à autoriser » (réglages ; choix du porteur du 23/12, « liste + fenêtre ») : ce que le modèle (js/apps/addresses-model.js) tire de la liste du kit et de
// l'installation, le texte à donner au service informatique et les deux langues. La dérive des pages de GFS contre la liste est gardée par test/adresses-derive.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createI18n } from '../js/i18n/i18n.js';
import { Adresses } from '../kit/js/adresses.js';
import { addressRows, addressesText, allHosts, hostOf } from '../js/apps/addresses-model.js';

const ORIGIN = 'https://lombre33.github.io/grist-widget-GFS/prototype/index.html';
const ids = list => list.map(row => row.id);

test('hostOf : le nom d\'hôte d\'une adresse web, en minuscules ; rien pour ce qui n\'en est pas une', () => {
  assert.equal(hostOf('https://Docs.GetGrist.com:8443/o/x?a=1'), 'docs.getgrist.com');
  assert.equal(hostOf('http://localhost:8910/'), 'localhost');
  for (const bad of [null, undefined, '', 'pas une adresse', 'ftp://exemple.fr/', 'javascript:alert(1)', 'blob:https://exemple.fr/1']) assert.equal(hostOf(bad), null, String(bad));
});

test('sans serveur Grist lu : le site de GFS, puis les lignes du kit, dans deux blocs ; chaque adresse une seule fois', () => {
  const rows = addressRows({ origin: ORIGIN });
  assert.deepEqual(ids(rows.must), ['site', 'grist-public', 'bibliotheques']);
  assert.deepEqual(rows.must[0].hosts, ['lombre33.github.io']);
  assert.equal(rows.must[0].own, true);
  assert.deepEqual(ids(rows.optional), ['grist-suite', 'fond-de-carte', 'videos', 'agendas']);
  const hosts = [...rows.must, ...rows.optional].flatMap(row => row.hosts);
  assert.equal(new Set(hosts).size, hosts.length, 'une adresse écrite deux fois');
});

test('chaque hôte du kit se retrouve dans la fenêtre, sauf ceux que l\'installation nomme déjà', () => {
  const rows = addressRows({ origin: ORIGIN });
  assert.deepEqual(allHosts(rows).filter(host => host !== 'lombre33.github.io').sort(), Adresses.hotes().sort());
});

test('un document sur Grist public : aucune ligne propre de plus, la ligne du kit dit déjà son script et son API', () => {
  const rows = addressRows({ origin: ORIGIN, gristBase: 'https://docs.getgrist.com/' });
  assert.deepEqual(ids(rows.must), ['site', 'grist-public', 'bibliotheques']);
  assert.ok(rows.must.every(row => !row.hosts.includes('') && row.hosts.length));
});

test('un document sur la Suite numérique : le serveur passe dans le bloc à autoriser et quitte le bloc facultatif', () => {
  const rows = addressRows({ origin: ORIGIN, gristBase: 'https://grist.numerique.gouv.fr/o/dinum' });
  assert.deepEqual(ids(rows.must), ['site', 'grist-serveur', 'grist-public', 'bibliotheques']);
  assert.deepEqual(rows.must[1].hosts, ['grist.numerique.gouv.fr']);
  assert.ok(!ids(rows.optional).includes('grist-suite'), 'la ligne facultative n\'a plus d\'hôte : elle disparaît');
});

test('un Grist hébergé ailleurs : une ligne propre, jamais écrite deux fois', () => {
  const rows = addressRows({ origin: ORIGIN, gristBase: 'https://grist.exemple.fr' });
  assert.deepEqual(ids(rows.must), ['site', 'grist-serveur', 'grist-public', 'bibliotheques']);
  assert.deepEqual(rows.must[1].hosts, ['grist.exemple.fr']);
  const same = addressRows({ origin: 'https://grist.exemple.fr/gfs/', gristBase: 'https://grist.exemple.fr' });
  assert.deepEqual(ids(same.must), ['site', 'grist-public', 'bibliotheques'], 'le site et le serveur sont le même hôte');
});

test('sans origine lisible : le site est laissé de côté, la fenêtre s\'ouvre quand même', () => {
  assert.deepEqual(ids(addressRows({}).must), ['grist-public', 'bibliotheques']);
  assert.deepEqual(ids(addressRows({ origin: 'null' }).must), ['grist-public', 'bibliotheques']);
});

test('chaque ligne a sa phrase dans les deux langues, sans clé ni nom de suite resté à écrire', () => {
  const rows = addressRows({ origin: ORIGIN, gristBase: 'https://grist.exemple.fr' });
  for (const lang of ['fr', 'en']) {
    const { t } = createI18n(lang);
    for (const row of [...rows.must, ...rows.optional]) {
      const text = t(`addr.what.${row.id}`);
      assert.ok(text && !text.startsWith('addr.') && !/[{}]/.test(text), `${lang} : ${row.id} -> ${text}`);
    }
    for (const key of ['addr.menu', 'addr.menu.tip', 'addr.title', 'addr.intro', 'addr.sec.must', 'addr.sec.optional', 'addr.copy', 'addr.copied', 'addr.copy.failed', 'addr.field', 'addr.close', 'addr.text.title']) {
      const text = t(key);
      assert.ok(text && !text.startsWith('addr.') && !/[{}]/.test(text), `${lang} : ${key} -> ${text}`);
    }
  }
});

test('le texte à copier : un titre, le bloc à autoriser puis le bloc facultatif, une adresse par ligne avec ce qu\'elle sert à faire', () => {
  const rows = addressRows({ origin: ORIGIN, gristBase: 'https://grist.exemple.fr' });
  const { t } = createI18n('fr');
  const text = addressesText(rows, t);
  const lines = text.trimEnd().split('\n');
  assert.match(lines[0], /adresses à autoriser \(HTTPS\)/);
  assert.ok(text.indexOf('À autoriser') < text.indexOf('Seulement si vous en avez l’usage'));
  for (const host of allHosts(rows)) assert.ok(lines.includes(`- ${host}`), host);
  assert.ok(text.endsWith('\n') && !text.endsWith('\n\n'));
  const en = addressesText(rows, createI18n('en').t);
  assert.match(en, /addresses to allow \(HTTPS\)/);
  assert.match(en, /Only if you use the feature/);
});

test('sans bloc facultatif, le texte n\'en garde ni titre ni ligne vide en trop', () => {
  const { t } = createI18n('fr');
  const text = addressesText({ must: addressRows({ origin: ORIGIN }).must, optional: [] }, t);
  assert.ok(!text.includes('Seulement si vous'));
  assert.ok(!text.includes('\n\n\n'));
});
