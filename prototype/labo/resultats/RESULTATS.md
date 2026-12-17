# Relevé du labo « vrai Grist » : 2026-12-17 16:55 UTC

Écrit par `labo/lanceur.mjs` (ne pas modifier à la main). Dernier commit du code mesuré : `fbd9f863`. Chromium, passe par défaut de chaque essai (français, clair, 700 × 400 quand il s'agit d'une interface).
Joués : 138 essais sur 291 (tous). passe : 88 ; échoue : 32 ; plante : 10 ; délai : 1 ; saute : 1 ; muet : 6.

Un essai « saute » quand le serveur qu'il demande ne répond pas ; « muet » : sortie 0 sans aucune ligne OK. Les verdicts sont ceux d'UNE passe : un échec isolé se rejoue (`node run-….mjs`) avant de conclure.

| Essai | Serveur | Verdict | OK | Échecs | Constats | Secondes | Premier échec | Rouge depuis |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| `run-acces` | static | passe | 26 | 0 | 0 | 19 |  |  |
| `run-acces-none` | static | passe | 13 | 0 | 0 | 18 |  |  |
| `run-ambiance-apps` | static | échoue | 8 | 1 | 1 | 39 | l'app ouverte après le choix porte Comme Grist, au mode de l'app {"--gfs-zone-x":"0px","--gfs-zone-w":"42px"} | déjà sur ec338c16 |
| `run-ambiance-kit` | static | échoue | 14 | 1 | 0 | 20 | l'app ouverte après le choix reçoit Comme Grist dans son contexte : un seul rappel de l'abonné (à l'arrivée),  | déjà sur ec338c16 |
| `run-annuaire` | static | plante | 6 | 0 | 0 | 44 | locator.click: Timeout 30000ms exceeded. · attend locator('.wk-item').filter({ hasText: 'Personnes' }).first() · run-annuaire.mjs:40 | déjà sur ec338c16 |
| `run-annuaire-lieux` | static | passe | 76 | 0 | 0 | 40 |  |  |
| `run-annuler` | static | passe | 42 | 0 | 0 | 306 |  |  |
| `run-app-muette` | static | passe | 12 | 0 | 0 | 44 |  |  |
| `run-apparence` | static | passe | 56 | 0 | 0 | 29 |  |  |
| `run-arrivee` | static | échoue | 41 | 1 | 0 | 122 | aucune phrase d'avertissement de GFS (courtier, refus) pendant tout l'essai ["GFS : les réglages restent un br | déjà sur ec338c16 |
| `run-auteur-automation` | static | passe | 6 | 0 | 0 | 16 |  |  |
| `run-automation` | static | passe | 3 | 0 | 0 | 18 |  |  |
| `run-barre` | static | passe | 82 | 0 | 0 | 39 |  |  |
| `run-barre-apps` | static | passe | 30 | 0 | 0 | 43 |  |  |
| `run-barre-ecartee` | static | délai | 287 | 25 | 0 | 600 | 700 × 400, gauche · menu ▾ de « Présenter » : trois lignes, et « Plein écran » coché avec la ligne qui dit que | déjà sur ec338c16 |
| `run-barre-publipostage` | static | passe | 7 | 0 | 0 | 48 |  |  |
| `run-bi` | static | passe | 26 | 0 | 0 | 53 |  |  |
| `run-bi-docinfo` | static | passe | 8 | 0 | 0 | 16 |  |  |
| `run-bi-extensions` | static | passe | 22 | 0 | 0 | 18 |  |  |
| `run-bi-fermer` | static | passe | 7 | 0 | 0 | 65 |  |  |
| `run-calendrier-agendas` | static | passe | 23 | 0 | 1 | 38 |  |  |
| `run-calendrier-app` | static | passe | 34 | 0 | 1 | 52 |  |  |
| `run-calendrier-kit` | static | passe | 46 | 0 | 1 | 26 |  |  |
| `run-calendrier-reglages` | static | échoue | 7 | 1 | 0 | 25 | GFS ne refuse aucune clé ["GFS : calendrier : GristDocAPI.fetchTable refusé (GFS_REFUSE) : Lecture de _grist_V | déjà sur ec338c16 |
| `run-capacites` | static | plante | 0 | 0 | 0 | 50 | locator.click: Timeout 30000ms exceeded. · attend locator('[data-test="lien"]') · run-capacites.mjs:62 | déjà sur ec338c16 |
| `run-champs-a-remplir-publipostage` | static | passe | 3 | 0 | 0 | 12 |  |  |
| `run-colonnes-perimees-publipostage` | static | passe | 6 | 0 | 0 | 29 |  |  |
| `run-composite` | static | échoue | 3 | 1 | 0 | 54 | un clic sur « Mettre à la corbeille » grisé dit d'ouvrir l'app, mot pour mot  | déjà sur ec338c16 |
| `run-composite-form` | static | échoue | 3 | 1 | 0 | 59 | un clic sur « Mettre à la corbeille » grisé dit d'ouvrir l'app  | déjà sur ec338c16 |
| `run-correcteurs` | static | échoue | 7 | 2 | 0 | 45 | le menu « Réglages » a cinq lignes et aucune ne nomme LanguageTool : « Réglages avancés » est entre « Thème »  | déjà sur ec338c16 |
| `run-correcteurs-modes` | static | passe | 20 | 0 | 0 | 49 |  |  |
| `run-correcteurs-publipostage` | static | plante | 6 | 0 | 0 | 108 | locator.click: Timeout 30000ms exceeded. · attend locator('#floater-lt') · run-correcteurs-publipostage.mjs:135 | déjà sur ec338c16 |
| `run-couleurs-types` | static | passe | 9 | 0 | 0 | 23 |  |  |
| `run-courtier` | static | passe | 11 | 0 | 0 | 17 |  |  |
| `run-cout-cadre` | static | muet | 0 | 0 | 0 | 17 |  |  |
| `run-creer-annuaire` | static | passe | 16 | 0 | 0 | 18 |  |  |
| `run-demarrage-garde` | static | passe | 10 | 0 | 0 | 28 |  |  |
| `run-dependances` | static | échoue | 33 | 4 | 0 | 20 | au départ : seule l'app installée est montrée, avec ses bibliothèques (echarts, plotly…) ["echarts","plotly.js | déjà sur ec338c16 |
| `run-diapositives` | static | plante | 13 | 0 | 0 | 24 | frame.evaluate: ErrorWithCode · run-diapositives.mjs:82 | déjà sur ec338c16 |
| `run-direct` | autre | passe | 12 | 0 | 0 | 213 |  |  |
| `run-echap-entete` | static | plante | 0 | 0 | 0 | 47 | locator.click: Timeout 30000ms exceeded. · attend locator('.ProseMirror').first() · run-echap-entete.mjs:28 | déjà sur ec338c16 |
| `run-edition` | static | plante | 32 | 0 | 0 | 129 | locator.waitFor: Timeout 30000ms exceeded. · attend getByRole('button', { name: /^(Fermer/Close)$/ }).first() to be visible · run-edition.mjs:201 | déjà sur ec338c16 |
| `run-essai-croise` | autre | passe | 22 | 0 | 0 | 16 |  |  |
| `run-essai-marque` | autre | passe | 16 | 0 | 0 | 4 |  |  |
| `run-essai-marque-firefox` | autre | muet | 0 | 0 | 0 | 0 |  |  |
| `run-essai-profond` | autre | passe | 14 | 0 | 0 | 4 |  |  |
| `run-essai-relance` | autre | passe | 32 | 0 | 0 | 7 |  |  |
| `run-essai-relance-firefox` | autre | muet | 0 | 0 | 0 | 0 |  |  |
| `run-essais-navigateur` | autre | passe | 10 | 0 | 0 | 38 |  |  |
| `run-explorer` | static | muet | 0 | 0 | 0 | 27 |  |  |
| `run-fermer` | static | passe | 36 | 0 | 0 | 47 |  |  |
| `run-fleches` | static | passe | 54 | 0 | 0 | 43 |  |  |
| `run-form` | static | échoue | 26 | 4 | 0 | 36 | Form+ demande deux fois l'accord avant d'écrire : sa table `FormPlus_Formulaires`, puis la publication de la c | déjà sur ec338c16 |
| `run-form-seul` | static | plante | 3 | 0 | 0 | 52 | locator.waitFor: Timeout 30000ms exceeded. · attend locator('#link:visible, #change-source-btn:visible, [data-etab="settings"]:visible, [data-startgo] | déjà sur ec338c16 |
| `run-formats-reels` | autre | passe | 7 | 0 | 0 | 2 |  |  |
| `run-glisser` | static | passe | 13 | 0 | 0 | 15 |  |  |
| `run-glisser-explorateur` | static | échoue | 12 | 3 | 0 | 76 | sur le volet, « Contrats » s'éclaire [] | déjà sur ec338c16 |
| `run-graphique` | static | passe | 21 | 0 | 0 | 25 |  |  |
| `run-guide` | static | passe | 82 | 0 | 0 | 40 |  |  |
| `run-guide-assistant` | static | passe | 28 | 0 | 0 | 23 |  |  |
| `run-guide-demo` | static | passe | 36 | 0 | 0 | 27 |  |  |
| `run-heavy` | static | muet | 0 | 0 | 0 | 31 |  |  |
| `run-identite` | static | échoue | 27 | 4 | 0 | 58 | le moteur reçoit, dans l'ordre : la table, la sonde, son retrait, puis la ligne d'Ana à son adresse ["AddTable | déjà sur ec338c16 |
| `run-importer` | static | échoue | 25 | 1 | 0 | 25 | « budget.xlsx » pour « Texte » : GFS le dit (nom, format, extensions) et n'envoie rien à l'app  | déjà sur ec338c16 |
| `run-importer-pp` | static | échoue | 8 | 4 | 0 | 129 | l'app démarre et importe le document : sans nom ni modèle courant, avec la phrase « Markdown importé… » {"curr | déjà sur ec338c16 |
| `run-impression` | static | passe | 3 | 0 | 0 | 54 |  |  |
| `run-langue` | static | échoue | 23 | 1 | 0 | 48 | le menu « Réglages » a ses cinq lignes : Langue (sous-menu), Thème, Réglages avancés (sous-menu), Position de  | déjà sur ec338c16 |
| `run-langue-publipostage` | static | échoue | 16 | 3 | 0 | 118 | F5 sur le cadre de l'app : la page repart dans la langue de son adresse (celle de la création du cadre), puis  | déjà sur ec338c16 |
| `run-lien-grille` | static | passe | 10 | 0 | 0 | 25 |  |  |
| `run-liens` | static | passe | 34 | 0 | 0 | 35 |  |  |
| `run-liens-kit` | static | passe | 14 | 0 | 0 | 22 |  |  |
| `run-liens-publipostage` | static | passe | 12 | 0 | 0 | 24 |  |  |
| `run-lieux` | static | passe | 23 | 0 | 0 | 16 |  |  |
| `run-liste` | static | passe | 68 | 0 | 0 | 24 |  |  |
| `run-liste-clavier` | static | passe | 25 | 0 | 0 | 20 |  |  |
| `run-live` | static | échoue | 17 | 1 | 0 | 56 | aucune erreur de GFS pendant le repli ["GFS : automation : pas de « prête » en 15 s sur le site en ligne (http | déjà sur ec338c16 |
| `run-marque-apps` | static | passe | 7 | 0 | 0 | 37 |  |  |
| `run-marque-gfs` | static | passe | 35 | 0 | 0 | 29 |  |  |
| `run-menu-hors-widget` | autre | passe | 2 | 0 | 0 | 1 |  |  |
| `run-mode-ouverture-vue` | static | passe | 11 | 0 | 0 | 58 |  |  |
| `run-modeles` | static | passe | 18 | 0 | 0 | 18 |  |  |
| `run-modeles-automation` | static | passe | 12 | 0 | 0 | 39 |  |  |
| `run-modeles-bi` | static | échoue | 7 | 3 | 0 | 38 | rien n'est écrit dans le document par cette ouverture (le rapport n'est pas enregistré) Clients,GFS_Filing,BI_ | déjà sur ec338c16 |
| `run-modeles-calendrier` | static | passe | 20 | 0 | 2 | 32 |  |  |
| `run-modeles-form` | static | passe | 10 | 0 | 0 | 31 |  |  |
| `run-modeles-pp` | static | échoue | 9 | 2 | 0 | 34 | Publipostage+ déjà ouverte prend l'autre modèle dans le même cadre (non rechargé) : un modèle non enregistré,  | déjà sur ec338c16 |
| `run-module-graphique` | static | passe | 38 | 0 | 1 | 43 |  |  |
| `run-modules` | static | passe | 47 | 0 | 0 | 26 |  |  |
| `run-natives` | static | plante | 26 | 0 | 0 | 0 | Joué seul (il lance son propre serveur, jamais avec celui du lanceur) : frame.evaluate: TypeError: Cannot read properties of null (reading 'hidden') après 26 contrôles | déjà sur ec338c16 |
| `run-navigateur` | autre | passe | 7 | 0 | 0 | 10 |  |  |
| `run-noms-concurrence` | static | passe | 9 | 0 | 0 | 26 |  |  |
| `run-noms-courtier` | static | passe | 24 | 0 | 0 | 28 |  |  |
| `run-noms-fenetre` | static | passe | 17 | 0 | 0 | 23 |  |  |
| `run-noms-live` | static | échoue | 2 | 4 | 0 | 25 | la version publiée crée ses tables sous les noms FRANÇAIS (`Publipostage_Modeles`) ["Publipostage_TableLinks", | déjà sur ec338c16 |
| `run-noms-silencieux` | static | échoue | 1 | 2 | 0 | 28 | le document est renommé en anglais sans qu'aucune fenêtre ne l'ait demandé {"after":["Publipostage_Modeles","P | déjà sur ec338c16 |
| `run-noms-vue` | static | passe | 6 | 0 | 0 | 17 |  |  |
| `run-nouveau-clic-droit` | static | échoue | 26 | 1 | 0 | 28 | un second clic droit : toujours un seul menu, déplacé sous le nouveau pointeur {"moved":{"x":1236,"y":106,"wid | déjà sur ec338c16 |
| `run-ordre` | autre | passe | 1 | 0 | 0 | 2 |  |  |
| `run-ouverts` | static | passe | 22 | 0 | 0 | 21 |  |  |
| `run-ouverts-barre` | static | passe | 55 | 0 | 0 | 29 |  |  |
| `run-ouvrir` | static | passe | 16 | 0 | 0 | 32 |  |  |
| `run-ouvrir-form` | static | passe | 17 | 0 | 0 | 32 |  |  |
| `run-ouvrir-publipostage` | static | échoue | 13 | 3 | 0 | 96 | « Nouveau » quand l'app n'est pas ouverte : elle démarre sur un modèle vierge à la place du ★, son coin d'état | déjà sur ec338c16 |
| `run-page-ligne` | static | passe | 19 | 0 | 0 | 58 |  |  |
| `run-personne` | static | échoue | 33 | 1 | 0 | 26 | GFS n'a rien écrit de plus pour la donner : la table, la sonde, son retrait, la ligne d'Ana ["AddTable GFS_Fil | déjà sur ec338c16 |
| `run-pieces-jointes-publipostage` | static | passe | 7 | 0 | 0 | 14 |  |  |
| `run-polices-publipostage` | static | échoue | 1 | 1 | 0 | 42 | la ligne « Polices » dit ce qu'elle apporte (Marianne, à la déclaration de la personne), sans choix de bibliot | déjà sur ec338c16 |
| `run-politique` | autre | échoue | 5 | 1 | 0 | 12 | cadre `blob:` : la politique de GFS (`frame-src 'self'`) le refuse {"seen":{"script":true,"inline":false,"proc | déjà sur ec338c16 |
| `run-pp-noms-anglais` | static | passe | 5 | 0 | 0 | 18 |  |  |
| `run-pp-vue-ambigue` | static | échoue | 26 | 3 | 0 | 168 | Publipostage+ du deuxième GFS : « ambiguous » (« plusieurs widgets de cette table ont la même adresse que lui  | déjà sur ec338c16 |
| `run-publication` | static | passe | 36 | 0 | 0 | 30 |  |  |
| `run-rangement` | static | plante | 2 | 0 | 0 | 14 | locator.check: Error: Not a checkbox or radio button · attend locator('[data-fk="app:automation"]') · run-rangement.mjs:34 | déjà sur ec338c16 |
| `run-rangement-app` | static | échoue | 11 | 8 | 0 | 88 | Publipostage+ a la même ligne d'état (ModeleId 0), à l'adresse d'Ana, à côté de « Vide » [] | déjà sur ec338c16 |
| `run-ranger` | static | échoue | 7 | 2 | 0 | 15 | « Créer la table » : la table naît avec la ligne du fichier (personne vide : commun), favori, sans dossier nul | déjà sur ec338c16 |
| `run-recharge` | static | passe | 6 | 0 | 0 | 15 |  |  |
| `run-rechargement` | static | passe | 4 | 0 | 0 | 17 |  |  |
| `run-reconstruit` | static | passe | 7 | 0 | 0 | 30 |  |  |
| `run-rectangle` | static | passe | 19 | 0 | 0 | 141 |  |  |
| `run-redirections` | static | passe | 66 | 0 | 0 | 50 |  |  |
| `run-reel` | static | passe | 32 | 0 | 0 | 17 |  |  |
| `run-reference` | static | passe | 34 | 0 | 0 | 20 |  |  |
| `run-reglages-directs` | static | échoue | 34 | 2 | 0 | 73 | deux sections de GFS, même adresse, sur la même table [{"id":4,"url":"http://127.0.0.1:8911/prototype/index.ht | déjà sur ec338c16 |
| `run-routeur` | static | plante | 4 | 0 | 0 | 49 | locator.click: Timeout 30000ms exceeded. · attend locator('label').filter({ hasText: 'Automation+' }).first() · run-routeur.mjs:112 | déjà sur ec338c16 |
| `run-saisie-echap` | static | passe | 12 | 0 | 0 | 15 |  |  |
| `run-sans-cdn` | static | passe | 15 | 0 | 0 | 15 |  |  |
| `run-section-ajoutee` | static | passe | 6 | 0 | 0 | 31 |  |  |
| `run-securite-relais` | static | passe | 18 | 0 | 0 | 50 |  |  |
| `run-select-by` | static | passe | 14 | 0 | 0 | 36 |  |  |
| `run-selection-multiple` | static | passe | 55 | 0 | 0 | 161 |  |  |
| `run-slice1` | static | muet | 0 | 0 | 0 | 24 |  |  |
| `run-sondes` | static | échoue | 21 | 4 | 0 | 26 | sonde B : le CDN se charge refuse par la politique de securite | déjà sur ec338c16 |
| `run-stockage` | static | passe | 36 | 0 | 0 | 32 |  |  |
| `run-stockage-publipostage` | static | échoue | 2 | 4 | 0 | 59 | au premier départ chez GFS, la fenêtre des nouveautés s'ouvre toute seule, et GFS garde d'abord « 0 » (aucune  | déjà sur ec338c16 |
| `run-structure` | static | passe | 26 | 0 | 0 | 30 |  |  |
| `run-sync-canal-firefox` | autre | saute | 0 | 0 | 0 | 0 |  |  |
| `run-theme` | static | passe | 139 | 0 | 0 | 84 |  |  |
| `run-trait-seul` | static | échoue | 3 | 1 | 0 | 114 | le détecteur est éprouvé : la classe qui cache le trait retirée à la main, la même mesure voit 0 trait(s) seul | déjà sur ec338c16 |
| `run-travail` | static | passe | 24 | 0 | 0 | 33 |  |  |

« Rouge depuis » : l'essai rouge est rejoué sur un ancien arbre (`ec338c16`) : « déjà sur … » = il l'était avant les derniers lots, « après … » = il passait, « ? » = non joué là-bas.

## Fichiers à 540 lignes de code ou plus (alerte à 90 % du plafond de 600 ; on coupe avant, `test/hygiene.test.mjs` échoue au-delà)

| Fichier | Lignes de code |
| --- | ---: |
| `js/i18n/i18n-guide.js` | 569 |
| `js/annuaire/annuaire-window.js` | 567 |
| `js/sharing/sharing-model.js` | 548 |
