# Guide d'intégration Mutafriches

## 🎯 Objectif

Ce guide vous permet d'intégrer le formulaire d'analyse Mutafriches dans votre site web. L'intégration se fait via une iframe qui communique avec votre page grâce à l'API postMessage.

## 🚀 Démarrage rapide (5 minutes)

### Intégration HTML simple

1. **Téléchargez le fichier exemple** [`integration-mutafriches.html`](./html/integration-mutafriches.html)

2. **Modifiez la configuration** dans la section JavaScript :

```javascript
const INTEGRATOR = "demo";                      // Votre identifiant d'intégrateur
const CALLBACK_URL = "https://votre-site.fr";   // URL de retour vers votre site
const CALLBACK_LABEL = "Retour vers mon site";  // Texte du bouton de retour
```

3. **Testez localement** en ouvrant le fichier dans votre navigateur

4. **Déployez** sur votre serveur web

### Intégration React

Pour une application React, consultez l'exemple complet dans [`/react`](./react) avec hook personnalisé et gestion d'état.

## 📋 Configuration détaillée

### Paramètres d'intégration

| Paramètre | Description | Exemple | Requis |
|-----------|-------------|---------|---------|
| `integrator` | Identifiant unique fourni par Mutafriches | `"demo"` pour les tests | ✅ |
| `callbackUrl` | URL où renvoyer l'utilisateur après l'analyse | `"https://votre-site.fr/retour"` | ❌ |
| `callbackLabel` | Texte affiché sur le bouton de retour | `"Retour vers notre plateforme"` | ❌ |

### Environnements disponibles

| Environnement | URL | Usage |
|---------------|-----|--------|
| Production | `https://mutafriches.beta.gouv.fr` | Site en production |
| Développement | `http://localhost:3000/iframe` | Tests locaux |

### Intégrateur de démonstration

Pour vos tests, utilisez l'intégrateur `"demo"` qui :

- Fonctionne depuis un hôte local (`localhost`, `127.0.0.1`), le seul autorisé à embarquer
  l'iframe sans déclaration préalable
- N'a pas de restriction sur l'URL de callback
- Permet de tester l'intégration en local

### Intégrateur de production

