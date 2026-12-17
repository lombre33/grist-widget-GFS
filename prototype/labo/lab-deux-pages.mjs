// Deux pages de GFS ouvertes sur le MÊME document qui écrivent en même temps (fait 335 ; run-colonnes-deux-pages.mjs, run-table-deux-pages.mjs) : un portail devant
// `applyUserActions` tient les écritures de chaque page jusqu'à ce que les deux aient fini de lire, pour que la course soit la même à chaque passe, chargée ou non.

const sleep = ms => new Promise(done => setTimeout(done, ms));

// Pose le portail sur la page (une fois) : chaque `applyUserActions` compte qu'il attend, puis passe quand le portail s'ouvre.
export const install = frame => frame.evaluate(() => {
  if (window.__real) return;
  window.__real = grist.docApi.applyUserActions.bind(grist.docApi);
  window.__waiting = 0;
  window.__gate = null;
  grist.docApi.applyUserActions = async (...args) => {
    if (window.__gate) { window.__waiting += 1; await window.__gate; }
    return window.__real(...args);
  };
});
const close = frame => frame.evaluate(() => { window.__waiting = 0; window.__gate = new Promise(open => { window.__open = open; }); });
const release = frame => frame.evaluate(() => { window.__open(); window.__gate = null; });

// Les deux pages lancent `job` ; les deux écritures partent ensemble. Rend ce que chaque page rend.
export async function together(a, b, job, arg = null) {
  await Promise.all([close(a), close(b)]);
  const runs = [a.evaluate(job, arg), b.evaluate(job, arg)];
  for (let i = 0; i < 100; i += 1) {
    const [x, y] = await Promise.all([a.evaluate(() => window.__waiting), b.evaluate(() => window.__waiting)]);
    if (x >= 1 && y >= 1) break;
    await sleep(100);
  }
  await Promise.all([release(a), release(b)]);
  return Promise.all(runs);
}

export const columnsOf = (frame, table) => frame.evaluate(async name => Object.keys(await grist.docApi.fetchTable(name)).filter(key => !['id', 'manualSort'].includes(key)), table);
export const tablesOf = frame => frame.evaluate(async () => (await grist.docApi.listTables()).map(String));
export const make = (frame, table, columns) => frame.evaluate(({ table, columns }) => grist.docApi.applyUserActions([['AddTable', table, columns]]), { table, columns });

// Ce que Grist garde de la structure : les tables, et pour chacune ses vues (pages) et ses sections, lues dans ses tables internes.
export const structure = frame => frame.evaluate(async () => {
  const [tables, views, pages, sections] = await Promise.all(['_grist_Tables', '_grist_Views', '_grist_Pages', '_grist_Views_section'].map(name => grist.docApi.fetchTable(name)));
  const name = Object.fromEntries(tables.id.map((id, i) => [id, tables.tableId[i]]));
  const viewName = Object.fromEntries(views.id.map((id, i) => [id, views.name[i]]));
  return { tables: tables.tableId, views: views.name, pages: pages.id.length, indentation: pages.id.map((_, i) => [viewName[pages.viewRef[i]], pages.indentation[i]]), sections: sections.tableRef.map(ref => name[ref] || `?${ref}`) };
});
