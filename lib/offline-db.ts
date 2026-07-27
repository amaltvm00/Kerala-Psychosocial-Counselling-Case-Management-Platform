import Dexie, { type Table } from 'dexie';

export interface QueuedSessionNote {
  id?: number;
  localId: string;
  caseId: string;
  caseNumber: string;
  counsellorId: string;
  counsellorName: string;
  districtId: string;
  sessionDate: string;
  noteContent: string;
  sessionDurationMinutes: number;
  riskAssessment: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  baseCaseVersion: number;
  createdAt: string;
  syncStatus: 'QUEUED' | 'SYNCING' | 'SYNCED' | 'CONFLICT';
  conflictDetails?: {
    serverNoteContent?: string;
    serverUpdatedAt?: string;
    serverVersion?: number;
    detectedAt?: string;
  };
}

export class KpcmpOfflineDatabase extends Dexie {
  queuedNotes!: Table<QueuedSessionNote, number>;

  constructor() {
    super('KpcmpOfflineDB');
    this.version(1).stores({
      queuedNotes: '++id, localId, caseId, syncStatus, createdAt',
    });
  }
}

// Create singleton instance safely across browser & SSR environments
export const db = typeof window !== 'undefined' ? new KpcmpOfflineDatabase() : (null as any);
