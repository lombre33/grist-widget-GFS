// Ce que Grist rend pour les verbes qui créent ou renomment une table, dans un VRAI serveur Grist (l'image officielle, 1.7.19 : `bash vrai-serveur.sh`), par `/apply` : la même réponse
// que l'`applyUserActions` d'un widget. Le contrôle des noms du courtier (contrats 3.3, point 4 ; js/broker/table-names.js) s'appuie sur ces retours ; la mesure du même contrôle
// dans grist-static, avec le courtier et la vraie Publipostage+, est `run-noms-concurrence.mjs`.
//   bash vrai-serveur.sh    puis    node run-noms-retour-reel.mjs
import { chromium, say, check } from './lab-common.mjs';
import { requireServer, newContext, createDocument, docIdOf } from './lab-serveur.mjs';
import { call, apply } from './lab-rest.mjs';

const pluginApi = await requireServer();
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const context = await newContext(browser, pluginApi);
const page = await context.newPage();
const run = { page, docId: docIdOf(await createDocument(page)) };
const sql = async query => ((await call(page, 'GET', `/api/docs/${run.docId}/sql?q=${encodeURIComponent(query)}`)).json || { records: [] }).records.map(row => row.fields);
const rowId = async tableId => ((await sql(`select id from _grist_Tables where tableId = '${tableId}'`))[0] || {}).id;
const tableOf = async ref => ((await sql(`select tableId from _grist_Tables where id = ${Number(ref)}`))[0] || {}).tableId;

const made = await apply(run, [['AddTable', 'Essai', [{ id: 'Nom', type: 'Text' }]], ['AddTable', 'Prise', [{ id: 'Nom', type: 'Text' }]]]);
say('   AddTable ×2 rend :', JSON.stringify((made.json.retValues || []).map(value => value && { id: value.id, table_id: value.table_id })));
check('AddTable rend { id, table_id, … } pour chaque table, dans l\'ordre des actions', made.status === 200 && made.json.retValues[0].table_id === 'Essai' && made.json.retValues[1].table_id === 'Prise', made.text);
check('`id` est le numéro de la ligne de la table dans `_grist_Tables`', (await rowId('Essai')) === made.json.retValues[0].id, { sql: await rowId('Essai'), rendu: made.json.retValues[0].id });

const renamed = await apply(run, [['RenameTable', 'Essai', 'Renomme']]);
say('   RenameTable rend :', JSON.stringify(renamed.json.retValues));
check('RenameTable rend le nouvel identifiant, en texte, et la table garde son numéro', renamed.json.retValues[0] === 'Renomme' && (await rowId('Renomme')) === made.json.retValues[0].id, renamed.text);
const taken = await apply(run, [['RenameTable', 'Renomme', 'Prise']]);
say('   RenameTable vers un nom pris rend :', JSON.stringify(taken.json.retValues));
check('vers un nom pris : Grist ne refuse pas, il rend l\'identifiant réel avec un numéro', taken.status === 200 && taken.json.retValues[0] === 'Prise2', taken.text);

// `CreateViewSection` avec la table 0 crée une table : Grist ne rend que son numéro de ligne (`tableRef`), le nom réel se lit dans `_grist_Tables` par ce numéro.
for (const asked of ['été & Co', 'gfs vue', '_GFS_Vue']) {
  const added = await apply(run, [['AddTable', asked, []]]);
  const section = await apply(run, [['CreateViewSection', 0, 0, 'record', null, asked]]);
  const value = section.json.retValues && section.json.retValues[0];
  const real = value && (await tableOf(value.tableRef));
  say(`   « ${asked} » : AddTable rend`, JSON.stringify(added.json.retValues[0].table_id), '; CreateViewSection(0, …) rend', JSON.stringify(value), '→ table', JSON.stringify(real));
  check(`CreateViewSection(0, …, « ${asked} ») : le retour est { tableRef, viewRef, sectionRef } sans nom ; la table porte le même nom que celle d'AddTable (sans le doublon, numéro ajouté)`,
    value && Number.isInteger(value.tableRef) && !('table_id' in value) && real && real.replace(/\d+$/, '') === added.json.retValues[0].table_id.replace(/\d+$/, ''), { value, real, added: added.json.retValues[0].table_id });
}
await browser.close();
