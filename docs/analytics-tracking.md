# Tracking & analytics

> Comment Mutafriches mesure l'usage (événements, sessions, utilisateurs) et comment interpréter les statistiques côté Metabase.

## Deux mesures, deux usages

**Les événements sont gérés dans Metabase. Matomo ne sert, pour l'instant, qu'au trafic et aux
éléments de base** ([ADR-0058](./adr/0058-mesure-audience-matomo-sans-cookie.md)). Un nouvel
événement s'ajoute à `TypeEvenement` et passe par `useEventTracking` : jamais par Matomo.

| Indicateur | Où le lire |
|---|---|
| Parcours d'analyse étape par étape, simulations abouties, interactions (export, détail d'un usage, modale de contact…) | Metabase (`evenements_utilisateur`, `evaluations`) |
| Utilisateurs récurrents, provenance standalone / iframe / partenaire / API | Metabase (`visitor_id`, `integrateur`) |
| Visites, pages vues, pages d'entrée et de sortie | Matomo → Comportement |
| Sites d'où viennent les visiteurs, moteurs de recherche, campagnes `mtm_*` | Matomo → Acquisition |
| Appareils, navigateurs, pays et villes | Matomo → Visiteurs |
| Entonnoir par page du parcours (`/analyser` → `/resultats`) | Matomo → Objectifs → Entonnoirs (sur les URL) |

### Matomo : ce qui est envoyé

- **Instance** : `stats.beta.gouv.fr`, site de production seulement. Sans `VITE_MATOMO_URL` et
  `VITE_MATOMO_SITE_ID`, rien ne part : la preprod et les review apps n'en ont pas.
- **Sans cookie** (`disableCookies`) : les visiteurs uniques sont regroupés sur 24 h, donc
  approximatifs. La récurrence se lit dans Metabase.
- **Une page vue par changement de route**, plus les liens sortants et téléchargements. Aucun
  événement, aucune dimension personnalisée.
- **URL filtrée** (`construireUrlSuivie`) : chemin, plus `onglet`, `vue` et les paramètres de
  campagne `mtm_*` / `pk_*`. `callbackUrl`, `integrator`, `source` et `ref` ne partent pas : Matomo
  ne lit que `mtm_campaign` (voir « Liens de campagne » ci-dessous).
