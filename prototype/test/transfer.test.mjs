// Le cadre d'envoi, côté GFS (js/broker/transfer.js, contrats 6.6) : le jeton est demandé à Grist pour chaque requête, l'adresse qui le porte part au cadre par un canal privé, la réponse (ou
// l'échec) lui revient par le même canal. Le cadre est une doublure sur un vrai MessageChannel ; ce que le vrai cadre fait de la requête (CSP, origine opaque, le serveur) se mesure
// dans le labo, sur un vrai serveur (labo/run-pdf.mjs).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Transfer, TransferError } from '../js/broker/transfer.js';

const BASE = 'https://pages.exemple.fr/gfs/index.html';
const GIVEN = { token: 'test+jeton/=', baseUrl: 'https://grist.exemple.fr/o/docs/api/docs/DOC123/' };

// Une doublure du cadre : à la poignée de main elle reçoit le port, dit `ready` (sauf `mute`) et répond à chaque requête par `answer(requête)`.
function fakeFrames({ answer = request => ({ id: request.id, ok: true, value: 5 }), mute = false, loaded = Promise.resolve() } = {}) {
  const frames = { created: [], requests: [], removed: 0, ports: [] };
  const createFrame = url => {
    frames.created.push(url);
    return {
      loaded,
      remove: () => { frames.removed += 1; },
      window: {
        postMessage(message, origin, ports) {
          frames.handshake = message;
          const [port] = ports;
          frames.ports.push(port);
          port.onmessage = async event => {
            frames.requests.push(event.data);
            const reply = await answer(event.data);
            if (reply) port.postMessage(reply);
          };
          if (!mute) port.postMessage({ ready: true });
        },
      },
    };
  };
  return { frames, createFrame };
}

function setup(options = {}) {
  const { frames, createFrame } = fakeFrames(options.frame);
  const asked = [];
  const doc = { getAccessToken: async request => { asked.push(request); if (options.tokenError) throw options.tokenError; if (options.tokenNever) return new Promise(() => {}); return options.given || GIVEN; } };
  const transfer = new Transfer({ doc, base: BASE, createFrame });
  return { transfer, frames, asked };
}

const finish = ({ transfer, frames }) => { transfer.close(); frames.ports.forEach(port => port.close()); };

test('envoyer : un jeton en écriture, le fichier et son nom au cadre, l\'adresse porte le jeton encodé ; le numéro de la pièce jointe revient', async () => {
  const run = setup({ frame: { answer: request => ({ id: request.id, ok: true, value: 12 }) } });
  const file = { name: 'x.pdf', size: 3 };
  assert.equal(await run.transfer.upload(file, 'Facture.pdf'), 12);
  assert.deepEqual(run.asked, [{ readOnly: false }]);
  const [request] = run.frames.requests;
  assert.deepEqual([request.op, request.name], ['upload', 'Facture.pdf']);
  assert.equal(request.url, 'https://grist.exemple.fr/o/docs/api/docs/DOC123/attachments?auth=test%2Bjeton%2F%3D', 'un seul « / » entre l\'adresse et le chemin, le jeton encodé');
  assert.deepEqual(request.file, file);
  finish(run);
});

test('envoyer avec un suivi : le cadre est prévenu (`progress: true`), ses messages « part envoyée » vont au suivi de cet envoi seul, bornés de 0 à 1, avant la réponse', async () => {
  let run;
  const seen = [];
  run = setup({ frame: { answer: request => {
    const port = run.frames.ports[0];
    port.postMessage({ id: request.id + 100, progress: 0.9 }); // l'envoi d'un autre : ignoré
    for (const part of [0.25, 1.4, -2]) port.postMessage({ id: request.id, progress: part });
    return { id: request.id, ok: true, value: 31 };
  } } });
  assert.equal(await run.transfer.upload({ name: 'x.pdf', size: 3 }, 'x.pdf', part => seen.push(part)), 31);
  assert.equal(run.frames.requests[0].progress, true);
  assert.deepEqual(seen, [0.25, 1, 0]);
  finish(run);
});

