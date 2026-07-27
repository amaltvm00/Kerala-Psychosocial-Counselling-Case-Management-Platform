import React, { useState, useEffect } from 'react';
import {
  Wifi,
  WifiOff,
  Database,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  FileText,
  GitCompare,
} from 'lucide-react';
import { SupportedLocale } from '@/lib/i18n';
import {
  queueSessionNoteOffline,
  getLocalSessionNotes,
  syncQueuedSessionNotes,
  resolveNoteConflict,
} from '@/lib/offline-sync-engine';
import { QueuedSessionNote } from '@/lib/offline-db';

interface Props {
  currentLocale: SupportedLocale;
}

export function OfflineSessionNoteManager({ currentLocale }: Props) {
  const isMl = currentLocale === 'ml';

  // Network Connectivity State
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState<boolean>(false);

  // Local Notes Queue
  const [localNotes, setLocalNotes] = useState<QueuedSessionNote[]>([]);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);

  // New Note Form State
  const [caseId, setCaseId] = useState<string>('case-test-01');
  const [sessionDate, setSessionDate] = useState<string>(
    new Date().toISOString().substring(0, 10)
  );
  const [noteContent, setNoteContent] = useState<string>('');
  const [sessionDuration, setSessionDuration] = useState<number>(45);
  const [riskAssessment, setRiskAssessment] = useState<'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL'>('LOW');
  const [baseVersion] = useState<number>(1);

  // Conflict Resolution Modal State
  const [selectedConflictNote, setSelectedConflictNote] = useState<QueuedSessionNote | null>(null);
  const [mergedNoteText, setMergedNoteText] = useState<string>('');

  // Effective Connectivity status
  const effectiveOnline = isOnline && !simulatedOffline;

  // Monitor Browser Network State
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    refreshLocalQueue();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const refreshLocalQueue = async () => {
    const notes = await getLocalSessionNotes();
    setLocalNotes(notes);
  };

  // Submit New Session Note (Saved to Dexie IndexedDB queue)
  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;

    const caseNumbers: Record<string, string> = {
      'case-test-01': 'KPCMP-TVM-2026-0001',
      'case-test-02': 'KPCMP-TVM-2026-0002',
      'case-conflict-demo': 'KPCMP-EKM-2026-0003 (Conflict Demo Case)',
    };

    const newLocalNote = await queueSessionNoteOffline({
      localId: `note-loc-${Date.now()}`,
      caseId,
      caseNumber: caseNumbers[caseId] || 'KPCMP-TVM-2026-0001',
      counsellorId: 'usr-counsellor-tvm-01',
      counsellorName: 'TEST COUNSELLOR TVM',
      districtId: 'dist-tvm',
      sessionDate,
      noteContent,
      sessionDurationMinutes: Number(sessionDuration),
      riskAssessment,
      baseCaseVersion: caseId === 'case-conflict-demo' ? 1 : baseVersion, // Forced base 1 to trigger conflict on case-conflict-demo
    });

    setNoteContent('');
    setSyncStatusMsg(`Note saved locally to IndexedDB queue (${newLocalNote.localId}).`);
    await refreshLocalQueue();

    // Auto-sync if currently online
    if (effectiveOnline) {
      handleTriggerSync();
    }
  };

  // Trigger Sync for Queued Notes
  const handleTriggerSync = async () => {
    if (!effectiveOnline) {
      setSyncStatusMsg('Cannot sync while in Offline Mode. Switch to Online Mode first.');
      return;
    }

    setIsSyncing(true);
    setSyncStatusMsg('Syncing queued session notes with central KPCMP server...');

    try {
      const results = await syncQueuedSessionNotes('test.counsellor.tvm@kpcmp-test.kerala.gov.in');
      await refreshLocalQueue();

      const syncedCount = results.filter((r) => r.syncStatus === 'SYNCED').length;
      const conflictCount = results.filter((r) => r.syncStatus === 'CONFLICT').length;

      if (conflictCount > 0) {
        setSyncStatusMsg(`Sync completed: ${syncedCount} note(s) synced, ${conflictCount} conflict(s) flagged for manual counsellor review.`);
      } else {
        setSyncStatusMsg(`Sync completed successfully! ${syncedCount} session note(s) uploaded.`);
      }
    } catch (err: any) {
      setSyncStatusMsg(`Sync error: ${err.message}`);
    } finally {
      setIsSyncing(false);
    }
  };

  // Open Conflict Resolution Modal
  const openConflictResolver = (note: QueuedSessionNote) => {
    setSelectedConflictNote(note);
    const serverText = note.conflictDetails?.serverNoteContent || '';
    setMergedNoteText(`${serverText}\n\n--- MERGED COUNSELLOR DRAFT (OFFLINE NOTE) ---\n${note.noteContent}`);
  };

  // Resolve Conflict Action
  const handleResolveConflict = async (strategy: 'KEEP_LOCAL' | 'KEEP_SERVER' | 'MERGE') => {
    if (!selectedConflictNote) return;

    const success = await resolveNoteConflict(
      selectedConflictNote.localId,
      strategy,
      mergedNoteText,
      'test.counsellor.tvm@kpcmp-test.kerala.gov.in'
    );

    if (success) {
      setSyncStatusMsg(`Conflict resolved using ${strategy} strategy and logged in server audit log.`);
      setSelectedConflictNote(null);
      await refreshLocalQueue();
    } else {
      setSyncStatusMsg('Failed to resolve conflict on server.');
    }
  };

  return (
    <section className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 shadow-xl overflow-hidden my-8">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-teal-950 p-6 border-b border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-400 font-semibold text-xs uppercase tracking-wider mb-1">
            <Database className="w-4 h-4" />
            <span>Phase 5: Offline-Tolerant Session Note Sync & Conflict Engine</span>
          </div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <span>{isMl ? 'ഓഫ്‌ലൈൻ സെഷൻ കുറിപ്പുകളും സമന്വയ നിയന്ത്രണവും' : 'Offline Session Note Entry & Conflict Review'}</span>
          </h2>
          <p className="text-slate-400 text-xs mt-1 max-w-2xl">
            Client-side IndexedDB local queue (Dexie.js) for rural PHC/CHC field counsellors with automatic reconnection sync and audited manual conflict resolution.
          </p>
        </div>

        {/* Connectivity Status Badge & Simulated Offline Toggle */}
        <div className="flex flex-col items-end space-y-2">
          <div
            className={`flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs font-bold border shadow-md ${
              effectiveOnline
                ? 'bg-emerald-950/80 text-emerald-300 border-emerald-600'
                : 'bg-amber-950/80 text-amber-300 border-amber-600 animate-pulse'
            }`}
          >
            {effectiveOnline ? (
              <>
                <Wifi className="w-4 h-4 text-emerald-400" />
                <span>ONLINE — Connected to KPCMP Server</span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-amber-400" />
                <span>OFFLINE — Session Notes Will Queue in IndexedDB</span>
              </>
            )}
          </div>

          <button
            onClick={() => setSimulatedOffline(!simulatedOffline)}
            className="text-[11px] text-slate-400 hover:text-slate-200 underline flex items-center space-x-1"
          >
            <span>{simulatedOffline ? 'Disable Offline Simulation (Go Online)' : 'Simulate Low-Connectivity / Offline Field Mode'}</span>
          </button>
        </div>
      </div>

      {/* Main Container */}
      <div className="p-6 space-y-6">
        {/* Status Message */}
        {syncStatusMsg && (
          <div className="p-3 bg-slate-800 border border-slate-700 text-slate-200 rounded-lg text-xs flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{syncStatusMsg}</span>
            </div>
            <button onClick={() => setSyncStatusMsg(null)} className="text-slate-400 hover:text-white text-xs">
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Note Entry Form */}
          <div className="bg-slate-800/60 p-5 rounded-lg border border-slate-700 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-700/80 pb-2">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-400" />
                <span>Counsellor Session Note Entry</span>
              </h3>
              <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded border border-emerald-800">
                IndexedDB Auto-Save
              </span>
            </div>

            <form onSubmit={handleSaveNote} className="space-y-3">
              <div>
                <label className="block text-slate-300 text-xs font-semibold mb-1">Select Active Case</label>
                <select
                  value={caseId}
                  onChange={(e) => setCaseId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-md text-xs text-white p-2"
                >
                  <option value="case-test-01">KPCMP-TVM-2026-0001 (Normal Case - Version 1)</option>
                  <option value="case-test-02">KPCMP-TVM-2026-0002 (Normal Case - Version 1)</option>
                  <option value="case-conflict-demo">KPCMP-EKM-2026-0003 (🔥 Trigger Conflict Demo - Server Version 3)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 text-xs font-semibold mb-1">Session Date</label>
                  <input
                    type="date"
                    value={sessionDate}
                    onChange={(e) => setSessionDate(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-md text-xs text-white p-2"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 text-xs font-semibold mb-1">Duration (Mins)</label>
                  <input
                    type="number"
                    value={sessionDuration}
                    onChange={(e) => setSessionDuration(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-md text-xs text-white p-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 text-xs font-semibold mb-1">Risk Assessment</label>
                <select
                  value={riskAssessment}
                  onChange={(e) => setRiskAssessment(e.target.value as any)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-md text-xs text-white p-2"
                >
                  <option value="LOW">LOW RISK</option>
                  <option value="MODERATE">MODERATE RISK</option>
                  <option value="HIGH">HIGH RISK</option>
                  <option value="CRITICAL">CRITICAL RISK</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 text-xs font-semibold mb-1">Session Clinical Note Content</label>
                <textarea
                  rows={4}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Enter clinical note observations, client mental state, psychosocial interventions applied..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-md text-xs text-white p-2.5 focus:ring-1 focus:ring-emerald-500 font-sans"
                />
              </div>

              <div className="pt-2 flex items-center justify-between">
                <span className="text-[11px] text-slate-400">
                  {effectiveOnline ? 'Status: Online (Will Sync Immediately)' : 'Status: Offline (Queued in IndexedDB)'}
                </span>

                <button
                  type="submit"
                  disabled={!noteContent.trim()}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-md shadow-md transition-colors flex items-center space-x-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Save Session Note</span>
                </button>
              </div>
            </form>
          </div>

          {/* Local IndexedDB Notes Queue */}
          <div className="bg-slate-800/60 p-5 rounded-lg border border-slate-700 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-700/80 pb-2">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Database className="w-4 h-4 text-teal-400" />
                <span>Local IndexedDB Queue ({localNotes.length})</span>
              </h3>

              <button
                onClick={handleTriggerSync}
                disabled={isSyncing || !effectiveOnline}
                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-semibold rounded-md shadow transition-colors flex items-center space-x-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Sync Queue Now</span>
              </button>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {localNotes.length === 0 ? (
                <div className="text-slate-400 text-xs text-center py-10 bg-slate-900/40 rounded border border-dashed border-slate-800">
                  IndexedDB local queue is empty. Session notes created will appear here.
                </div>
              ) : (
                localNotes.map((note) => (
                  <div
                    key={note.localId}
                    className={`p-3.5 rounded-lg border text-xs space-y-2 transition-all ${
                      note.syncStatus === 'CONFLICT'
                        ? 'bg-rose-950/80 border-rose-700 text-rose-100'
                        : note.syncStatus === 'SYNCED'
                        ? 'bg-slate-900/80 border-teal-800/60 text-slate-300'
                        : 'bg-slate-900/90 border-slate-700 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-xs font-semibold text-teal-300">{note.caseNumber}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                            note.syncStatus === 'CONFLICT'
                              ? 'bg-rose-900 text-rose-200 animate-pulse'
                              : note.syncStatus === 'SYNCED'
                              ? 'bg-teal-950 text-teal-300 border border-teal-800'
                              : 'bg-amber-950 text-amber-300 border border-amber-800'
                          }`}
                        >
                          {note.syncStatus}
                        </span>
                      </div>

                      <span className="text-slate-400 text-[10px]">{note.sessionDate}</span>
                    </div>

                    <p className="text-slate-300 text-xs line-clamp-2 italic font-sans">"{note.noteContent}"</p>

                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-800/80">
                      <span className="text-slate-400">Duration: {note.sessionDurationMinutes}m | Risk: {note.riskAssessment}</span>

                      {note.syncStatus === 'CONFLICT' && (
                        <button
                          onClick={() => openConflictResolver(note)}
                          className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded text-[11px] flex items-center space-x-1"
                        >
                          <GitCompare className="w-3.5 h-3.5" />
                          <span>Review Conflict</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* SIDE-BY-SIDE CONFLICT RESOLUTION MODAL                                    */}
        {/* ========================================================================= */}
        {selectedConflictNote && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-rose-800 rounded-xl shadow-2xl max-w-3xl w-full p-6 space-y-4">
              <div className="flex items-start justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center space-x-2 text-rose-400">
                  <AlertTriangle className="w-5 h-5" />
                  <h3 className="text-base font-bold text-white">Manual Session Note Conflict Resolution</h3>
                </div>
                <button
                  onClick={() => setSelectedConflictNote(null)}
                  className="text-slate-400 hover:text-white text-xs px-2 py-1 bg-slate-800 rounded"
                >
                  ✕
                </button>
              </div>

              <div className="p-3 bg-rose-950/80 border border-rose-800 text-rose-200 text-xs rounded-lg space-y-1">
                <p className="font-bold flex items-center gap-1 text-rose-300">
                  ⚠️ CONCURRENT MODIFICATION DETECTED ON SERVER
                </p>
                <p className="text-slate-300">
                  This case ({selectedConflictNote.caseNumber}) was edited on the central server while you were offline.
                  KPCMP rules prohibit silent overwrites. Review both versions below and select an explicit resolution strategy.
                </p>
              </div>

              {/* Side-by-Side Comparison Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Local Offline Draft */}
                <div className="p-3 bg-slate-800/80 border border-slate-700 rounded-md space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-700 pb-1.5">
                    <span className="text-xs font-bold text-amber-300">Your Local Offline Draft</span>
                    <span className="text-[10px] text-slate-400 font-mono">Base Ver: {selectedConflictNote.baseCaseVersion}</span>
                  </div>
                  <p className="text-slate-200 text-xs whitespace-pre-wrap font-sans bg-slate-900 p-2.5 rounded min-h-[100px]">
                    {selectedConflictNote.noteContent}
                  </p>
                </div>

                {/* Server Central Version */}
                <div className="p-3 bg-slate-800/80 border border-slate-700 rounded-md space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-700 pb-1.5">
                    <span className="text-xs font-bold text-teal-300">Central Server Version</span>
                    <span className="text-[10px] text-slate-400 font-mono">Server Ver: {selectedConflictNote.conflictDetails?.serverVersion || 3}</span>
                  </div>
                  <p className="text-slate-200 text-xs whitespace-pre-wrap font-sans bg-slate-900 p-2.5 rounded min-h-[100px]">
                    {selectedConflictNote.conflictDetails?.serverNoteContent || 'Server note version 3 updated during offline period.'}
                  </p>
                </div>
              </div>

              {/* Merge Text Editor Area */}
              <div className="space-y-1">
                <label className="block text-slate-300 text-xs font-semibold">
                  Merged Combined Note Preview / Editor (Used if "Merge Notes" strategy chosen)
                </label>
                <textarea
                  rows={3}
                  value={mergedNoteText}
                  onChange={(e) => setMergedNoteText(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-md text-xs text-white p-2 font-mono"
                />
              </div>

              {/* Resolution Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => handleResolveConflict('KEEP_LOCAL')}
                  className="w-full sm:w-auto px-3.5 py-1.5 bg-amber-700 hover:bg-amber-600 text-white text-xs font-medium rounded shadow transition-colors"
                >
                  Keep My Local Draft
                </button>

                <button
                  type="button"
                  onClick={() => handleResolveConflict('KEEP_SERVER')}
                  className="w-full sm:w-auto px-3.5 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium rounded shadow transition-colors"
                >
                  Accept Server Version
                </button>

                <button
                  type="button"
                  onClick={() => handleResolveConflict('MERGE')}
                  className="w-full sm:w-auto px-4 py-1.5 bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold rounded shadow transition-colors flex items-center justify-center space-x-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Save Merged Notes & Log Audit</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