- **Rien dans une iframe** : le trafic Bénéfriches ne se lit que dans Metabase.
- **Jamais de recoupement** : ni `visitor_id`, ni `session_id`, ni identifiant d'évaluation vers
  Matomo (condition de l'exemption de consentement).
- Les chiffres Matomo sont des minorants : une partie des visiteurs bloque `stats.beta.gouv.fr`.
- Toutes les pages ont le titre « Mutafriches » : lire les rapports par URL, pas par titre.

### Matomo : configuration hors code

- **Variables** (UI, figées au build : redéployer après un changement) : `VITE_MATOMO_URL`
  (`https://stats.beta.gouv.fr`), `VITE_MATOMO_SITE_ID`, et `VITE_DEBUG_MATOMO=true` en local pour
  voir les pages vues en console (`[Mutafriches matomo]`) sans rien envoyer.
- **Entonnoir** : Objectifs → Entonnoirs, mode non strict, étapes « URL de la page commence par »
  `/analyser`, `/enrichissement`, `/qualification/site`, `/qualification/environnement`,
  `/qualification/risques`, `/resultats`. La page partenaire (`/partenaires/<slug>`) n'a pas ces
  étapes : elle ne passe pas par la qualification.
- **Instance** : l'exemption de consentement suppose l'adresse IP tronquée sur 2 octets et les
  données brutes supprimées au-delà de 25 mois (Administration → Confidentialité).

### Liens de campagne : un seul paramètre

Un lien diffusé (conférence, lettre d'information, réseau social) porte `mtm_campaign` :
`https://mutafriches.beta.gouv.fr/?mtm_campaign=<campagne>`. Matomo le lit nativement, et le site
l'enregistre aussi dans la colonne `ref` des événements, lue par Metabase (`lireCampagne`,
`apps/ui/src/shared/utils/campagne.utils.ts`).

- `ref` l'emporte sur `mtm_campaign` : les liens `?ref=` déjà diffusés gardent leur campagne.
- Le nom de la campagne n'identifie personne : le reprendre des deux côtés ne recoupe aucun visiteur.
- Pas de repli en iframe : la campagne y reste `iframe-<intégrateur>`.
- 100 caractères au plus (au-delà, la valeur est tronquée), sans espace ni accent.
- `source` reste un paramètre distinct (colonne `source_campagne`, 20 caractères au plus) : une
  valeur plus longue fait refuser l'événement, qui disparaît sans erreur.
- Un lien qui ne portait que `mtm_campaign` était compté sans campagne dans Metabase avant ce
  repli : ne pas lire l'apparition de sa campagne comme un nouveau trafic.

## Modèle de données

Les événements utilisateur sont stockés dans la table `evenements_utilisateur` (schéma : `apps/api/src/shared/database/schemas/evenements.schema.ts`). Champs utiles pour l'analyse :

| Colonne | Rôle |
|---------|------|
| `type_evenement` | Étape du parcours (`resultats_mutabilite` = simulation aboutie, etc.) |
| `session_id` | Identifiant d'une **visite** (voir ci-dessous) |
| `visitor_id` | Identifiant d'un **utilisateur** anonyme persistant (voir ci-dessous) |
| `evaluation_id` | Lien vers l'évaluation calculée (permet de dédoublonner les simulations) |
| `mode_utilisation` | `standalone` ou `iframe` |
| `integrateur` | Provenance (`benefriches`, hostname, `partenaire:<slug>`, ...) |

Les évaluations persistées (`evaluations`) portent aussi `source_utilisation`, `integrateur`, `utilisateur_id` (réutilisé pour le `visitor_id`) et `fiabilite`.

La colonne `integrateur` porte la convention **`partenaire:<slug>`** pour le trafic issu des pages partenaires (`/partenaires/<slug>`), tout en gardant `source_utilisation = SITE_STANDALONE` (cf. [ADR-0030](adr/0030-canal-page-partenaire-integrateur-tague.md)). Les qualifications s'écrivent dans deux tables : `enrichissements` (mono-parcelle) et `sites` (multi-parcelle).

## Session vs utilisateur : la distinction clé

C'est la nuance qui change l'interprétation de toutes les stats de récurrence.

| | **Session** | **Utilisateur (visiteur)** |
|---|---|---|
| Représente | Une visite / période d'activité continue | Une personne, à travers le temps |
| Durée de vie | Éphémère : régénérée à chaque chargement de l'app (un F5 = nouvelle session) | Persistante : survit aux rechargements et aux visites, renouvelée 13 mois après sa création |
| Stockage | En mémoire, non persisté | `localStorage` du navigateur |
| Source dans le code | `generateSessionId()` → `session-${Date.now()}-${random}` | `getOrCreateVisitorId()` → UUID persisté sous la clé `mutafriches_visitor_id`, daté sous `mutafriches_visitor_id_cree_le` |

Conséquence : mesurer la récurrence **par session** sous-estime le nombre de personnes réellement récurrentes — une même personne qui revient compte comme plusieurs sessions.

### Comment garantir « le même utilisateur » ?

Il faut un identifiant **stocké côté client qui survit aux rechargements et aux visites**. Par ordre de robustesse :

1. **`localStorage` (approche retenue)** — un UUID anonyme généré une fois, relu à chaque visite. Standard pour de l'analytics anonyme sans compte. Le mot-clé qui sépare des deux notions : *persistant* (vs la session, en mémoire).
2. **Cookie persistant** — équivalent mais renvoyé au serveur à chaque requête ; plus exposé au RGPD.
3. **Authentification (login)** — seul moyen *certain* (ID lié à un compte, pas à un navigateur), mais hors périmètre d'un outil public sans compte.

### Limites — un « même utilisateur » reste une approximation

Sans login, l'égalité « 1 identifiant = 1 personne » casse dans ces cas :

- **Multi-appareils** (mobile + bureau) → 2 identifiants.
- **Multi-navigateurs** (Chrome / Firefox ne partagent pas le `localStorage`).
- **Navigation privée** → identifiant éphémère ou bloqué (repli en mémoire).
- **Vidage du cache / suppression des données du site** → nouvel identifiant.
- **Renouvellement au bout de 13 mois** → nouvel identifiant (voir « Durées de vie et purge »).
- **Iframe (Bénéfriches)** : `localStorage` par-origine — OK car servie depuis le domaine Mutafriches, mais certains navigateurs restreignent le storage tiers en cross-site.

En résumé : `visitor_id` transforme « par visite » en « par navigateur » — bien meilleur que la session, mais toujours une sous-estimation par rapport à « par personne ». Seul un compte authentifié supprime cette marge d'erreur.

## Durées de vie et purge de l'identifiant visiteur

Plafonds CNIL de la mesure d'audience exemptée de consentement ([ADR-0057](./adr/0057-purge-identifiants-visiteurs-cron-github.md)) :

- **Navigateur, 13 mois** : `getOrCreateVisitorId()` remplace l'identifiant 13 mois après sa création, jamais prolongé par une visite. Un identifiant antérieur à cette règle (sans date) est daté du 2026-06-24 : tous seront renouvelés au plus tard le 2027-07-24.
- **Base, 25 mois** : le workflow `purge-identifiants-visiteurs.yml` appelle chaque jour `POST /api/conservation/identifiants-visiteurs/purge`, qui passe à NULL `evenements_utilisateur.visitor_id` et `evaluations.utilisateur_id` au-delà de `DUREE_CONSERVATION_VISITEUR_MOIS` (25 par défaut et au plus). Les lignes restent.

Conséquences pour l'analyse :

- Une même personne ne se suit pas au-delà de 13 mois : après renouvellement, elle compte comme un nouveau visiteur. Mesurer la récurrence sur une fenêtre de 12 mois au plus.
- Sur les lignes de plus de 25 mois, `visitor_id` et `utilisateur_id` sont NULL : un `COUNT(DISTINCT visitor_id)` sur toute la période baisse mécaniquement à partir de fin juillet 2028 (premier identifiant du 2026-06-29).
- Ne jamais compter les lignes `visitor_id IS NULL` comme un visiteur : avant juin 2026 l'identifiant n'existait pas, après 25 mois il est effacé.

## Événements de la page « Comprendre les analyses »

Émis par `/comprendre-les-analyses`, hors parcours d'analyse : ni `evaluation_id` ni identifiant cadastral.

| `type_evenement` | Déclencheur | `donnees` |
|---|---|---|
| `consultation_comprendre_analyses` | Arrivée sur la page | — |
| `consultation_onglet_comprendre_analyses` | Changement d'onglet (pas l'onglet affiché à l'arrivée) | `onglet` : `definitions` ou `sources` |
| `clic_lien_source_critere` | Clic sur le lien de documentation d'une source | `critere` (clé technique du critère, ou champ de la donnée hors calcul : `ilotChaleurUrbain`, `siteReferencePollue`), `source` (nom affiché) |

L'onglet « Définitions » étant ouvert par défaut, ses consultations se lisent sur `consultation_comprendre_analyses` ; `consultation_onglet_comprendre_analyses` avec `onglet = definitions` ne compte que les retours depuis « Sources ». `donnees` est filtré par liste blanche côté API (`EvenementsService.sanitizeDonnees`) : toute nouvelle clé doit y être ajoutée, sinon elle est écartée sans erreur.

## Pages vues et déclarations d'utilisation

Deux événements servent aux entonnoirs de conversion (visite → page consultée → analyse ou déclaration).

| `type_evenement` | Déclencheur | `donnees` |
|---|---|---|
| `page_vue` | Chaque page affichée : la page d'arrivée, puis tout changement de chemin | `page` (chemin, sans paramètres d'URL) |
| `declaration_integrateur` | Déclaration acceptée par l'API depuis un formulaire du site (API, page personnalisée, iframe) | `canal`, `dejaDeclare`, `page` |

