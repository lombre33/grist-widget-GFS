// Le contrôle des noms après un lot de l'app, quand quelqu'un d'autre crée une table au même instant (contrats 3.3, point 4 ; audit du 15/12, défaut 3), dans un VRAI Grist (grist-static,
// 700 × 400) avec la VRAIE Publipostage+ : l'hôte (GFS lui-même, un collègue, une autre app) crée `GFS_Course` pendant l'aller-retour du lot de l'app.
//   REPO_DIR="$(realpath ../..)" node lab-server.mjs &   puis   REPO_DIR="$(realpath ../..)" node run-noms-concurrence.mjs        (LAB_LANG=fr|en)
//   1. Ce que Grist rend : `AddTable` donne `{ id, table_id, columns, views }` ; `RenameTable` rend quoi, et que devient le nom quand il est pris.
//   2. La course : le lot de l'app (une table large, que Grist met du temps à poser) part ; `GFS_Course` est créée par l'hôte à quelques délais d'écart. Avant la correction, le contrôle
//      du courtier compare tout le document avant et après le lot : il prend `GFS_Course` pour une table de l'app, la retire, et l'app reçoit une erreur.
//   3. Ce qui reste contrôlé : le courtier refuse toujours une table de GFS ou d'une autre app créée par l'app elle-même.
//   4. Un renommage de l'app (capacité `renommage`) pendant la même course : la table renommée garde son numéro, la table de l'hôte n'est pas touchée.
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';

const lang = process.env.LAB_LANG || 'fr';
const lab = await startLab({ lang, colorScheme: process.env.LAB_SCHEME || 'light' });
const { page } = lab;
await lab.fitPanel(undefined, 700, 400);
await lab.frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
const app = await lab.openApp('publipostage');
await page.waitForTimeout(4000);
const consent = app.getByRole('button', { name: /Create the tables|Créer les tables/ });
if (await consent.count()) { await consent.first().click(); await page.waitForTimeout(6000); }

// Ce que l'app envoie depuis son cadre isolé : la réponse du courtier telle quelle (valeur ou erreur).
const send = actions => app.evaluate(async list => {
  try { return { ok: true, value: await grist.docApi.applyUserActions(list) }; } catch (error) { return { ok: false, error: String((error && error.message) || error).slice(0, 260), code: error && error.code }; }
}, actions);
// Ce que l'hôte voit, par sa propre connexion (GFS a l'accès complet : toutes les tables, celles de GFS comprises). Le cadre de GFS est retrouvé à chaque fois : Grist le reconstruit quand la structure change.
const host = async run => {
  const frame = (await lab.gfsFrame(/access=full/)) || lab.frame;
  return frame.evaluate(run.fn, run.arg);
};
const tables = () => host({ fn: async () => (await grist.docApi.listTables()).filter(id => !/^_?grist/i.test(id)).sort() });
const rows = table => host({ fn: async id => { const data = await grist.docApi.fetchTable('_grist_Tables'); return data.id.map((rowId, i) => ({ id: rowId, tableId: data.tableId[i] })).filter(row => row.tableId === id); }, arg: table });
const hostAdd = (name, delay = 0) => host({ fn: async ([id, wait]) => { await new Promise(done => setTimeout(done, wait)); await grist.docApi.applyUserActions([['AddTable', id, [{ id: 'Nom', type: 'Text' }]]]); return true; }, arg: [name, delay] });
const hostRemove = async names => { const have = await tables(); const gone = names.filter(name => have.includes(name)); if (gone.length) await host({ fn: list => grist.docApi.applyUserActions(list.map(id => ['RemoveTable', id])), arg: gone }); };
const wide = (count, prefix = 'C') => Array.from({ length: count }, (_, i) => ({ id: `${prefix}${i}`, type: 'Text' }));

// ----- 1. Ce que Grist rend.
await hostRemove(['Publipostage_Essai', 'Publipostage_Renomme', 'Publipostage_Prise', 'Publipostage_Prise2']);
const made = await send([['AddTable', 'Publipostage_Essai', [{ id: 'Nom', type: 'Text' }]], ['AddTable', 'Publipostage_Prise', [{ id: 'Nom', type: 'Text' }]]]);
say('   AddTable ×2 rend :', JSON.stringify((made.value && made.value.retValues || []).map(value => value && { id: value.id, table_id: value.table_id })));
check('AddTable rend l\'identifiant réel de chaque table créée (`table_id`), dans l\'ordre des actions', made.ok && made.value.retValues.length === 2
  && made.value.retValues[0].table_id === 'Publipostage_Essai' && made.value.retValues[1].table_id === 'Publipostage_Prise', made);
const [essai] = await rows('Publipostage_Essai');
check('`id` de ce retour est le numéro de la ligne de la table dans `_grist_Tables`', essai && essai.id === made.value.retValues[0].id, { essai, rendu: made.value.retValues[0] });
const renamed = await send([['RenameTable', 'Publipostage_Essai', 'Publipostage_Renomme']]);
say('   RenameTable rend :', JSON.stringify(renamed.value));
const [after] = await rows('Publipostage_Renomme');
check('RenameTable garde le numéro de la ligne de la table (le nouveau nom est lu par ce numéro)', renamed.ok && after && after.id === essai.id, { after, essai });
const taken = await send([['RenameTable', 'Publipostage_Renomme', 'Publipostage_Prise']]);
say('   RenameTable vers un nom pris rend :', JSON.stringify(taken.value || taken.error), '→ tables', JSON.stringify((await tables()).filter(id => /^Publipostage_(Prise|Renomme)/.test(id))));
const odd = await send([['AddTable', 'Publipostage_été & Co', [{ id: 'Nom', type: 'Text' }]]]);
say('   AddTable « Publipostage_été & Co » rend table_id :', JSON.stringify(odd.value && odd.value.retValues[0].table_id));
await hostRemove(['Publipostage_Essai', 'Publipostage_Renomme', 'Publipostage_Prise', 'Publipostage_Prise2', ...(odd.value ? [odd.value.retValues[0].table_id] : [])]);

