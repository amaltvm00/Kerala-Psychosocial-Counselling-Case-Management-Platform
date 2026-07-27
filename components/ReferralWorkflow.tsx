/**
 * KPCMP Referral Workflow & SLA Monitoring UI Dashboard Component
 * Designed for District Coordinators & Counsellors to raise referrals, transition statuses,
 * configure SLAs, and monitor SLA non-compliance breaches in real time.
 */

import React, { useState, useEffect } from 'react';
import { SupportedLocale } from '@/lib/i18n';
import {
  Share2,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  Send,
  PlusCircle,
  History,
  ShieldAlert,
  Settings,
} from 'lucide-react';

interface ReferralWorkflowProps {
  currentLocale: SupportedLocale;
  activeBearerToken?: string | null;
}

export const ReferralWorkflow: React.FC<ReferralWorkflowProps> = ({ currentLocale, activeBearerToken }) => {
  const isMl = currentLocale === 'ml';

  // State
  const [referrals, setReferrals] = useState<any[]>([]);
  const [metrics, setMetrics] = useState<any>({
    totalCount: 0,
    raisedCount: 0,
    acceptedCount: 0,
    completedCount: 0,
    declinedCount: 0,
    slaBreachedCount: 0,
  });
  const [systemSlaHours, setSystemSlaHoursState] = useState<number>(72);
  const [editingSlaHours, setEditingSlaHours] = useState<number>(72);

  // Form State for raising referral
  const [caseId, setCaseId] = useState<string>('case-test-01');
  const [destinationType, setDestinationType] = useState<'INSTITUTION' | 'EXTERNAL'>('INSTITUTION');
  const [toInstitutionName, setToInstitutionName] = useState<string>('TEST DMHP CENTRE THIRUVANANTHAPURAM');
  const [toExternalEntity, setToExternalEntity] = useState<string>('Tele-MANAS Kerala Helpline (14416)');
  const [reason, setReason] = useState<string>('');

  // Status transition modal / inline state
  const [selectedRefForTransition, setSelectedRefForTransition] = useState<any | null>(null);
  const [transitionStatus, setTransitionStatus] = useState<string>('ACCEPTED');
  const [transitionReason, setTransitionReason] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const token = activeBearerToken || 'test.coordinator.tvm@kpcmp-test.kerala.gov.in';

  // Load Referrals & Metrics
  const fetchReferrals = async () => {
    try {
      const res = await fetch('/api/referrals', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setReferrals(data.referrals || []);
        if (data.metrics) setMetrics(data.metrics);
        if (data.systemSlaHours) {
          setSystemSlaHoursState(data.systemSlaHours);
          setEditingSlaHours(data.systemSlaHours);
        }
      }
    } catch (_e) {
      // Ignored for dev
    }
  };

  useEffect(() => {
    fetchReferrals();
  }, [token]);

  // Raise New Referral
  const handleRaiseReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErrorMessage('Please provide a clinical reason for raising the referral.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const payload = {
        caseId,
        toInstitutionId: destinationType === 'INSTITUTION' ? 'inst-dmhp-tvm' : undefined,
        toInstitutionName: destinationType === 'INSTITUTION' ? toInstitutionName : undefined,
        toExternalEntity: destinationType === 'EXTERNAL' ? toExternalEntity : undefined,
        reason,
      };

      const res = await fetch('/api/referrals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to raise referral');

      setSuccessMessage('✅ Referral successfully raised with auto-calculated SLA due date!');
      setReason('');
      fetchReferrals();
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Status Transition
  const handleTransitionStatus = async () => {
    if (!selectedRefForTransition || !transitionReason.trim()) {
      setErrorMessage('A mandatory reason is required for state transitions.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/referrals/${selectedRefForTransition.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          toStatus: transitionStatus,
          reason: transitionReason,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Status transition rejected');

      setSelectedRefForTransition(null);
      setTransitionReason('');
      setSuccessMessage(`✅ Referral status updated to ${transitionStatus}`);
      fetchReferrals();
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Update Configurable SLA Setting
  const handleUpdateSlaSetting = async () => {
    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/admin/settings/sla', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ slaHours: editingSlaHours }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update SLA setting');

      setSystemSlaHoursState(data.slaHours);
      setSuccessMessage(`✅ Default SLA updated to ${data.slaHours} hours!`);
      fetchReferrals();
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-8 backdrop-blur-sm">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Share2 className="w-6 h-6 text-sky-400" />
            <h2 className="text-xl font-semibold text-slate-100">
              {isMl ? 'റെഫറൽ വർക്ക്ഫ്ലോ & SLA നിരീക്ഷണം' : 'Referral Workflow & District SLA Dashboard'}
            </h2>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            {isMl
              ? 'കേസുകൾ മറ്റ് സ്ഥാപനങ്ങൾക്കോ ടെലി-മാനസിനോ കൈമാറുക'
              : 'Inter-facility, DMHP, and Tele-MANAS referrals with real-time SLA breach detection.'}
          </p>
        </div>

        {/* Configurable SLA Hours Widget */}
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800">
          <Settings className="w-4 h-4 text-slate-400" />
          <div className="text-xs">
            <span className="text-slate-400 block">Default SLA Window:</span>
            <span className="font-mono text-slate-200 font-semibold">{systemSlaHours} Hours</span>
          </div>

          <div className="flex items-center gap-1 ml-2">
            <input
              type="number"
              value={editingSlaHours}
              onChange={(e) => setEditingSlaHours(Number(e.target.value))}
              className="w-16 px-2 py-1 bg-slate-900 border border-slate-700 rounded text-xs font-mono text-slate-100"
            />
            <button
              onClick={handleUpdateSlaSetting}
              className="px-2 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded text-[10px] font-semibold"
            >
              Set
            </button>
          </div>
        </div>
      </div>

      {/* SLA Breach Alert Notification Banner for District Coordinators */}
      {metrics.slaBreachedCount > 0 && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-center justify-between gap-4 animate-pulse">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-6 h-6 text-rose-400 shrink-0" />
            <div>
              <span className="font-bold text-rose-200">
                DISTRICT COORDINATOR ALERT: {metrics.slaBreachedCount} Non-Compliant Referral(s) Past SLA Due Date!
              </span>
              <p className="text-xs text-rose-300/80 mt-0.5">
                Immediate action or escalation required for pending referrals exceeding the {systemSlaHours}h resolution SLA.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
          <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider block">Total Referrals</span>
          <span className="text-xl font-bold font-mono text-slate-100">{metrics.totalCount}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
          <span className="text-[11px] font-mono text-sky-400 uppercase tracking-wider block">Raised</span>
          <span className="text-xl font-bold font-mono text-sky-400">{metrics.raisedCount}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
          <span className="text-[11px] font-mono text-indigo-400 uppercase tracking-wider block">Accepted</span>
          <span className="text-xl font-bold font-mono text-indigo-400">{metrics.acceptedCount}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
          <span className="text-[11px] font-mono text-emerald-400 uppercase tracking-wider block">Completed</span>
          <span className="text-xl font-bold font-mono text-emerald-400">{metrics.completedCount}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
          <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider block">Declined</span>
          <span className="text-xl font-bold font-mono text-slate-400">{metrics.declinedCount}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-950 border border-rose-500/30 space-y-1 bg-rose-500/5">
          <span className="text-[11px] font-mono text-rose-400 uppercase tracking-wider block">SLA Breached</span>
          <span className="text-xl font-bold font-mono text-rose-400">{metrics.slaBreachedCount}</span>
        </div>
      </div>

      {/* Success / Error Alerts */}
      {successMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
          {successMessage}
        </div>
      )}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-mono">
          {errorMessage}
        </div>
      )}

      {/* SECTION 1: Raise Referral Form */}
      <form onSubmit={handleRaiseReferral} className="p-5 rounded-xl bg-slate-950 border border-slate-800 space-y-5">
        <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3">
          <PlusCircle className="w-5 h-5 text-sky-400" />
          <h3 className="text-sm font-semibold text-slate-200">Raise New Referral from Case</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Select Case */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Select Active Case File</label>
            <select
              value={caseId}
              onChange={(e) => setCaseId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 font-mono focus:outline-none focus:border-sky-500"
            >
              <option value="case-test-01">KPCMP-TVM-2026-0001 (Client Alpha - PHC TVM)</option>
              <option value="case-test-02">KPCMP-TVM-2026-0002 (Client Beta - School Cell)</option>
              <option value="case-test-03">KPCMP-EKM-2026-0003 (Client Gamma - PHC EKM)</option>
            </select>
          </div>

          {/* Target Type Toggle */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Referral Destination Type</label>
            <div className="flex items-center gap-2 p-1 bg-slate-900 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setDestinationType('INSTITUTION')}
                className={`flex-1 py-1.5 px-3 rounded text-xs font-medium transition-all ${
                  destinationType === 'INSTITUTION' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Internal Institution
              </button>
              <button
                type="button"
                onClick={() => setDestinationType('EXTERNAL')}
                className={`flex-1 py-1.5 px-3 rounded text-xs font-medium transition-all ${
                  destinationType === 'EXTERNAL' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                External Entity (Tele-MANAS/NGO)
              </button>
            </div>
          </div>

          {/* Destination Field */}
          {destinationType === 'INSTITUTION' ? (
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-medium text-slate-400">Target Institution / Centre</label>
              <input
                type="text"
                value={toInstitutionName}
                onChange={(e) => setToInstitutionName(e.target.value)}
                placeholder="e.g. DMHP Centre Thiruvananthapuram"
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              />
            </div>
          ) : (
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-medium text-slate-400">
                External Entity Name (Tele-MANAS, NGO, Medical College Hospital)
              </label>
              <input
                type="text"
                value={toExternalEntity}
                onChange={(e) => setToExternalEntity(e.target.value)}
                placeholder="e.g. Tele-MANAS Kerala Helpline (14416) / NIMHANS Psychiatry OPD"
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              />
            </div>
          )}

          {/* Clinical Reason */}
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs font-medium text-slate-400">Clinical Reason & Assessment Summary</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter detailed clinical reasons for referral..."
              rows={2}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-[11px] text-slate-500 font-mono">
            SLA Due Date will be auto-calculated ({systemSlaHours} hours from submission)
          </span>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-2"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Submit Referral</span>
          </button>
        </div>
      </form>

      {/* SECTION 2: Active Referrals List */}
      <div className="space-y-4">
        <h3 className="text-sm font-medium uppercase tracking-wider text-slate-400 flex items-center gap-2">
          <Clock className="w-4 h-4 text-sky-400" />
          <span>District Referrals & SLA Compliance Monitor</span>
        </h3>

        <div className="space-y-3">
          {referrals.map((ref) => {
            const isBreached = ref.slaInfo?.isBreached;

            return (
              <div
                key={ref.id}
                className={`p-4 rounded-xl border transition-all ${
                  isBreached
                    ? 'bg-rose-950/20 border-rose-500/50 ring-1 ring-rose-500/30'
                    : 'bg-slate-950 border-slate-800'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Info */}
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-bold text-sky-400">{ref.caseNumber}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        Status: {ref.status}
                      </span>

                      {/* SLA Compliance Badge */}
                      {isBreached ? (
                        <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1 animate-pulse">
                          <AlertTriangle className="w-3 h-3 text-rose-400" />
                          <span>SLA BREACHED ({ref.slaInfo?.hoursElapsed}h elapsed)</span>
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          <span>SLA Compliant ({ref.slaInfo?.hoursRemaining}h remaining)</span>
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-300 space-y-1">
                      <p>
                        <strong className="text-slate-400">Destination:</strong>{' '}
                        {ref.toInstitutionName || ref.toExternalEntity || 'Assigned Specialist'}
                      </p>
                      <p className="text-slate-400 line-clamp-2">
                        <strong className="text-slate-400">Reason:</strong> {ref.reason}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 text-[11px] font-mono text-slate-500 pt-1">
                      <span>Raised: {new Date(ref.raisedAt).toLocaleString()}</span>
                      <span>SLA Due: {new Date(ref.slaDueAt).toLocaleString()}</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col sm:flex-row items-end lg:items-center gap-2 shrink-0 border-t lg:border-t-0 border-slate-800/80 pt-3 lg:pt-0">
                    {ref.status === 'RAISED' && (
                      <button
                        onClick={() => {
                          setSelectedRefForTransition(ref);
                          setTransitionStatus('ACCEPTED');
                        }}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-xs font-semibold transition-colors flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Accept Referral</span>
                      </button>
                    )}

                    {(ref.status === 'RAISED' || ref.status === 'ACCEPTED') && (
                      <>
                        <button
                          onClick={() => {
                            setSelectedRefForTransition(ref);
                            setTransitionStatus('COMPLETED');
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold transition-colors flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mark Completed</span>
                        </button>
                        <button
                          onClick={() => {
                            setSelectedRefForTransition(ref);
                            setTransitionStatus('DECLINED');
                          }}
                          className="px-3 py-1.5 bg-rose-600/80 hover:bg-rose-500 text-white rounded text-xs font-semibold transition-colors flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Decline</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Status History Trail */}
                {ref.statusHistory && ref.statusHistory.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-800/60 space-y-1">
                    <span className="text-[10px] font-mono text-slate-500 uppercase flex items-center gap-1">
                      <History className="w-3 h-3" />
                      Workflow Transition Audit Trail
                    </span>
                    <div className="space-y-1">
                      {ref.statusHistory.map((h: any, idx: number) => (
                        <div key={idx} className="text-[11px] font-mono text-slate-400 flex items-center gap-2">
                          <span className="text-sky-400">{h.fromStatus} → {h.toStatus}</span>
                          <span>by {h.actorName}</span>
                          <span className="text-slate-500">"{h.reason}"</span>
                          <span className="text-slate-600 text-[10px]">{new Date(h.timestamp).toLocaleTimeString()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Transition Modal Prompt */}
      {selectedRefForTransition && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-md w-full space-y-4 shadow-2xl">
            <h4 className="text-sm font-semibold text-slate-200">
              Update Referral Status: <span className="text-sky-400">{transitionStatus}</span>
            </h4>
            <p className="text-xs text-slate-400">
              Rule #6 Requirement: Mandatory audit reason must be logged for every status change.
            </p>

            <textarea
              value={transitionReason}
              onChange={(e) => setTransitionReason(e.target.value)}
              placeholder="Enter mandatory transition reason (e.g., Client scheduled for intake / Services completed)..."
              rows={3}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none"
            />

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSelectedRefForTransition(null)}
                className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTransitionStatus}
                disabled={loading}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold"
              >
                Confirm Transition
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