À savoir avant d'écrire une requête :

- **Disponibles à partir de leur mise en production** (décembre 2026). Avant, l'arrivée sur une page ne se lit que sur `visite` (page d'entrée de la session) et sur `consultation_comprendre_analyses` : un entonnoir par page ne remonte pas plus loin.
- `visite` reste émis une fois par session, en plus de la `page_vue` de la page d'arrivée. Compter les sessions sur `visite`, les pages sur `page_vue`.
- Une session a vu une page si elle porte un `page_vue` dont `donnees->>'page'` vaut ce chemin. `/utiliser-mutafriches` et ses sous-pages (`/utiliser-mutafriches/api`, `/extension-qgis`…) sont des chemins distincts : filtrer avec `LIKE '/utiliser-mutafriches%'` pour les regrouper.
- `page_vue` ne porte pas `partenaire:<slug>` dans `integrateur` sur les pages partenaires, comme `visite` : les repérer par `donnees->>'page' LIKE '/partenaires/_%'`.
- `page_vue` est aussi émis en iframe (`mode_utilisation = 'iframe'`), où Matomo ne mesure rien.
- `declaration_integrateur` n'est pas émis pour un domaine suspendu, ni par l'extension QGIS, qui déclare sans passer par le site. `dejaDeclare = true` : le domaine était déjà connu pour ce canal, aucune ligne n'a été créée dans `integrateurs`.
- **Jamais de nom de structure dans l'événement**, et ne jamais rapprocher `declaration_integrateur` d'une ligne de `integrateurs` (par la date, par exemple) : l'identifiant visiteur désignerait alors une structure et son déclarant, ce que la mesure d'audience exemptée de consentement interdit. L'entonnoir s'arrête au canal déclaré ; l'activité d'une structure se lit à part, sur `evaluations.integrateur = integrateurs.cle_stats`.

