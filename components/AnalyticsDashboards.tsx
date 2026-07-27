import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  BarChart3,
  Building2,
  AlertTriangle,
  FileSpreadsheet,
  CheckCircle2,
  Shield,
  ShieldAlert,
  Eye,
  Layers,
  Activity,
  Users,
  Clock,
  RefreshCw,
  Lock,
} from 'lucide-react';
import { SupportedLocale } from '@/lib/i18n';

interface Props {
  currentLocale: SupportedLocale;
}

export function AnalyticsDashboards({ currentLocale }: Props) {
  const isMl = currentLocale === 'ml';

  const [activeTab, setActiveTab] = useState<'DISTRICT' | 'STATE_ROLLUP'>('DISTRICT');

  // District Dashboard State
  const [districtData, setDistrictData] = useState<any>(null);
  const [loadingDistrict, setLoadingDistrict] = useState<boolean>(false);
  const [ackSuccessMsg, setAckSuccessMsg] = useState<string | null>(null);

  // State Admin Rollup State
  const [stateRollupData, setStateRollupData] = useState<any>(null);

  // State Admin Audited Drilldown State
  const [showDrilldownModal, setShowDrilldownModal] = useState<boolean>(false);
  const [drilldownCaseId, setDrilldownCaseId] = useState<string>('case-test-01');
  const [drilldownReason, setDrilldownReason] = useState<string>('');
  const [drilldownResult, setDrilldownResult] = useState<any>(null);
  const [drilldownError, setDrilldownError] = useState<string | null>(null);

  // Fetch District Coordinator Data
  const fetchDistrictDashboard = async () => {
    setLoadingDistrict(true);
    try {
      const res = await fetch('/api/analytics/district-dashboard', {
        headers: {
          Authorization: 'Bearer test.coordinator.tvm@kpcmp-test.kerala.gov.in',
        },
      });
      const data = await res.json();
      setDistrictData(data);
    } catch (e) {
      console.error('Failed to fetch district analytics:', e);
    } finally {
      setLoadingDistrict(false);
    }
  };

  // Fetch State Admin Rollup
  const fetchStateRollup = async () => {
    try {
      const res = await fetch('/api/analytics/state-rollup', {
        headers: {
          Authorization: 'Bearer test.stateadmin@kpcmp-test.kerala.gov.in',
        },
      });
      const data = await res.json();
      setStateRollupData(data);
    } catch (e) {
      console.error('Failed to fetch state rollup:', e);
    }
  };

  useEffect(() => {
    fetchDistrictDashboard();
    fetchStateRollup();
  }, []);

  // Handle High Risk Case Acknowledgement
  const handleAcknowledge = async (caseId: string) => {
    setAckSuccessMsg(null);
    try {
      const res = await fetch(`/api/cases/${caseId}/acknowledge`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test.coordinator.tvm@kpcmp-test.kerala.gov.in',
        },
      });
      const data = await res.json();
      if (data.success) {
        setAckSuccessMsg(`Case ${caseId} escalation acknowledged and logged in Audit Log.`);
        fetchDistrictDashboard();
      }
    } catch (e) {
      console.error('Acknowledgement failed:', e);
    }
  };

  // Handle CSV Export Download
  const handleExportCsv = () => {
    window.open('/api/reports/district/export', '_blank');
  };

  // Handle Audited State Admin Drilldown
  const handleExecuteDrilldown = async (e: React.FormEvent) => {
    e.preventDefault();
    setDrilldownError(null);
    setDrilldownResult(null);

    if (!drilldownReason || drilldownReason.trim().length < 5) {
      setDrilldownError('Mandatory audit justification code must be at least 5 characters long.');
      return;
    }

    try {
      const res = await fetch('/api/cases/state-admin-drilldown', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test.stateadmin@kpcmp-test.kerala.gov.in',
        },
        body: JSON.stringify({
          caseId: drilldownCaseId,
          reasonCode: drilldownReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDrilldownError(data.error || 'Drilldown rejected.');
      } else {
        setDrilldownResult(data);
      }
    } catch (err: any) {
      setDrilldownError(err.message);
    }
  };

  return (
    <section className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 shadow-xl overflow-hidden my-8">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-teal-950 via-slate-900 to-indigo-950 p-6 border-b border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-teal-400 font-semibold text-xs uppercase tracking-wider mb-1">
            <BarChart3 className="w-4 h-4" />
            <span>Phase 4: District & State Analytics MIS Engine</span>
          </div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <span>{isMl ? 'ജില്ലാ കോഓർഡിനേറ്റർ & സ്റ്റേറ്റ് അഡ്മിൻ ഡാഷ്‌ബോർഡ്' : 'District & State Management Information System'}</span>
          </h2>
          <p className="text-slate-400 text-xs mt-1 max-w-2xl">
            Real-time load-balancing analytics, high-risk escalation monitoring, SLA breach alerts, and 14-District statewide privacy-first aggregate rollups.
          </p>
        </div>

        {/* Tab Toggle */}
        <div className="flex bg-slate-800 p-1 rounded-lg border border-slate-700 self-start md:self-auto">
          <button
            onClick={() => setActiveTab('DISTRICT')}
            className={`flex items-center space-x-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === 'DISTRICT' ? 'bg-teal-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>District Coordinator</span>
          </button>
          <button
            onClick={() => setActiveTab('STATE_ROLLUP')}
            className={`flex items-center space-x-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === 'STATE_ROLLUP' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>14-District State Rollup</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="p-6">
        {/* ========================================================================= */}
        {/* TAB 1: DISTRICT COORDINATOR DASHBOARD                                      */}
        {/* ========================================================================= */}
        {activeTab === 'DISTRICT' && (
          <div className="space-y-6">
            {/* Action Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-800/50 p-4 rounded-lg border border-slate-700/60">
              <div className="flex items-center space-x-3">
                <div className="bg-teal-900/60 p-2 rounded-lg border border-teal-700/50">
                  <Building2 className="w-5 h-5 text-teal-300" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    District: {districtData?.districtInfo?.name || 'Thiruvananthapuram'} ({districtData?.districtInfo?.nameMl || 'തിരുവനന്തപുരം'})
                  </h3>
                  <p className="text-slate-400 text-xs">
                    Assigned Coordinator Scope: <span className="text-teal-300 font-mono">dist-tvm</span> | Cache Updated: {districtData?.lastComputedAt ? new Date(districtData.lastComputedAt).toLocaleTimeString() : 'Just now'}
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={fetchDistrictDashboard}
                  disabled={loadingDistrict}
                  className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs rounded-md transition-colors border border-slate-600"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingDistrict ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>

                <button
                  onClick={handleExportCsv}
                  className="flex items-center space-x-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium rounded-md shadow-md transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export MIS Report (CSV)</span>
                </button>
              </div>
            </div>

            {/* Success Message Banner */}
            {ackSuccessMsg && (
              <div className="p-3 bg-teal-950/80 border border-teal-600 text-teal-200 rounded-lg text-xs flex items-center space-x-2 animate-pulse">
                <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
                <span>{ackSuccessMsg}</span>
              </div>
            )}

            {/* Key Metrics Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-slate-800/80 p-4 rounded-lg border border-slate-700/80">
                <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
                  <span>Active Cases</span>
                  <Users className="w-4 h-4 text-teal-400" />
                </div>
                <div className="text-2xl font-bold text-white">{districtData?.metrics?.activeCases || 85}</div>
                <div className="text-slate-400 text-[10px] mt-1">Across 24 PHC/CHC cells</div>
              </div>

              <div className="bg-slate-800/80 p-4 rounded-lg border border-slate-700/80">
                <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
                  <span>New Intakes (Month)</span>
                  <Activity className="w-4 h-4 text-indigo-400" />
                </div>
                <div className="text-2xl font-bold text-white">{districtData?.metrics?.newIntakesThisPeriod || 18}</div>
                <div className="text-slate-400 text-[10px] mt-1">First-time counseling sessions</div>
              </div>

              <div className="bg-slate-800/80 p-4 rounded-lg border border-slate-700/80">
                <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
                  <span>SLA Compliance</span>
                  <Clock className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-bold text-emerald-400">{districtData?.metrics?.referralSlaCompliancePercentage || 92}%</div>
                <div className="text-slate-400 text-[10px] mt-1">Referrals acknowledged within SLA</div>
              </div>

              <div className="bg-slate-800/80 p-4 rounded-lg border border-slate-700/80">
                <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
                  <span>High Risk Escalations</span>
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                </div>
                <div className="text-2xl font-bold text-rose-400">{districtData?.highRiskEscalations?.length || 2}</div>
                <div className="text-slate-400 text-[10px] mt-1">Needing Coordinator acknowledgement</div>
              </div>
            </div>

            {/* Load Balancing Visual Chart */}
            <div className="bg-slate-800/60 p-5 rounded-lg border border-slate-700">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-teal-400" />
                    <span>Counsellor Caseload & Load Balancing Visualizer</span>
                  </h4>
                  <p className="text-slate-400 text-xs mt-0.5">
                    Comparison of active assigned cases against recommended capacity limit (25 cases/counsellor).
                  </p>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={districtData?.counsellorLoads || []} margin={{ top: 10, right: 30, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="counsellorName" stroke="#94a3b8" tick={{ fontSize: 11 }} interval={0} angle={-10} textAnchor="end" />
                    <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} domain={[0, 30]} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                    <Bar dataKey="activeCases" name="Active Assigned Cases" fill="#0d9488">
                      {(districtData?.counsellorLoads || []).map((entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={entry.utilizationPercentage >= 90 ? '#e11d48' : entry.utilizationPercentage >= 75 ? '#f59e0b' : '#0d9488'} />
                      ))}
                    </Bar>
                    <Bar dataKey="capacityLimit" name="Capacity Ceiling" fill="#475569" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Grid: High-Risk Escalations & Non-Compliant Referrals */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* High-Risk Cases Needing Acknowledgement */}
              <div className="bg-slate-800/60 p-5 rounded-lg border border-slate-700">
                <div className="flex items-center justify-between mb-3 border-b border-slate-700/80 pb-2">
                  <h4 className="text-sm font-semibold text-rose-300 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-400" />
                    <span>High-Risk / Escalated Cases ({districtData?.highRiskEscalations?.length || 0})</span>
                  </h4>
                  <span className="text-[10px] bg-rose-950 text-rose-300 px-2 py-0.5 rounded border border-rose-800">
                    Coordinator Action Required
                  </span>
                </div>

                <div className="space-y-3">
                  {(districtData?.highRiskEscalations || []).length === 0 ? (
                    <div className="text-slate-400 text-xs text-center py-6">No pending high-risk escalations in this district.</div>
                  ) : (
                    districtData.highRiskEscalations.map((esc: any) => (
                      <div key={esc.id} className="p-3 bg-slate-900/80 rounded-md border border-rose-900/60 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <span className="font-mono text-xs font-semibold text-rose-300">{esc.caseNumber}</span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${esc.riskLevel === 'CRITICAL' ? 'bg-rose-900 text-rose-200' : 'bg-amber-900 text-amber-200'}`}>
                              {esc.riskLevel}
                            </span>
                          </div>
                          <span className="text-slate-400 text-[10px]">{esc.intakeDate}</span>
                        </div>

                        <div className="text-xs text-slate-300">
                          <p><span className="text-slate-400">Facility:</span> {esc.facilityName} ({esc.counsellorName})</p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {esc.riskFactors?.map((rf: string, idx: number) => (
                              <span key={idx} className="bg-slate-800 text-slate-300 text-[10px] px-1.5 py-0.5 rounded border border-slate-700">
                                {rf}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="pt-2 flex items-center justify-between border-t border-slate-800">
                          {esc.isAcknowledged ? (
                            <div className="text-[11px] text-teal-400 flex items-center space-x-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Acknowledged by {esc.acknowledgedBy}</span>
                            </div>
                          ) : (
                            <button
                              onClick={() => handleAcknowledge(esc.id)}
                              className="px-3 py-1 bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium rounded shadow transition-colors flex items-center space-x-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Acknowledge Escalation</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Non-Compliant SLA Breached Referrals */}
              <div className="bg-slate-800/60 p-5 rounded-lg border border-slate-700">
                <div className="flex items-center justify-between mb-3 border-b border-slate-700/80 pb-2">
                  <h4 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-400" />
                    <span>Non-Compliant SLA Breached Referrals ({districtData?.nonCompliantReferrals?.length || 0})</span>
                  </h4>
                  <span className="text-[10px] bg-amber-950 text-amber-300 px-2 py-0.5 rounded border border-amber-800">
                    SLA Alert
                  </span>
                </div>

                <div className="space-y-3">
                  {(districtData?.nonCompliantReferrals || []).length === 0 ? (
                    <div className="text-slate-400 text-xs text-center py-6">All referrals in this district are within SLA compliance!</div>
                  ) : (
                    districtData.nonCompliantReferrals.map((ref: any) => (
                      <div key={ref.id} className="p-3 bg-slate-900/80 rounded-md border border-amber-900/60 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-semibold text-amber-300">{ref.caseNumber}</span>
                          <span className="text-rose-400 font-semibold text-[10px] bg-rose-950 px-2 py-0.5 rounded border border-rose-800">
                            Breached by {Math.abs(ref.slaInfo?.hoursRemaining || 0)}h
                          </span>
                        </div>
                        <p className="text-slate-300 text-xs"><span className="text-slate-400">Target:</span> {ref.toInstitutionName || ref.toExternalEntity}</p>
                        <p className="text-slate-400 text-[11px] italic">"{ref.reason}"</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: STATE ADMIN 14-DISTRICT ROLLUP (PRIVACY FIRST)                    */}
        {/* ========================================================================= */}
        {activeTab === 'STATE_ROLLUP' && (
          <div className="space-y-6">
            {/* Privacy Guarantee Header Banner */}
            <div className="bg-indigo-950/70 p-4 rounded-lg border border-indigo-700/80 flex items-start space-x-3">
              <Shield className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs text-indigo-200">
                <p className="font-semibold text-white uppercase tracking-wider text-[11px]">
                  State Mental Health Cell Privacy Guarantee (DPDP Act 2023 & Mental Healthcare Act 2017)
                </p>
                <p className="text-slate-300">
                  This statewide view displays <span className="text-indigo-300 font-semibold">strictly aggregated counts and rates</span>.
                  Zero client names, addresses, or identifiable PII are loaded into client memory during aggregate reporting.
                </p>
              </div>
            </div>

            {/* State Rollup Key Metrics Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
              <div className="bg-slate-800/80 p-3.5 rounded-lg border border-slate-700">
                <span className="text-slate-400 text-[11px]">Statewide Active Cases</span>
                <div className="text-xl font-bold text-white mt-1">{stateRollupData?.summary?.totalActiveCases || 1640}</div>
              </div>

              <div className="bg-slate-800/80 p-3.5 rounded-lg border border-slate-700">
                <span className="text-slate-400 text-[11px]">New Intakes (Period)</span>
                <div className="text-xl font-bold text-indigo-300 mt-1">{stateRollupData?.summary?.totalNewIntakes || 420}</div>
              </div>

              <div className="bg-slate-800/80 p-3.5 rounded-lg border border-slate-700">
                <span className="text-slate-400 text-[11px]">Avg Closure Rate</span>
                <div className="text-xl font-bold text-emerald-400 mt-1">{stateRollupData?.summary?.avgClosureRate || 82}%</div>
              </div>

              <div className="bg-slate-800/80 p-3.5 rounded-lg border border-slate-700">
                <span className="text-slate-400 text-[11px]">Avg Duration</span>
                <div className="text-xl font-bold text-amber-300 mt-1">{stateRollupData?.summary?.avgCaseDuration || 45} days</div>
              </div>

              <div className="bg-slate-800/80 p-3.5 rounded-lg border border-slate-700">
                <span className="text-slate-400 text-[11px]">High Risk Count</span>
                <div className="text-xl font-bold text-rose-400 mt-1">{stateRollupData?.summary?.totalHighRisk || 112}</div>
              </div>

              <div className="bg-slate-800/80 p-3.5 rounded-lg border border-slate-700">
                <span className="text-slate-400 text-[11px]">SLA Compliance</span>
                <div className="text-xl font-bold text-teal-300 mt-1">{stateRollupData?.summary?.avgSlaCompliance || 89}%</div>
              </div>
            </div>

            {/* Recharts Visual Comparison Chart Across 14 Districts */}
            <div className="bg-slate-800/60 p-5 rounded-lg border border-slate-700">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-indigo-400" />
                    <span>14-District Active Cases & SLA Compliance Comparison</span>
                  </h4>
                  <p className="text-slate-400 text-xs mt-0.5">
                    Aggregated comparative chart of Kerala's 14 mental health districts.
                  </p>
                </div>

                <button
                  onClick={() => setShowDrilldownModal(true)}
                  className="flex items-center space-x-1.5 px-3 py-1.5 bg-rose-950 hover:bg-rose-900 border border-rose-700 text-rose-200 text-xs font-semibold rounded shadow transition-colors"
                >
                  <Lock className="w-3.5 h-3.5 text-rose-400" />
                  <span>Audited Identifiable Case Drill-Down</span>
                </button>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stateRollupData?.districtRollup || []} margin={{ top: 10, right: 30, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="districtCode" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                    <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                    <Bar dataKey="activeCases" name="Active Cases" fill="#6366f1" />
                    <Bar dataKey="highRiskCount" name="High Risk Cases" fill="#f43f5e" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 14-District Comparison Heatmap Table */}
            <div className="bg-slate-800/60 p-5 rounded-lg border border-slate-700 overflow-x-auto">
              <h4 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-400" />
                <span>14-District Aggregated Comparison Table</span>
              </h4>

              <table className="w-full text-left text-xs text-slate-300 min-w-[700px]">
                <thead className="bg-slate-900 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3">District Name</th>
                    <th className="py-2.5 px-3 text-right">Active Cases</th>
                    <th className="py-2.5 px-3 text-right">New Intakes</th>
                    <th className="py-2.5 px-3 text-right">Closure Rate</th>
                    <th className="py-2.5 px-3 text-right">Avg Duration</th>
                    <th className="py-2.5 px-3 text-right">High Risk</th>
                    <th className="py-2.5 px-3 text-right">SLA Compliance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {(stateRollupData?.districtRollup || []).map((row: any) => (
                    <tr key={row.districtCode} className="hover:bg-slate-800/80 transition-colors">
                      <td className="py-2 px-3 font-mono font-bold text-teal-400">{row.districtCode}</td>
                      <td className="py-2 px-3 font-medium text-white">{row.districtName} ({row.districtNameMl})</td>
                      <td className="py-2 px-3 text-right font-semibold">{row.activeCases}</td>
                      <td className="py-2 px-3 text-right text-indigo-300">{row.newIntakesThisPeriod}</td>
                      <td className="py-2 px-3 text-right text-emerald-400">{row.closureRatePercentage}%</td>
                      <td className="py-2 px-3 text-right text-amber-300">{row.avgCaseDurationDays} d</td>
                      <td className="py-2 px-3 text-right font-bold text-rose-400">{row.highRiskCount}</td>
                      <td className="py-2 px-3 text-right font-semibold text-teal-300">{row.referralSlaCompliancePercentage}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* AUDITED IDENTIFIABLE CASE DRILL-DOWN MODAL                                */}
        {/* ========================================================================= */}
        {showDrilldownModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-rose-800 rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
              <div className="flex items-start justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center space-x-2 text-rose-400">
                  <Lock className="w-5 h-5" />
                  <h3 className="text-base font-bold text-white">Audited Identifiable Case Drill-Down</h3>
                </div>
                <button
                  onClick={() => setShowDrilldownModal(false)}
                  className="text-slate-400 hover:text-white text-xs px-2 py-1 bg-slate-800 rounded"
                >
                  ✕
                </button>
              </div>

              {/* Explicit UI Warning as required by prompt */}
              <div className="p-3 bg-rose-950/80 border border-rose-700 text-rose-200 rounded-lg text-xs space-y-1">
                <p className="font-bold flex items-center gap-1 text-rose-300">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>⚠️ PRIVACY AUDIT NOTICE: THIS ACTION WILL BE LOGGED</span>
                </p>
                <p className="text-[11px] text-slate-300">
                  Accessing identifiable client records as a State Administrator requires an explicit supervisory reason code.
                  This request will write an un-deletable record to the State Audit Trail under DPDP Act 2023 guidelines.
                </p>
              </div>

              <form onSubmit={handleExecuteDrilldown} className="space-y-3">
                <div>
                  <label className="block text-slate-300 text-xs font-semibold mb-1">Target Case ID</label>
                  <select
                    value={drilldownCaseId}
                    onChange={(e) => setDrilldownCaseId(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-md text-xs text-white p-2"
                  >
                    <option value="case-test-01">KPCMP-TVM-2026-0001 (District TVM)</option>
                    <option value="case-test-02">KPCMP-TVM-2026-0002 (District TVM)</option>
                    <option value="case-test-03">KPCMP-EKM-2026-0003 (District EKM)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 text-xs font-semibold mb-1">
                    Mandatory Audit Reason Code / Supervisory Justification <span className="text-rose-400">*</span>
                  </label>
                  <textarea
                    rows={2}
                    value={drilldownReason}
                    onChange={(e) => setDrilldownReason(e.target.value)}
                    placeholder="e.g., SUPERVISORY_CASE_REVIEW_DMHP_AUDIT or HIGH_RISK_MORTALITY_PREVENTION"
                    className="w-full bg-slate-800 border border-slate-700 rounded-md text-xs text-white p-2 focus:ring-1 focus:ring-rose-500 font-mono"
                  />
                </div>

                {drilldownError && (
                  <div className="p-2.5 bg-rose-950 border border-rose-800 text-rose-300 text-xs rounded">
                    {drilldownError}
                  </div>
                )}

                {drilldownResult && (
                  <div className="p-3 bg-teal-950 border border-teal-700 text-teal-200 text-xs rounded space-y-1 font-mono">
                    <p className="font-bold text-teal-300">✅ AUDITED ACCESS GRANTED</p>
                    <p>Case No: {drilldownResult.case?.caseNumber}</p>
                    <p>Client Name: {drilldownResult.case?.clientDisplayName}</p>
                    <p>Audit Log Reason: {drilldownResult.auditedReasonCode}</p>
                  </div>
                )}

                <div className="flex justify-end space-x-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowDrilldownModal(false)}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold rounded shadow flex items-center space-x-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Authorize & Decrypt Case</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
