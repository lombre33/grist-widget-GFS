// La porte « ouvrir le lien » (js/broker/open-link.js, js/broker/links.js `openLink`, js/shell/link-door.js ; contrats 5.4, point 31 ; audit du 23/12) : la lecture de
// l'adresse (une liste fermée de schémas, l'adresse montrée EST celle qui s'ouvre), les gardes par app (une question à la fois, la pause, le plafond) et le
// déroulement face à un contrôleur joué par l'essai. Le cadre sans `allow-popups` et la fenêtre se mesurent dans un vrai Grist : labo/run-porte-lien.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLink, LinkLimiter, LINK_PAUSE_MS, LINK_CANCELS_MAX, LINK_MAX } from '../js/broker/open-link.js';
import { AppLinks } from '../js/broker/links.js';
import { linkNote, createLinkDoor, openInNewTab } from '../js/shell/link-door.js';
import { ERR } from '../js/broker/filter.js';
import { createI18n } from '../js/i18n/i18n.js';

const refused = run => assert.throws(run, error => error.code === ERR.REFUSE, 'attendu : GFS_REFUSE');

test('readLink : https, http, mailto et tel passent, l\'adresse rendue est celle que GFS ouvre (forme normalisée) et se coupe en trois pour la question', () => {
  const web = readLink({ adresse: ' https://Exemple.org:8443/a/b?c=d#e ' });
  assert.equal(web.href, 'https://exemple.org:8443/a/b?c=d#e');
  assert.deepEqual(web.parts, { before: 'https://', host: 'exemple.org:8443', after: '/a/b?c=d#e' });
  assert.equal(web.parts.before + web.parts.host + web.parts.after, web.href, 'les trois morceaux redonnent l\'adresse entière, sans rien perdre');
  assert.equal(web.plain, false);
  assert.equal(readLink({ adresse: 'http://exemple.org/' }).plain, true, 'http : la question le dit');
  assert.equal(readLink({ adresse: 'https://exemple.org' }).href, 'https://exemple.org/');
  assert.equal(readLink({ adresse: 'https:///x' }).href, 'https://x/', 'une forme bancale est montrée sous la forme qui s\'ouvrira');
  assert.deepEqual(readLink({ adresse: 'mailto:ana@exemple.org?subject=Bonjour' }).parts, { before: '', host: '', after: 'mailto:ana@exemple.org?subject=Bonjour' });
  assert.equal(readLink({ adresse: 'mailto:?bcc=a@exemple.org,b@exemple.org' }).href, 'mailto:?bcc=a@exemple.org,b@exemple.org');
  assert.equal(readLink({ adresse: 'tel:+33123456789' }).href, 'tel:+33123456789');
  assert.equal(readLink({ adresse: 'https://exemple.org/un fichier' }).href, 'https://exemple.org/un%20fichier', 'un espace est codé : on montre ce qui s\'ouvre');
});

test('readLink : un nom de site international est montré en ASCII (xn--) et signalé ; les autres ne le sont pas', () => {
  const idn = readLink({ adresse: 'https://exemple.рф/' });
  assert.match(idn.parts.host, /xn--/, 'jamais le dessin trompeur : le nom que le navigateur ouvrira');
  assert.equal(idn.idn, true);
  assert.equal(readLink({ adresse: 'https://exemple.org/xn--' }).idn, false);
});

test('readLink : tout ce qui n\'est pas dans la liste fermée est refusé (GFS_REFUSE), sans que rien ne s\'ouvre', () => {
  const bad = ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'blob:https://exemple.org/x', 'file:///etc/passwd', 'ftp://exemple.org/', 'about:blank', 'chrome://settings',
    'https://ana:secret@exemple.org/', 'https://ana@exemple.org/', 'https://', 'mailto:', 'tel:', 'exemple.org', '/a/b', '',
    'https://exemple.org/\u0000', 'java\nscript:alert(1)', 'https://exemple.org/\u202etxt.exe', 'https://exa\u200bmple.org/', 'https://exemple.org/' + 'a'.repeat(LINK_MAX)];
  for (const adresse of bad) refused(() => readLink({ adresse }));
  for (const args of [undefined, null, {}, { adresse: 5 }, { adresse: ['https://exemple.org/'] }, { url: 'https://exemple.org/' }]) refused(() => readLink(args));
});