test('envoyer sans suivi : rien ne change (pas de `progress` dans la requête) ; un suivi qui plante ne casse pas l\'envoi', async () => {
  const plain = setup({ frame: { answer: request => ({ id: request.id, ok: true, value: 4 }) } });
  assert.equal(await plain.transfer.upload({ name: 'x.pdf', size: 3 }, 'x.pdf'), 4);
  assert.equal('progress' in plain.frames.requests[0], false);
  finish(plain);
  let run;
  const warn = mock.method(console, 'warn', () => {});
  run = setup({ frame: { answer: request => { run.frames.ports[0].postMessage({ id: request.id, progress: 0.5 }); return { id: request.id, ok: true, value: 9 }; } } });
  assert.equal(await run.transfer.upload({ name: 'x.pdf', size: 3 }, 'x.pdf', () => { throw new Error('suivi cassé'); }), 9);
  assert.equal(warn.mock.callCount(), 1);
  warn.mock.restore();
  finish(run);
});

test('télécharger : un jeton en lecture seule, l\'adresse de la pièce jointe, le Blob revient', async () => {
  const blob = new Blob(['%PDF-1.4']);
  const run = setup({ frame: { answer: request => ({ id: request.id, ok: true, value: blob }) } });
  const got = await run.transfer.download(42);
  assert.equal(await got.text(), '%PDF-1.4');
  assert.deepEqual(run.asked, [{ readOnly: true }]);
  assert.equal(run.frames.requests[0].url, 'https://grist.exemple.fr/o/docs/api/docs/DOC123/attachments/42/download?auth=test%2Bjeton%2F%3D');
  assert.equal(run.frames.requests[0].op, 'download');
  finish(run);
});

test('télécharger : un 403 en lecture seule (document à règles d\'accès) est refait avec un jeton qui peut écrire, puis retenu pour les pièces suivantes', async () => {
  const blob = new Blob(['%PDF-1.4']);
  const run = setup({ frame: { answer: request => (request.url.includes('/attachments/7/') && run.asked.at(-1).readOnly ? { id: request.id, ok: false, status: 403, message: 'Cannot access attachment' } :
    { id: request.id, ok: true, value: blob }) } });
  assert.equal(await (await run.transfer.download(7)).text(), '%PDF-1.4');
  assert.deepEqual(run.asked, [{ readOnly: true }, { readOnly: false }], 'refusé en lecture seule, refait avec un jeton qui peut écrire');
  await run.transfer.download(8);
  await run.transfer.download(7);
  assert.deepEqual(run.asked.slice(2), [{ readOnly: false }, { readOnly: false }], 'les pièces suivantes commencent par le jeton qui a marché');
  finish(run);
});

test('télécharger : si le jeton qui peut écrire est refusé aussi (une vraie règle), le premier refus remonte et rien n\'est retenu ; une panne réseau n\'est pas refaite', async () => {
  const denied = setup({ frame: { answer: request => ({ id: request.id, ok: false, status: 403, message: 'Cannot access attachment' }) } });
  await assert.rejects(denied.transfer.download(1), error => error.kind === 'http' && error.status === 403 && /Cannot access/.test(error.message));
  assert.deepEqual(denied.asked, [{ readOnly: true }, { readOnly: false }]);
  await assert.rejects(denied.transfer.download(2), error => error.status === 403);
  assert.deepEqual(denied.asked.slice(2), [{ readOnly: true }, { readOnly: false }], 'rien n\'a été retenu : la lecture seule reste d\'abord');
  finish(denied);
  const silent = setup({ frame: { answer: request => ({ id: request.id, ok: false, network: true, message: 'réseau' }) } });
  await assert.rejects(silent.transfer.download(1), error => error.kind === 'network');
  assert.deepEqual(silent.asked, [{ readOnly: true }], 'une erreur réseau (pare-feu sans réponse lisible) n\'est pas refaite avec un autre jeton');
  finish(silent);
  const noWrite = new Transfer({ doc: { getAccessToken: async request => { if (!request.readOnly) throw new Error('No write access'); return GIVEN; } }, base: BASE,
    createFrame: fakeFrames({ frame: undefined, answer: request => ({ id: request.id, ok: false, status: 403, message: 'Cannot access attachment' }) }).createFrame });
  await assert.rejects(noWrite.download(1), error => error.kind === 'http' && error.status === 403, 'un lecteur n\'a pas de jeton qui écrit : le refus d\'origine remonte');
  noWrite.close();
});

