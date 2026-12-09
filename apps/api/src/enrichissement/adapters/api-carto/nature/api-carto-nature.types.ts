// Réponse GeoJSON (FeatureCollection) du module Nature de l'API Carto
export interface ApiCartoNatureResponse {
  type: string;
  features: ApiCartoNatureFeature[];
  totalFeatures?: number;
  numberMatched?: number;
  numberReturned?: number;
  timeStamp?: string;
}

export interface ApiCartoNatureFeature {
  type: string;
  id: string;
  geometry: {
    type: string;
    coordinates: number[] | number[][] | number[][][] | number[][][][];
  };
  properties: Record<string, unknown>;
}
