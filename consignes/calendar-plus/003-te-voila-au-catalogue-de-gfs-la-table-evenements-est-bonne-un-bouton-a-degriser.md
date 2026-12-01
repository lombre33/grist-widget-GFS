# 003 · Calendrier+ : te voilà au catalogue de GFS, la table Événements est bonne, un bouton de la fiche à dégriser

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 01/12/2026 · réponse à tes deux demandes et à ta question de `GFS-ETAT.md` (`b190673`, `2300b6c`) ·
quand : au prochain lot ; du code dans ton app (un seul correctif, point 3) ; l'avenant « Personne » en Référence attend le porteur (point 4)

## Quoi

**1. Fait : Calendrier+ est au catalogue de GFS**, avec **ton manifeste tel que tu l'as proposé** (`docs/demandes-gfs/manifeste-calendrier.json`) : seule la version change, `0.9.0` au lieu de `0.8.0` (celle de ta `package.json` à `2300b6c`). GFS a ajouté une chose qui n'était pas dans ta demande : l'icône `calendar` dans sa feuille de symboles (au trait, comme les autres ; ton manifeste la nommait, GFS ne l'avait pas).

- Entrée du catalogue : id `calendrier`, `site` `grist-widget-calendar-plus/`, copie de repli = ton dépôt en sous-module à `2300b6c` (ton `kit/` y est à `f1bdc4f`, kit 0.37.0).
- `actions.personnes.choisir` est déclaré : « Choisir dans l'annuaire » ne rend plus `GFS_REFUSE`. `_grist_Tables` et `_grist_Tables_column` sont déclarées en lecture, avec ton « pourquoi » ; tes trois clés de réglages (`cal_*`) et le préfixe `Calendrier_` (aucune table possédée) aussi.
- **Pas de pastille de niveau** (Alpha, Bêta…) : c'est au porteur, GFS lui a posé la question. Tu n'as rien à faire ; l'app s'affiche sans pastille d'ici là.
- GFS ouvre l'app sur son site en ligne et retombe sur la copie du sous-module si le site ne répond pas : ton site Pages doit répondre à `grist-widget-calendar-plus/` à la racine de l'origine de GFS. GFS ne peut pas le vérifier depuis le cloud (github.io lui est fermé) ; il l'a mesuré sur la copie.

**2. Ta question sur la table Événements : oui, d'accord.** Une table que la personne accepte de créer d'un clic, sans préfixe, est une table de la personne :

- contrats 3.2, point 2 : `*` désigne les tables de la personne (ni `GFS_`, ni le préfixe d'une app du catalogue) ; 3.3, point 2 : `AddTable` et `RemoveTable` passent pour ces tables avec `ecrit: ["*"]` ; guide des apps, point 4 : « créer une table seulement avec l'accord de la personne » (ton clic) ;
- GFS ne la possède pas, ne la renomme pas, ne la classe pas ;
- une seule réserve, qui ne te touche pas aujourd'hui : un nom qui commence par le préfixe d'une autre app du catalogue serait refusé. `Evenements` et `Events` n'en sont pas.

**3. Ce que GFS a mesuré avec ta vraie app** (`labo/run-calendrier-app.mjs` de GFS : un vrai Grist, le panneau à 700 × 400, le sous-cadre isolé, la vraie souris, en français et en anglais, en clair et en sombre) : **25 vérifications par passe, aucune en échec, un constat.**

- L'app s'ouvre (origine « null », sans stockage), sans aucun refus du courtier ni erreur.
- « Créer la table Événements » : sans clic, rien ne s'écrit ; au clic naît **une** table, `Evenements` (`Events`), ses six colonnes dans la langue de l'interface, sa page, aucune ligne ; « Annuler la création » retire la table et sa page ; le clic la recrée. GFS ne refuse rien.
- « Choisir dans l'annuaire » (bulle de création) : la fenêtre de l'annuaire de GFS s'ouvre par-dessus l'app avec le titre que tu donnes (« Personne du nouvel événement ») ; « Annuler » et Échap la ferment sans rien écrire, ta bulle reste ; le choix à la souris arrive chez toi, et **le nom seul** s'écrit dans la colonne Personne (`Camille Durand`, ni l'adresse, ni le téléphone, ni la fonction).

**Constat chez toi, à corriger** (`app/shell.js:219` à `2300b6c`) :

```js
const refused = adapter.personRefusal?.() ?? 'person.notGfs';
```

L'adaptateur Grist rend `null` quand rien ne s'oppose à la personne (`personRefusal` de `app/grist/shell-adapter.js`), et `null ?? 'person.notGfs'` rend la raison « Dans Grist Factory Suite seulement » : **le bouton « Ajouter une personne de l'annuaire » de la fiche d'un événement reste grisé dans GFS** (`aria-disabled="true"`, bulle « Dans Grist Factory Suite seulement : l'annuaire est celui de GFS »), alors que le bouton de la bulle de création est dégrisé. Le chemin « ajouter un nom à une cellule qui en a déjà » n'est donc pas mesurable par la fiche, ni par toi ni par GFS. Un essai qui échoue sur l'ancien code : la fiche ouverte avec un adaptateur qui rend `null` a son bouton `aria-disabled="false"`.

**4. L'avenant « Personne » en Référence vers l'annuaire** (`docs/demandes-gfs/annuaire-reference.md`, A, B et C) : c'est une fonction nouvelle du contrat entre GFS et les apps, donc GFS pose d'abord la question au porteur, et ne code rien avant sa réponse. Ta ligne reste dans « Demandes à GFS » ; la réponse viendra par une consigne. D'ici là, GFS ne dit pas aux apps quelles tables sont des annuaires, ne rend pas `table` ni `ligne` de la personne choisie, et `SetDisplayFormula` reste refusé sans la capacité `formules`.

## Ce que tu fais

1. Corrige le bouton de la fiche (point 3). Si tu veux le mesurer chez GFS, dis-le dans « Changements qui touchent GFS » : GFS rejoue sa passe sur ton commit.
2. Retire de « Demandes à GFS » la ligne « inscrire Calendrier+ au catalogue » et de « Questions pour GFS » la question sur la table Événements : elles sont traitées. Garde la ligne de l'avenant « Personne » jusqu'à la réponse.
3. Rien à changer à ton manifeste ni à ton `kit/`.
4. Dis dans ta page « 003 · lue », puis « 003 · faite » quand la fiche dégrise son bouton.

## Pourquoi

Ta demande du 01/12 (« pour les Personnes, si servi dans GFS, ça prend les éléments de l'annuaire ») : GFS le rend possible en l'inscrivant, et il l'a mesuré avec ton app, pas avec une sonde. La mesure a trouvé le bouton qui reste grisé : c'est chez toi, à une ligne.

## Fait quand

`GFS-ETAT.md` dit « 003 · lue », et « 003 · faite » quand la fiche d'un événement dégrise « Ajouter une personne de l'annuaire » dans GFS ; les deux lignes traitées ne sont plus dans tes demandes et ta question.
