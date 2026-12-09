# Règles de sécurité

> Checklist de sécurité pour le développement et la revue de code Mutafriches.

---

## 1. Gestion des secrets

- **JAMAIS** de clés API, mots de passe ou tokens en dur dans le code
- **TOUJOURS** utiliser les variables d'environnement (`process.env` ou `ConfigService`)
- **TOUJOURS** vérifier que `.env` est dans `.gitignore`
- **JAMAIS** logger de données sensibles (tokens, mots de passe, clés API)
- **JAMAIS** inclure de secrets dans les messages d'erreur retournés au client

```typescript
// INTERDIT
const apiKey = "ma-cle-secrete-1234";

// CORRECT
const apiKey = this.configService.get<string>("MON_API_KEY");
```

---

## 2. Validation des entrées

### DTOs NestJS

- **TOUJOURS** valider les entrées via des DTOs typés
- **TOUJOURS** utiliser `class-validator` ou des pipes de validation
- Valider les identifiants cadastraux (format 14 caractères, caractères autorisés)
- Valider les codes INSEE (5 caractères numériques)
- Limiter le nombre de parcelles en entrée (`MAX_PARCELLES_PAR_SITE_API` = 60 ; plafond de stockage 66, cf. `evaluations.site_id`)

```typescript
// Exemple de validation d'identifiant cadastral
if (!isValidIdentifiantCadastral(identifiant)) {
  throw new BadRequestException("Identifiant cadastral invalide");
}
```

### Données utilisateur

- **JAMAIS** faire confiance aux données d'entrée sans validation
- **TOUJOURS** vérifier les types et les plages de valeurs
- **TOUJOURS** sanitiser les chaînes avant utilisation dans des requêtes

---

## 3. Protection des APIs externes

### Timeouts et résilience

