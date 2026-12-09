import { Link } from "react-router-dom";
import { ROUTES } from "../../../shared/config/routes.config";
import { DsfrAccordion } from "../../../shared/components/dsfr/DsfrAccordion";
import { PageDocumentation } from "../components/PageDocumentation";
import { EtapeTutoriel } from "../components/EtapeTutoriel";
import { TexteTutoriel } from "../components/TexteTutoriel";
import {
  ETAPES_TUTORIEL_QGIS,
  QUESTIONS_TUTORIEL_QGIS,
  URL_FICHIER_TEST_QGIS,
  URL_STANDARD_CNIG,
  URL_TELECHARGEMENT_EXTENSION,
  VERSION_QGIS_TESTEE,
} from "../data/tutoriel-qgis";

const CONTACT = "contact@mutafriches.beta.gouv.fr";

// Étapes puis questions fréquentes, dans l'ordre de la page
const SOMMAIRE = [
  ...ETAPES_TUTORIEL_QGIS.map((etape, index) => ({
    id: etape.id,
    label: `${index + 1}. ${etape.titre}`,
  })),
  { id: "questions", label: "Questions fréquentes" },
];

export function TutorielQgisPage() {
  return (
    <PageDocumentation
      id="tutoriel-qgis"
      titre="Utiliser l'extension QGIS"
      libelleFil="Extension QGIS"
      chapo="Comparez les résultats sur plusieurs sites en friche de votre territoire sans quitter votre SIG, et identifiez plus facilement les opportunités pour construire votre stratégie territoriale."
      sommaire={SOMMAIRE}
    >
      <div className="fr-callout fr-mb-6w">
        <p className="fr-callout__title fr-h6">Prérequis</p>
        <ul className="fr-callout__text fr-text--md fr-pl-3w">
          <li>QGIS {VERSION_QGIS_TESTEE} ou plus récent, et une connexion Internet.</li>
          <li>
            Un inventaire de sites au{" "}
            <a
              href={URL_STANDARD_CNIG}
              target="_blank"
              rel="noopener noreferrer"
              title="Standard CNIG Friches - nouvelle fenêtre"
            >
              standard CNIG Friches
            </a>
            .
          </li>
          <li>
            Pour un premier essai : un{" "}
            <a href={URL_FICHIER_TEST_QGIS} download>
              fichier exemple de 5 sites réels
            </a>{" "}
            (Montereau-Fault-Yonne, CSV), prêt à être analysé.
          </li>
        </ul>
        <a
          className="fr-btn fr-icon-download-line fr-btn--icon-left"
          href={URL_TELECHARGEMENT_EXTENSION}
          download
        >
          Télécharger l'extension (ZIP)
        </a>
      </div>

      {ETAPES_TUTORIEL_QGIS.map((etape, index) => (
        <EtapeTutoriel key={etape.id} numero={index + 1} etape={etape} />
      ))}

      <section id="questions" className="fr-mb-6w" aria-labelledby="questions-titre">
        <h2 id="questions-titre" className="fr-h3">
          Questions fréquentes
        </h2>
        <div className="fr-accordions-group">
          {QUESTIONS_TUTORIEL_QGIS.map(({ id, question, reponse }) => (
            <DsfrAccordion key={id} id={`question-${id}`} title={question}>
              <p className="fr-mb-0">
                <TexteTutoriel paragraphe={reponse} />
              </p>
            </DsfrAccordion>
          ))}
        </div>
      </section>

      <p className="fr-mt-4w">
        Une question, un inventaire volumineux ou un format particulier ?
        <br />
        Écrivez-nous à <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        <br />
        Pour intégrer Mutafriches à vos propres outils, consultez la{" "}
        <Link to={ROUTES.DOCUMENTATION_API}>documentation de l'API</Link>.
      </p>
    </PageDocumentation>
  );
}
