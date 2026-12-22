// Un avis d'essai, de la forme du relevé (bibliotheques/releve.json), posé sur ECharts : aucun paquet que GFS sert n'a plus d'avis publié (Plotly, le dernier, en est sorti le
// 22/12), et les mesures de la fenêtre « Dépendances » (le filtre « Avis », le détail d'une ligne, le rapport) ont besoin d'une ligne qui en porte un. Sans import : la page d'essai
// du navigateur (test/pages/explorateur.js) et les essais Node le lisent.
export const AVIS_ESSAI = Object.freeze({ id: 'GHSA-xxxx-xxxx-xxxx', niveau: 'critical', titre: 'prototype pollution (avis d\'essai)',
  url: 'https://github.com/advisories/GHSA-xxxx-xxxx-xxxx', touche: '<6.1.1', corrigeEn: '6.1.1', cvss: 9.8 });

// Une copie du relevé où ECharts, à la version que GFS sert, porte l'avis d'essai.
export function releveAvecAvisEssai(releve) {
  const copy = JSON.parse(JSON.stringify(releve));
  copy.paquets.echarts.avis = [{ ...AVIS_ESSAI }];
  return copy;
}