- **TOUJOURS** configurer un timeout sur les appels HTTP (`HttpService`)
- **TOUJOURS** encapsuler les appels dans un try/catch (pattern `ApiResponse<T>`)
- **JAMAIS** propager les erreurs brutes des APIs externes au client
- Utiliser `Promise.allSettled()` pour les appels parallèles (un échec n'affecte pas les autres)

```typescript
// CORRECT : timeout + gestion d'erreur
const response = await firstValueFrom(
  this.httpService.get(url, { timeout: 10000 }),
);

// INTERDIT : pas de timeout, erreur non gérée
const response = await firstValueFrom(this.httpService.get(url));
```

### Données reçues

- **TOUJOURS** caster les réponses API (`as MonType`) — jamais utiliser directement
- **TOUJOURS** vérifier la présence des champs attendus avant utilisation
- **JAMAIS** logger le contenu complet des réponses API en production (taille, données personnelles)

---

## 4. Guards et contrôle d'accès

### IntegrateurOriginGuard

- Vérifie l'origine des requêtes pour les endpoints intégrateurs
- Origines codées : Mutafriches uniquement ; tout intégrateur tiers (Bénéfriches compris) est une ligne `actif` de la table `integrateurs`, créée par une déclaration libre (ADR-0055)
- Ce n'est **pas** une autorisation : n'importe qui peut déclarer un domaine. Il identifie l'appelant ; la limite de débit et la révocation protègent le service
- Bypass en mode `development` uniquement
- S'applique à : `POST /enrichissement`, `POST /evaluation/calculer`

### OriginGuard

- Plus restrictif que IntegrateurOriginGuard
- Uniquement les origines Mutafriches (pas les intégrateurs)
- S'applique à : `POST /evenements`
- Les intégrateurs ne doivent PAS envoyer d'événements

### ApiRefreshTokenGuard

- Jeton `X-Refresh-Token` (= `API_REFRESH_TOKEN`) des tâches planifiées GitHub Actions, comparé
  en temps constant ; refus si le jeton serveur manque, sauf en `development`
- S'applique à : `POST /api/donnees-externes/apis/refresh`, `POST /api/conservation/identifiants-visiteurs/purge`, `POST /api/donnees-externes/sites-temoins/:cle/verification`
- La vérification d'un site témoin renvoie un résultat, par exception : la clé ne désigne qu'une
  parcelle du registre `SITES_TEMOINS`, et rien n'est lu ni écrit en base (ADR-0064). Ne jamais
  lui faire accepter un identifiant cadastral libre
- Réservé aux tâches de maintenance idempotentes qui ne renvoient aucune donnée : une route qui
  lit des données ou accepte un paramètre élargissant son effet demande son propre contrôle

### Routes publiques sans guard

- Les lectures (`GET /evaluation/:id`, `GET /evaluation/metadata`, `GET /api/stats`,
  `GET /api/attributaire/sites`) sont ouvertes : seul le `ThrottlerGuard` global s'applique
- `GET /api/attributaire/sites` publie la saisie des utilisateurs, marquée `saisieDeclarative` :
  ne jamais y ajouter `utilisateur_id`, `integrateur` ni `evaluation_id` (ADR-0053)
- `POST /api/integrateurs/declarations` est ouverte (formulaires du site, extension QGIS) et
  limitée à 5 appels par heure et par IP. Le prénom, le nom et l'adresse e-mail reçus partent
  dans Brevo : ne **jamais** les écrire en base, dans un log ou dans la réponse (ADR-0055)

### Règles

- **JAMAIS** désactiver un guard en production
- **TOUJOURS** vérifier l'en-tête `Origin` puis `Referer` en fallback
- **JAMAIS** ajouter `localhost` aux origines autorisées en production
- Un intégrateur API se déclare seul (`POST /api/integrateurs/declarations`) ; pour le couper : `pnpm integrateurs:revoquer <id>`
- Ne jamais rendre une iframe ou une page active à la déclaration : `/iframe?integrator=&callbackUrl=` afficherait un lien de retour vers un domaine tiers sur notre domaine
- Tout secret comparé à une valeur fournie par le client (jeton de refresh) se compare en **temps constant** (`timingSafeEqual`), jamais avec `===`

---

## 5. Base de données et PostGIS

### Requêtes SQL

- **TOUJOURS** utiliser Drizzle ORM pour les requêtes (pas de SQL brut)
- Si SQL brut nécessaire (PostGIS), **TOUJOURS** utiliser des paramètres préparés
- **JAMAIS** concaténer des entrées utilisateur dans du SQL

```typescript
// INTERDIT : injection SQL possible
const query = `SELECT * FROM sites WHERE code_insee = '${codeInsee}'`;

// CORRECT : paramètre préparé via Drizzle
const result = await db.select().from(sites).where(eq(sites.codeInsee, codeInsee));
```

### Données géographiques

- **TOUJOURS** valider les coordonnées (latitude -90/+90, longitude -180/+180)
- **TOUJOURS** valider les géométries GeoJSON avant utilisation dans des requêtes PostGIS
- **JAMAIS** injecter de géométrie utilisateur directement dans une requête spatiale sans validation

---

## 6. Rate limiting

- Le ThrottlerGuard global est configuré à **100 requêtes/minute par IP** (`trust proxy` posé en production pour lire l'IP réelle derrière Scalingo)
- Ce guard s'applique à tous les endpoints
- En cas de besoin de limites spécifiques, utiliser `@Throttle()` sur le controller

---

## 7. Exposition de données

### Réponses API

- **JAMAIS** retourner d'informations système (stack traces, versions, chemins serveur)
- **JAMAIS** retourner de données internes (IDs de cache, métriques de performance en production)
- **TOUJOURS** utiliser des DTOs de sortie pour contrôler les champs exposés
- **JAMAIS** exposer un identifiant d'évaluation dans une route de liste publique : `GET /evaluation/:id` est ouvert et renverrait tout le snapshot
- Les messages d'erreur doivent être génériques pour le client, détaillés dans les logs

```typescript
// INTERDIT
throw new InternalServerErrorException(error.stack);

// CORRECT
this.logger.error(`Erreur enrichissement cadastre : ${error.message}`, error.stack);
throw new InternalServerErrorException("Erreur lors de l'enrichissement");
```

### Logs

- **JAMAIS** logger de données personnelles (adresses, noms)
- Masquer les identifiants sensibles dans les logs si nécessaire
- Utiliser les niveaux de log appropriés (`warn` pour les erreurs récupérables, `error` pour les erreurs critiques)

---

## 8. CORS, en-têtes HTTP et cookies

- En production, NestJS sert l'API et l'UI depuis le même domaine : l'UI n'a pas besoin de CORS
- CORS ne reflète que les origines de `construireOriginesCors()` (`shared/utils/origines-autorisees.ts` : nos domaines, les dashboards ADEME, `ALLOWED_ORIGINS`) et les domaines déclarés du registre des intégrateurs. Toute origine locale est acceptée en `development` (ADR-0051, ADR-0055)
- `frame-ancestors` ne contient jamais un domaine déclaré pour l'API : seuls `INTEGRATEURS_IFRAME` et les origines fixes peuvent nous embarquer
- **JAMAIS** configurer `Access-Control-Allow-Origin: *` en production, ni rajouter une origine en dur ailleurs que dans ce fichier
- Les en-têtes de sécurité viennent de `helmet` (`main.ts`). CSP et `X-Frame-Options` restent désactivés : l'UI est embarquée en iframe par les intégrateurs. Ne pas les activer sans lister les tiers chargés (DSFR, tuiles IGN, Metabase, calendrier de rendez-vous `rdv.incubateur.ademe.fr`, Matomo `stats.beta.gouv.fr`)
- Les bypass de sécurité (guards, CORS local, jeton de refresh) n'existent qu'avec `NODE_ENV=development` **explicite** ; un `NODE_ENV` absent applique les réglages de production et le signale au démarrage

---

## 9. Dépendances

- Vérifier régulièrement les vulnérabilités : `pnpm audit`
- Utiliser `pnpm install --frozen-lockfile` en CI/CD
- Mettre à jour les dépendances critiques (NestJS, Drizzle, Axios)

---

## Checklist revue de code

- [ ] Pas de secrets en dur dans le code
- [ ] Entrées validées (DTOs, identifiants cadastraux, coordonnées)
- [ ] Appels API externes avec timeout et gestion d'erreur
- [ ] Pas d'injection SQL (Drizzle ORM ou paramètres préparés)
- [ ] Géométries validées avant requêtes PostGIS
- [ ] Messages d'erreur génériques pour le client
- [ ] Pas de données sensibles dans les logs
- [ ] Guards appropriés sur les nouveaux endpoints
- [ ] Rate limiting vérifié
- [ ] Types castés explicitement (pas de `any` implicite)
