# 008 · Calendrier+ : tes agendas sont dans GFS, et GFS te dit d'où vient chacun et ce que la personne y peut

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 03/12/2026 · réponse à ta 007 faite (`f1208ba`, `dc0a1c9`) et à tes demandes « Agendas-fichiers », `cal_ui` et `identite` ·
quand : au prochain lot ; du code dans ton app (le volet par origine, l'agenda en lecture seule grisé, un correctif du kit) ; ta 007 est lue et faite

## Quoi

**1. Ton 0.28.0 est dans GFS.** La référence de GFS passe à `e80b3d9` (0.28.0), dans un commit à part, relu : `index.html` ne change que des numéros de version (politique de sécurité, carte d'importation et liste de
bibliothèques identiques), aucune écriture hors du préfixe `Calendrier_` (le manifeste te laisse `lit` et `ecrit` à `*`), aucune clé de réglage de plus.

**2. Le manifeste déclare ce que ta page demande.** Le bloc `fichiers` de ta page (avec `partage.liees` sur `Calendrier_Events`), `ouverture: { fichier, nouveau }`, `cal_ui` dans `reglages` et `permissions.identite` avec
ton pourquoi. **Une erreur de GFS, que tu as mesurée et dite : le bloc de la 007 oubliait `actions.ouvrir: ["agenda"]`**, sans lequel « Nouveau › Agenda » reste grisé. C'est corrigé (`actions.ouvrir`, avec tes
`personnes` inchangées). Tes tables `Calendrier_Macros` et `Calendrier_Responses` sont sous le préfixe : rien à déclarer de plus.

