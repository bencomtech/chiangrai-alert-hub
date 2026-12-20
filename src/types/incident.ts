export type IncidentType = 'hotspot' | 'water_quality' | 'flood';
export type IncidentStatus = 'pending' | 'accepted' | 'resolved';
export type RiskLevel = 'low' | 'medium' | 'high';
export type Role = 'citizen' | 'officer' | 'admin';

export interface Incident {
  id: string;
  code: string;
  type: IncidentType;
  title: string;
  district: string;
  subdistrict: string;
  coordinates: [number, number];
  riskLevel: RiskLevel;
  source: string;
  assignedTo: string;
  status: IncidentStatus;
  description: string;
  reportedAt: string;
  acceptedAt?: string;
  resolvedAt?: string;
  evidenceImage?: string; // photo from the reporter
  resolutionImage?: string; // photo from the officer who closed it
  mine?: boolean;
}

export interface SessionUser {
  id: string;
  displayName: string;
  pictureUrl?: string;
  role: Role;
  areas: Area[];
}

export interface Area {
  district: string;
  subdistrict?: string; // undefined = whole district
}

export interface Reading {
  kind: 'pm25' | 'water_level';
  stationId: string;
  name: string;
  coordinates: [number, number];
  value: number | null;
  level: RiskLevel;
  observedAt: string;
  distanceKm: number;
}

export interface WaterStatus {
  district: string;
  subdistrict: string;
  level: RiskLevel;
  note: string;
  updatedAt: string;
}

export interface RiverStationArsenic {
  stationId: string;
  river: string;
  location: string;
  // Published text, e.g. "<0.010" = below detection limit; null = not sampled
  arsenic: string | null;
  // YYYY-MM of the latest sample, or null if the station has no result
  month: string | null;
  level: RiskLevel | null;
  district: string;
  // Distance from the visitor to the district centre (stations publish no coordinates)
  distanceKm: number;
}

export interface RiverQuality {
  month: string;
  round: number;
  reportDate: string | null;
  stale: boolean;
  // Up to three stations nearest the visitor
  nearby: RiverStationArsenic[];
  // True when no station is within reach of the visitor's area
  nearbyIsFar: boolean;
  // Stations near the visitor that have no sample this year
  notSampled: RiverStationArsenic[];
  // Stations over the 0.01 mg/L standard in the latest round
  exceeding: RiverStationArsenic[];
  stationsChecked: number;
}

export interface EnvironmentSnapshot {
  riverQuality: RiverQuality | null;
  pm25: Reading | null;
  waterLevels: Reading[];
  waterStatus: WaterStatus[];
  sources: { source: string; lastRunAt: string; ok: boolean; message?: string }[];
}

export interface ManagedUser extends SessionUser {
  createdAt: string;
  lastLoginAt: string;
}