test('le cadre est celui de transfer/index.html, ouvert une fois et gardé ; le canal est remis par une poignée de main', async () => {
  const run = setup();
  await run.transfer.upload({}, 'a.pdf');
  await run.transfer.upload({}, 'b.pdf');
  assert.deepEqual(run.frames.created, ['https://pages.exemple.fr/gfs/transfer/index.html']);
  assert.deepEqual(run.frames.handshake, { gfs: 'transfer' });
  finish(run);
});

test('des requêtes qui se chevauchent retrouvent chacune leur réponse, même rendues dans le désordre', async () => {
  const held = [];
  const run = setup({ frame: { answer: request => new Promise(resolve => held.push(() => resolve({ id: request.id, ok: true, value: request.name === 'a.pdf' ? 1 : 2 }))) } });
  const first = run.transfer.upload({}, 'a.pdf');
  const second = run.transfer.upload({}, 'b.pdf');
  while (held.length < 2) await new Promise(resolve => setTimeout(resolve, 5));
  held[1]();
  held[0]();
  assert.deepEqual(await Promise.all([first, second]), [1, 2]);
  finish(run);
});

test('un refus du serveur : le code et le texte du serveur sont gardés', async () => {
  const run = setup({ frame: { answer: request => ({ id: request.id, ok: false, network: false, status: 413, message: 'Payload Too Large' }) } });
  await assert.rejects(run.transfer.upload({}, 'a.pdf'), error => error instanceof TransferError && error.kind === 'http' && error.status === 413 && error.message === 'Payload Too Large');
  finish(run);
});

test('un serveur qui ne répond pas : « network » ; une réponse mal formée : « answer »', async () => {
  const run = setup({ frame: { answer: request => (request.name === 'a.pdf' ? { id: request.id, ok: false, network: true, status: 0, message: 'Failed to fetch' } : { id: request.id, ok: false, network: false, status: 0, message: 'pas un numéro' }) } });
  await assert.rejects(run.transfer.upload({}, 'a.pdf'), error => error.kind === 'network' && error.message === 'Failed to fetch');
  await assert.rejects(run.transfer.upload({}, 'b.pdf'), error => error.kind === 'answer');
  finish(run);
});

test('un numéro de pièce jointe qui n\'en est pas un est refusé', async () => {
  const run = setup({ frame: { answer: request => ({ id: request.id, ok: true, value: 'abc' }) } });
  await assert.rejects(run.transfer.upload({}, 'a.pdf'), error => error.kind === 'answer');
  finish(run);
});

test('Grist ne donne pas de jeton : « token », et rien n\'est envoyé au cadre', async () => {
  const run = setup({ tokenError: new Error('accès refusé') });
  await assert.rejects(run.transfer.upload({}, 'a.pdf'), error => error.kind === 'token' && /accès refusé/.test(error.message));
  assert.deepEqual(run.frames.created, [], 'le cadre ne s\'ouvre même pas');
  const bad = setup({ given: { baseUrl: 'https://x' } });
  await assert.rejects(bad.transfer.download(1), error => error.kind === 'token');
});

