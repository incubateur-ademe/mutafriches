# ADR-0063 : Le taux d'échec réel d'une source ouvre une issue GitHub

**Date** : 2026-12-09
**Statut** : Accepté

## Contexte

Les sondes de l'ADR-0062 rejouent une requête par route. Elles ne voient pas ce que les vrais
enrichissements obtiennent : un adapter qui lit mal une réponse valide, un quota épuisé en
journée, une route qui répond au point de test et nulle part ailleurs. Or chaque enrichissement
journalise déjà ses sources en échec (`enrichissements.sources_echouees`), et personne ne les lit.

Sur une copie de la production (appels hors cache, janvier à décembre 2026), ce journal montrait
les pannes trouvées à la main en décembre : `GeoRisques-PPR` en échec sur 80 jours, `GeoRisques-OLD`
sur 88, `BDNB-SurfaceBatie` sur 25 (quota), `ZonageABC-Logement` sur 39, `IGN Itinéraire` sur 8.

## Décision

Le relevé quotidien (`POST /api/donnees-externes/apis/refresh`) joint au snapshot le taux d'échec
de chaque source sur les enrichissements réels des 24 dernières heures (`echecsReels`), et le
workflow en fait un quatrième domaine d'alerte, avec la mécanique d'issues de l'ADR-0062.

- **Mesure.** Par source : enrichissements qui l'ont appelée (présente dans `sources_reussies` ou
  `sources_echouees`) et, parmi eux, ceux où elle a échoué. Seules les lignes hors cache comptent
  (`enrichissement_source_id IS NULL`) : une ligne servie par le cache recopie les sources de
  l'appel d'origine.
- **La pré-chauffe est gardée** (`source_utilisation = 'PREFETCH'`). Elle appelle les mêmes
  adapters que les utilisateurs, depuis la même IP, et fait l'essentiel du volume : hors
  pré-chauffe, une journée ordinaire compte moins de dix appels réels, trop peu pour conclure.
- **Règle.** Une source est en échec à partir de 30 % d'échec sur au moins 20 appels. Sous 20
  appels, pas de conclusion : rien ne s'ouvre, rien ne se ferme. L'historique est bimodal (une
  source saine reste sous 15 %, une source cassée dépasse 80 %), donc le seuil n'est pas
  sensible ; le plancher écarte les échecs structurels (communes sans mairie référencée ou sans
  taux LOVAC), qui dépassaient 30 % sur dix jours à faible volume.
- **Deux relevés de suite.** L'issue ne s'ouvre que si le relevé précédent signalait déjà la
  source. Sur 2026, cela écarte les trois journées isolées (API Service Public, Enedis) sans
  retarder de plus d'un jour les pannes durables, toutes d'un seul tenant.
- **Où vit la mesure.** Dans le snapshot existant, pas sur une nouvelle route : même jeton, même
  planification GitHub Actions, même conservation de 30 jours, et le relevé de la veille sert de
  confirmation. Le snapshot est public (`GET /api/donnees-externes/apis`) : il ne porte que des
  noms de sources et des décomptes, aucune donnée de site.

## Options envisagées

### Option A — Mesure jointe au snapshot du relevé (retenue)

- Avantages : aucune route, aucun contrôle d'accès ni workflow de plus ; la page
  `/donnees-utilisees` affiche la même mesure que l'alerte ; règle typée et testée côté API.
- Inconvénients : la requête s'exécute à chaque relevé, y compris manuel ; un échec de lecture
  laisse `echecsReels` à `null` sans alerte propre.

### Option B — Route dédiée protégée par `ApiRefreshTokenGuard`

- Avantages : mesure indépendante des sondes.
- Inconvénients : le jeton est réservé aux tâches qui ne renvoient aucune donnée ; il faudrait
  aussi stocker la mesure de la veille ailleurs pour confirmer.

### Option C — Requête planifiée dans Metabase avec alerte

- Avantages : rien à coder.
- Inconvénients : alerte hors du dépôt, sans lien avec l'adapter ; Metabase a déjà été compromis
  et reconstruit ; les tâches planifiées vivent dans GitHub Actions.

## Conséquences

### Positives

- Une source cassée pour les utilisateurs se voit en deux jours, même si sa sonde est au vert.
- Une panne durable grossit le volume d'appels réels : le cache refuse un enrichissement dont une
  source a échoué, donc chaque demande rappelle les API.

### Négatives / Risques

- Une source lue comme « absente » quand son appel échoue n'apparaît pas dans `sources_echouees` :
  cette mesure ne la voit pas (`ApiCartoNature` est restée à 0 % avec trois routes en 404). C'est
  l'objet des sites témoins et de l'audit tracé dans `docs/SUJETS-A-TRAITER.md`.
- Un jour sur deux environ passe sous 20 appels réels : la détection peut attendre quelques jours.
- Le nom d'une source renommée dans le code change la clé de son issue : l'ancienne reste ouverte
  jusqu'à fermeture manuelle.
- Les enrichissements multi-parcelles (table `sites`) ne sont pas lus.

### Migration

- Aucune migration de schéma. Les snapshots antérieurs n'ont pas le champ : la première issue
  possible s'ouvre au deuxième relevé après déploiement.

## Liens

- Mesure : `apps/api/src/donnees-externes/echecs-sources.service.ts`, jointe par
  `api-monitoring.service.ts` ; types `packages/shared-types/src/donnees-externes/api-monitoring.types.ts`
- Alerte : `domaineEchecs` dans `.github/scripts/alertes-donnees-externes.mjs`
- Exploitation : `docs/ops/monitoring-sources-externes.md`
- ADR-0062 (issues d'alerte), ADR-0041 (marquage de la pré-chauffe), ADR-0052 (quota BDNB)