Pour la production, demandez votre identifiant avec le formulaire de la page
[Intégrer par iframe](https://mutafriches.beta.gouv.fr/utiliser-mutafriches/iframe). L'équipe
vous recontacte avec :

- Votre identifiant d'intégrateur unique
- L'autorisation de votre domaine
- Un support technique personnalisé

## 📨 Messages échangés

Le formulaire communique avec votre page via des messages JavaScript.

### Message `completed`

Envoyé quand l'analyse est terminée avec les résultats complets :

```javascript
{
  type: 'mutafriches:completed',
  timestamp: 1758177708492,
  data: {
    evaluationId: "uuid-de-l-evaluation",
    identifiantParcelle: "49353000AV0202",
    identifiantsParcelles: ["49353000AV0202"],  // Parcelles analysées (une seule en mono-parcelle)
    retrieveUrl: "/evaluation/uuid-de-l-evaluation",
    fiabilite: {
      note: 8.5,
      text: "Fiable"
    },
    usagePrincipal: {
      usage: "residentiel",
      indiceMutabilite: 75.5,
      potentiel: "Excellent"
    },
    top3Usages: [
      { usage: "residentiel", indiceMutabilite: 75.5, rang: 1 },
      { usage: "equipements", indiceMutabilite: 68.2, rang: 2 },
      { usage: "tertiaire", indiceMutabilite: 62.1, rang: 3 }
    ],
    metadata: {
      dateAnalyse: "2026-03-15T10:30:00Z",
      versionAlgorithme: "<version courante>"  // cf. GET /evaluation/metadata
    }
  }
}
```

> **Note multi-parcelle** : En mode multi-parcelle, `identifiantParcelle` contient les identifiants séparés par des virgules et `identifiantsParcelles` contient le tableau complet.
>
> **`retrieveUrl`** : chemin de `GET /evaluation/:id`, relatif au domaine Mutafriches. Absent si l'évaluation n'a pas pu être enregistrée.

> **Usages exclus** (algorithme v1.16+) : dans les réponses de `POST /evaluation/calculer` et `GET /evaluation/:id`, chaque usage porte `exclu` et, s'il est exclu, `criteresExcluants`. Un usage exclu garde son `indiceMutabilite` (pour compatibilité) mais n'est pas comparable aux autres : il est relégué en fin de `resultats`. Le meilleur usage est donc `rang === 1`, sauf si tous les usages sont exclus. Détail des règles : [algorithme](../evaluation-mutabilite.md).

### Message `error`

Envoyé en cas d'erreur :

```javascript
{
  type: "mutafriches:error",
  timestamp: 1758177708492,
  data: {
    error: "Description de l'erreur",
    code: "ERROR_CODE"
  }
}
```

## 💻 Exemples d'intégration

### Exemple minimal HTML

```html
<!DOCTYPE html>
<html>
<head>
  <title>Mon site - Analyse Mutafriches</title>
</head>
<body>
  <h1>Analysez votre friche</h1>
  
  <!-- Iframe Mutafriches -->
  <iframe 
    id="mutafriches"
    src="https://mutafriches.beta.gouv.fr/iframe?integrator=demo&callbackUrl=https://mon-site.fr&callbackLabel=Retour"
    style="width: 100%; height: 900px; border: none;">
  </iframe>
  
  <script>
    // Écouter les résultats
    window.addEventListener('message', (event) => {
      // Vérifier l'origine pour la sécurité
      if (event.origin !== 'https://mutafriches.beta.gouv.fr') return;
      
      if (event.data.type === 'mutafriches:completed') {
        console.log('Analyse terminée !', event.data.data);
        // Traiter les résultats...
      }
    });
  </script>
</body>
</html>
```

### Gestion avancée des résultats

```javascript
function handleFormCompletion(data) {
  // Extraire les résultats simplifiés
  const { evaluationId, usagePrincipal, fiabilite } = data;
  
  // Sauvegarder l'ID pour récupération ultérieure
  localStorage.setItem('lastEvaluationId', evaluationId);
  
  // Afficher un récapitulatif
  console.log(`Meilleur usage: ${usagePrincipal.usage} (${usagePrincipal.indiceMutabilite}%)`);
  
  // Option : Récupérer l'évaluation complète via API
  fetch(`https://mutafriches.beta.gouv.fr${data.retrieveUrl}`)
    .then(res => res.json())
    .then(evaluation => {
      console.log('Évaluation complète:', evaluation);
      // Traitement des données complètes
    });
}
```

## Intégration API directe (partenaires)

En plus de l'intégration iframe, les partenaires peuvent appeler l'API REST directement pour un contrôle total du flux.

### Flux d'utilisation

1. **Enrichir un site** (mono ou multi-parcelle)

```bash
POST https://mutafriches.beta.gouv.fr/enrichissement
Origin: https://votre-origine-autorisee.fr
Content-Type: application/json

# Mono-parcelle
{ "identifiant": "25056000HZ0346" }

# Multi-parcelle (1 à 60 parcelles)
{ "identifiants": ["25056000HZ0346", "25056000HZ0347", "25056000HZ0348"] }
```

2. **Calculer la mutabilité** avec les données enrichies + données complémentaires

```bash
POST https://mutafriches.beta.gouv.fr/evaluation/calculer
Origin: https://votre-origine-autorisee.fr
Content-Type: application/json