test('un cadre qui ne dit jamais « ready » (page absente, politique de sécurité) : « frame » au bout du délai, et le transfert suivant rouvre un cadre', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const run = setup({ frame: { mute: true } });
  const attempt = run.transfer.upload({}, 'a.pdf');
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(8000);
  await assert.rejects(attempt, error => error instanceof TransferError && error.kind === 'frame');
  assert.equal(run.frames.removed, 1, 'le cadre muet est retiré');
  const again = run.transfer.upload({}, 'b.pdf').catch(() => null);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(run.frames.created.length, 2, 'une nouvelle tentative ouvre un nouveau cadre');
  t.mock.timers.tick(8000);
  await again;
  finish(run);
});

test('un cadre qui ne se charge jamais (aucun événement « load ») : « frame » au bout du délai, sans attendre sans fin, et le cadre est retiré', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const run = setup({ frame: { loaded: new Promise(() => {}) } });
  const attempt = run.transfer.sql('SELECT 1');
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(15000);
  await assert.rejects(attempt, error => error instanceof TransferError && error.kind === 'frame');
  assert.equal(run.frames.removed, 1, 'le cadre qui ne se charge pas est retiré');
  assert.deepEqual(run.frames.requests, [], 'aucune requête n\'est partie');
});

test('un jeton que Grist ne rend jamais : « token » au bout du délai, le cadre ne s\'ouvre même pas', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const run = setup({ tokenNever: true });
  const attempt = run.transfer.sql('SELECT 1');
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(30000);
  await assert.rejects(attempt, error => error instanceof TransferError && error.kind === 'token' && /délai/.test(error.message));
  assert.deepEqual(run.frames.created, []);
});

test('un transfert trop long : « timeout » ; close() fait échouer ce qui attend et le suivant repart d\'un cadre neuf', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const run = setup({ frame: { answer: () => null } });
  const slow = run.transfer.upload({}, 'a.pdf');
  while (!run.frames.requests.length) await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(10 * 60 * 1000);
  await assert.rejects(slow, error => error.kind === 'timeout');
  const waiting = run.transfer.download(1);
  while (run.frames.requests.length < 2) await new Promise(resolve => setImmediate(resolve));
  run.transfer.close();
  await assert.rejects(waiting, error => error.kind === 'frame');
  assert.equal(run.frames.removed, 1);
  finish(run);
});

// La preuve de propriétaire (contrats 5.2, point 8) : `GET /webhooks` avec un jeton qui peut écrire. Mesuré dans un vrai Grist 1.7.19 (labo/run-droits-reel.mjs) : 200 pour un propriétaire,
// 403 « No owner access » pour un éditeur et un lecteur. Tout autre cas reste « on ne sait pas ».
test('isOwner : 200 → vrai ; 403 « No owner access » → faux ; tout le reste → null ; jeton qui peut écrire, adresse /webhooks', async () => {
  const owner = setup({ frame: { answer: request => ({ id: request.id, ok: true, value: 200 }) } });
  assert.equal(await owner.transfer.isOwner(), true);
  assert.deepEqual(owner.asked, [{ readOnly: false }], 'le jeton en lecture seule est refusé à tous : il faut celui qui peut écrire');
  assert.equal(owner.frames.requests[0].op, 'status');
  assert.equal(owner.frames.requests[0].url, 'https://grist.exemple.fr/o/docs/api/docs/DOC123/webhooks?auth=test%2Bjeton%2F%3D');
  finish(owner);
  const editor = setup({ frame: { answer: request => ({ id: request.id, ok: false, network: false, status: 403, message: 'No owner access' }) } });
  assert.equal(await editor.transfer.isOwner(), false);
  finish(editor);
  const other403 = setup({ frame: { answer: request => ({ id: request.id, ok: false, network: false, status: 403, message: 'access denied' }) } });
  assert.equal(await other403.transfer.isOwner(), null, 'un 403 qui ne parle pas des propriétaires ne prouve rien');
  finish(other403);
  const absent = setup({ frame: { answer: request => ({ id: request.id, ok: false, network: false, status: 404, message: 'not found' }) } });
  assert.equal(await absent.transfer.isOwner(), null, 'une version de Grist sans cette route : on ne sait pas');
  finish(absent);
  const offline = setup({ frame: { answer: request => ({ id: request.id, ok: false, network: true, status: 0, message: 'Failed to fetch' }) } });
  assert.equal(await offline.transfer.isOwner(), null);
  finish(offline);
  const noToken = setup({ tokenError: new Error('pas de jeton') });
  assert.equal(await noToken.transfer.isOwner(), null);
  assert.equal(noToken.frames.created.length, 0, 'sans jeton, le cadre ne s\'ouvre même pas');
  finish(noToken);
});

