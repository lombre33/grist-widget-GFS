// Le contrôle de ce que GFS sert lui-même (outils/controle-catalogue.mjs, choix du porteur du 25/11) : chaque adresse de CDN du catalogue relue et comparée à l'empreinte que
// GFS garde, et les signatures du registre npm lues dans le relevé. Un environnement fabriqué : aucun réseau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { controlCatalogue, checkCatalogue, GRIST_SCRIPT_URL } from '../outils/controle-catalogue.mjs';
import { checkSecurite, gristScriptOf } from '../outils/controle-securite.mjs';
import { ROOT } from '../outils/bibliotheques.mjs';

const catalogue = [
  { id: 'jszip', cdn: { src: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', integrite: 'sha384-AAA' } },
  { id: 'ace', cdn: { src: 'https://cdn.jsdelivr.net/npm/ace@1.0.0/ace.js', integrite: 'sha384-BBB' } },
  { id: 'interne', cdn: null },
  { id: 'dompurify', cdn: { src: 'https://cdn.jsdelivr.net/npm/dompurify@3.0.0/dist/purify.min.js', integrite: 'sha384-CCC' } },
];
const reads = { 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js': { sha384: 'sha384-AAA', octets: 90 }, 'https://cdn.jsdelivr.net/npm/ace@1.0.0/ace.js': { sha384: 'sha384-ZZZ', octets: 12 } };
const releve = { releve: '2026-11-25', paquets: {
  jszip: { version: '3.10.1', signature: 'valide', provenance: true }, ace: { version: '1.0.0', signature: 'valide', provenance: false },
  dompurify: { version: '3.0.0', signature: 'invalide', provenance: false }, vieux: { version: '1.0.0', signature: 'absente', provenance: false },
  muet: { version: '1.0.0', signature: 'non-verifiee', provenance: false },
} };
const environment = over => ({ catalogue, releve, withFingerprints: true, now: '2026-11-25T10:00:00.000Z', fingerprint: async url => reads[url] || null, ...over });

test('controlCatalogue : chaque adresse du catalogue est relue ; identique, différente ou non lue ; une bibliothèque sans CDN n\'a pas d\'adresse', async () => {
  const { cdn } = await controlCatalogue(environment());
  assert.equal(cdn.lu, '2026-11-25');
  assert.deepEqual(cdn.entrees.map(entry => [entry.id, entry.etat]), [['ace', 'different'], ['dompurify', 'non-lu'], ['jszip', 'identique']]);
  assert.deepEqual(cdn.entrees[0], { id: 'ace', url: catalogue[1].cdn.src, attendu: 'sha384-BBB', vu: 'sha384-ZZZ', octets: 12, etat: 'different' });
  assert.deepEqual([cdn.entrees[1].vu, cdn.entrees[1].octets], [null, null], 'une adresse non lue ne garde aucune empreinte inventée');
});

test('controlCatalogue : sans lecture demandée, la dernière lecture reste avec sa date ; sans dernière lecture, rien n\'est inventé', async () => {
  const first = await controlCatalogue(environment());
  const later = await controlCatalogue(environment({ withFingerprints: false, now: '2026-12-02T10:00:00.000Z' }), first);
  assert.deepEqual(later.cdn, first.cdn);
  assert.deepEqual((await controlCatalogue(environment({ withFingerprints: false }))).cdn, { lu: null, entrees: [] });
});

test('controlCatalogue : les signatures npm se comptent d\'après le relevé ; invalide, absente et clé inconnue sont des problèmes, non vérifiée n\'en est pas un', async () => {
  const { npm } = await controlCatalogue(environment());
  assert.deepEqual([npm.releve, npm.paquets, npm.valides, npm.nonVerifiees, npm.provenance], ['2026-11-25', 5, 2, 1, 1]);
  assert.deepEqual(npm.problemes, [{ paquet: 'dompurify', version: '3.0.0', signature: 'invalide' }, { paquet: 'vieux', version: '1.0.0', signature: 'absente' }]);
  const none = (await controlCatalogue(environment({ releve: null }))).npm;
  assert.deepEqual([none.releve, none.paquets, none.problemes], [null, 0, []]);
});

test('checkCatalogue : un morceau absent passe (fichier d\'avant), un morceau mal formé ou un état inconnu sont refusés', async () => {
  assert.deepEqual(checkCatalogue(undefined), []);
  assert.deepEqual(checkCatalogue(await controlCatalogue(environment())), []);
  assert.equal(checkCatalogue(null).length, 1);
  assert.equal(checkCatalogue({ cdn: { entrees: [] } }).length, 1);
  assert.match(checkCatalogue({ cdn: { entrees: [{ id: 'x', etat: 'bof' }] }, npm: { problemes: [] } })[0], /x : état de l'adresse inconnu/);
});

// Le script d'API de Grist chez son éditeur (choix du porteur du 09/12 : garder l'appel, le surveiller) : un changement se dit, il ne bloque rien.
const script = (sha384, octets, evalue) => async () => ({ sha384, octets, evalue });

test('controlCatalogue : le script d\'API de Grist a une première lecture, puis « identique », puis « different » avec la lecture d\'avant ; injoignable, il garde la dernière', async () => {
  const first = (await controlCatalogue(environment({ gristScript: script('sha384-S1', 840000, true) }))).script;
  assert.deepEqual(first, { url: GRIST_SCRIPT_URL, lu: '2026-11-25', vu: 'sha384-S1', octets: 840000, evalue: true, etat: 'premiere-lecture', depuis: '2026-11-25' });
  const same = (await controlCatalogue(environment({ gristScript: script('sha384-S1', 840000, true), now: '2026-12-07T10:00:00.000Z' }), { script: first })).script;
  assert.deepEqual([same.etat, same.lu, same.depuis, same.precedent], ['identique', '2026-12-07', '2026-11-25', undefined]);
  const changed = (await controlCatalogue(environment({ gristScript: script('sha384-S2', 700000, false), now: '2026-12-14T10:00:00.000Z' }), { script: same })).script;
  assert.deepEqual([changed.etat, changed.vu, changed.evalue, changed.depuis], ['different', 'sha384-S2', false, '2026-12-14']);
  assert.deepEqual(changed.precedent, { vu: 'sha384-S1', octets: 840000, evalue: true, depuis: '2026-11-25' });
  const next = (await controlCatalogue(environment({ gristScript: script('sha384-S2', 700000, false), now: '2026-12-21T10:00:00.000Z' }), { script: changed })).script;
  assert.deepEqual([next.etat, next.precedent], ['identique', undefined], 'le changement se dit une fois ; la lecture suivante, inchangée, redevient identique');
  const down = (await controlCatalogue(environment({ gristScript: async () => null, now: '2026-12-28T10:00:00.000Z' }), { script: next })).script;
  assert.deepEqual([down.etat, down.vu, down.lu], ['non-lu', 'sha384-S2', '2026-12-21'], 'injoignable : la dernière empreinte reste, rien n\'est inventé');
});

test('controlCatalogue : sans lecture demandée, le script d\'API de Grist garde sa dernière lecture ; sans dernière lecture, il est « non-lu »', async () => {
  const kept = { url: GRIST_SCRIPT_URL, lu: '2026-12-07', vu: 'sha384-S1', octets: 1, evalue: true, etat: 'identique', depuis: '2026-12-07' };
  assert.deepEqual((await controlCatalogue(environment({ withFingerprints: false, gristScript: script('sha384-X', 2, false) }), { script: kept })).script, kept);
  const none = (await controlCatalogue(environment({ withFingerprints: false }))).script;
  assert.deepEqual([none.etat, none.vu, none.lu], ['non-lu', null, null]);
});

test('gristScriptOf : une seule adresse ; l\'empreinte, la taille et la présence d\'un eval ; une redirection hors de l\'hôte, une erreur ou le réseau coupé donnent null', async () => {
  const reply = (body, over = {}) => async () => ({ ok: true, status: 200, headers: new Headers(), arrayBuffer: async () => Buffer.from(body), ...over });
  const evaluating = await gristScriptOf(reply('var a=1;\neval("a+1");'));
  assert.deepEqual([evaluating.evalue, evaluating.octets, /^sha384-/.test(evaluating.sha384)], [true, 21, true]);
  assert.equal((await gristScriptOf(reply('var b = new Function("return 1");'))).evalue, true);
  assert.equal((await gristScriptOf(reply('function retrieval(x) { return x; } const e = o.evaluate(1);'))).evalue, false, 'retrieval( et evaluate( ne sont pas eval(');
  const calls = [];
  const follow = async url => { calls.push(url); return calls.length === 1 ? { ok: false, status: 302, headers: new Headers({ location: '/autre.js' }) } : { ok: true, status: 200, headers: new Headers(), arrayBuffer: async () => Buffer.from('x') }; };
  assert.equal((await gristScriptOf(follow)).octets, 1);
  assert.deepEqual(calls, [GRIST_SCRIPT_URL, 'https://docs.getgrist.com/autre.js']);
  assert.equal(await gristScriptOf(async () => ({ ok: false, status: 302, headers: new Headers({ location: 'https://exemple.test/x.js' }) })), null, 'jamais vers un autre hôte');
  assert.equal(await gristScriptOf(async () => ({ ok: false, status: 404, headers: new Headers() })), null);
  assert.equal(await gristScriptOf(async () => { throw new Error('réseau'); }), null);
});

test('checkCatalogue : l\'état du script d\'API de Grist est connu ; un fichier d\'avant (sans script) passe', async () => {
  const whole = await controlCatalogue(environment());
  assert.deepEqual(checkCatalogue(whole), []);
  assert.deepEqual(checkCatalogue({ ...whole, script: undefined }), []);
  assert.equal(checkCatalogue({ ...whole, script: { etat: 'bof' } }).length, 1);
  assert.equal(checkCatalogue({ ...whole, script: null }).length, 1);
});

test('le fichier commité : la partie catalogue a la forme attendue et chaque paquet du relevé porte une signature valide', () => {
  const report = JSON.parse(readFileSync(join(ROOT, 'bibliotheques/securite.json'), 'utf8'));
  assert.deepEqual(checkCatalogue(report.catalogue), []);
  assert.deepEqual(checkSecurite(report), []);
  assert.deepEqual(report.catalogue.npm.problemes, [], 'une signature du registre invalide ou absente dans le fichier commité doit se lire avant le push');
  const releveFile = JSON.parse(readFileSync(join(ROOT, 'bibliotheques/releve.json'), 'utf8'));
  for (const [paquet, found] of Object.entries(releveFile.paquets)) assert.ok(['valide', 'invalide', 'absente', 'cle-inconnue', 'non-verifiee'].includes(found.signature), `${paquet} : ${found.signature}`);
});