{
  "donneesEnrichies": { ... },        // Réponse de l'étape 1, renvoyée intégralement
  "donneesComplementaires": { ... }   // Les 9 champs ci-dessous, tous obligatoires
}
```

#### Données complémentaires : les 9 champs obligatoires

| Champ | Valeurs |
|-------|---------|
| `typeProprietaire` | `public`, `prive`, `mixte`, `copro-indivision`, `ne-sait-pas` |
| `etatBatiInfrastructure` | `degradation-inexistante`, `degradation-faible`, `degradation-heterogene`, `degradation-moyenne`, `degradation-tres-importante`, `pas-de-bati`, `ne-sait-pas` |
| `presencePollution` | `non`, `deja-geree`, `oui-composes-volatils`, `oui-amiante`, `oui-autres-composes`, `ne-sait-pas` |
| `valeurArchitecturaleHistorique` | `sans-interet`, `ordinaire`, `interet-remarquable`, `pas-de-bati`, `ne-sait-pas` |
| `qualitePaysage` | `sans-interet`, `ordinaire`, `interet-remarquable`, `ne-sait-pas` |
| `qualiteVoieDesserte` | `accessible`, `peu-accessible`, `degradee`, `ne-sait-pas` |
| `trameVerteEtBleue` | `hors-trame`, `reservoir-biodiversite`, `corridor-a-preserver`, `corridor-a-restaurer`, `ne-sait-pas` |
| `presenceEspecesProtegees` | `oui`, `non`, `ne-sait-pas` |
| `presenceZoneHumide` | `oui`, `non`, `ne-sait-pas` |

Trois règles à respecter :

- **Les 9 champs doivent être présents.** Pour une information non connue, envoyer `"ne-sait-pas"` — jamais `null`, une chaîne vide ou une clé absente. Un champ manquant produit une réponse `400` listant les champs concernés dans `champsManquants`.
- **`raccordementEau` n'est plus à transmettre** : il est déduit de la surface bâtie côté serveur, et ignoré s'il est fourni.
- **Renvoyer intégralement l'objet reçu de `POST /enrichissement`** dans `donneesEnrichies`, sans en reconstruire un sous-ensemble : `codeInsee`, `commune` et `surfaceSite` sont indispensables au calcul et à l'enregistrement.

**Pré-remplir `presencePollution`.** La réponse de `POST /enrichissement` contient `siteReferencePollue` (booléen, non noté) : `true` quand une base nationale signale un risque de pollution près du centroïde du site — site pollué ADEME à moins de 500 m, installation classée (ICPE) soumise à autorisation ou à enregistrement, en exploitation ou fermée, à 100 m au plus, secteur d'information sur les sols (SIS) à moins de 1 km, ancien site industriel ou activité de service (CASIAS) à moins de 100 m. Ce n'est pas une pollution avérée : Mutafriches s'en sert pour proposer « Oui » à l'utilisateur, qui confirme ou corrige, et seule la valeur transmise dans `presencePollution` entre dans le calcul.

**Pré-remplir `typeProprietaire`.** La réponse de `POST /enrichissement` contient aussi `typeProprietairePresume` (non noté) : le type de propriétaire lu dans le fichier des parcelles des personnes morales de la DGFiP (`public`, `prive`, `mixte` ou `copro-indivision`). Il vaut `null` dès qu'une parcelle du site n'a aucune personne morale propriétaire connue — c'est le cas des biens de particuliers, absents du fichier — et il est absent si le référentiel est indisponible. Proposez-le à votre utilisateur, qui confirme ou corrige : seule la valeur transmise dans `typeProprietaire` entre dans le calcul.

`GET /evaluation/metadata` sert ces informations de façon exploitable par machine :

- `champsComplementairesRequis` : les 9 champs à transmettre ;
- `champsDerives` : les champs calculés par l'API, ignorés s'ils sont envoyés ;
- `enums.saisie` : les valeurs autorisées pour chaque champ.

Se fier à `champsComplementairesRequis` plutôt qu'aux clés de `enums.saisie` pour savoir quoi envoyer : ces dernières conservent, le temps d'une dépréciation annoncée, des champs qui ne sont plus obligatoires.

3. **Récupérer une évaluation** ultérieurement

```bash
GET https://mutafriches.beta.gouv.fr/evaluation/{evaluationId}
```

### Table attributaire d'une commune

`GET /api/attributaire/sites` renvoie d'un coup tous les sites déjà analysés dans une commune :
les sites évalués dans Mutafriches (parcours en ligne, iframe, API) et ceux des inventaires
partenaires, avec leurs critères et leurs indices de mutabilité. Lecture ouverte, sans `Origin`
ni clé.

```bash
curl "https://mutafriches.beta.gouv.fr/api/attributaire/sites?codeInsee=77305"
curl "https://mutafriches.beta.gouv.fr/api/attributaire/sites?codeInsee=77305&format=geojson" -o sites-77305.geojson
```

#### Paramètres

| Paramètre | Obligatoire | Valeurs |
|-----------|-------------|---------|
| `codeInsee` | oui | Code INSEE de la commune, 5 caractères (`2A`/`2B` pour la Corse) |
| `format` | non | `json` (défaut) ou `geojson` |

#### Réponse JSON

| Champ | Contenu |
|-------|---------|
| `codeInsee`, `commune` | Commune demandée |
| `dateGeneration` | Date de la réponse |
| `avertissement` | Rappel que les critères saisis sont déclaratifs |
| `nombreSites`, `sites[]` | Sites de la commune, liste vide si aucun |

Chaque élément de `sites[]` :

| Champ | Contenu |
|-------|---------|
| `cleSite` | Identifiant du site : parcelles normalisées, triées, jointes par des virgules |
| `parcelles`, `nombreParcelles`, `parcellePredominante` | Parcelles du site ; la prédominante (la plus grande) porte zonages et risques |
| `codeInsee`, `commune` | Commune prédominante : un site à cheval n'apparaît que dans une commune |
| `nom`, `partenaire` | Nom et slug du partenaire, pour un site d'inventaire partenaire |
| `centroide` | `{ latitude, longitude }` en WGS84 |
| `criteresAutomatiques` | Critères enrichis, mêmes clés et valeurs que `POST /enrichissement` (distances en mètres), plus `raccordementEau` déduit de la surface bâtie. Un critère absent était indisponible ; `null` signifie que la recherche n'a rien trouvé |
| `dateEnrichissement` | Date de l'enrichissement retenu |
| `saisieDeclarative` | `true` si `criteresSaisis` vient d'une saisie utilisateur |
| `criteresSaisis` | Les 9 critères manuels de la dernière évaluation du site, ou `null` s'il n'a jamais été qualifié |
| `dateSaisie`, `nombreEvaluations` | Date de la saisie retenue ; évaluations de ce même ensemble de parcelles (hors cache et démonstration) |
| `mutabilite` | `indices` (0-100 par usage), `usagePrioritaire`, `usagesExclus`, `fiabilite` (`note` sur 10, `niveau`) |
| `versionAlgorithme`, `dateMiseAJour` | Version qui a produit les indices ; dernier recalcul de la ligne |

Trois règles pour lire ces données :

- **Saisie déclarative.** Les critères saisis viennent des utilisateurs de Mutafriches et ne
  sont pas vérifiés. Pour un site jamais qualifié, la mutabilité est calculée avec
  `ne-sait-pas` pour les 9 critères manuels, d'où une fiabilité plus basse.
- **Version courante.** Les indices sont recalculés avec la version courante de l'algorithme :
  tous les sites d'une commune sont comparables entre eux, mais peuvent différer de ce que
  l'utilisateur a vu au moment de son évaluation.
- **Un site = un ensemble de parcelles.** Deux ensembles qui se recoupent (deux parcelles,
  puis les mêmes plus une troisième) sont deux sites.

#### Réponse GeoJSON

`format=geojson` renvoie une `FeatureCollection` (`application/geo+json`). Chaque entité porte
l'emprise du site (le centroïde à défaut) et des attributs à plat, les mêmes pour toutes :

| Attributs | Contenu |
|-----------|---------|
| `cle_site`, `parcelles` (séparées par `\|`), `nombre_parcelles`, `parcelle_predominante` | Identification |
| `code_insee`, `commune`, `nom`, `partenaire` | Localisation et partenaire |
| Un attribut par critère enrichi (`surfaceSite`, `distanceAutoroute`…) et `raccordementEau` | `null` si indisponible ou sans résultat (le JSON, lui, distingue les deux) |
| `saisie_declarative`, un attribut par critère manuel (`typeProprietaire`…), `date_saisie`, `nombre_evaluations` | Saisie ; `ne-sait-pas` pour un site jamais qualifié |
| `indice_<usage>` (7 attributs), `usage_prioritaire`, `usages_exclus` (séparés par `\|`), `fiabilite`, `fiabilite_niveau` | Mutabilité |
| `version_algorithme`, `date_enrichissement`, `date_mise_a_jour` | Traçabilité |

Dans QGIS : *Couche* > *Ajouter une couche* > *Ajouter une couche vecteur*, source *Protocole
HTTP(S)*, puis coller l'URL avec `format=geojson`.

#### Erreurs et limites

| Cas | Réponse |
|-----|---------|
| `codeInsee` absent ou mal formé | `400` |
| `format` autre que `json` ou `geojson` | `400` |
| Commune sans site analysé | `200`, `sites: []` |

La réponse est cacheable 5 minutes (`Cache-Control: public, max-age=300`) et soumise à la limite
de 100 requêtes par minute et par IP. Les en-têtes CORS ne sont pas ouverts : appelez la route
depuis un serveur, un script ou un SIG, pas depuis le JavaScript d'un site tiers.

Fonctionnement interne (alimentation, recalcul) : [table attributaire](../table-attributaire.md).

### Documentation Swagger

La documentation complète de l'API (schémas, DTOs, exemples) est disponible sur :
- **Production** : https://mutafriches.beta.gouv.fr/api
- **Staging** : https://mutafriches.incubateur.ademe.dev/api

### Autorisation des origines

Les deux `POST` (`/enrichissement`, `/evaluation/calculer`) sont réservés aux domaines
autorisés. Il n'y a **pas de clé d'API** : l'autorisation porte sur le header `Origin` de vos
requêtes. Les lectures (`GET /evaluation/{id}`, `GET /evaluation/metadata`,
`GET /api/attributaire/sites`) sont ouvertes.

**Déclarez votre domaine** avec le formulaire de la page
[Utiliser l'API](https://mutafriches.beta.gouv.fr/utiliser-mutafriches/api) : il est autorisé
dès l'envoi, sans validation de notre part. Vous indiquez le nom de votre structure, une
contact (prénom, nom et adresse e-mail, pour vous prévenir des évolutions de l'API) et :

- le **domaine exact** depuis lequel partent vos appels (`exemple.fr`, en `https`, sans port).
  La comparaison est stricte : `https://www.exemple.fr` est une autre origine, et les
  sous-domaines ne sont pas couverts implicitement. Un hôte local ou une adresse IP ne se
  déclarent pas.

