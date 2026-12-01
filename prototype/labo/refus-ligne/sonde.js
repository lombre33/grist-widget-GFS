// Sonde du refus d'une écriture par une règle de ligne (demande de Publipostage+ du 01/12, « Champs à remplir » : un `UpdateRecord` sur la ligne affichée), dans un VRAI Grist
// (labo/run-refus-ligne.mjs). La valeur écrite change à chaque appel : Grist ne refuse pas (`isModification: false`) un `UpdateRecord` qui ne change rien. Pour chaque ligne que la personne lit, un `UpdateRecord` par `grist.docApi`, comme l'extension ; le rapport dit ce que l'API des widgets rend, mot pour mot.
(function () {
  'use strict';
  const out = {};
  const note = (label, value) => { out[label] = value; document.getElementById('rapport').textContent = JSON.stringify(out, null, 1); };
  const describe = error => ({ message: String((error && error.message) || error), code: error && error.code, details: error && error.details });
  async function run() {
    let rows;
    try { rows = await grist.docApi.fetchTable('Fiches'); } catch (error) { note('lecture', describe(error)); note('fin', true); return; }
    const ids = rows.id || [];
    note('lues', ids.map((id, at) => ({ id, auteur: rows.Auteur[at], valeur: rows.Valeur[at] })));
    for (let at = 0; at < ids.length; at += 1) {
      const label = `UpdateRecord ligne ${ids[at]} (auteur ${rows.Auteur[at]})`;
      try { note(label, { resultat: await grist.docApi.applyUserActions([['UpdateRecord', 'Fiches', ids[at], { Valeur: `rempli ${Math.round(performance.now())}` }]]) }); } catch (error) { note(label, describe(error)); }
    }
    try { const after = await grist.docApi.fetchTable('Fiches'); note('après', (after.id || []).map((id, at) => ({ id, valeur: after.Valeur[at] }))); } catch (error) { note('après', describe(error)); }
    note('fin', true);
  }
  grist.ready({ requiredAccess: 'full' });
  window.addEventListener('load', () => setTimeout(run, 2500));
}());