test('sql : un jeton en lecture seule, l\'adresse /sql porte le jeton et la lecture encodée, les lignes reviennent sans leur enveloppe', async () => {
  const records = [{ fields: { octets: 1048576 } }];
  const run = setup({ frame: { answer: request => ({ id: request.id, ok: true, value: { statement: 'x', records } }) } });
  assert.deepEqual(await run.transfer.sql('SELECT 1 AS octets'), [{ octets: 1048576 }]);
  assert.deepEqual(run.asked, [{ readOnly: true }], 'une lecture : le jeton ne peut pas écrire');
  const [request] = run.frames.requests;
  assert.equal(request.op, 'json');
  assert.equal(request.url, 'https://grist.exemple.fr/o/docs/api/docs/DOC123/sql?auth=test%2Bjeton%2F%3D&q=SELECT%201%20AS%20octets');
  finish(run);
});

test('sql : `writable` demande le jeton qui peut écrire (un propriétaire d\'un document à règles d\'accès), et seulement lui', async () => {
  const run = setup({ frame: { answer: request => ({ id: request.id, ok: true, value: { records: [{ fields: { octets: 1 } }] } }) } });
  await run.transfer.sql('SELECT 1 AS octets');
  await run.transfer.sql('SELECT 1 AS octets', { writable: true });
  await run.transfer.sql('SELECT 1 AS octets', {});
  assert.deepEqual(run.asked, [{ readOnly: true }, { readOnly: false }], 'un jeton par sorte : la troisième lecture reprend celui de la première, qui est jeune');
  finish(run);
});

const records = [{ fields: { octets: 1 } }];
const answerRows = request => ({ id: request.id, ok: true, value: { records } });

test('sql : les lectures d\'un même passage se partagent UN jeton, demandé une seule fois même si elles partent ensemble', async () => {
  const run = setup({ frame: { answer: answerRows } });
  await Promise.all([run.transfer.sql('SELECT 1'), run.transfer.sql('SELECT 2'), run.transfer.sql('SELECT 3')]);
  assert.deepEqual(run.asked, [{ readOnly: true }]);
  assert.equal(run.frames.requests.length, 3, 'chaque lecture part bien, avec le même jeton dans son adresse');
  assert.equal(new Set(run.frames.requests.map(request => /auth=([^&]+)/.exec(request.url)[1])).size, 1);
  finish(run);
});

test('sql : le jeton ne sert plus au bout de 15 secondes, ni à la moitié de sa vie quand Grist la dit (ttlMsecs) ; il se redemande alors', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const run = setup({ frame: { answer: answerRows } });
  await run.transfer.sql('SELECT 1');
  t.mock.timers.tick(14000);
  await run.transfer.sql('SELECT 1');
  assert.equal(run.asked.length, 1, 'à 14 secondes : le même jeton');
  t.mock.timers.tick(2000);
  await run.transfer.sql('SELECT 1');
  assert.equal(run.asked.length, 2, 'à 16 secondes : un jeton neuf');
  finish(run);
  const short = setup({ frame: { answer: answerRows }, given: { ...GIVEN, ttlMsecs: 8000 } });
  await short.transfer.sql('SELECT 1');
  t.mock.timers.tick(3900);
  await short.transfer.sql('SELECT 1');
  assert.equal(short.asked.length, 1, 'un jeton qui vit 8 secondes sert 4 secondes');
  t.mock.timers.tick(200);
  await short.transfer.sql('SELECT 1');
  assert.equal(short.asked.length, 2);
  finish(short);
});

