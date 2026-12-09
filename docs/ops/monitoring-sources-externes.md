# Monitoring des sources externes et issues d'alerte

Chaque jour à 05:00 UTC, le workflow `api-monitoring.yml` relève l'état des APIs externes et des
référentiels importés. En production, une source en panne ouvre une issue GitHub (ADR-0062,
ADR-0063, ADR-0064).

## Ce qui est surveillé

| Alerte | Source de la mesure | Libellé de l'issue |
| --- | --- | --- |
| Une route d'API externe ne répond plus, ou plus au bon format | `POST /api/donnees-externes/apis/refresh` (une sonde par route appelée par un adapter) | `api-externe` |
| Une source échoue dans les vrais enrichissements, même si sa sonde répond | `echecsReels` du même relevé : `enrichissements.sources_echouees` sur 24 h, hors cache | `api-externe` |
| Un site témoin ne donne plus la valeur attendue alors que la source a répondu | `POST /api/donnees-externes/sites-temoins/:cle/verification`, un appel par témoin | `site-temoin` |
| Un référentiel importé a une table vide | `GET /api/donnees-externes/imports` (`rowsInDb` à 0) | `referentiel-vide` |
| Le relevé lui-même échoue (API injoignable, jeton refusé) | le workflow | `api-externe` |

