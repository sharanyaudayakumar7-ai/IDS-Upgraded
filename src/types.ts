export type UserRole = 'Admin' | 'Analyst' | 'Viewer';

export interface User {
  uid: string;
  email: string;
  displayName: string | null;
  photoURL: string | null;
  role: UserRole;
  createdAt: number;
}

export type ThreatSeverity = 'Low' | 'Medium' | 'High' | 'Critical';
export type AttackType = 'DoS' | 'Probe' | 'R2L' | 'U2R';
export type TrafficType = 'Normal' | 'Attack';

export interface TrafficRecord {
  id: string;
  timestamp: number;
  sourceIp: string;
  destIp: string;
  protocol: string;
  bytes: number;
  type: TrafficType;
  confidenceScore?: number; // 0-100
  attackType?: AttackType;
  severity?: ThreatSeverity;
  isFlagged: boolean;
  explanation?: string;
}

export interface Alert {
  id: string;
  trafficId: string;
  timestamp: number;
  attackType: AttackType;
  severity: ThreatSeverity;
  sourceIp: string;
  resolved: boolean;
  actionTaken?: string;
  enforcementMode?: 'simulation' | 'firewall';
  blockStatus?: 'blocked' | 'simulated' | 'allowlisted' | 'failed' | 'unblocked';
}

export interface BlockedIpRecord {
  id: string;
  ip: string;
  status: 'active' | 'unblocked';
  trigger: 'auto' | 'manual';
  enforcementMode: 'simulation' | 'firewall';
  enforcementConfirmed: boolean;
  enforcementMessage: string;
  attackType?: AttackType | null;
  severity?: ThreatSeverity | null;
  reason: string;
  blockedAt: number;
  lastAttemptAt: number;
  attemptCount: number;
  unblockedAt?: number;
  unblockedBy?: string;
  alertId?: string;
}