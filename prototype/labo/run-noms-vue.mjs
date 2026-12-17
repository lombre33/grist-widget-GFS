// `CreateViewSection` avec la table 0 : Grist crée alors une table, et le courtier en contrôle le nom réel (contrats 3.3, point 4 ; audit du 15/12, défaut 3 ; faits vérifiés 321),
// dans un VRAI Grist (grist-static, 700 × 400) avec la VRAIE Form+ (seule app qui déclare la capacité `structure`).
//   REPO_DIR="$(realpath ../..)" node lab-server.mjs &   puis   REPO_DIR="$(realpath ../..)" node run-noms-vue.mjs        (LAB_LANG=fr|en)
//   git submodule update --init prototype/apps/form   puis, dans l'app, `kit`
// Le jugement du nom AVANT l'appel est volontairement affaibli (comme `COURTIER_JUGE=large` de run-courtier.mjs : il ne retire plus les « _ » de tête ni les signes), pour que le
// nom que Grist écrit en `Gfs_vue` passe le jugement et que seul le contrôle d'APRÈS l'arrête.
//   1. Ce que Grist rend, et ce que retire `RemoveTable` d'une table créée par `CreateViewSection` (aucune page, aucune vue, aucune section orpheline).
//   2. Form+ demande « gfs vue » : refusé après coup, table retirée, rien d'orphelin ; un nom permis passe.
//   3. Une table créée par l'hôte pendant le lot n'est pas touchée.
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';