Le formulaire appelle `POST /api/integrateurs/declarations` (5 déclarations par heure et par
adresse IP) ; redéclarer un domaine ne crée rien. Staging et production ont chacun leur
registre : déclarez votre domaine sur l'environnement que vous appelez.

Il n'y a pas d'identifiant d'intégrateur à demander : vos appels sont reconnus dans nos
statistiques par l'origine déclarée. Le paramètre `?integrateur=` ne concerne que le mode
iframe.

#### Appels serveur à serveur

Si vos appels ne partent pas d'un navigateur (script, notebook, batch, poste de travail), aucun
header `Origin` n'est envoyé par défaut et l'API répond `403 Origin required`. Posez-le
vous-même, avec l'origine que vous avez déclarée :

```bash
curl -X POST "https://mutafriches.beta.gouv.fr/enrichissement" \
  -H "Content-Type: application/json" \
  -H "Origin: https://exemple.fr" \
  -d '{"identifiant":"25056000HZ0346"}'
```

Vous n'avez pas besoin d'un site web publié pour cela : l'origine sert d'identifiant
conventionnel de votre organisation, pas d'adresse à joindre.

#### Exemple complet en ligne de commande

Enrichissement, calcul puis relecture, avec `jq`. À jouer de préférence en pré-production :

```bash
BASE=https://mutafriches.incubateur.ademe.dev
ORIGINE=https://exemple.fr   # votre origine autorisée

# 1. Enrichir le site (1 à 60 parcelles)
curl -sS -X POST "$BASE/enrichissement" \
  -H "Content-Type: application/json" -H "Origin: $ORIGINE" \
  -d '{"identifiants":["49020000AK0118"]}' > enrichissement.json

# 2. Calculer : réponse de l'étape 1 renvoyée intégralement + les 9 champs complémentaires
jq -n --slurpfile e enrichissement.json '{
  donneesEnrichies: $e[0],
  donneesComplementaires: {
    typeProprietaire: "public",
    etatBatiInfrastructure: "degradation-moyenne",
    presencePollution: "ne-sait-pas",
    valeurArchitecturaleHistorique: "ordinaire",
    qualitePaysage: "ordinaire",
    qualiteVoieDesserte: "accessible",
    trameVerteEtBleue: "hors-trame",
    presenceEspecesProtegees: "non",
    presenceZoneHumide: "non"
  }
}' | curl -sS -X POST "$BASE/evaluation/calculer" \
  -H "Content-Type: application/json" -H "Origin: $ORIGINE" \
  -d @- > evaluation.json

jq '{evaluationId, fiabilite: .fiabilite.note, resultats: [.resultats[] | {rang, usage, indiceMutabilite}]}' evaluation.json

# 3. Relire l'évaluation (lecture ouverte, sans Origin)
curl -sS "$BASE/evaluation/$(jq -r .evaluationId evaluation.json)"
```

