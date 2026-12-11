# ADR-0063 : Type de propriétaire présélectionné depuis le fichier DGFiP des personnes morales

**Date** : 2026-12-11
**Statut** : Accepté

## Contexte

Le critère « Type de propriétaire » (poids 1) est saisi par l'utilisateur à la première étape de
la qualification. C'est une donnée qu'il connaît mal : sur les 333 sites mono-parcelle évalués
dans le Maine-et-Loire, 79 portent « Ne sait pas », et 17 parcelles détenues par une commune, un
département ou l'État ont été saisies « Privé ».

La DGFiP publie chaque année, en Licence Ouverte, les « Fichiers des parcelles des personnes
morales » : pour chaque parcelle détenue par une personne morale, ses titulaires de droits, leur
groupe (État, région, département, commune, organisme HLM, SEM, copropriétaires…) et leur forme
juridique. La fiche data.gouv affiche « 2021 », mais les pièces jointes vont jusqu'à la situation
au 1er janvier 2026.

Trois contraintes cadrent la solution :

- **Aucune API** ne sert cette donnée par parcelle. L'API tabulaire de data.gouv ne lit pas ces
  archives, l'API Données foncières du Cerema est en accès restreint, et l'API tierce Aucadastre
  ne répond que par voie.
- **Le volume** : 21,4 millions de lignes pour 17,7 millions de parcelles (millésime 2026),
  3,9 Go décompressés. La base de production pèse 827 Mo : une ligne par parcelle la triplerait,
  et `import-all` rejouerait cet import sur chaque review app.
- **Le fichier ne décrit que les personnes morales.** Les biens des particuliers, des sociétés
  unipersonnelles et des entrepreneurs individuels en sont absents : 62 % des sites
  mono-parcelle évalués y figurent (871 sur 1 408).

## Décision

> Nous présélectionnons le critère saisi « Type de propriétaire » à partir d'un référentiel local
> compact, tiré du fichier DGFiP des personnes morales. L'utilisateur confirme ou corrige : seule
> sa réponse est notée.

**Donnée exposée.** `POST /enrichissement` renvoie `typeProprietairePresume`, à trois états :
un type (`public`, `prive`, `mixte`, `copro-indivision`), `null` quand une parcelle du site n'a
aucune personne morale propriétaire connue, absent quand le référentiel est indisponible. La
donnée n'entre ni dans le calcul ni dans la fiabilité : pas de nouvelle version d'algorithme.

**Classement** (`proprietaire.calculator.ts`). Le fichier garde six catégories par parcelle, et
le passage au type se fait à la lecture, pour qu'un arbitrage révisé n'impose pas de régénérer
le fichier :

| Catégorie | Règle | Type proposé |
|---|---|---|
| P public | groupes 1, 2, 3, 4, 9, ou forme juridique 4xxx / 7xxx (offices publics de l'habitat compris) | Public |
| V privé | autre personne morale | Privé |
| H société HLM | groupe 5, hors forme publique | Privé |
| S société d'économie mixte | groupe 6, ou formes 5415, 5515, 5615 | Mixte |
| C copropriété | groupe 7, forme 9110, syndic, bien non délimité | Copropriété / Indivision |
| M plusieurs catégories | propriétaires de catégories différentes | Mixte |

- Le groupe seul ne suffit pas : la DGFiP range des intercommunalités (7348) et des EPIC (4110)
  parmi les personnes « non remarquables ».
- Seuls comptent les titulaires d'un droit de propriété (propriétaire, nu-propriétaire, bailleur,
  foncier). Une parcelle dont la seule personne morale est gérant, usufruitier ou emphytéote
  appartient à un particulier : elle est écartée du référentiel.
- Site multi-parcelle : un seul type si toutes les parcelles concordent, « Mixte » sinon, et rien
  dès qu'une parcelle est absente du fichier.

**Mesure sur les sites évalués** (1 408 sites mono-parcelle, décembre 2026). Sur les 155 sites
saisis « Ne sait pas », 100 reçoivent une proposition. Là où l'utilisateur a répondu « Public »
ou « Privé » et où le fichier propose l'un des deux (731 sites), les deux concordent dans 79 %
des cas. Les 82 « Privé » saisis sur un bien présumé public portent pour l'essentiel sur des
biens de communes, de l'État et d'intercommunalités. Les 71 « Public » saisis sur un bien présumé
privé sont des SCI, des SAS, des sociétés HLM et des sociétés à capitaux publics (EDF, Enedis,
RTE, concessionnaire d'autoroute), que leur forme juridique range dans le privé.

**Stockage.** Le script `pnpm data:parcelles-personnes-morales:preparer` lit les trois archives,
téléchargées à la main une fois par an, et écrit
`apps/api/src/scripts/data/parcelles-personnes-morales.txt.gz` : une ligne par commune, ses
parcelles encodées par section en écarts de numéro (`000AB1P2P5V`). Ni dénomination ni SIREN.
Le millésime 2026 pèse 13 Mo pour 34 916 communes et arrondissements.
L'import charge ce fichier dans `raw_parcelles_personnes_morales`, une ligne par commune (32 Mo,
une seconde), et le repository décode la commune demandée.

