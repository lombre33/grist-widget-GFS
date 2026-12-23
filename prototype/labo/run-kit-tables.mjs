// Le module `Tables` du kit (js/tables.js, kit 0.56.0 : créer les tables d'une app comme le guide des apps le demande) dans un VRAI Grist (l'image officielle, 1.7.19 : `bash vrai-serveur.sh`), par `/apply` : la même
// réponse que l'`applyUserActions` d'un widget. Ce que le module suppose de Grist (la forme de `retValues`, « Nom2 » quand le nom est pris, la page d'une table neuve en bas du volet, le retrait d'une page) se mesure
// ici, jamais contre un répondeur écrit par nous. Le noyau du kit est lu où `KIT_DIR` le dit (le dossier du kit ; à défaut `prototype/kit`).
//   bash vrai-serveur.sh    puis    KIT_DIR=/chemin/du/kit node run-kit-tables.mjs
//   1. une table et ses colonnes : l'accord d'abord, un seul lot, l'identifiant réel, sa page rangée sous celle du widget (retrait de plus, après ses filles) ;
//   2. rien ne manque : rien n'est demandé ni envoyé ; une colonne qui manque s'ajoute, sans rien ranger ; la casse ne fait pas une seconde table ;
//   3. refusé, ou sans `ask` : rien dans le document ; dans GFS (`hosted`) : aucune lecture de `_grist_Pages` ni de `_grist_Views_section` ;
//   4. deux pages créent la même table au même instant (une barrière tient les deux lectures) : une seule table, le double retiré, une page de plus ; même chose pour une colonne.
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { chromium, say, check, LAB } from './lab-common.mjs';
import { requireServer, newContext, createDocument, docIdOf } from './lab-serveur.mjs';
import { call, apply } from './lab-rest.mjs';

const { Tables } = await import(pathToFileURL(join(process.env.KIT_DIR || join(LAB, '..', 'kit'), 'js', 'tables.js')).href);
const pluginApi = await requireServer();
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const context = await newContext(browser, pluginApi);
const page = await context.newPage();
const run = { page, docId: docIdOf(await createDocument(page)) };

// L'API d'un widget, sur le vrai serveur : `fetchTable` rend des colonnes (comme `grist.docApi.fetchTable`), `applyUserActions` rend `{ retValues }`. Chaque appel est noté.
function docApi(log, { hold = null } = {}) {
  return {
    async fetchTable(name) {
      log.push(['fetch', name]);
      if (hold && name === '_grist_Tables') await hold();
      const answer = await call(page, 'GET', `/api/docs/${run.docId}/tables/${name}/records`);
      const records = answer.json.records.map(row => ({ id: row.id, ...row.fields }));
      const out = { id: records.map(row => row.id) };
      for (const key of new Set(records.flatMap(row => Object.keys(row)))) if (key !== 'id') out[key] = records.map(row => row[key]);
      return out;
    },
    async applyUserActions(actions) {
      log.push(['apply', actions]);
      const answer = await apply(run, actions);
      if (answer.status !== 200) throw new Error(answer.text);
      return answer.json;
    },
  };
}
const sql = async query => ((await call(page, 'GET', `/api/docs/${run.docId}/sql?q=${encodeURIComponent(query)}`)).json || { records: [] }).records.map(row => row.fields);
const tableNames = async () => (await sql('select tableId from _grist_Tables')).map(row => row.tableId).filter(name => !name.startsWith('_grist_')).sort();
const columnNames = async table => (await sql(`select colId from _grist_Tables_column where parentId = (select id from _grist_Tables where tableId = '${table}')`)).map(row => row.colId).sort();
const pages = async () => sql('select p.id, p.viewRef, p.indentation, p.pagePos, v.name from _grist_Pages p join _grist_Views v on v.id = p.viewRef order by p.pagePos');
const widgetSection = async () => (await sql(`select s.id from _grist_Views_section s join _grist_Tables t on t.id = s.tableRef where t.tableId = 'Clients' limit 1`))[0].id;