## État de la mesure

- **Avant le 2026-06-29** : pas de `visitor_id`, la récurrence n'est mesurable que par `session_id` (une visite). Les chiffres sont une **borne basse indicative**.
- **Depuis le 2026-06-29** : récurrence mesurée par `visitor_id` (un navigateur), sur une fenêtre de 12 mois au plus, décompte des simulations via `COUNT(DISTINCT evaluation_id)`.

Détails de la décision et du périmètre technique : voir [ADR-0018](./adr/0018-identifiant-visiteur-anonyme-persistant.md).

## Requêtes Metabase de référence

### Part des utilisateurs récurrents par provenance — version provisoire (par session)

```sql
WITH simulations AS (
  SELECT
    session_id,
    COUNT(*) AS nb_simulations,
    MAX(CASE WHEN integrateur ILIKE '%benefriches%' THEN 1 ELSE 0 END) AS est_benefriches,
    MAX(CASE WHEN mode_utilisation = 'iframe' THEN 1 ELSE 0 END)       AS est_iframe
  FROM evenements_utilisateur
  WHERE type_evenement = 'resultats_mutabilite'
    AND session_id IS NOT NULL
  GROUP BY session_id
),
recurrents AS (
  SELECT session_id, nb_simulations,
    CASE
      WHEN est_benefriches = 1 THEN 'Bénéfriches'
      WHEN est_iframe = 1      THEN 'Autre intégrateur (iframe)'
      ELSE                          'Standalone'
    END AS provenance
  FROM simulations
  WHERE nb_simulations >= 3
)
SELECT provenance,
       COUNT(*) AS nb_utilisateurs_recurrents,
       ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 1) AS pct_utilisateurs,
       SUM(nb_simulations) AS total_simulations
FROM recurrents
GROUP BY provenance
ORDER BY nb_utilisateurs_recurrents DESC;
```

### Version par visiteur (depuis le 2026-06-29)

Remplacer `session_id` par `visitor_id`, `COUNT(*)` par `COUNT(DISTINCT evaluation_id)`, et borner `date_creation` à 12 mois au plus (identifiant renouvelé au bout de 13 mois).

