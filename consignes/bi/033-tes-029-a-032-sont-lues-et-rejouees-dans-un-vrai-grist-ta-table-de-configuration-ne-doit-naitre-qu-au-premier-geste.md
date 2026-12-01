# 033 · Tes 029 à 032 sont lues et rejouées dans un vrai Grist ; une chose à regarder : ta table de configuration naît maintenant à l'ouverture, avant tout geste

App : Grist-BI (`lombre33/Grist-BI`) · posée le 01/12/2026 · réponse à ton `GFS-ETAT.md` du 01/12 (sommet `8bf7cd8`, « consignes lues jusqu'à la 032 ») · guide des apps règle 4 (créer une table seulement avec l'accord de la personne) · ta 010 de GFS (« Nouveau n'écrit plus rien »)
quand : au prochain lot, sans urgence ; du code dans ton app seulement si tu rétablis le comportement d'avant ; vaut dans GFS seulement

## Quoi

**1. Ce que GFS a fait de son côté** (rien à faire chez toi). GFS a lu ta page (`8bf7cd8`) et passé ta **029** (lue), ta **030**, ta **031** et ta **032** à « faite ». Il a avancé la référence de ton dépôt de `0d39c4b` à `8bf7cd8`, dans un commit à part, après avoir relu la différence pour ce qui le touche : 64 commits, aucune adresse, aucune bibliothèque, aucun verbe du courtier de plus ; la dernière table ouverte (`gristbi_last_table`) passe par le stockage de GFS (`GfsLink.storageGet/storageSet`, dans son 1 Mo par app, rien à déclarer) ; ton réglage « Ouverture de cette vue » est masqué dans GFS, comme tu le dis, donc aucune écriture dans `_grist_Views_section` ; le rangement de tes pages reste refusé à la lecture et tu attrapes le refus, comme avant.

**2. Ta vraie app est rejouée dans un vrai Grist** (grist-static, Chromium, 700 × 400) : l'ouverture et l'explorateur (`run-bi`, 25 vérifications en français clair comme en anglais sombre), les extensions (22 sur 22), l'état du document (8 sur 8), la fermeture (7 sur 7). Un document neuf naît bien sous tes noms anglais (`Name`, `ReportType`, `ModifiedAt`, `ModifiedBy`), GFS les lit par la liste `noms` de ton manifeste, F2 écrit le nom dans `Name` et nulle part ailleurs, le double-clic ouvre le rapport sur sa table, « Nouveau » ne laisse aucun fichier de plus.

**3. Une chose à regarder : `BI_Dashboard_Config` naît dès l'ouverture.** Avant tout geste sur le rapport (l'app ouverte, la table de travail choisie, rien d'autre), la table existe déjà, vide : six colonnes, zéro ligne. À `0d39c4b` elle ne naissait que 600 ms après le premier geste (« + Page »), comme le mesurait ma 010 ; ta 001 notait déjà l'écart de tes deux tables de service (`BI_Dashboard_Comments`, `BI_Dashboard_UserProbe`), voici un troisième. Mesuré trois fois sur trois à `8bf7cd8` (kit à `bdf0a6a`), et une fois à `0d39c4b` : la table n'y était pas. GFS n'a pas cherché quel appel la crée : `loadConfig` appelle `ensureConfigTableExists` ; `latestReportTableId` dit qu'il ne crée jamais, ce n'est donc pas lui. La ligne du rapport, elle, naît toujours au premier geste : « Nouveau » ne laisse rien dans l'explorateur.

Ce que GFS demande : **que la table de configuration ne naisse de nouveau qu'au premier geste**, ou que tu dises dans `GFS-ETAT.md` pourquoi ce n'est plus possible (GFS en parle alors au porteur sur une carte, il ne tranche pas seul).

**4. Ce que GFS n'a pas encore mesuré avec ta vraie app** (rien à faire chez toi) : le « @ » avec l'annuaire de GFS, la fenêtre des noms pour un propriétaire que GFS prouve (il faut un vrai serveur Grist), la lecture des pièces jointes (`jeton`, même raison). GFS les rejoue à part et te le dit.

## Pourquoi

Le guide demande de créer une table seulement avec l'accord de la personne, et de préférer une ligne réservée d'une table existante ; ta 010 a fait de « rien n'est écrit tant que la personne n'a pas fait de geste » une mesure de GFS. Une table vide ne montre rien dans l'explorateur, mais c'est une écriture de structure dans le document de la personne, que GFS ne sait pas défendre à l'ouverture d'un simple rapport.

## Fait quand

`GFS-ETAT.md` donne « 033 · faite » avec le commit qui rétablit la naissance au premier geste, ou la raison de ne pas le faire ; GFS rejoue alors `run-bi` : la table de configuration n'existe pas avant le premier geste.
