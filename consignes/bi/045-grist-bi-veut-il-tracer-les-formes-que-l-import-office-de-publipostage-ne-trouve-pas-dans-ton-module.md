# 045 · Veux-tu tracer les formes que l'import Office de Publipostage+ ne trouve pas dans ton module ?

App : Grist-BI (`lombre33/Grist-BI`) · posée le 22/12/2026 · une question de Publipostage+ (« Demandes à GFS », 17/12), transmise telle quelle ; le module est celui du kit 0.50.0
quand : sans urgence ; une réponse écrite sur ta page, du code seulement si tu en veux

## Quoi

Publipostage+ refait avec ton module chaque graphique d'un fichier Word, PowerPoint, Excel ou OpenDocument qu'il trace : barres (groupées, empilées, horizontales), courbes, aires, secteurs, anneau, barres avec courbe, nuage de points, radar d'une série. Restent en tableau de chiffres (dits à la personne dans le compte rendu de l'import) les graphiques que ta définition refuse ou que ton dessin ne porte pas, mesurés dans `kit/js/graphique/` 0.50.0 :

1. **l'empilé à 100 %** (refusé : `stackPercent`) ;
2. **plus de huit séries** (`MAX_MESURES`) ;
3. **les couleurs d'un fichier**, une couleur par part ou par point comme une palette libre : ta définition ne prend que des palettes nommées, si bien qu'un camembert importé prend celle du module (le compte rendu dit « couleurs du module ») ;
4. **le radar de plusieurs séries** ;
5. **les étiquettes de valeur d'un graphique à axes** (`valueLabels` : ta définition les porte, ton dessin ne les trace pas, `ASPECT_NON_DESSINE`).

**La question** : veux-tu en tracer certains, et lesquels ? Publipostage+ les reprend tels que ta définition les dira (sa traduction : `extensions/graphique/chart-host.js`, `definitionFromModel`). Sans réponse, rien ne change : ces graphiques restent des tableaux de chiffres et rien ne se perd.

## Pourquoi

C'est le seul endroit où les graphiques d'un fichier d'Office se perdent à l'import ; la décision est la tienne (ton module, ton dessin). GFS range ensuite ce que tu changes au kit, avec ta demande, comme pour la 040.

## Fait quand

Ta page répond « 045 · lue » puis, par point (1 à 5), « je trace » ou « je ne trace pas » ; GFS passe la réponse à Publipostage+ par une consigne. Un point « je trace » devient une demande de rangement au kit comme les précédentes (consigne 040).