**Interface.** À l'étape 1, le champ est présélectionné. Une mention discrète sous le champ
(« Pré-rempli d'après le fichier des personnes morales de la DGFiP. À vérifier. ») le signale tant
que la valeur affichée est celle du fichier, et disparaît dès que l'utilisateur en choisit une
autre ; l'infobulle du champ explique la présélection, comme pour la pollution. Sur les pages
partenaires, où chaque saisie est appliquée sans validation, le champ reste vide et la mention
indique le type présumé tant que rien n'est saisi.

## Options envisagées

### Option A — Présélection modifiable, référentiel compact commité (retenue)

- Avantages : l'utilisateur garde la main sur une donnée incomplète ; aucun appel réseau à
  l'enrichissement ni au déploiement ; 32 Mo en base au lieu de 1,5 Go environ ; aucune
  donnée nominative stockée.
- Inconvénients : un fichier binaire de plus dans le dépôt, à régénérer chaque année ; un format
  maison à maintenir (codec et tests).

### Option B — Dérivation automatique, sans saisie (modèle `raccordementEau`, ADR-0019)

- Avantages : une question de moins.
- Inconvénients : le fichier ignore les particuliers et a un an de retard ; une erreur de
  classement pèserait sur l'indice sans que l'utilisateur puisse la corriger.

### Option C — Une ligne par parcelle en base

- Avantages : recherche par clé primaire, pas de décodage.
- Inconvénients : environ 1,5 Go, soit le triple de la base actuelle, rejoué sur chaque review
  app.

### Option D — Lecture à distance du fichier unifié (parquet) ou d'une API tierce

- Avantages : pas de fichier à préparer.
- Inconvénients : fichier publié par un particulier, dont l'adresse change à chaque dépôt ; le
  projet a déjà quitté les appels en direct pour LOVAC et le zonage ABC (ADR-0032).

## Conséquences

### Positives

- Une réponse proposée là où l'utilisateur ne savait pas, modifiable en un clic.
- Les intégrateurs reçoivent `typeProprietairePresume` et peuvent faire de même.
- La règle de classement vit dans un calculateur pur, testé hors de toute base.

### Négatives / Risques

- **Couverture partielle** : rien n'est proposé pour un bien de particulier. L'absence du fichier
  ne prouve pas pour autant une propriété privée : aucun « Privé » n'est déduit.
- **Fraîcheur** : situation au 1er janvier, publiée en fin d'année. Une vente récente n'y est pas.
- **Arbitrages discutables** : société HLM en « Privé », société d'économie mixte en « Mixte ».
  Ils se changent dans `TYPE_PAR_CATEGORIE` sans régénérer le fichier. Une société HLM est une
  société de droit privé, et sur les 14 sites où l'utilisateur a tranché, 9 sont saisis « Privé »
  et 5 « Public ». Un office public de l'habitat, établissement public, reste en « Public ».
- **Sociétés à capitaux publics** : une SA ou une SAS détenue par l'État ou une collectivité est
  proposée en « Privé », sa forme juridique étant de droit privé.
- **Biais d'ancrage** : une valeur présélectionnée est rarement corrigée. La mention sous le champ
  nomme la source et demande de vérifier.
- **Poids de l'historique git** : chaque millésime ajoute 13 Mo.
- **Cache** : un enrichissement en cache (24 h) ne porte pas le champ avant son expiration.

### Migration

1. `pnpm db:migrate` (migration `0043_raw_parcelles_personnes_morales`, jouée par le
   `postdeploy`), puis `import-all` remplit la table vide au déploiement (ADR-0050).
2. Tant que l'import n'a pas eu lieu, rien n'est présélectionné (erreur loguée une fois par
   processus, source en échec).
3. Rafraîchissement annuel, à la publication du millésime (novembre) : télécharger les trois
   archives « Fichiers des parcelles (situation AAAA) », `pnpm --filter api build:nest`,
   `pnpm data:parcelles-personnes-morales:preparer <archive.zip> <archive.zip> <archive.zip>`
   (`unzip` requis), vérifier la volumétrie affichée, committer le fichier, puis sur chaque
   environnement `pnpm db:import:all --force=parcelles-personnes-morales`.
4. `--partiel`, sur la préparation et sur l'import, accepte un fichier ne couvrant que quelques
   départements : réservé aux essais locaux.

## Liens

- Source : https://www.data.gouv.fr/datasets/fichiers-des-locaux-et-des-parcelles-des-personnes-morales
- Code : `apps/api/src/enrichissement/services/propriete/`,
  `apps/api/src/enrichissement/repositories/parcelles-personnes-morales.repository.ts`,
  `apps/api/src/scripts/preparer-parcelles-personnes-morales.ts`,
  `apps/api/src/scripts/import-parcelles-personnes-morales.ts`,
  `apps/ui/src/features/qualification/config/type-proprietaire-presume.ts`
- Précédents : ADR-0056 (présélection de la pollution), ADR-0049 (référentiel préparé à la main
  et commité), ADR-0050 (imports au déploiement)
