// Le refus d'une écriture par une règle de ligne, vu de l'API des widgets, dans un VRAI serveur Grist à plusieurs comptes (demande de Publipostage+ du 01/12 pour son extension « Champs à
// remplir » : un `UpdateRecord` sur la ligne affichée ; elle n'avait mesuré ce refus qu'avec un faux Grist). Le propriétaire pose une règle de ligne (`rec.Auteur != user.Email` → `-U`), partage le
// document, et un éditeur y ouvre la sonde `refus-ligne/` : elle tente un `UpdateRecord` sur chaque ligne qu'il lit. À lancer sous `GRIST_MULTI=1 bash vrai-serveur.sh` :
//   REPO_DIR="$(realpath ../..)" node run-refus-ligne.mjs
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { GRIST, requireServer, newContext, createDocument, addWidget, docIdOf } from './lab-serveur.mjs';

const PORT = 8918;
const ADRESSE = `http://127.0.0.1:${PORT}/prototype/labo/refus-ligne/index.html`;
const OWNER = 'owner@example.com';
const EDITOR = 'editor@example.com';
const login = (page, email) => page.goto(`${GRIST}/test/login?username=${encodeURIComponent(email)}&name=${encodeURIComponent(email.split('@')[0])}&password=x&next=&signInSubmitButton=login`, { waitUntil: 'load' });
const frameOf = page => page.frames().find(each => each.url().includes('/labo/refus-ligne/index.html'));
const rapport = async frame => { await frame.waitForFunction(() => document.getElementById('rapport').textContent.includes('"fin": true'), null, { timeout: 60000 }); return JSON.parse(await frame.locator('#rapport').innerText()); };

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR)).listen(PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let code = 0;
try {
  const owner = await (await newContext(browser, pluginApi)).newPage();
  await login(owner, OWNER);
  const path = await createDocument(owner);
  const id = docIdOf(path);
  const call = (url, method, body) => owner.evaluate(async ([url, method, body]) => { const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { statut: r.status, texte: (await r.text()).slice(0, 300) }; }, [url, method, body]);
  say('partage', await call(`/api/docs/${id}/access`, 'PATCH', { delta: { users: { [EDITOR]: 'editors' } } }));
  say('table', await call(`/api/docs/${id}/apply`, 'POST', [['AddTable', 'Fiches', [{ id: 'Nom', type: 'Text' }, { id: 'Valeur', type: 'Text' }, { id: 'Auteur', type: 'Text' }]],
    ['BulkAddRecord', 'Fiches', [null, null, null], { Nom: ['a', 'b', 'c'], Valeur: ['', '', ''], Auteur: [OWNER, EDITOR, OWNER] }]]));
  say('règle', await call(`/api/docs/${id}/apply`, 'POST', [['AddRecord', '_grist_ACLResources', -1, { tableId: 'Fiches', colIds: '*' }],
    ['AddRecord', '_grist_ACLRules', null, { resource: -1, aclFormula: 'rec.Auteur != user.Email', permissionsText: '-U', memo: 'essai : on ne remplit que ses fiches' }]]));
  await addWidget(owner, path, ADRESSE);
  const asOwner = frameOf(owner);
  const ownerReport = await rapport(asOwner);
  say('propriétaire', ownerReport);

  const editor = await (await newContext(browser, pluginApi)).newPage();
  await login(editor, EDITOR);
  await editor.goto(`${GRIST}${path}`, { waitUntil: 'load' });
  await editor.locator('.test-onboarding-popup').first().waitFor({ timeout: 8000 }).catch(() => {});
  await editor.keyboard.press('Escape');
  await editor.getByText('Clients', { exact: true }).first().click();
  await editor.waitForTimeout(3000);
  const report = await rapport(frameOf(editor));
  say('éditeur', report);

  const refused = Object.entries(report).filter(([label]) => label.startsWith('UpdateRecord') && label.includes(`auteur ${OWNER}`)).map(([, value]) => value);
  const allowed = Object.entries(report).filter(([label]) => label.startsWith('UpdateRecord') && label.includes(`auteur ${EDITOR}`)).map(([, value]) => value);
  check('l\'éditeur écrit sa propre fiche', allowed.length === 1 && allowed[0].message === undefined, allowed);
  check('l\'éditeur ne peut pas écrire la fiche d\'un autre : l\'API des widgets rejette avec un message', refused.length === 2 && refused.every(item => /Blocked by row update access rules/.test(item.message || '')), refused);
  const before = new Map((report['lues'] || []).map(row => [row.id, row.valeur]));
  const after = new Map((report['après'] || []).map(row => [row.id, row.valeur]));
  check('la valeur d\'une fiche refusée reste celle d\'avant, celle de sa propre fiche change', after.get(1) === before.get(1) && after.get(3) === before.get(3) && after.get(2) !== before.get(2), { avant: [...before], après: [...after] });
} catch (error) {
  say('ÉCHEC', String(error && error.stack || error));
  code = 1;
} finally {
  await browser.close();
  pages.close();
}
process.exit(code);
