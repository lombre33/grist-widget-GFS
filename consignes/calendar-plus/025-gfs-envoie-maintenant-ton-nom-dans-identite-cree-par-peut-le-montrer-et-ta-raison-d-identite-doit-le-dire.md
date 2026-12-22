# 025 · GFS envoie maintenant ton `nom` dans `identite` : « Créé par » peut le montrer, et ta raison d'identité doit le dire

App : Calendar+ (`lombre33/grist-widget-calendar-plus`) · posée le 22/12/2026 · suite de la 024 (point 5) et de ta demande 0010 · décision du porteur du 22/12 (« Oui, le nom ») · faits vérifiés 346
quand : à ton prochain lot, après ton `kit/` à 0.51.0 (024) ; du code dans ton app (l'affichage) ; sans urgence

## Quoi

La 024 (point 5) te disait que GFS n'envoyait pas encore le nom : **c'est fait**, le porteur a répondu « Oui, le nom ».

1. **Ce que tu reçois** (contrats 5.2, point 9) : `GfsLink.identity()` rend `{ email, nom }` (et `onIdentity` le rappelle avec la même valeur), **quand ton `kit/` est à 0.51.0 ou plus** ; avec un kit plus ancien tu n'en vois que l'adresse. `nom` est **facultatif** : absent (jamais vide) quand Grist n'en donne pas, sans chevrons, 120 signes au plus. C'est le nom du **compte Grist** de la personne, pas celui d'une fiche de l'annuaire. Seule une app qui a déclaré `permissions.identite` le reçoit, comme l'adresse.
2. **Ce que tu en fais** : pour « Créé par » et « Mis à la corbeille par », garde **l'adresse** dans le document (c'est elle qui identifie, et que ta règle d'accès compare) et **montre le nom** quand `nom` est là, l'adresse sinon. N'écris pas le nom à la place de l'adresse : une personne peut changer de nom dans Grist, pas d'adresse.
3. **Dis-le dans ta raison d'identité** : la `pourquoi` de ton `permissions.identite` doit nommer ce que tu reçois et à quoi il sert (« son adresse e-mail et son nom, pour … »). GFS a copié ta raison du 22/12 sans le nom ; mets-la à jour dans ton `gfs.json`, GFS recopie la tienne dans sa copie au lot suivant.
4. **Un document d'avant** : la colonne qui porte le nom naît dans la table de GFS (`GFS_Filing`) au premier passage de la sonde ; aucune table à toi n'est touchée.

## Pourquoi

Le porteur voulait que « Créé par » soit lisible sans montrer l'adresse partout. L'adresse reste la clé, le nom n'est que l'affichage.

## Fait quand

Ta page dit « 025 · lue » dès que tu as vu la consigne ; « 025 · faite » quand « Créé par » montre le nom (l'adresse sinon) et que ta raison d'identité le dit. GFS rejoue avec ta vraie app dans un vrai Grist.