test('LinkLimiter : une question à la fois ; la pause après « Annuler » ; trois « Annuler » ferment la porte à cette app ; « Ouvrir » ne compte pas', () => {
  let now = 1000;
  const limiter = new LinkLimiter(() => now);
  const app = {};
  const other = {};
  limiter.begin(app);
  assert.equal(limiter.asking(app), true);
  refused(() => limiter.begin(app));
  limiter.begin(other);
  limiter.end(other, true);
  limiter.begin(other);
  limiter.end(other, true);
  limiter.end(app, false);
  assert.equal(limiter.asking(app), false);
  refused(() => limiter.begin(app));
  now += LINK_PAUSE_MS - 1;
  refused(() => limiter.begin(app));
  now += 1;
  limiter.begin(app);
  limiter.end(app, undefined);
  limiter.begin(app);
  limiter.end(app, false);
  now += LINK_PAUSE_MS;
  limiter.begin(app);
  limiter.end(app, false);
  now += LINK_PAUSE_MS * 10;
  assert.equal(LINK_CANCELS_MAX, 3);
  refused(() => limiter.begin(app));
  limiter.begin(other);
  limiter.end(other, true);
});

// Le contrôleur joué par l'essai : la question répond ce que dit `answers` (une valeur, ou une fonction qui reçoit la demande).
function setup({ answers = [true] } = {}) {
  const log = [];
  const state = { session: 'S1', now: 0, pending: null };
  const host = { session: () => state.session, appName: id => `App ${id}`, now: () => state.now,
    askLink: request => { log.push(['askLink', request.app, request.link.href]); const next = answers.shift(); return typeof next === 'function' ? next(request) : Promise.resolve(next); },
    cancelLink: () => log.push(['cancelLink']) };
  const links = new AppLinks(host);
  const session = { id: 'form' };
  state.session = session;
  return { links, handlers: links.handlers(session), session, log, state };
}

test('ouvrirLien : la personne ouvre -> { ouvert: true } ; elle annule -> { ouvert: false } ; l\'app n\'a donné que l\'adresse, GFS dit le nom', async () => {
  const { handlers, log } = setup({ answers: [true, false] });
  assert.deepEqual(await handlers.ouvrirLien({ adresse: 'https://exemple.org/x' }), { ouvert: true });
  assert.deepEqual(await handlers.ouvrirLien({ adresse: 'https://exemple.org/y' }), { ouvert: false });
  assert.deepEqual(log, [['askLink', 'App form', 'https://exemple.org/x'], ['askLink', 'App form', 'https://exemple.org/y']]);
});

test('ouvrirLien : une adresse refusée ne pose aucune question ; une seule question à la fois ; la pause après « Annuler »', async () => {
  let release;
  const { handlers, log, state } = setup({ answers: [() => new Promise(resolve => { release = resolve; }), false, true] });
  await assert.rejects(handlers.ouvrirLien({ adresse: 'javascript:alert(1)' }), error => error.code === ERR.REFUSE);
  assert.deepEqual(log, [], 'aucune question pour une adresse refusée');
  const first = handlers.ouvrirLien({ adresse: 'https://exemple.org/1' });
  await assert.rejects(handlers.ouvrirLien({ adresse: 'https://exemple.org/2' }), error => error.code === ERR.REFUSE && /attend déjà/.test(error.message));
  release(false);
  assert.deepEqual(await first, { ouvert: false });
  await assert.rejects(handlers.ouvrirLien({ adresse: 'https://exemple.org/3' }), error => error.code === ERR.REFUSE && /vient de refuser/.test(error.message));
  state.now += LINK_PAUSE_MS;
  assert.deepEqual(await handlers.ouvrirLien({ adresse: 'https://exemple.org/3' }), { ouvert: false });
  assert.equal(log.length, 2, 'une demande refusée par la garde ne pose pas de question');
});

test('ouvrirLien : l\'app remplacée pendant la question n\'a plus de destinataire (GFS_INACTIF) et n\'est pas comptée comme refusée ; drop() ferme la question', async () => {
  let release;
  const { links, handlers, log, state } = setup({ answers: [() => new Promise(resolve => { release = resolve; }), true] });
  const pending = handlers.ouvrirLien({ adresse: 'https://exemple.org/1' });
  links.drop();
  assert.deepEqual(log.slice(-1), [['cancelLink']], 'la question se ferme avec l\'app');
  state.session = { id: 'bi' };
  release(false);
  await assert.rejects(pending, error => error.code === ERR.INACTIF);
  state.session = handlers && state.session;
});