> Note Metabase/PostgreSQL : ne pas nommer un CTE `analyse` (`ANALYSE` est un mot réservé). Préférer `jsonb_exists(...)` à l'opérateur `?` (interprété comme un placeholder JDBC).

## Pilotage par canal (qualifications & évaluations par mois)

Le canal se lit d'abord sur `integrateur` (dont la convention `partenaire:<slug>`), puis sur `source_utilisation` en repli. Bloc `CASE` commun aux requêtes ci-dessous :

> Un appel API depuis une origine tierce est enregistré avec l'hôte de son `Origin` dans
> `integrateur` (ex. `benefriches.ademe.fr`), jamais avec le `?integrateur=` passé en query,
> qui n'est lu qu'en mode iframe. Jusqu'en septembre 2026, ces appels étaient classés
> `IFRAME_INTEGREE` à tort ; la migration 0037 a reclassé l'historique en `API_DIRECTE` (AURA,
> Indre, ARNIA). Bénéfriches passe par l'iframe (`integrateur = 'benefriches'`) et reste
> `IFRAME_INTEGREE`. Les intégrateurs nommés ci-dessous, lus sur `integrateur`, ne changent pas
> de bucket.

> **Registre des intégrateurs (ADR-0055).** Depuis novembre 2026, la table `integrateurs` porte
> une ligne par structure et par canal, et sa colonne `cle_stats` reprend la valeur écrite dans
> `integrateur` : hôte (`api`), `qgis:<hôte>` (extension QGIS, depuis la déclaration par
> structure), `partenaire:<slug>` (`page`), identifiant `integrator` (`iframe`). Une jointure
> `LEFT JOIN integrateurs i ON i.cle_stats = <table>.integrateur` donne le nom de la structure et
> le canal sans `CASE` à maintenir ; le bloc ci-dessous reste valable pour les cartes qui ne
> l'ont pas encore adoptée. Les anciennes versions de l'extension écrivent
> `qgis.mutafriches.beta.gouv.fr` en `API_DIRECTE` ; avant ce correctif, leurs appels étaient
> classés `SITE_STANDALONE` sans intégrateur, donc comptés avec le site.

```sql
CASE
  WHEN integrateur = 'partenaire:ddt-vosges'          THEN 'DDT Vosges'
  WHEN integrateur = 'partenaire:scet'                THEN 'SCET'
  WHEN integrateur LIKE 'partenaire:%'                THEN 'Partenaire : ' || split_part(integrateur, ':', 2)
  WHEN integrateur ILIKE '%aurangevine%'              THEN 'AURA'
  WHEN integrateur ILIKE '%benefriches%'              THEN 'Bénéfriches'
  WHEN integrateur ILIKE '%indre.gouv%'               THEN 'DDT Indre'
  WHEN integrateur ILIKE '%arnia-bfc%'                THEN 'ARNIA BFC'
  WHEN integrateur ILIKE '%setec%'                    THEN 'Setec'
  WHEN source_utilisation = 'IFRAME_INTEGREE'         THEN 'Iframe'
  WHEN source_utilisation = 'API_DIRECTE'             THEN 'API directe'
  WHEN source_utilisation = 'SITE_STANDALONE' AND integrateur IS NULL THEN 'Bac à sable (site web)'
  ELSE 'Non catégorisé (pré-tracking)'
END
```

### Qualifications par canal / mois (mono + multi-parcelle)

Les qualifications mono-parcelle vivent dans `enrichissements`, les multi-parcelles dans `sites`. Le décompte complet les combine (les cache hits sont exclus via `*_source_id IS NULL`) :

```sql
WITH qualifs AS (
  SELECT date_enrichissement, statut, source_utilisation, integrateur
  FROM enrichissements WHERE enrichissement_source_id IS NULL
  UNION ALL
  SELECT date_enrichissement, statut, source_utilisation, integrateur
  FROM sites WHERE site_source_id IS NULL
)
SELECT
  DATE_TRUNC('month', date_enrichissement) AS mois,
  CASE /* bloc CASE ci-dessus */ END AS canal,
  COUNT(*) AS nb_qualifications
FROM qualifs
WHERE statut IN ('succes','partiel')
GROUP BY 1, 2
ORDER BY 1, 2;
```