test('sql : un jeton que Grist n\'a pas donné n\'est pas gardé : la lecture suivante le redemande ; close() oublie celui qu\'on tenait', async () => {
  const failing = setup({ tokenError: new Error('refusé') });
  await assert.rejects(() => failing.transfer.sql('SELECT 1'), error => error instanceof TransferError && error.kind === 'token');
  failing.transfer.close();
  await assert.rejects(() => failing.transfer.sql('SELECT 1'));
  assert.equal(failing.asked.length, 2, 'un échec ne se retient pas');
  const run = setup({ frame: { answer: answerRows } });
  await run.transfer.sql('SELECT 1');
  run.transfer.close();
  await run.transfer.sql('SELECT 1');
  assert.equal(run.asked.length, 2, 'refermé : plus rien n\'est tenu');
  finish(run);
});

test('warm : le cadre s\'ouvre et un jeton en lecture seule est demandé sans rien attendre ; la première lecture SQL les trouve prêts', async () => {
  const run = setup({ frame: { answer: answerRows } });
  run.transfer.warm();
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual(run.asked, [{ readOnly: true }]);
  assert.equal(run.frames.created.length, 1);
  await run.transfer.sql('SELECT 1');
  assert.equal(run.asked.length, 1, 'la lecture reprend le jeton préparé');
  assert.equal(run.frames.created.length, 1, 'et le cadre déjà ouvert');
  finish(run);
});

test('warm : un échec ne se dit pas (ni exception, ni rejet sans suite) ; la lecture qui en a besoin refait elle-même sa demande', async () => {
  let fail = true;
  const { frames, createFrame } = fakeFrames({ answer: answerRows });
  const asked = [];
  const doc = { getAccessToken: async request => { asked.push(request); if (fail) throw new Error('pas de jeton'); return GIVEN; } };
  const transfer = new Transfer({ doc, base: BASE, createFrame });
  transfer.warm();
  await new Promise(resolve => setTimeout(resolve, 5));
  fail = false;
  assert.deepEqual(await transfer.sql('SELECT 1'), [{ octets: 1 }]);
  assert.equal(asked.length, 2);
  finish({ transfer, frames });
});

test('sql : un refus du serveur (403 : pas le droit de tout copier ; 400 : lecture coupée) revient en « http » avec son code ; une réponse sans lignes est « answer »', async () => {
  const denied = setup({ frame: { answer: request => ({ id: request.id, ok: false, network: false, status: 403, message: 'Insufficient access' }) } });
  await assert.rejects(denied.transfer.sql('SELECT 1'), error => error instanceof TransferError && error.kind === 'http' && error.status === 403);
  finish(denied);
  const cut = setup({ frame: { answer: request => ({ id: request.id, ok: false, network: false, status: 400, message: 'a slow statement resulted in a database interrupt' }) } });
  await assert.rejects(cut.transfer.sql('SELECT 1'), error => error.kind === 'http' && error.status === 400);
  finish(cut);
  const odd = setup({ frame: { answer: request => ({ id: request.id, ok: true, value: { not: 'records' } }) } });
  await assert.rejects(odd.transfer.sql('SELECT 1'), error => error.kind === 'answer');
  finish(odd);
});

