import { db, QueuedSessionNote } from './offline-db';

export interface SyncResult {
  localId: string;
  syncStatus: 'SYNCED' | 'CONFLICT' | 'FAILED';
  noteId?: string;
  message?: string;
  serverNoteContent?: string;
  serverVersion?: number;
}

/**
 * Enqueue a new session note draft locally in Dexie IndexedDB
 */
export async function queueSessionNoteOffline(
  note: Omit<QueuedSessionNote, 'id' | 'syncStatus' | 'createdAt'>
): Promise<QueuedSessionNote> {
  const queuedItem: QueuedSessionNote = {
    ...note,
    createdAt: new Date().toISOString(),
    syncStatus: 'QUEUED',
  };

  if (db) {
    const id = await db.queuedNotes.add(queuedItem);
    queuedItem.id = id as number;
  }

  return queuedItem;
}

/**
 * Fetch all local session note drafts from IndexedDB
 */
export async function getLocalSessionNotes(): Promise<QueuedSessionNote[]> {
  if (!db) return [];
  return await db.queuedNotes.orderBy('createdAt').reverse().toArray();
}

/**
 * Remove or clear a synced note from IndexedDB
 */
export async function removeLocalNote(localId: string): Promise<void> {
  if (!db) return;
  await db.queuedNotes.where('localId').equals(localId).delete();
}

/**
 * Process and sync queued session notes with the central KPCMP server API.
 */
export async function syncQueuedSessionNotes(authToken: string): Promise<SyncResult[]> {
  if (!db) return [];

  const queued = await db.queuedNotes.where('syncStatus').equals('QUEUED').toArray();
  const results: SyncResult[] = [];

  for (const item of queued) {
    // Mark as SYNCING locally
    await db.queuedNotes.update(item.id!, { syncStatus: 'SYNCING' });

    try {
      const response = await fetch('/api/session-notes/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          localId: item.localId,
          caseId: item.caseId,
          sessionDate: item.sessionDate,
          noteContent: item.noteContent,
          sessionDurationMinutes: item.sessionDurationMinutes,
          riskAssessment: item.riskAssessment,
          baseCaseVersion: item.baseCaseVersion,
          createdAt: item.createdAt,
        }),
      });

      const data = await response.json();

      if (response.ok && data.syncStatus === 'SYNCED') {
        // Successfully synced -> mark as SYNCED
        await db.queuedNotes.update(item.id!, { syncStatus: 'SYNCED' });
        results.push({
          localId: item.localId,
          syncStatus: 'SYNCED',
          noteId: data.noteId,
          message: 'Synced successfully to server.',
        });
      } else if (data.syncStatus === 'CONFLICT') {
        // Conflict detected -> update Dexie status to CONFLICT and record server note details for manual review
        await db.queuedNotes.update(item.id!, {
          syncStatus: 'CONFLICT',
          conflictDetails: {
            serverNoteContent: data.serverNote?.noteContent || 'Concurrent edit made by another counsellor on server.',
            serverUpdatedAt: data.serverNote?.updatedAt || new Date().toISOString(),
            serverVersion: data.serverVersion,
            detectedAt: new Date().toISOString(),
          },
        });

        results.push({
          localId: item.localId,
          syncStatus: 'CONFLICT',
          message: data.message || 'Conflict detected! Concurrent case edits present on server.',
          serverNoteContent: data.serverNote?.noteContent,
          serverVersion: data.serverVersion,
        });
      } else {
        // Server error -> revert status to QUEUED for retry
        await db.queuedNotes.update(item.id!, { syncStatus: 'QUEUED' });
        results.push({
          localId: item.localId,
          syncStatus: 'FAILED',
          message: data.error || 'Server error during sync attempt.',
        });
      }
    } catch (err: any) {
      // Network failure -> revert status to QUEUED for next reconnect attempt
      await db.queuedNotes.update(item.id!, { syncStatus: 'QUEUED' });
      results.push({
        localId: item.localId,
        syncStatus: 'FAILED',
        message: err.message || 'Network error during sync attempt.',
      });
    }
  }

  return results;
}

/**
 * Manually resolve conflict for a flagged note
 */
export async function resolveNoteConflict(
  localId: string,
  resolutionStrategy: 'KEEP_LOCAL' | 'KEEP_SERVER' | 'MERGE',
  mergedContent?: string,
  authToken?: string
): Promise<boolean> {
  if (!db) return false;

  const item = await db.queuedNotes.where('localId').equals(localId).first();
  if (!item) return false;

  try {
    const res = await fetch('/api/session-notes/resolve-conflict', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken || 'test.counsellor.tvm@kpcmp-test.kerala.gov.in'}`,
      },
      body: JSON.stringify({
        localId: item.localId,
        caseId: item.caseId,
        resolutionStrategy,
        finalNoteContent:
          resolutionStrategy === 'MERGE'
            ? mergedContent
            : resolutionStrategy === 'KEEP_LOCAL'
            ? item.noteContent
            : item.conflictDetails?.serverNoteContent,
        sessionDurationMinutes: item.sessionDurationMinutes,
        riskAssessment: item.riskAssessment,
        sessionDate: item.sessionDate,
      }),
    });

    const data = await res.json();
    if (res.ok && data.success) {
      // Remove or update Dexie record
      await removeLocalNote(localId);
      return true;
    }
  } catch (err) {
    console.error('Error resolving conflict:', err);
  }

  return false;
}