### Limites

| Limite | Valeur |
|--------|--------|
| Parcelles par site (`identifiants[]`) | 60 |
| Taille d'une requête | 2 Mo |
| Débit | 100 requêtes/minute par IP |
| Cache d'enrichissement | 24 h par site (rejouer un site identique est immédiat) |

Un site de plus de 60 parcelles est rejeté en `400`. Ne le découpez pas en plusieurs appels :
chaque appel produit un site distinct, avec sa propre surface agrégée et sa propre parcelle
prédominante (celle qui porte les zonages et les risques), donc des indices différents.
Signalez-nous le cas, la limite peut être revue.

---

## Personnalisation

### Taille de l'iframe

Hauteur recommandée : **900px minimum** pour une expérience optimale

```html
<iframe 
  style="width: 100%; height: 900px; border: none;"
>
```

### Style et apparence

Le fichier exemple utilise le Design System de l'État (DSFR). Vous pouvez :

- Garder le DSFR pour une cohérence avec les sites de l'État
- Remplacer par votre propre CSS
- Intégrer dans votre framework CSS existant

### Paramètres d'URL

Construction de l'URL avec paramètres :

```javascript
const params = new URLSearchParams({
  integrator: 'demo',
  callbackUrl: 'https://votre-site.fr',
  callbackLabel: 'Retour'
});

const iframeUrl = `https://mutafriches.beta.gouv.fr/iframe?${params}`;
```

## 🛡️ Sécurité

### Vérification de l'origine

**Toujours vérifier l'origine des messages** pour la sécurité :

```javascript
window.addEventListener('message', (event) => {
  // Liste des origines autorisées
  const allowedOrigins = [
    "https://mutafriches.beta.gouv.fr",
    "http://localhost:3000" // Pour le développement uniquement
  ];
  
  if (!allowedOrigins.includes(event.origin)) {
    console.warn('Message rejeté - origine non autorisée:', event.origin);
    return;
  }
  
  // Traiter le message en toute sécurité
  handleMessage(event.data);
});
```

### HTTPS obligatoire

En production :

- Votre page d'intégration doit être en HTTPS
- L'URL de callback doit être en HTTPS

## 🧪 Test et débogage

### Console du navigateur

Ouvrez la console (F12) pour voir :

- Les messages échangés
- Les erreurs éventuelles
- Les logs de debug

### Mode debug

Ajoutez des logs pour suivre la communication :

```javascript
window.addEventListener('message', (event) => {
  console.log('Message reçu:', {
    origin: event.origin,
    type: event.data.type,
    timestamp: new Date(event.data.timestamp),
    data: event.data
  });
});
```

### Problèmes courants

| Problème | Solution |
|----------|----------|
| Aucun message reçu | Vérifiez que vous utilisez l'intégrateur `"demo"` pour les tests |
| Erreur HTTPS | En production, l'URL de callback doit être en HTTPS |
| Iframe ne se charge pas | Vérifiez la connexion internet et l'URL de Mutafriches |
| Bouton callback absent | Le bouton apparaît uniquement à l'étape 3 après les résultats |
| Origine non autorisée (iframe) | Vérifiez que votre domaine est autorisé pour votre intégrateur |
| `403 Origin not allowed` sur `/enrichissement` | Déclarez votre domaine, ou vérifiez que l'en-tête `Origin` lui correspond exactement (`www.`, `https`) |
| `403 Origin required` en appel serveur | Ajoutez le header `Origin` avec l'origine déclarée (cf. « Appels serveur à serveur ») |
| `400 Maximum 60 parcelles par site` | Un site est limité à 60 parcelles ; contactez-nous plutôt que de découper le site |

## ✅ Checklist de mise en production

- [ ] J'ai testé avec l'intégrateur `"demo"`
- [ ] J'ai demandé mon identifiant d'intégrateur officiel
- [ ] Mon domaine est autorisé par Mutafriches (iframe) ou déclaré par mes soins (API)
- [ ] Mon URL de callback est en HTTPS
- [ ] Je vérifie l'origine des messages PostMessage
- [ ] J'ai configuré la gestion des résultats
- [ ] J'ai prévu la sauvegarde des évaluations

## 📁 Structure des exemples

```
/docs/integration/
├── README.md                           # Ce fichier
├── html/
│   └── integration-mutafriches.html    # Exemple HTML complet avec DSFR
└── react/
    ├── App.jsx                          # Composant React avec hook
    └── README.md                        # Documentation spécifique React
```

## 📞 Support

### Documentation

- Site web : [https://mutafriches.beta.gouv.fr](https://mutafriches.beta.gouv.fr)
- Documentation API (Swagger) : [https://mutafriches.beta.gouv.fr/api](https://mutafriches.beta.gouv.fr/api)

### Contact technique

Email : `contact@mutafriches.beta.gouv.fr`

Pour obtenir votre identifiant d'intégrateur, contactez-nous par mail afin d'échanger autour de vos besoins.

### Ressources complémentaires

- [Design System de l'État (DSFR)](https://www.systeme-de-design.gouv.fr/)
- [Documentation PostMessage MDN](https://developer.mozilla.org/fr/docs/Web/API/Window/postMessage)