Voir les alertes en cours :
[issues ouvertes `api-externe`](https://github.com/incubateur-ademe/mutafriches/issues?q=is%3Aissue+is%3Aopen+label%3Aapi-externe)
[`site-temoin`](https://github.com/incubateur-ademe/mutafriches/issues?q=is%3Aissue+is%3Aopen+label%3Asite-temoin)
et [`referentiel-vide`](https://github.com/incubateur-ademe/mutafriches/issues?q=is%3Aissue+is%3Aopen+label%3Areferentiel-vide).
L'état mesuré est aussi sur la page [`/donnees-utilisees`](https://mutafriches.beta.gouv.fr/donnees-utilisees).

## Vie d'une issue

| Situation au relevé | Effet |
| --- | --- |
| Sonde en 4xx (hors 408 et 429) ou réponse 200 au mauvais format | Issue ouverte tout de suite |
| Sonde en 5xx, 408, 429, délai dépassé ou erreur réseau | Issue ouverte si le relevé précédent était déjà en panne |
| Issue déjà ouverte, même panne | Rien, puis un rappel tous les 7 jours |
| Issue déjà ouverte, la panne change de nature | Une note tout de suite |
| La sonde répond de nouveau (`up` ou `slow`) | Note puis fermeture |
| La sonde a été retirée du registre | Note puis fermeture |

Le staging est relevé pour sa page, sans issue. Le statut `slow` (réponse en 2 s ou plus) n'ouvre
rien. Une issue se reconnaît à un marqueur caché à la fin de son corps : ne pas le supprimer,
sinon le relevé suivant en ouvre une autre. La fermer à la main ne sert à rien tant que la sonde
est en panne : elle serait rouverte sous un nouveau numéro.

## Taux d'échec réel d'une source

Le relevé compte, pour chaque source, les enrichissements réels des 24 dernières heures qui l'ont
appelée et ceux où elle a échoué. Hors cache, pré-chauffe des pages partenaires comprise : elle
appelle les mêmes adapters et fait l'essentiel du volume.

| Situation au relevé | Effet |
| --- | --- |
| Moins de 20 appels réels | Pas de conclusion : rien ne s'ouvre, rien ne se ferme |
| 30 % d'échec ou plus, pour la première fois | Rien : en attente du relevé suivant |
| 30 % d'échec ou plus, déjà au relevé précédent | Issue « Source en échec à l'enrichissement » |
| Issue ouverte, taux toujours au-dessus | Rien, puis un rappel tous les 7 jours |
| Taux repassé sous 30 % | Note puis fermeture |

Le scénario de test du workflow (`scenario_test`) ne joue pas cette mesure : la rejouer en local
avec `--snapshot` et `--precedent` (voir « Tester la mécanique des issues »).

Pour traiter l'issue : le nom de la source est une valeur de `SourceEnrichissement`
([`enrichissement.types.ts`](../../apps/api/src/enrichissement/services/shared/enrichissement.types.ts)),
`grep` mène au service qui l'écrit et à son adapter. Si les sondes de l'API sont au vert, chercher
un quota (BDNB : en-têtes `x-quota-remaining`), une limite de débit ou une réponse que l'adapter
lit mal. Mesurer soi-même en lecture seule :

```sql
SELECT date_enrichissement::date AS jour, COUNT(*) AS appels,
       COUNT(*) FILTER (WHERE sources_echouees ? 'GeoRisques-PPR') AS echecs
FROM enrichissements
WHERE enrichissement_source_id IS NULL AND date_enrichissement > NOW() - INTERVAL '14 days'
GROUP BY 1 ORDER BY 1;
```

Seuil, plancher et fenêtre : `echecs-sources.service.ts`. Limite : une source dont l'échec est lu
comme une absence n'entre pas dans `sources_echouees` et échappe à cette mesure.

## Sites témoins

Six parcelles de référence (`SITES_TEMOINS`,
[`sites-temoins.config.ts`](../../apps/api/src/donnees-externes/sites-temoins.config.ts)) sont
enrichies chaque jour en production par le vrai code, sans cache et sans rien écrire en base, puis
comparées à leurs valeurs attendues. C'est la seule alerte qui voit une source qui répond sans
donner le bon résultat (un échec lu comme « aucune zone », par exemple).

| Résultat du témoin | Effet |
| --- | --- |
| Conforme | Rien, ou fermeture de l'issue ouverte |
| En écart : valeur différente ou champ absent, source réussie | Issue ouverte tout de suite, rappel tous les 7 jours |
| Indéterminé : la source de l'attendu a échoué, ou l'enrichissement n'a pas abouti | Avertissement dans le journal du workflow, aucune issue : la panne relève des sondes et du taux d'échec |

Pour traiter une issue `site-temoin`, enrichir la parcelle indiquée et lire ce que la source
renvoie. Deux issues possibles :

- l'adapter ou le service lit mal la source : le corriger, l'issue se ferme au relevé suivant ;
- le terrain a vraiment changé (plan abrogé, zonage révisé, parcelle renumérotée) : corriger
  l'attendu, ou remplacer la parcelle, dans le registre.

Rejouer un témoin à la main (en local, le jeton n'est pas demandé) :

```
curl -X POST -H "X-Refresh-Token: $API_REFRESH_TOKEN" \
  https://mutafriches.beta.gouv.fr/api/donnees-externes/sites-temoins/<clé>/verification
```

Le scénario de test du workflow (`scenario_test`) ne rejoue pas les témoins : en local, passer
une liste de résultats avec `--temoins <fichier.json>` (voir « Tester la mécanique des issues »).

Ajouter un témoin : une parcelle dont le résultat est connu et vérifié à la main, des attendus qui
ne bougent pas avec une mise à jour ordinaire des données (une appartenance, un type de plan, un
seuil large ; jamais un décompte ni une distance exacte), et la source qui porte chaque champ. Dix
témoins au plus : chacun rejoue une quarantaine d'appels externes par jour, dont la BDNB une fois
par mois.

## Traiter une issue `api-externe`

1. Rejouer l'URL sondée (dans l'issue) avec `curl -i`. Pour une sonde `POST` (API Carto), le
   corps est dans `healthCheckPayload` du registre.
2. Lire la documentation du fournisseur (dans l'issue) : route renommée, paramètre retiré, quota.
3. Corriger l'adapter **et** sa sonde dans
   [`api-monitoring.config.ts`](../../apps/api/src/donnees-externes/api-monitoring.config.ts).
   `pnpm --filter api test src/donnees-externes/api-monitoring.config.spec.ts` casse si les deux
   divergent.
4. Après déploiement, relancer le relevé sans attendre le lendemain (ci-dessous) : l'issue se
   ferme seule.

Si la panne vient du fournisseur (5xx durable, maintenance), rien à corriger : l'issue reste
ouverte, reçoit un rappel par semaine et se ferme au retour du service.

## Lancer le relevé à la main

```
gh workflow run api-monitoring.yml -f environment=production
```

Options de `environment` : `production`, `staging`, `both`. Chaque relevé appelle une fois la
BDNB (quota de 10 000 appels par mois et par IP) : inutile de le lancer en boucle.

## Ce dont le workflow a besoin

| Élément | Où | Rôle |
| --- | --- | --- |
| `PROD_API_URL`, `STAGING_API_URL` | Variables du dépôt GitHub | Adresse de l'API relevée |
| `API_REFRESH_TOKEN` | Secret du dépôt GitHub, même valeur que la variable d'environnement de l'API | Jeton `X-Refresh-Token` du relevé |
| `issues: write` | Permission du seul job de production | Ouvrir, commenter et fermer les issues |

Les libellés des issues sont créés par le script au premier besoin.

## Tester la mécanique des issues

Sans appeler l'API ni toucher aux vraies alertes : le paramètre `scenario_test` fabrique une
sonde fictive `sonde-de-test`, sous le libellé `api-externe-test` et un titre préfixé `[TEST]`.

```
gh workflow run api-monitoring.yml -f scenario_test=panne           # crée l'issue de test
gh workflow run api-monitoring.yml -f scenario_test=panne           # ne la duplique pas
gh workflow run api-monitoring.yml -f scenario_test=retablissement  # la commente et la ferme
```

En local, sans GitHub, sur un faux dépôt d'issues tenu dans un fichier JSON :

```
node .github/scripts/alertes-donnees-externes.mjs --issues \
  --snapshot snapshot.json --github-local /tmp/issues.json --date 2026-12-09T05:00:00Z
```

`snapshot.json` est une réponse de `GET /api/donnees-externes/apis` ; `--precedent`, `--imports`
et `--temoins` acceptent de la même façon le relevé de la veille, le statut des imports et une
liste de résultats de témoins ; `--dry-run` affiche
les actions sans les appliquer. Les tests du script : `pnpm test:workflows`.

## Ajouter une route à un adapter

Une route appelée sans sonde casse `pnpm test`. Écrire la route en littéral commençant par `/`
(comme `GEORISQUES_ENDPOINTS` ou `ENEDIS_ROUTES`), puis ajouter son entrée à
`API_MONITORING_ENTRIES` avec :

- les mêmes paramètres que l'adapter, sur un point de test qui a un résultat si la route répond
  404 ou un corps vide faute de résultat (`/old`, `/rga`) ;
- `reponseAttendue` : la clé de premier niveau que l'adapter lit, ou `"tableau"` ;
- une réponse en moins de 5 s (délai de la sonde), sans jeton ni secret dans l'URL : elle est
  publiée sur la page et dans les issues.