test('rest : un jeton qui peut écrire (par défaut), l\'adresse du document + le chemin porte le jeton et les paramètres, le corps part en JSON, { status, body } revient', async () => {
  const run = setup({ frame: { answer: request => ({ id: request.id, ok: true, value: { status: 200, body: { webhooks: [] } } }) } });
  assert.deepEqual(await run.transfer.rest('POST', '/webhooks', { body: { webhooks: [{ fields: { name: 'x' } }] } }), { status: 200, body: { webhooks: [] } });
  assert.deepEqual(run.asked, [{ readOnly: false }]);
  const [request] = run.frames.requests;
  assert.deepEqual([request.op, request.method, request.json], ['rest', 'POST', { webhooks: [{ fields: { name: 'x' } }] }]);
  assert.equal(request.url, 'https://grist.exemple.fr/o/docs/api/docs/DOC123/webhooks?auth=test%2Bjeton%2F%3D');
  await run.transfer.rest('GET', '/compare', { writable: false, params: { left: 'a b', right: 'HEAD' } });
  assert.deepEqual(run.asked.at(-1), { readOnly: true }, 'une lecture : le jeton ne peut pas écrire');
  assert.equal(run.frames.requests.at(-1).url, 'https://grist.exemple.fr/o/docs/api/docs/DOC123/compare?auth=test%2Bjeton%2F%3D&left=a%20b&right=HEAD');
  finish(run);
});

test('rest : un refus du serveur (403 : propriétaires seuls) revient en « http » avec son code ; un serveur muet en « network »', async () => {
  const denied = setup({ frame: { answer: request => ({ id: request.id, ok: false, network: false, status: 403, message: 'No owner access' }) } });
  await assert.rejects(denied.transfer.rest('GET', '/webhooks'), error => error instanceof TransferError && error.kind === 'http' && error.status === 403 && /owner/.test(error.message));
  finish(denied);
  const mute = setup({ frame: { answer: request => ({ id: request.id, ok: false, network: true, status: 0, message: 'NetworkError' }) } });
  await assert.rejects(mute.transfer.rest('DELETE', '/webhooks/1'), error => error.kind === 'network');
  finish(mute);
});

test('anonymous : sans jeton dans l\'adresse, seulement vers le serveur du document ; le lien d\'une autre instance, ou qui n\'est pas une adresse, ne part pas', async () => {
  const run = setup({ frame: { answer: request => ({ id: request.id, ok: true, value: { status: 200, body: '' } }) } });
  await run.transfer.anonymous('POST', 'https://grist.exemple.fr/api/s/CLE123/tables/Journal_a/records?flat=1', { body: [{ A: 1 }] });
  const [request] = run.frames.requests;
  assert.deepEqual([request.op, request.method, request.json, request.url], ['rest', 'POST', [{ A: 1 }], 'https://grist.exemple.fr/api/s/CLE123/tables/Journal_a/records?flat=1']);
  assert.ok(!request.url.includes('auth='), 'aucun jeton dans une requête anonyme');
  await assert.rejects(run.transfer.anonymous('POST', 'https://autre-instance.example.org/api/s/CLE/tables/T/records', { body: [] }), error => error.kind === 'answer');
  await assert.rejects(run.transfer.anonymous('GET', 'pas une adresse'), error => error.kind === 'answer');
  assert.equal(run.frames.requests.length, 1, 'rien d\'autre n\'est parti au cadre');
  finish(run);
});

test('baseUrl : l\'adresse REST du document sans barre finale ni jeton, demandée une fois (jeton en lecture seule)', async () => {
  const run = setup();
  assert.equal(await run.transfer.baseUrl(), 'https://grist.exemple.fr/o/docs/api/docs/DOC123');
  assert.equal(await run.transfer.baseUrl(), 'https://grist.exemple.fr/o/docs/api/docs/DOC123');
  assert.deepEqual(run.asked, [{ readOnly: true }], 'une seule demande de jeton');
  assert.equal(run.frames.created.length, 0, 'le cadre ne s\'ouvre pas pour une adresse');
  finish(run);
});
