// Le paramètre d'adresse « marque blanche » (étude du 04/12), côté apps, dans un Grist réel (grist-static) :
//   A. Une app SEULE (posée comme widget personnalisé, sans GFS) lit le paramètre dans sa propre adresse : `?marque=0` arrive à `location.search` de son cadre, avec ceux que Grist ajoute.
//   B. GFS → app : GFS reçoit `?marque=0` ; une sonde de l'essai (un remplacement de `js/broker/frames.js` en mémoire, jamais écrit dans le dépôt) recopie le paramètre dans l'adresse du sous-cadre
//      de l'app, comme `copie=` ; l'app ouverte par GFS le lit dans son cadre isolé (sans `allow-same-origin`), avant toute réponse de GFS. Sans le paramètre, l'adresse du sous-cadre est celle d'aujourd'hui.
//   REPO_DIR="$(realpath ../..)" node lab-server.mjs &   puis   REPO_DIR="$(realpath ../..)" node run-marque-apps.mjs
import { say, check } from './lab-common.mjs';
import { startLab } from './lab-setup.mjs';

const SONDE = {
  chemin: '/prototype/js/broker/frames.js',
  de: "url.searchParams.set('gfs', String(CONTRACT));",
  vers: "url.searchParams.set('gfs', String(CONTRACT));\n  { const marque = new URLSearchParams(globalThis.location.search).get('marque'); if (marque !== null) url.searchParams.set('marque', marque); }",
};
const read = (search, name) => new URLSearchParams(search).get(name);

// A. L'app seule.
{
  const lab = await startLab({ widget: 'http://127.0.0.1:8911/prototype/apps/automation/index.html', query: 'marque=0', live: false });
  try {
    const frame = await lab.appFrame(/automation/);
    const search = await frame.evaluate(() => location.search);
    say(`--- A. Automation+ seule : ${search}`);
    check('A. l\'app seule lit « marque=0 » dans sa propre adresse (cadre de Grist, accès complet ou non)', read(search, 'marque') === '0', search);
    check('A. et ne reçoit aucun paramètre « gfs » (elle n\'est pas hébergée)', read(search, 'gfs') === null, search);
  } finally { await lab.browser.close(); }
}

// B. GFS → app, avec et sans le paramètre.
for (const [label, query] of [['avec ?marque=0', 'marque=0'], ['sans paramètre', '']]) {
  const lab = await startLab({ query, patches: [SONDE], live: false });
  try {
    const app = await lab.openApp('automation', /automation/);
    const search = await app.evaluate(() => location.search);
    const sandbox = await (await app.frameElement()).getAttribute('sandbox');
    say(`--- B. GFS ${label} → Automation+ : ${search}`);
    check(`B. ${label} : le cadre de l'app est isolé (sans allow-same-origin)`, !/allow-same-origin/.test(sandbox), sandbox);
    if (query) {
      check('B. l\'app lit « marque=0 » dans l\'adresse de son sous-cadre', read(search, 'marque') === '0', search);
      check('B. avec « gfs=<contrat> » et « access » comme avant (rien d\'autre ne change)', /^\d+$/.test(read(search, 'gfs') || '') && read(search, 'access') !== null, search);
    } else {
      check('B. sans paramètre : l\'adresse du sous-cadre ne porte pas « marque » (l\'adresse d\'aujourd\'hui)', read(search, 'marque') === null, search);
    }
  } finally { await lab.browser.close(); }
}