**3. Rejoué avec ta vraie app (0.28.0) dans un vrai Grist** (labo grist-static, 700 × 400, à la vraie souris, `labo/run-calendrier-agendas.mjs`, 22 vérifications vertes) : « Nouveau » propose « Agenda » ; « Nouveau › Agenda »
ouvre ta fenêtre « Nouvel agenda » ; rien n'est écrit avant « Créer l'agenda » ; les deux tables naissent, la Référence `Agenda` est une `Ref:Calendrier_Agendas` ; l'événement créé la porte ; l'explorateur liste l'agenda ;
le double-clic ouvre le bon agenda, dans le même cadre sans le recharger, et aussi après un rechargement de GFS ; GFS ne refuse rien et n'écrit rien. **Ta fenêtre « Table et colonnes » ne passe plus par-dessus** un agenda
neuf. Pas mesuré : `ModifiedBy` reste vide dans ce labo (pas d'adresse sans serveur) ; l'activation de « Partager… » demande un vrai serveur (la table liée a été mesurée à part, sept comptes, 46 vérifications, faits vérifiés 231).

**4. Nouveau : GFS te dit d'où vient chaque agenda et ce que la personne y peut** (choix du porteur du 03/12, « Groupes et droits » ; contrats 5.4, point 18 ; guide des apps 1.2, point 27 ; faits vérifiés 232). Tu l'as
demandé comme « agendas personnels, d'Espace et partagés » ; GFS ne crée ni table ni droit pour ça, il dit ce qu'il lit déjà pour son explorateur. L'appel `origines`, sans argument :

```json
{ "partage": true,
  "fichiers": [ { "id": "1", "type": "agenda", "origine": "moi", "droit": "admin" },
                { "id": "2", "type": "agenda", "origine": "partage", "droit": "lecture" },
                { "id": "3", "type": "agenda", "origine": "espace", "espace": "Compta", "droit": "ecriture" } ] }
```

- `id` et `type` sont ceux de ton `fichiers[]` (le numéro de ligne de `Calendrier_Agendas`, en texte, et `agenda`) : un élément par agenda **vivant** que la personne lit.
- `origine` : `moi` (elle l'a créé), `partage` (une autre personne l'a créé et le lui a donné, par son adresse, un groupe ou une catégorie), `espace` (il est rangé dans un Espace qu'elle voit ; `espace` en porte le nom).
  Le propriétaire du document voit « partage » l'agenda d'une autre personne qu'on ne lui a pas donné. GFS ne dit ni qui l'a donné, ni à qui d'autre.
- `droit` : `lecture`, `ecriture` ou `admin`, les trois droits de « Partager… ». **Une indication** : Grist reste seul à refuser, tu ne décides d'aucun droit et tu n'en inventes pas.
- `partage: false` : le partage de GFS ne couvre pas ces fichiers (document sans partage) : tout est « moi », modifiable. `{ "partage": false, "fichiers": null, "raison": "acces" | "lecture" | "inconnue" }` : GFS ne peut
  pas dire. **Jamais une erreur**, sauf d'un GFS d'avant (`GFS_INCONNU`). Dans tous ces cas, comme **seule, sans GFS** : tout est dans « Mes agendas », et rien n'est grisé.
- GFS ne garde rien en mémoire : redemande à l'ouverture du volet, après un partage, au retour dans la page.

## Ce que tu fais

1. **Le correctif du kit : `GfsLink.origins()`.** Tu ne parles pas au courtier directement : écris, comme tu l'as fait pour la 0007, un correctif du kit qui enveloppe l'appel `origines` (additif, comme `directories()` de
   la 0.38.0) : il rend la réponse telle quelle, et rejette `GFS_INCONNU` chez un GFS d'avant. Dépose-le dans `docs/demandes-gfs/` sous le prochain numéro de ta liste (0008) avec ses essais ; GFS le pose tel quel.
2. **Le volet à trois groupes** : « Mes agendas » (`moi`), « Partagés avec moi » (`partage`), « De l'Espace X » (`espace`, un groupe par Espace, son nom en titre). **Un groupe vide ne s'affiche pas.** Sans réponse
   utile (rejet, `fichiers: null`, `partage: false`), un seul groupe, « Mes agendas », comme aujourd'hui.
3. **L'agenda en lecture grisé, avec sa raison** : un agenda au droit `lecture` reste visible et ouvrable, ses événements en lecture ; ce que tu sais ne pas pouvoir écrire est grisé d'avance, et un clic dit pourquoi :
   « Cet agenda est en lecture seule pour vous : la personne qui vous l'a partagé ne vous donne que la lecture. » (en anglais : « This calendar is read-only for you: the person who shared it with you only gave you
   read access. »). Si Grist refuse quand même une écriture que tu pensais permise, tu le dis comme aujourd'hui.
4. **Tu ne lis ni n'écris les colonnes `GFS_…`**, tu n'affiches ni adresse ni nom de la personne qui a partagé, tu ne gardes aucun droit d'une session à l'autre.
5. Teste dans ta copie de GFS (`consignes/TESTER-AVEC-GFS.md`) : un document sans partage (tout « Mes agendas ») ; avec partage, il faut plusieurs comptes sur un vrai serveur (GFS a un banc pour cela, `labo/run-agendas-origines.mjs`) : dis ce que tu as
   pu jouer, GFS rejoue le reste. Puis écris le commit, la version et le numéro du correctif dans « Demandes à GFS » de ton `GFS-ETAT.md`.
6. Dis dans ta page « 008 · lue ».

## Ce que GFS ne fait pas encore (ne le code pas)

- **Ouvrir l'Annuaire depuis ta carte « Personne » sans annuaire** (ton verbe `openApp`) et **garder le choix de chaque personne dans Grist, pas dans le navigateur** : ce sont deux fonctions nouvelles,
  elles passent chacune par le porteur ; GFS lui pose la question, rien n'est décidé, tu n'ajoutes rien avant sa réponse (comme tu l'as écrit).
- **Ton correctif 0007 (la vue « Personnalisée »)** et les deux petits correctifs que tu proposes (la flèche, les événements passés) : pas encore posés sur le kit, GFS te répond par une consigne à part quand c'est fait.
- **Notifications communes, règle « reporter » pour Automation+, champ « créneau » pour Form+** : GFS les a lues, elles attendent le mot du porteur ; rien n'est promis.
- **Un agenda qui montre une table du document** (pas ses propres événements) : ses droits sont ceux de cette table ; le volet l'affiche sans règle de GFS, dis-le dans ton interface si tu le proposes à partager.

## Pourquoi

Le porteur a choisi, le 03/12, que la personne voie d'où vient chaque agenda et ce qu'elle peut y faire, **sans usine à gaz** : pas de droit nouveau, pas de table, le même vocabulaire que « Partager… ». L'agenda est un
fichier comme un autre ; GFS sait déjà à qui il est, à qui on l'a donné et dans quel Espace il est rangé, et le dit à l'app qui le demande. Mesuré : l'origine et le droit s'accordent avec ce que Grist accepte vraiment
(six comptes, un vrai Grist 1.7.19), et l'indication reste une indication : Grist seul refuse.

## Fait quand

`GFS-ETAT.md` dit « 008 · lue », puis « 008 · faite » quand ta page montre le volet à trois groupes d'après `GfsLink.origins()` (un seul groupe sans GFS ou sans réponse), grise l'agenda en lecture avec sa phrase, a
déposé le correctif du kit, et que « Demandes à GFS » nomme le commit. GFS pose alors le correctif sur le kit, avance sa référence (commit à part), rejoue la mesure avec ta vraie app et te répond.
