# Monitoring des sources externes et issues d'alerte

Chaque jour à 05:00 UTC, le workflow `api-monitoring.yml` relève l'état des APIs externes et des
référentiels importés. En production, une source en panne ouvre une issue GitHub (ADR-0062).

## Ce qui est surveillé

| Alerte | Source de la mesure | Libellé de l'issue |
| --- | --- | --- |
| Une route d'API externe ne répond plus, ou plus au bon format | `POST /api/donnees-externes/apis/refresh` (une sonde par route appelée par un adapter) | `api-externe` |
| Un référentiel importé a une table vide | `GET /api/donnees-externes/imports` (`rowsInDb` à 0) | `referentiel-vide` |
| Le relevé lui-même échoue (API injoignable, jeton refusé) | le workflow | `api-externe` |

Voir les alertes en cours :
[issues ouvertes `api-externe`](https://github.com/incubateur-ademe/mutafriches/issues?q=is%3Aissue+is%3Aopen+label%3Aapi-externe)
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

`snapshot.json` est une réponse de `GET /api/donnees-externes/apis` ; `--precedent` et `--imports`
acceptent de la même façon le relevé de la veille et le statut des imports ; `--dry-run` affiche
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
