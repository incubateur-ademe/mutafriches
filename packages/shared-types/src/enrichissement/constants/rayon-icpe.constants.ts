// Rayon de la règle ICPE (risques technologiques et pré-sélection pollution), en mètres
export const RAYON_ICPE_DEFAUT_METRES = 500;

// Rayons proposés hors production pour comparer les effets de seuil (ADR-0057)
export const RAYONS_ICPE_TEST_METRES = [100, 500, 1000] as const;

export type RayonIcpeTest = (typeof RAYONS_ICPE_TEST_METRES)[number];

export function estRayonIcpeTest(valeur: number): valeur is RayonIcpeTest {
  return (RAYONS_ICPE_TEST_METRES as readonly number[]).includes(valeur);
}