const WANTED = [
  { id: 'Essai_Notes', role: 'les notes', columns: [{ id: 'Titre', type: 'Text' }, { id: 'Cle', type: 'Text' }, { id: 'Date', type: 'Numeric' }] },
  { id: 'Essai_Votes', role: 'les votes', columns: [{ id: 'CleNote', type: 'Text' }] },
  { id: 'Essai_Facultative', role: 'une table qui attend', optional: true, columns: [{ id: 'Texte', type: 'Text' }] },
];
const sent = log => log.filter(call => call[0] === 'apply').map(call => call[1]);

say('--- 1. une table et ses colonnes ---');
const before = await pages();
const log1 = [];
let seen = null;
const out1 = await Tables.create({
  api: docApi(log1), wanted: WANTED, ownSection: widgetSection,
  ask: async list => { seen = list; return true; },
});
say('   create rend :', out1);
check('l\'accord est demandé avec le nom et le rôle des deux tables (pas de la facultative)', JSON.stringify(seen) === JSON.stringify([{ name: 'Essai_Notes', role: 'les notes' }, { name: 'Essai_Votes', role: 'les votes' }]), seen);
check('un seul lot pour les deux tables, un seul rangement après', sent(log1).length === 2 && sent(log1)[0].length === 2 && sent(log1)[1][0][0] === 'BulkUpdateRecord', sent(log1).map(actions => actions.map(action => action[0])));
check('les identifiants réels sont ceux qu\'on a demandés', out1.ids.Essai_Notes === 'Essai_Notes' && out1.ids.Essai_Votes === 'Essai_Votes' && out1.created.join() === 'Essai_Notes,Essai_Votes', out1);
check('la table facultative n\'est pas née ; les colonnes de la première y sont', !(await tableNames()).includes('Essai_Facultative') && (await columnNames('Essai_Notes')).join().includes('Cle') && (await columnNames('Essai_Notes')).join().includes('Titre'), await tableNames());
const after = await pages();
const clients = after.find(row => row.name === 'Clients');
const mine = after.filter(row => /^Essai_(Notes|Votes)$/.test(row.name));
say('   pages :', after.map(row => `${row.name} (retrait ${row.indentation}, ${row.pagePos})`));
check('deux pages de plus', after.length === before.length + 2, [before.length, after.length]);
check('elles sont sous la page du widget (« Clients ») : un retrait de plus', mine.length === 2 && mine.every(row => row.indentation === clients.indentation + 1), mine);
check('à la suite de la page du widget, dans l\'ordre des tables', mine.every(row => row.pagePos > clients.pagePos) && mine[0].pagePos < mine[1].pagePos, mine);
check('`nested` le dit', out1.nested === true, out1);

say('--- 2. rien ne manque ; une colonne qui manque ; la casse ---');
const log2 = [];
let asked = false;
const out2 = await Tables.create({ api: docApi(log2), wanted: WANTED, ask: async () => { asked = true; return true; } });
check('rien n\'est demandé ni envoyé', !asked && sent(log2).length === 0 && out2.created.length === 0, out2);
const log2b = [];
const out2b = await Tables.create({ api: docApi(log2b), wanted: [{ ...WANTED[0], id: 'essai_notes', columns: [...WANTED[0].columns, { id: 'Plus', type: 'Text' }] }], ask: async () => { asked = true; return true; } });
check('la colonne qui manque est ajoutée, sans accord à demander et sans rien ranger', !asked && JSON.stringify(sent(log2b)) === JSON.stringify([[['AddColumn', 'Essai_Notes', 'Plus', { type: 'Text' }]]]) && out2b.added.Essai_Notes.join() === 'Plus' && out2b.nested === false, [sent(log2b), out2b]);
check('« essai_notes » (autre casse) n\'a pas fait une seconde table, et la colonne est dans la table qui existait', (await tableNames()).filter(name => /^essai_notes/i.test(name)).length === 1 && (await columnNames('Essai_Notes')).includes('Plus'), await tableNames());