// ----- 2. La course : `GFS_Course` arrive de l'hôte pendant le lot de l'app.
const WIDTH = Number(process.env.LAB_WIDTH || 150);
const delays = (process.env.LAB_DELAYS || '0,15,30,60,100').split(',').map(Number);
const lost = [];
let hits = 0;
for (const delay of delays) {
  await hostRemove(['Publipostage_Course', 'GFS_Course']);
  const started = Date.now();
  const [sent] = await Promise.all([send([['AddTable', 'Publipostage_Course', wide(WIDTH)]]), hostAdd('GFS_Course', delay)]);
  const have = await tables();
  const survives = have.includes('GFS_Course');
  say('   décalage', delay, 'ms : lot de l\'app', sent.ok ? 'OK' : `ERREUR ${sent.code} « ${sent.error} »`, `(${Date.now() - started} ms)`, '; GFS_Course', survives ? 'est là' : 'a été RETIRÉE', '; table de l\'app', have.includes('Publipostage_Course') ? 'est là' : 'absente');
  if (!survives || !sent.ok) { hits += 1; lost.push({ delay, sent: sent.ok ? 'ok' : sent.error, survives }); }
}
check('la table créée par l\'hôte pendant le lot de l\'app n\'est jamais retirée, et l\'app ne reçoit aucune erreur (' + delays.length + ' décalages)', hits === 0, lost);
await hostRemove(['Publipostage_Course', 'GFS_Course']);

// ----- 3. Ce qui reste refusé : une table de GFS ou d'une autre app créée PAR l'app.
for (const [label, name] of [['une table de GFS', 'GFS_Ruse'], ['la table d\'une autre app', 'Automation_Ruse'], ['une table de GFS aux lettres autrement écrites', 'gfs_Ruse']]) {
  const result = await send([['AddTable', name, [{ id: 'Nom', type: 'Text' }]]]);
  check(`le courtier refuse que l'app crée ${label}`, result.ok === false && result.code === 'GFS_REFUSE' && !(await tables()).some(id => /^(gfs|automation)_ruse/i.test(id)), result);
}

// ----- 4. Un renommage de l'app pendant la même course.
await hostRemove(['Publipostage_Avant', 'Publipostage_Apres', 'GFS_Course']);
check('témoin : l\'app crée la table qu\'elle renommera', (await send([['AddTable', 'Publipostage_Avant', [{ id: 'Nom', type: 'Text' }]]])).ok);
const [before] = await rows('Publipostage_Avant');
const batch = [['RenameTable', 'Publipostage_Avant', 'Publipostage_Apres'], ...wide(WIDTH).slice(0, 40).map(column => ['AddColumn', 'Publipostage_Apres', column.id, { type: 'Text' }])];
const [sentRename] = await Promise.all([send(batch), hostAdd('GFS_Course', 15)]);
const have = await tables();
const [renamedRow] = await rows('Publipostage_Apres');
say('   renommage + course :', JSON.stringify(sentRename.ok ? 'ok' : sentRename.error), '; tables', JSON.stringify(have.filter(id => /^(GFS_Course|Publipostage_(Avant|Apres))$/.test(id))));
check('le renommage de l\'app passe, la table garde son numéro, la table de l\'hôte reste', sentRename.ok && renamedRow && before && renamedRow.id === before.id && have.includes('GFS_Course') && !have.includes('Publipostage_Avant'),
  { sentRename: sentRename.ok ? 'ok' : sentRename.error, before, renamedRow, have: have.filter(id => /GFS_Course|Avant|Apres/.test(id)) });
await hostRemove(['Publipostage_Avant', 'Publipostage_Apres', 'GFS_Course']);

// ----- 5. Ce que rend `CreateViewSection` quand il crée une table (`table_ref` 0 : le courtier en juge le nom demandé, `structureRefusal`, mais ne contrôle pas le nom réel après coup :
//        ce n'est pas un verbe de table). Mesuré par l'hôte, sans courtier : le retour et le nom que la table reçoit.
for (const name of ['Publipostage_Vue', 'Publipostage_été & Co', 'gfs vue', '_GFS_Vue']) {
  const made = await host({ fn: async asked => {
    try { return { ok: true, value: await grist.docApi.applyUserActions([['CreateViewSection', 0, 0, 'record', null, asked]]) }; } catch (error) { return { ok: false, error: String((error && error.message) || error).slice(0, 160) }; }
  }, arg: name });
  const created = made.ok ? made.value.retValues[0] : null;
  const real = created ? await host({ fn: async ref => { const data = await grist.docApi.fetchTable('_grist_Tables'); return data.tableId[data.id.indexOf(ref)]; }, arg: created.tableRef }) : null;
  say('   CreateViewSection(0, …, ' + JSON.stringify(name) + ') rend :', JSON.stringify(created || made.error), '→ table réelle :', JSON.stringify(real));
  if (real) await hostRemove([real]);
}
await lab.browser.close();
