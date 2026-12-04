// Les textes du fond de carte du plan des bâtiments (choix du porteur du 01/12 : « une case dans le réglage de l'annuaire »), en français (vouvoiement) et en
// anglais dans le même lot. Ils rejoignent ceux du module par js/i18n/i18n-annuaire.js. L'écran : js/annuaire/annuaire-geo-map.js (le volet),
// annuaire-plan-nav.js (le bouton « Carte ») et annuaire-setup-plan.js (la case du réglage, avec ce qui sort du navigateur).

export const ANNUAIRE_GEO_STRINGS = Object.freeze({
  fr: {
    'an.geo.block': 'Fond de carte',
    'an.geo.blockSub': 'Une carte OpenStreetMap sous les sites et les bâtiments qui ont des coordonnées.',
    'an.geo.on': 'Fond de carte OpenStreetMap',
    'an.geo.onSub': 'Le bouton « Carte » de la vue « Plan » devient disponible. Décochée, aucune carte n’est proposée.',
    'an.geo.consent': 'Rien ne se charge avant qu’une personne appuie sur « Carte ». Son navigateur télécharge alors la bibliothèque de carte depuis cdn.jsdelivr.net '
      + '(avec la copie figée de {nom.gfs} en secours) et les tuiles depuis tile.openstreetmap.org : ces services voient son adresse IP et la zone regardée. Les noms, les personnes '
      + 'et les adresses de l’annuaire ne leur sont pas envoyés.',
    'an.geo.button': 'Carte',
    'an.geo.hint': 'Montrer les sites et les bâtiments sur une carte OpenStreetMap (appuyez de nouveau pour revenir au plan).',
    'an.geo.off': 'Le fond de carte n’est pas activé : cochez « Fond de carte OpenStreetMap » dans le réglage de l’annuaire (onglet « Lieux »).',
    'an.geo.deep': 'La carte montre les sites et les bâtiments : remontez d’un cran pour la voir (un étage ou un local se voit sur son plan).',
    'an.geo.none': 'Aucun lieu d’ici n’a de coordonnées : remplissez « Lat » et « Lng » dans la table des lieux pour le voir sur la carte.',
    'an.geo.label': 'Carte OpenStreetMap des lieux',
    'an.geo.frame': 'Carte des lieux',
    'an.geo.attribution': '© Contributeurs d’OpenStreetMap',
    'an.geo.tilesFail': 'Tuiles indisponibles (réseau ou pare-feu ?)',
    'an.geo.loading': 'Chargement de la carte…',
    'an.geo.failed': 'La carte ne s’est pas chargée. Appuyez de nouveau sur « Carte » pour revenir au plan.',
  },
  en: {
    'an.geo.block': 'Map background',
    'an.geo.blockSub': 'An OpenStreetMap map under the sites and buildings that have coordinates.',
    'an.geo.on': 'OpenStreetMap map background',
    'an.geo.onSub': 'Turns on the “Map” button of the “Plan” view. Unchecked, no map is offered.',
    'an.geo.consent': 'Nothing loads until someone presses “Map”. Their browser then downloads the map library from cdn.jsdelivr.net (with a frozen copy kept by {nom.gfs} as a fallback) '
      + 'and the tiles from tile.openstreetmap.org: those services see their IP address and the area being viewed. The directory’s names, people and addresses are not sent '
      + 'to them.',
    'an.geo.button': 'Map',
    'an.geo.hint': 'Show the sites and buildings on an OpenStreetMap map (press again to go back to the plan).',
    'an.geo.off': 'The map background is not turned on: check “OpenStreetMap map background” in the directory settings (“Places” tab).',
    'an.geo.deep': 'The map shows sites and buildings: go up one level to see it (a floor or a room is seen on its plan).',
    'an.geo.none': 'No place here has coordinates: fill in “Lat” and “Lng” in the places table to see it on the map.',
    'an.geo.label': 'OpenStreetMap map of the places',
    'an.geo.frame': 'Map of the places',
    'an.geo.attribution': '© OpenStreetMap contributors',
    'an.geo.tilesFail': 'Tiles unavailable (network or firewall?)',
    'an.geo.loading': 'Loading the map…',
    'an.geo.failed': 'The map did not load. Press “Map” again to go back to the plan.',
  },
});