test('ouvrirLien : sans déclaration au manifeste (la question est la garde), mais jamais deux fois « Annuler » de trop : à la troisième, plus de question', async () => {
  const { handlers, state, log } = setup({ answers: [false, false, false, true] });
  for (let at = 0; at < LINK_CANCELS_MAX; at += 1) {
    assert.deepEqual(await handlers.ouvrirLien({ adresse: `https://exemple.org/${at}` }), { ouvert: false });
    state.now += LINK_PAUSE_MS;
  }
  await assert.rejects(handlers.ouvrirLien({ adresse: 'https://exemple.org/9' }), error => error.code === ERR.REFUSE && /plusieurs adresses/.test(error.message));
  assert.equal(log.filter(entry => entry[0] === 'askLink').length, LINK_CANCELS_MAX);
});

// ---------- la fenêtre ----------

test('linkNote : la phrase qui aide à décider (http, nom à caractères spéciaux, mailto, tel), en français et en anglais, rien pour une adresse https ordinaire', () => {
  const fr = createI18n('fr').t;
  const en = createI18n('en').t;
  assert.equal(linkNote(fr, readLink({ adresse: 'https://exemple.org/' })), '');
  assert.match(linkNote(fr, readLink({ adresse: 'http://exemple.org/' })), /pas chiffrée/);
  assert.match(linkNote(en, readLink({ adresse: 'http://exemple.org/' })), /not encrypted/);
  assert.match(linkNote(fr, readLink({ adresse: 'https://exemple.рф/' })), /caractères spéciaux/);
  assert.match(linkNote(fr, readLink({ adresse: 'mailto:ana@exemple.org' })), /messagerie/);
  assert.match(linkNote(fr, readLink({ adresse: 'tel:+33123456789' })), /appel/);
  assert.match(linkNote(en, readLink({ adresse: 'http://exemple.рф/' })), /not encrypted.*special characters/);
});

test('la porte : la question porte le nom de l\'app et l\'adresse entière, le clavier est sur « Annuler », « Ouvrir » attend ; « oui » ouvre l\'onglet, « non » rien ; abort ferme', async () => {
  const fr = createI18n('fr').t;
  const asked = [];
  const opened = [];
  const c = { t: fr, $: () => ({ ownerDocument: {} }), ask: opts => { asked.push(opts); return opts.answer; } };
  const door = createLinkDoor(c, { open: href => opened.push(href), delay: 500 });
  const link = readLink({ adresse: 'https://exemple.org/a?b=c' });
  c.ask = opts => { asked.push(opts); return Promise.resolve(true); };
  assert.equal(await door.ask({ link, app: 'Form+' }), true);
  const [question] = asked;
  assert.equal(question.title, 'Ouvrir ce lien ?');
  assert.equal(question.message, 'Form+ demande à ouvrir cette adresse dans un nouvel onglet :');
  assert.deepEqual(question.address, link.parts);
  assert.deepEqual([question.confirmLabel, question.cancelLabel, question.safeFirst, question.confirmDelay], ['Ouvrir', 'Annuler', true, 500]);
  assert.deepEqual(opened, ['https://exemple.org/a?b=c']);
  c.ask = () => Promise.resolve(false);
  assert.equal(await door.ask({ link, app: 'Form+' }), false);
  assert.deepEqual(opened, ['https://exemple.org/a?b=c'], '« Annuler » n\'ouvre rien');
  let signal;
  c.ask = opts => new Promise(resolve => { signal = opts.abort; opts.abort.addEventListener('abort', () => resolve(false)); });
  const pending = door.ask({ link, app: 'Form+' });
  assert.equal(signal.aborted, false);
  door.cancel();
  assert.equal(await pending, false);
  assert.equal(signal.aborted, true);
  assert.doesNotThrow(() => door.cancel(), 'rien à fermer : rien ne se passe');
});

test('openInNewTab : un lien neuf cliqué par GFS, `_blank`, sans lien avec l\'app (noopener, noreferrer)', () => {
  const made = [];
  const doc = { createElement: tag => { const node = { tag, click() { made.push({ ...node }); } }; return node; } };
  openInNewTab(doc, 'mailto:ana@exemple.org');
  assert.deepEqual(made.map(({ tag, href, target, rel }) => ({ tag, href, target, rel })), [{ tag: 'a', href: 'mailto:ana@exemple.org', target: '_blank', rel: 'noopener noreferrer' }]);
});