say('--- 3. refusé, sans `ask`, dans GFS ---');
const names3 = await tableNames();
const log3 = [];
const refused = await Tables.create({ api: docApi(log3), wanted: [WANTED[2]], only: ['Essai_Facultative'], ask: async () => false });
const unasked = await Tables.create({ api: docApi(log3), wanted: [WANTED[2]], only: ['Essai_Facultative'] });
check('refusé ou sans `ask` : `refused`, rien d\'envoyé, aucune table de plus', refused.refused && unasked.refused && sent(log3).length === 0 && (await tableNames()).join() === names3.join(), [refused, unasked]);
const log3b = [];
const hosted = await Tables.create({ api: docApi(log3b), wanted: [WANTED[2]], only: ['essai_facultative'], hosted: true, ask: async () => true, ownSection: widgetSection });
const reads = log3b.filter(call => call[0] === 'fetch').map(call => call[1]);
check('dans GFS : la table naît, aucune lecture de `_grist_Pages` ni de `_grist_Views_section`, rien rangé', hosted.created.join() === 'Essai_Facultative' && !reads.some(name => /Pages|Views_section/.test(name)) && hosted.nested === false, [hosted, reads]);
const hostedPage = (await pages()).find(row => row.name === 'Essai_Facultative');
check('sa page reste là où Grist la met (en bas, sans retrait) : c\'est GFS qui la range', hostedPage && hostedPage.indentation === 0, hostedPage);

say('--- 4. deux pages créent la même table, la même colonne, au même instant ---');
// Une barrière : chaque appel lit `_grist_Tables` puis attend que l'autre l'ait lue, avant d'envoyer son lot.
function barrier(count) {
  let waiting = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  return () => { waiting += 1; if (waiting >= count) release(); return gate; };
}
const RACE = [{ id: 'Essai_Course', role: 'la course', columns: [{ id: 'Valeur', type: 'Text' }] }];
const beforeRace = await pages();
const hold = barrier(2);
const logs = [[], []];
const both = await Promise.all(logs.map(log => Tables.create({ api: docApi(log, { hold }), wanted: RACE, ask: async () => true, ownSection: widgetSection })));
say('   les deux appels rendent :', both);
const raceTables = (await tableNames()).filter(name => /^Essai_Course/.test(name));
check('une seule table `Essai_Course` : le double que Grist a nommé « …2 » est retiré', raceTables.join() === 'Essai_Course', raceTables);
check('les deux appels désignent la même table', both.every(out => out.ids.Essai_Course === 'Essai_Course'), both);
check('une seule a fait naître la table', both.map(out => out.created.length).sort().join() === '0,1', both);
check('une page de plus (pas deux), rangée sous celle du widget', (await pages()).length === beforeRace.length + 1 && (await pages()).find(row => row.name === 'Essai_Course').indentation === 1, await pages());
const strayCalls = logs.flatMap(sent).filter(actions => actions.some(action => action[0] === 'RemoveTable'));
check('le retrait porte sur le nom que Grist a rendu pour le double', strayCalls.length === 1 && strayCalls[0][0][1] === 'Essai_Course2', strayCalls);

const COLUMN = [{ id: 'Essai_Course', columns: [{ id: 'Valeur', type: 'Text' }, { id: 'Autre', type: 'Text' }] }];
const holdColumns = barrier(2);
const colLogs = [[], []];
const bothColumns = await Promise.all(colLogs.map(log => Tables.create({ api: docApi(log, { hold: holdColumns }), wanted: COLUMN, ask: async () => true })));
const columnsAfter = await columnNames('Essai_Course');
say('   colonnes de `Essai_Course` :', columnsAfter, bothColumns.map(out => out.added));
const strayColumns = colLogs.flatMap(sent).flat().filter(action => action[0] === 'RemoveColumn');
check('une seule colonne `Autre` : celle que Grist a nommée « Autre2 » est retirée', columnsAfter.filter(name => /^Autre/.test(name)).join() === 'Autre' && strayColumns.length === 1 && strayColumns[0][2] === 'Autre2', [columnsAfter, strayColumns]);

await browser.close();