const WEAKEN = { fichier: 'broker/filter.js', de: "\n  .replace(/[^A-Za-z0-9_]/g, '_').replace(/^_+/, '').toLowerCase();", vers: '.toLowerCase();' };
const lab = await startLab({ lang: process.env.LAB_LANG || 'fr', colorScheme: process.env.LAB_SCHEME || 'light', patches: [WEAKEN] });
const { page } = lab;
await lab.fitPanel(undefined, 700, 400);
await lab.frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
const app = await lab.openApp('form', /(apps\/form|FormPlus)\//);
await page.waitForTimeout(4000);

const send = actions => app.evaluate(async list => {
  try { return { ok: true, value: await grist.docApi.applyUserActions(list) }; } catch (error) { return { ok: false, error: String((error && error.message) || error).slice(0, 260), code: error && error.code }; }
}, actions);
const host = async run => ((await lab.gfsFrame(/access=full/)) || lab.frame).evaluate(run.fn, run.arg);
const hostApply = actions => host({ fn: list => grist.docApi.applyUserActions(list), arg: actions });
const tables = () => host({ fn: async () => (await grist.docApi.listTables()).filter(id => !/^_?grist/i.test(id)).sort() });
// Ce que la structure du document garde : le nombre de lignes de chaque table interne qui décrit les pages, les vues, les sections, et les références qui ne mènent nulle part.
const structure = () => host({ fn: async () => {
  const read = async name => grist.docApi.fetchTable(name);
  const [tablesMeta, views, pages, sections, fields, columns] = await Promise.all(['_grist_Tables', '_grist_Views', '_grist_Pages', '_grist_Views_section', '_grist_Views_section_field', '_grist_Tables_column'].map(read));
  const tableIds = new Set(tablesMeta.id), viewIds = new Set(views.id), sectionIds = new Set(sections.id);
  return {
    counts: { tables: tablesMeta.id.length, views: views.id.length, pages: pages.id.length, sections: sections.id.length, fields: fields.id.length, columns: columns.id.length },
    orphans: {
      pages: pages.id.filter((id, i) => !viewIds.has(pages.viewRef[i])),
      sections: sections.id.filter((id, i) => (sections.tableRef[i] && !tableIds.has(sections.tableRef[i])) || (sections.parentId[i] && !viewIds.has(sections.parentId[i]))),
      fields: fields.id.filter((id, i) => !sectionIds.has(fields.parentId[i])),
    },
  };
} });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const base = await structure();
say('   structure au départ :', JSON.stringify(base.counts));

// ----- 1. Sans courtier : ce que Grist rend, et ce que `RemoveTable` retire.
// Le second cas ajoute la section de la table neuve à une vue qui existe déjà : celle d'une table « Cible » créée pour l'occasion (la page de GFS, elle, ferait recharger son cadre).
for (const [label, withTarget] of [['table 0, vue 0 (une page neuve)', false], ['table 0 dans une vue qui existe déjà', true]]) {
  const target = withTarget ? (await hostApply([['CreateViewSection', 0, 0, 'record', null, 'Cible_vue']])).retValues[0] : null;
  const made = await hostApply([['CreateViewSection', 0, withTarget ? target.viewRef : 0, 'record', null, 'Essai_vue']]);
  const { tableRef } = made.retValues[0];
  const name = await host({ fn: async ref => { const data = await grist.docApi.fetchTable('_grist_Tables'); return data.tableId[data.id.indexOf(ref)]; }, arg: tableRef });
  say('   ', label, '→ rend', JSON.stringify(made.retValues[0]), '; table réelle', JSON.stringify(name));
  await hostApply([['RemoveTable', name], ...(withTarget ? [['RemoveTable', 'Cible_vue']] : [])]);
  const after = await structure();
  check(`RemoveTable défait la table créée par CreateViewSection (${label}) : mêmes comptes, aucune référence orpheline`, same(after.counts, base.counts) && Object.values(after.orphans).every(list => !list.length), { counts: after.counts, orphans: after.orphans });
}

// ----- 2. Par le courtier, avec le jugement affaibli : « gfs vue » passe le jugement, Grist écrit `Gfs_vue`.
const refused = await send([['CreateViewSection', 0, 0, 'record', null, 'gfs vue']]);
say('   Form+ demande « gfs vue » →', JSON.stringify(refused.ok ? refused.value : refused.error));
const left = await structure();
check('le courtier refuse la table que Grist a nommée Gfs_vue, et dit que la table est retirée', refused.ok === false && refused.code === 'GFS_REFUSE' && /Gfs_vue/.test(refused.error), refused);
check('aucune table de plus, aucune page, vue ni section orpheline : la structure est celle du départ', same((await tables()).filter(id => /vue/i.test(id)), []) && same(left.counts, base.counts) && Object.values(left.orphans).every(list => !list.length), { counts: left.counts, orphans: left.orphans });
const allowed = await send([['CreateViewSection', 0, 0, 'record', null, 'FormPlus_Vue']]);
check('un nom permis passe, et la table existe', allowed.ok && (await tables()).includes('FormPlus_Vue'), allowed.ok ? 'ok' : allowed.error);
await hostApply([['RemoveTable', 'FormPlus_Vue']]);

// ----- 3. L'hôte crée GFS_Course pendant le lot de l'app : elle n'est pas touchée.
const kept = [];
for (const delay of [0, 15, 30, 60]) {
  const [lot] = await Promise.all([send([['CreateViewSection', 0, 0, 'record', null, 'FormPlus_Vue']]), host({ fn: async wait => { await new Promise(done => setTimeout(done, wait)); await grist.docApi.applyUserActions([['AddTable', 'GFS_Course', [{ id: 'Nom', type: 'Text' }]]]); }, arg: delay })]);
  const have = await tables();
  if (!lot.ok || !have.includes('GFS_Course') || !have.includes('FormPlus_Vue')) kept.push({ delay, lot: lot.ok ? 'ok' : lot.error, have: have.filter(id => /Course|Vue/.test(id)) });
  await hostApply([['RemoveTable', 'GFS_Course'], ['RemoveTable', 'FormPlus_Vue']].filter(([, id]) => have.includes(id)));
}
check('une table créée par l\'hôte pendant le lot (4 décalages) reste, et le lot de l\'app passe avec sa table', kept.length === 0, kept);
await lab.browser.close();
