import { evaluations } from "./schemas/evaluations.schema";
import { evenements_utilisateur, typeEvenementEnum } from "./schemas/evenements.schema";
import { enrichissements } from "./schemas/enrichissements.schema";
import { sites } from "./schemas/sites.schema";
import { rawBpe } from "./schemas/raw-bpe.schema";
import { rawImportsLog } from "./schemas/raw-imports-log.schema";
import { rawTransportStops } from "./schemas/raw-transport-stops.schema";
import { rawAdemeSitesPollues } from "./schemas/raw-ademe-sites-pollues.schema";
import { epci } from "./schemas/epci.schema";
import { communes } from "./schemas/communes.schema";
import { rawIteFret } from "./schemas/raw-ite-fret.schema";
import { rawLovac } from "./schemas/raw-lovac.schema";
import { rawZonageAbc } from "./schemas/raw-zonage-abc.schema";
import { rawIcu } from "./schemas/raw-icu.schema";
import { rawReseauxChaleur } from "./schemas/raw-reseaux-chaleur.schema";
import { rawQpv } from "./schemas/raw-qpv.schema";
import { rawZonesContrainteEnr } from "./schemas/raw-zones-contrainte-enr.schema";
import { rawZae } from "./schemas/raw-zae.schema";
import { rawParcellesPersonnesMorales } from "./schemas/raw-parcelles-personnes-morales.schema";
import { apiHealthSnapshots } from "./schemas/api-health-snapshots.schema";
import { partenaires } from "./schemas/partenaires.schema";
import { partenaireSites } from "./schemas/partenaire-sites.schema";
import { cacheBdnbParcelles } from "./schemas/cache-bdnb-parcelles.schema";
import { attributaireSites } from "./schemas/attributaire-sites.schema";
import { integrateurs } from "./schemas/integrateurs.schema";

// Export individuel pour drizzle-kit
export {
  evaluations,
  evenements_utilisateur,
  typeEvenementEnum,
  enrichissements,
  sites,
  rawBpe,
  rawImportsLog,
  rawTransportStops,
  rawAdemeSitesPollues,
  epci,
  communes,
  rawIteFret,
  rawLovac,
  rawZonageAbc,
  rawIcu,
  rawReseauxChaleur,
  rawQpv,
  rawZonesContrainteEnr,
  rawZae,
  rawParcellesPersonnesMorales,
  apiHealthSnapshots,
  partenaires,
  partenaireSites,
  cacheBdnbParcelles,
  attributaireSites,
  integrateurs,
};

// Export groupé pour drizzle ORM
export const schema = {
  evaluations,
  evenements_utilisateur,
  enrichissements,
  sites,
  rawBpe,
  rawImportsLog,
  rawTransportStops,
  rawAdemeSitesPollues,
  epci,
  communes,
  rawIteFret,
  rawLovac,
  rawZonageAbc,
  rawIcu,
  rawReseauxChaleur,
  rawQpv,
  rawZonesContrainteEnr,
  rawZae,
  rawParcellesPersonnesMorales,
  apiHealthSnapshots,
  partenaires,
  partenaireSites,
  cacheBdnbParcelles,
  attributaireSites,
  integrateurs,
};
