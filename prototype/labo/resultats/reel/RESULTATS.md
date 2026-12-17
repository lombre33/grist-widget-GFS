# Relevé du labo « vrai Grist » : 2026-12-17 19:44 UTC

Écrit par `labo/lanceur.mjs` (ne pas modifier à la main). Dernier commit du code mesuré : `fbd9f863`. Chromium, passe par défaut de chaque essai (français, clair, 700 × 400 quand il s'agit d'une interface).
Joués : 152 essais sur 291 (reel). passe : 116 ; échoue : 23 ; plante : 9 ; délai : 2 ; saute : 1 ; muet : 1.

Un essai « saute » quand le serveur qu'il demande ne répond pas ; « muet » : sortie 0 sans aucune ligne OK. Les verdicts sont ceux d'UNE passe : un échec isolé se rejoue (`node run-….mjs`) avant de conclure.

| Essai | Serveur | Verdict | OK | Échecs | Constats | Secondes | Premier échec | Rouge depuis |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| `run-affichage-immediat` | reel | passe | 29 | 0 | 0 | 126 |  |  |
| `run-agenda-ici` | reel | passe | 14 | 0 | 1 | 116 |  |  |
| `run-agendas-liees` | reel | passe | 46 | 0 | 0 | 5 |  |  |
| `run-agendas-origines` | reel | passe | 15 | 0 | 0 | 4 |  |  |
| `run-annuaire-ajout-ui` | reel | passe | 26 | 0 | 0 | 82 |  |  |
| `run-annuaire-champ-conversions` | reel | passe | 11 | 0 | 0 | 5 |  |  |
| `run-annuaire-champ-ui` | reel | passe | 32 | 0 | 0 | 102 |  |  |
| `run-annuaire-charge-tardive` | reel | passe | 13 | 0 | 0 | 75 |  |  |
| `run-annuaire-fiche-lisible` | reel | passe | 31 | 0 | 0 | 84 |  |  |
| `run-annuaire-groupes-valeurs` | reel | passe | 25 | 0 | 0 | 81 |  |  |
| `run-annuaire-images-ui` | reel | passe | 26 | 0 | 0 | 130 |  |  |
| `run-annuaire-liens` | reel | passe | 26 | 0 | 0 | 86 |  |  |
| `run-annuaire-lists` | reel | passe | 52 | 0 | 0 | 107 |  |  |
| `run-annuaire-logo-niveau` | reel | passe | 45 | 0 | 0 | 104 |  |  |
| `run-annuaire-modifier-fiche` | reel | passe | 31 | 0 | 0 | 93 |  |  |
| `run-annuaire-org-noms` | reel | passe | 12 | 0 | 0 | 77 |  |  |
| `run-annuaire-organigramme` | reel | passe | 29 | 0 | 0 | 84 |  |  |
| `run-annuaire-outils` | reel | passe | 39 | 0 | 0 | 134 |  |  |
| `run-annuaire-plan` | reel | échoue | 47 | 5 | 0 | 122 | la molette agrandit le plan sous le pointeur {"x":0,"y":0,"k":1} | déjà sur ec338c16 |
| `run-annuaire-sous` | reel | échoue | 10 | 1 | 0 | 85 | la copie porte les sept personnes du pôle (et non les dix-huit) 0 | déjà sur ec338c16 |
| `run-annuaire-telephone` | reel | passe | 40 | 0 | 0 | 99 |  |  |
| `run-annuaire-verrou` | reel | passe | 57 | 0 | 3 | 4 |  |  |
| `run-annuaire-verrou-ui` | reel | passe | 25 | 0 | 0 | 91 |  |  |
| `run-annuaire-vitrine` | reel | passe | 71 | 0 | 0 | 98 |  |  |
| `run-annuaire-vitrine-bandeau` | reel | passe | 46 | 0 | 0 | 125 |  |  |
| `run-annuaire-vitrine-filtres` | reel | passe | 35 | 0 | 0 | 89 |  |  |
| `run-apparence-espaces` | reel | passe | 28 | 0 | 0 | 110 |  |  |
| `run-atelier` | reel | passe | 83 | 0 | 0 | 144 |  |  |
| `run-atelier-compress` | reel | passe | 32 | 0 | 0 | 143 |  |  |
| `run-atelier-couleurs` | reel | passe | 45 | 0 | 0 | 148 |  |  |
| `run-atelier-decor` | reel | passe | 42 | 0 | 0 | 82 |  |  |
| `run-atelier-edit` | reel | passe | 73 | 0 | 0 | 86 |  |  |
| `run-atelier-fond` | reel | passe | 14 | 0 | 0 | 90 |  |  |
| `run-atelier-form` | reel | passe | 53 | 0 | 0 | 75 |  |  |
| `run-atelier-images` | reel | passe | 29 | 0 | 0 | 76 |  |  |
| `run-atelier-merge` | reel | passe | 29 | 0 | 0 | 82 |  |  |
| `run-atelier-picture` | reel | passe | 64 | 0 | 0 | 90 |  |  |
| `run-atelier-redact` | reel | passe | 45 | 0 | 0 | 76 |  |  |
| `run-atelier-reouvrir` | reel | passe | 19 | 0 | 0 | 92 |  |  |
| `run-atelier-retext` | reel | passe | 109 | 0 | 0 | 180 |  |  |
| `run-atelier-retext-deplacer` | reel | passe | 53 | 0 | 0 | 103 |  |  |
| `run-bi-jeton` | reel | échoue | 13 | 1 | 0 | 73 | aucune erreur ni avertissement de GFS dans la console (hors les deux refus que l'essai a provoqués), ni violat | déjà sur ec338c16 |
| `run-choisir-sans-impasse` | reel | passe | 25 | 0 | 0 | 80 |  |  |
| `run-cle-partage` | reel | échoue | 6 | 1 | 0 | 9 | la même clé n'ouvre pas un second formulaire non publié, d'une autre page {"status":200,"ok":true} | ? |
| `run-copie` | reel | échoue | 32 | 9 | 0 | 205 | un premier favori : GFS connaît la personne que Grist donne, les dossiers sont là et la racine a les trois mod | déjà sur ec338c16 |
| `run-corbeille` | reel | passe | 46 | 0 | 0 | 93 |  |  |
| `run-corbeille-apps` | reel | échoue | 36 | 4 | 0 | 203 | le favori est rangé pour la personne que Grist connaît [] | déjà sur ec338c16 |
| `run-depot-ancien-format` | reel | passe | 33 | 0 | 0 | 92 |  |  |
| `run-depot-coulisse` | reel | passe | 37 | 0 | 0 | 237 |  |  |
| `run-depot-coulisse-neuf` | reel | passe | 4 | 0 | 0 | 75 |  |  |
| `run-depot-fichier` | reel | passe | 47 | 0 | 0 | 85 |  |  |
| `run-dossier-colonne` | reel | passe | 11 | 0 | 0 | 162 |  |  |
| `run-dossiers` | reel | échoue | 20 | 4 | 0 | 163 | le dossier est là, avec les quatre de l'app (l'adresse de la personne est connue : ses modèles retrouvent leur | déjà sur ec338c16 |
| `run-dossiers-recus` | reel | échoue | 22 | 3 | 0 | 200 | la cloche nomme le DOSSIER d'une ligne (et le fichier seul d'une autre) ["Dossier « Contrats » : 2 fichiers à  | déjà sur ec338c16 |
| `run-droits-reel` | reel | muet (à `a7383441`) | 0 | 0 | 0 | 69 |  |  |
| `run-espace-supprime` | reel | passe | 53 | 0 | 1 | 5 |  |  |
| `run-fabriquer` | reel | passe | 40 | 0 | 0 | 123 |  |  |
| `run-favoris-dossiers` | reel | passe | 21 | 0 | 0 | 98 |  |  |
| `run-favoris-espaces` | reel | passe | 40 | 0 | 0 | 139 |  |  |
| `run-favoris-recus` | reel | passe | 34 | 0 | 0 | 120 |  |  |
| `run-favoris-volet` | reel | passe | 26 | 0 | 0 | 104 |  |  |
| `run-groupes-editeurs` | reel | passe | 37 | 0 | 0 | 61 |  |  |
| `run-groupes-organigramme` | reel | passe | 47 | 0 | 0 | 43 |  |  |
| `run-groupes-organigramme-ui` | reel | passe | 50 | 0 | 0 | 103 |  |  |
| `run-impasses-gfs` | reel | passe | 106 | 0 | 0 | 381 |  |  |
| `run-import-avancement` | reel | plante | 0 | 0 | 0 | 0 |     at emitErrorNT (node:net:1977:8) | déjà sur ec338c16 |
| `run-invites` | reel | passe | 1 | 0 | 0 | 69 |  |  |
| `run-joindre` | reel | plante | 1 | 0 | 0 | 71 | TypeError: Cannot read properties of undefined (reading 'Pdf') · run-joindre.mjs:50 | déjà sur ec338c16 |
| `run-joindre-publipostage` | reel | passe | 23 | 0 | 0 | 87 |  |  |
| `run-lecteur` | reel | échoue | 26 | 2 | 0 | 108 | la souris au milieu de la vignette trouve le lecteur, ailleurs elle trouve l'app  | déjà sur ec338c16 |
| `run-lecteur-mesures` | reel | passe | 8 | 0 | 0 | 79 |  |  |
| `run-lecture-unique` | reel | échoue | 11 | 1 | 0 | 150 | la liste est visible au moins 100 ms plus tôt (médianes, de la création du port à la première ligne) 28 ms | déjà sur ec338c16 |
| `run-liens-espaces` | reel | passe | 26 | 0 | 0 | 103 |  |  |
| `run-lire` | reel | passe | 45 | 0 | 0 | 81 |  |  |
| `run-lire-publipostage` | reel | passe | 33 | 0 | 0 | 84 |  |  |
| `run-liste-des-tables` | reel | passe | 2 | 0 | 0 | 82 |  |  |
| `run-marque-adresse` | reel | passe | 15 | 0 | 0 | 209 |  |  |
| `run-noms-cas` | reel | passe | 17 | 0 | 0 | 183 |  |  |
| `run-noms-droits` | reel | passe | 4 | 0 | 0 | 59 |  |  |
| `run-noms-gfs` | reel | plante | 0 | 0 | 0 | 0 | Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/tmp/gfs-avant/prototype/js/sharing/sharing-model.js' import | déjà sur ec338c16 |
| `run-noms-retour-reel` | reel | passe | 7 | 0 | 0 | 5 |  |  |
| `run-noms-sync` | reel | passe | 7 | 0 | 3 | 82 |  |  |
| `run-nouveau-ici` | reel | plante | 3 | 0 | 0 | 110 | locator.click: Timeout 30000ms exceeded. · attend locator('#btn-rename-template') · run-nouveau-ici.mjs:87 | déjà sur ec338c16 |
| `run-nouveau-reprise` | reel | plante | 4 | 0 | 0 | 117 | locator.click: Timeout 30000ms exceeded. · attend locator('#floater-files') · run-nouveau-reprise.mjs:161 | déjà sur ec338c16 |
| `run-nouvel-onglet` | reel | échoue | 15 | 9 | 0 | 864 | l'app y montre « Contrat de prestation »  | déjà sur ec338c16 |
| `run-pages-gfs` | reel | passe | 17 | 0 | 0 | 92 |  |  |
| `run-partager` | reel | passe | 9 | 0 | 0 | 5 |  |  |
| `run-partager-apps` | reel | échoue | 17 | 1 | 0 | 105 | la fenêtre tient dans la page et reste lisible [[{"text":"Prévenir par e-mail","ratio":3.64}]] | déjà sur ec338c16 |
| `run-partager-auteur` | reel | passe | 7 | 0 | 0 | 5 |  |  |
| `run-partager-autre` | reel | passe | 27 | 0 | 0 | 185 |  |  |
| `run-partager-dossier` | reel | échoue | 38 | 1 | 0 | 239 | la fenêtre tient dans le panneau, contraste de 4,5:1 [{"text":"Prévenir par e-mail","ratio":3.64}] | ? |
| `run-partager-espaces` | reel | échoue | 50 | 1 | 0 | 98 | elle tient à 700 × 400  | déjà sur ec338c16 |
| `run-partager-fenetre` | reel | échoue | 19 | 2 | 0 | 82 | la fenêtre tient dans la page et reste lisible (4,5:1) [[{"text":"Prévenir par e-mail","ratio":3.64}]] | déjà sur ec338c16 |
| `run-partager-groupes` | reel | échoue | 27 | 1 | 0 | 95 | le groupe Lecteurs est lu de la table : une personne, l'adresse nettoyée (espaces, majuscules)  | déjà sur ec338c16 |
| `run-partager-liens` | reel | échoue | 20 | 1 | 0 | 255 | la fenêtre tient dans le panneau, contraste de 4,5:1 [{"text":"Prévenir par e-mail","ratio":3.64}] | ? |
| `run-partager-moi` | reel | plante | 26 | 0 | 0 | 104 | TypeError: Cannot read properties of undefined (reading 'id') · run-partager-moi.mjs:115 | déjà sur ec338c16 |
| `run-partager-recevoir` | reel | passe | 22 | 0 | 0 | 171 |  |  |
| `run-partager-reprise` | reel | échoue | 4 | 2 | 0 | 81 | la version d'avant n'a ni espaces ni placement ["Table1","Clients","Publipostage_Modeles","Publipostage_Prefer | déjà sur ec338c16 |
| `run-partager-vitesse` | reel | passe | 5 | 0 | 0 | 98 |  |  |
| `run-partages` | reel | échoue | 3 | 1 | 0 | 4 | « Ventes » est lu par l'administrateur du dossier (partage du propriétaire) et l'auteur null | déjà sur ec338c16 |
| `run-partages-recus` | reel | passe | 30 | 0 | 0 | 361 |  |  |
| `run-pdf` | reel | passe | 65 | 0 | 0 | 205 |  |  |
| `run-pdf-document` | reel | passe | 25 | 0 | 0 | 104 |  |  |
| `run-pdf-document-blocs` | reel | passe | 15 | 0 | 0 | 103 |  |  |
| `run-pdf-document-grille` | reel | passe | 20 | 0 | 0 | 100 |  |  |
| `run-permissions-annuaire` | reel | passe | 9 | 0 | 0 | 291 |  |  |
| `run-permissions-niveaux` | reel | échoue | 23 | 8 | 3 | 52 | les 38 groupes donnent les mêmes personnes que le calcul fait ici (chain) [["Ressources",0,1501],["Ressources  | déjà sur ec338c16 |
| `run-pj-folder` | reel | passe | 48 | 0 | 0 | 95 |  |  |
| `run-pj-lire` | reel | passe | 35 | 0 | 0 | 82 |  |  |
| `run-poids` | reel | passe | 49 | 0 | 0 | 153 |  |  |
| `run-poids-alerte` | reel | passe | 17 | 0 | 0 | 178 |  |  |
| `run-poids-fenetre` | reel | passe | 12 | 0 | 0 | 73 |  |  |
| `run-poids-pj-externes` | reel | échoue | 8 | 9 | 0 | 103 | le fichier ne garde plus le contenu des pièces (stockage externe) : 0 o, mais Grist les compte (7,5 Mo en troi | déjà sur ec338c16 |
| `run-pp-noms-anglais-reel` | reel | plante | 13 | 0 | 0 | 84 | SyntaxError: "undefined" is not valid JSON · run-pp-noms-anglais-reel.mjs:155 | déjà sur ec338c16 |
| `run-publier-form` | reel | passe | 21 | 0 | 0 | 81 |  |  |
| `run-raccourcis` | reel | passe | 37 | 0 | 0 | 88 |  |  |
| `run-ranger-pdf` | reel | passe | 63 | 0 | 0 | 146 |  |  |
| `run-ranger-publipostage` | reel | plante | 2 | 0 | 0 | 74 | Error: ligne introuvable ou masquée : #v2-export-pdf-flyout .v2-hover-row[data-destination="gfs"] · run-ranger-publipostage.mjs:105 | déjà sur ec338c16 |
| `run-recevoir-reprise` | reel | passe | 18 | 0 | 0 | 197 |  |  |
| `run-recherche-dossier` | reel | passe | 27 | 0 | 0 | 96 |  |  |
| `run-recus-etat` | reel | passe | 10 | 0 | 0 | 162 |  |  |
| `run-reel-serveur` | reel | passe | 15 | 0 | 0 | 74 |  |  |
| `run-refus-ligne` | reel | échoue | 0 | 1 | 0 | 81 | locator.click: Timeout 30000ms exceeded. | après ec338c16 |
| `run-relier-document-neuf` | reel | passe | 20 | 0 | 0 | 294 |  |  |
| `run-relier-sans-fichier` | reel | passe | 11 | 0 | 0 | 200 |  |  |
| `run-remise-en-ordre` | reel | passe | 18 | 0 | 0 | 201 |  |  |
| `run-renommer-dossier` | reel | passe | 46 | 0 | 0 | 202 |  |  |
| `run-repertoire-creer` | reel | passe | 40 | 0 | 0 | 138 |  |  |
| `run-reprise` | reel | délai | 34 | 7 | 0 | 900 | Publipostage+ montre « Contrat de prestation »  | déjà sur ec338c16 |
| `run-reprise-tot` | reel | délai | 0 | 0 | 0 | 900 |  | déjà sur ec338c16 |
| `run-saisie-echap-reel` | reel | passe | 47 | 0 | 0 | 237 |  |  |
| `run-securite-marques` | reel | passe | 3 | 0 | 0 | 148 |  |  |
| `run-securite-synchro` | reel | passe | 4 | 0 | 0 | 148 |  |  |
| `run-sonde-restee` | reel | passe | 9 | 0 | 0 | 96 |  |  |
| `run-sql-compte` | reel | passe | 5 | 0 | 0 | 102 |  |  |
| `run-sql-refuse` | reel | passe | 20 | 0 | 0 | 306 |  |  |
| `run-squelette` | reel | passe | 12 | 0 | 0 | 79 |  |  |
| `run-suppression-lot` | reel | plante | 0 | 0 | 0 | 0 |     at emitErrorNT (node:net:1977:8) | ? |
| `run-sync-canal` | reel | passe | 6 | 0 | 0 | 100 |  |  |
| `run-sync-partage` | reel | passe | 21 | 0 | 0 | 161 |  |  |
| `run-sync-port` | reel | passe | 40 | 0 | 0 | 80 |  |  |
| `run-sync-regles` | reel | saute (à `a7383441`) | 0 | 0 | 0 | 0 |  |  |
| `run-sync-rest` | reel | passe | 15 | 0 | 0 | 81 |  |  |
| `run-sync-retrait` | reel | passe | 12 | 0 | 0 | 395 |  |  |
| `run-sync-suite` | reel | passe | 7 | 0 | 0 | 177 |  |  |
| `run-sync-webhook` | reel | passe | 1 | 0 | 0 | 4 |  |  |
| `run-tab-fenetres` | reel | passe | 35 | 0 | 0 | 108 |  |  |
| `run-theme-document` | reel | passe | 22 | 0 | 0 | 93 |  |  |
| `run-zip` | reel | passe | 42 | 0 | 0 | 124 |  |  |
| `run-zip-app` | reel | échoue | 32 | 1 | 0 | 144 | le clic dit : rien ne peut entrer, un autre document d'app s'ouvre dans son app « Fichiers choisis 2026-12-17. | ? |
| `run-zip-pj` | reel | passe | 20 | 0 | 0 | 84 |  |  |
| `run-zip-pp` | reel | passe | 51 | 0 | 0 | 113 |  |  |

« Rouge depuis » : l'essai rouge est rejoué sur un ancien arbre (`ec338c16`) : « déjà sur … » = il l'était avant les derniers lots, « après … » = il passait, « ? » = non joué là-bas.

## Fichiers à 540 lignes de code ou plus (alerte à 90 % du plafond de 600 ; on coupe avant, `test/hygiene.test.mjs` échoue au-delà)

| Fichier | Lignes de code |
| --- | ---: |
| `js/i18n/i18n-guide.js` | 569 |
| `js/annuaire/annuaire-window.js` | 567 |
| `js/sharing/sharing-model.js` | 548 |