Pour la version mono seule, requêter `enrichissements` directement ; multi seule, `sites`.

### Évaluations par canal / mois

`evaluations` couvre mono et multi dans une seule table :

```sql
SELECT
  DATE_TRUNC('month', date_calcul) AS mois,
  CASE /* bloc CASE ci-dessus */ END AS canal,
  COUNT(*) AS nb_evaluations
FROM evaluations
WHERE evaluation_source_id IS NULL
GROUP BY 1, 2
ORDER BY 1, 2;
```

### Rétroactivité

Le tag `partenaire:<slug>` n'existe que pour les données postérieures au déploiement d'[ADR-0030](adr/0030-canal-page-partenaire-integrateur-tague.md). L'historique a été rattrapé en juillet 2026 par un script temporaire de jointure sur les parcelles de `partenaire_sites`, depuis retiré. Attention : sur `enrichissements`/`sites`, ce rattrapage a inclus le trafic de réchauffe du cache (prefetch) ; les `evaluations` restent un signal propre.

### Mesure d'usage prefetch-free (recommandée) — via `evenements_utilisateur`

Les tables `enrichissements`/`sites` sont **à la fois cache et journal** : le prefetch quotidien y écrit des lignes indistinguables d'une qualif utilisateur, et la clause `*_source_id IS NULL` compte les calculs machine tout en excluant les cache hits humains. Pour un décompte **d'usage réel**, préférer la table d'événements `evenements_utilisateur` : elle n'est alimentée que par le front (jamais par le prefetch/seed serveur-à-serveur) et les pages partenaires y émettent désormais `enrichissement_termine` / `evaluation_terminee` tagués `integrateur = partenaire:<slug>` (cf. ADR-0030).

Bloc `CASE` (côté événements, `mode_utilisation` au lieu de `source_utilisation` ; pas d'`API_DIRECTE`, l'API n'émet pas d'événements) :

```sql
CASE
  WHEN integrateur = 'partenaire:ddt-vosges'  THEN 'DDT Vosges'
  WHEN integrateur = 'partenaire:scet'        THEN 'SCET'
  WHEN integrateur LIKE 'partenaire:%'        THEN 'Partenaire : ' || split_part(integrateur, ':', 2)
  WHEN integrateur ILIKE '%aurangevine%'      THEN 'AURA'
  WHEN integrateur ILIKE '%benefriches%'      THEN 'Bénéfriches'
  WHEN integrateur ILIKE '%indre.gouv%'       THEN 'DDT Indre'
  WHEN mode_utilisation = 'iframe'            THEN 'Iframe'
  ELSE 'Bac à sable (site web)'
END
```

Qualifications abouties par canal / mois :

```sql
SELECT
  DATE_TRUNC('month', date_creation) AS mois,
  CASE /* bloc CASE événements ci-dessus */ END AS canal,
  COUNT(*) AS nb_qualifications
FROM evenements_utilisateur
WHERE type_evenement = 'enrichissement_termine'
GROUP BY 1, 2
ORDER BY 1, 2;
```

Évaluations par canal / mois (dédoublonnées par `evaluation_id`) :

```sql
SELECT
  DATE_TRUNC('month', date_creation) AS mois,
  CASE /* bloc CASE événements ci-dessus */ END AS canal,
  COUNT(DISTINCT evaluation_id) AS nb_evaluations
FROM evenements_utilisateur
WHERE type_evenement = 'evaluation_terminee'
GROUP BY 1, 2
ORDER BY 1, 2;
```

Ces deux requêtes remplacent avantageusement celles basées sur `enrichissements`/`sites`/`evaluations` pour le pilotage par canal : elles comptent des **actions utilisateur** (cache inclus) et ignorent le prefetch par construction.
