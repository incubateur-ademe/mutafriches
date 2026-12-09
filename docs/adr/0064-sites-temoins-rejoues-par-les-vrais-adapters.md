# ADR-0064 : Des sites témoins rejoués chaque jour par les vrais adapters

**Date** : 2026-12-09
**Statut** : Accepté

## Contexte

Trois routes de l'API Carto Nature répondaient 404 depuis novembre 2025, et le service lisait cet
échec comme « aucune zone » : sur 26 108 enrichissements, aucun site en Natura 2000 ni en réserve
naturelle. Ni la sonde d'alors (un 4xx restait « up »), ni `sources_echouees` (la source se
déclarait réussie, ADR-0063) ne pouvaient le voir. Une sonde rejoue une requête ; elle ne dit pas
ce que l'adapter et le service en tirent.

## Décision

Un registre de parcelles de référence (`SITES_TEMOINS`), dont on connaît le résultat, est rejoué
chaque jour en production par le vrai `EnrichissementService`, et chaque écart à l'attendu ouvre
une issue GitHub (libellé `site-temoin`, mécanique de l'ADR-0062).

- **Le vrai code, sans trace.** `EnrichissementService.enrichirSansTrace` parcourt les mêmes
  services et adapters que `POST /enrichissement`, mais ne lit pas le cache et n'écrit rien : ni
  `enrichissements`, ni table attributaire, ni événement. Metabase et les statistiques ne voient
  donc pas les témoins, sans marquage à filtrer dans chaque carte.
- **Un témoin par appel.** `POST /api/donnees-externes/sites-temoins/:cle/verification`, protégée
  par `ApiRefreshTokenGuard`, rejoue un seul témoin : un enrichissement prend 5 à 15 s, six à la
  suite dépasseraient les 30 s du routeur Scalingo. La clé désigne une entrée du registre, jamais
  une parcelle libre, et la réponse ne porte que le résultat de parcelles publiques choisies par
  nous. `GET /api/donnees-externes/sites-temoins` liste le registre pour le workflow.
- **Attendus durables.** Un attendu est un fait qui ne bouge pas avec une mise à jour ordinaire
  des données : une appartenance (`zonageEnvironnemental = natura-2000`), un type de plan dans
  une liste (`PPRN-I`), un seuil large (réseau de chaleur à 500 m au plus). Jamais un décompte ni
  une distance exacte. Trois formes de règle : `egal`, `contient`, `auPlus`.
- **Écart ou indéterminé.** Chaque attendu nomme sa source. Si elle figure dans `sourcesEchouees`,
  le champ n'est pas jugé et le témoin est « indéterminé » : la panne relève des sondes et du taux
  d'échec, et n'ouvre rien ici. Sinon, une valeur différente ou un champ absent est un écart, et
  l'issue s'ouvre au premier relevé : la source dit avoir répondu, l'erreur est donc durable.
- **Quand le terrain change.** L'issue donne les deux issues possibles : corriger l'adapter, ou
  corriger l'attendu dans le registre. Elle reçoit un rappel par semaine, pas par jour.
- **Quota BDNB.** La surface bâtie d'un témoin vient du cache `cache_bdnb_parcelles` (30 jours) :
  un appel BDNB par témoin et par mois. Le registre est plafonné à dix témoins par un test.
- **Production seulement**, comme les issues : le staging appelle les mêmes fournisseurs.

## Options envisagées

### Option A — Rejouer le vrai enrichissement en production, sans trace (retenue)

- Avantages : teste la chaîne entière (route, adapter, service, calculateur) avec le code et l'IP
  de production ; rien à filtrer dans Metabase ; aucun second jeu d'appels à tenir à jour.
- Inconvénients : un passage sans trace à maintenir dans l'orchestrateur ; environ 250 appels
  externes par jour pour six témoins.

### Option B — Appeler `POST /enrichissement` depuis le workflow

- Avantages : aucun code côté API.
- Inconvénients : le cache de 24 h masque une panne ; chaque passage écrit une ligne dans
  `enrichissements`, à exclure de toutes les cartes ; l'origine du workflow devrait être déclarée
  comme intégrateur.

### Option C — Tests d'intégration des adapters en CI

- Avantages : pas de route ni de jeton.
- Inconvénients : autre IP, autre quota, code de la branche et non de la production ; un test
  rouge sur une panne du fournisseur bloquerait des PR sans rapport.

## Conséquences

### Positives

- Un échec lu comme une absence, une route qui change de sens ou un champ renommé se voit le
  lendemain sur un cas concret, avec la parcelle à rejouer.
- Rejoués avant le correctif des routes Nature (ADR-0061), les témoins de Lamotte-Beuvron et
  d'Hettange-Grande sortaient en écart : c'est le défaut qu'ils existent pour montrer.

### Négatives / Risques

- Six parcelles ne couvrent que les sources qu'elles vérifient (PPR, OLD, zonages Nature et GPU,
  réseau de chaleur). Les autres services restent à auditer (`docs/SUJETS-A-TRAITER.md`).
- Un attendu « absence » (pas de PPR, hors zone) ne distingue pas une vraie absence d'un échec
  muet : seuls les attendus positifs le font.
- Une parcelle renumérotée au cadastre rend son témoin indéterminé sans alerte : le relire quand
  le workflow le signale en avertissement.
- La route de vérification élargit l'usage du jeton des tâches planifiées à une tâche qui renvoie
  un résultat ; ce résultat ne contient aucune donnée d'utilisateur.

### Migration

- Aucune migration de schéma. Le libellé `site-temoin` est créé par le workflow à la première
  issue.

## Liens

- Registre et comparaison : `apps/api/src/donnees-externes/sites-temoins.config.ts`,
  `sites-temoins.service.ts`
- Passage sans trace : `EnrichissementService.enrichirSansTrace`
  (`apps/api/src/enrichissement/services/enrichissement.service.ts`)
- Alerte : `domaineTemoins` dans `.github/scripts/alertes-donnees-externes.mjs`,
  `.github/workflows/api-monitoring.yml`
- Exploitation : `docs/ops/monitoring-sources-externes.md`
- ADR-0062 (issues d'alerte), ADR-0063 (taux d'échec réel), ADR-0052 (quota BDNB)
