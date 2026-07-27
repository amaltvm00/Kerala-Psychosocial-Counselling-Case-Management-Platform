/**
 * KPCMP Auth & RBAC Interactive Testing Playground
 * Designed for immediate beginner usability - no configuration, API keys, or SMS gateway required.
 */

import React, { useState } from 'react';
import { SupportedLocale } from '@/lib/i18n';
import {
  ShieldCheck,
  KeyRound,
  UserCheck,
  Building2,
  FileText,
  AlertTriangle,
  Send,
  Eye,
  CheckCircle2,
  Lock,
  Search,
} from 'lucide-react';

interface AuthPlaygroundProps {
  currentLocale: SupportedLocale;
}

interface DemoAccount {
  label: string;
  role: string;
  district: string;
  email: string;
  description: string;
  badgeColor: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: 'Counsellor (Thiruvananthapuram)',
    role: 'COUNSELLOR',
    district: 'Thiruvananthapuram (TVM)',
    email: 'test.counsellor.tvm@kpcmp-test.kerala.gov.in',
    description: 'Can strictly view only cases assigned to them in PHC Cell TVM.',
    badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  },
  {
    label: 'Counsellor (Ernakulam)',
    role: 'COUNSELLOR',
    district: 'Ernakulam (EKM)',
    email: 'test.counsellor.ekm@kpcmp-test.kerala.gov.in',
    description: 'Can strictly view only cases assigned to them in PHC Cell EKM.',
    badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  },
  {
    label: 'District Coordinator (TVM)',
    role: 'DISTRICT_COORDINATOR',
    district: 'Thiruvananthapuram (TVM)',
    email: 'test.coordinator.tvm@kpcmp-test.kerala.gov.in',
    description: 'Can monitor all cases across all facilities within Thiruvananthapuram district.',
    badgeColor: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
  },
  {
    label: 'State Administrator',
    role: 'STATE_ADMIN',
    district: 'Statewide (All 14 Districts)',
    email: 'test.stateadmin@kpcmp-test.kerala.gov.in',
    description: 'Requires a mandatory reason code for identifiable case drill-down access.',
    badgeColor: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  },
];

export const AuthPlayground: React.FC<AuthPlaygroundProps> = ({ currentLocale }) => {
  const isMl = currentLocale === 'ml';

  // State management
  const [selectedAccount, setSelectedAccount] = useState<DemoAccount>(DEMO_ACCOUNTS[0]);
  const [preAuthToken, setPreAuthToken] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState<string>('');
  const [activeSession, setActiveSession] = useState<any | null>(null);
  const [bearerToken, setBearerToken] = useState<string | null>(null);
  const [casesResult, setCasesResult] = useState<any | null>(null);
  const [reasonCode, setReasonCode] = useState<string>('SUPERVISORY_CASE_REVIEW_DMHP_AUDIT');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // 1. Step 1: Initiate Login
  const handleInitiateLogin = async (account: DemoAccount) => {
    setSelectedAccount(account);
    setLoading(true);
    setErrorMessage(null);
    setCasesResult(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: account.email }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login initiation failed');

      setPreAuthToken(data.preAuthToken);
      // Auto-fill OTP simulation for quick testing
      setOtpCode('123456');
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  // 2. Step 2: Verify OTP
  const handleVerifyOtp = async () => {
    if (!preAuthToken) return;
    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preAuthToken, otpCode }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'OTP verification failed');

      setActiveSession(data.session);
      setBearerToken(data.token);
      setPreAuthToken(null);
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  // 3. Test Scoped Case Query
  const handleFetchCases = async () => {
    if (!bearerToken) return;
    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/cases', {
        headers: { Authorization: `Bearer ${bearerToken}` },
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch cases');

      setCasesResult(data);
      fetchAuditLogs();
    } catch (err: any) {
      setErrorMessage(err.message);
      setCasesResult(null);
    } finally {
      setLoading(false);
    }
  };

  // 4. State Admin Drilldown
  const handleStateAdminDrilldown = async (caseId: string) => {
    if (!bearerToken) return;
    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/cases/state-admin-drilldown', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ caseId, reasonCode }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Drilldown request rejected');

      setCasesResult({
        drilldownSuccess: true,
        auditedReasonCode: reasonCode,
        drilldownCase: data.case,
      });

      fetchAuditLogs();
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  // 5. Fetch Audit Logs
  const fetchAuditLogs = async () => {
    if (!bearerToken) return;
    try {
      const res = await fetch('/api/audit-logs', {
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(data.auditLogs || []);
      }
    } catch (_e) {
      // Ignored if not state admin
    }
  };

  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-8 backdrop-blur-sm">
      {/* Playground Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-emerald-400" />
            <h2 className="text-xl font-semibold text-slate-100">
              {isMl ? 'RBAC & 2FA പരീക്ഷണ കേന്ദ്രം' : 'Phase 2 Auth & RBAC Testing Dashboard'}
            </h2>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            {isMl
              ? 'തത്സമയ ടെസ്റ്റിംഗിനായി മുൻകൂട്ടി ക്രമീകരിച്ച റോളുകൾ തിരഞ്ഞെടുക്കുക'
              : 'Zero-configuration mode: Instant 1-click test logins across all 4 RBAC roles.'}
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-400 font-mono">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Demo Environment Ready (No SMS Gateway Needed)</span>
        </div>
      </div>

      {/* Error Alert Box */}
      {errorMessage && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-semibold block text-rose-200">Server Authorization Guard Response:</span>
            <span className="font-mono text-xs">{errorMessage}</span>
          </div>
        </div>
      )}

      {/* STEP 1: Select Demo Role */}
      <div className="space-y-4">
        <h3 className="text-sm font-medium uppercase tracking-wider text-slate-400 flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-emerald-400" />
          <span>Step 1: Choose a Test Role</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {DEMO_ACCOUNTS.map((acc, idx) => {
            const isSelected = selectedAccount.email === acc.email;
            return (
              <button
                key={idx}
                onClick={() => handleInitiateLogin(acc)}
                disabled={loading}
                className={`text-left p-4 rounded-xl border transition-all relative group flex flex-col justify-between ${
                  isSelected
                    ? 'bg-slate-800 border-emerald-500/60 ring-2 ring-emerald-500/20 shadow-lg'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/50'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${acc.badgeColor}`}>
                      {acc.role}
                    </span>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                  </div>
                  <h4 className="text-sm font-semibold text-slate-200 group-hover:text-emerald-300 transition-colors">
                    {acc.label}
                  </h4>
                  <p className="text-xs text-slate-400 line-clamp-2">{acc.description}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                  <span>{acc.district}</span>
                  <span className="text-emerald-400 font-semibold group-hover:underline">Login →</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 2: 2FA OTP Prompt (If preAuthToken active) */}
      {preAuthToken && (
        <div className="p-5 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-4 animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-emerald-400" />
              <h4 className="text-sm font-semibold text-slate-200">
                2FA OTP Verification Step (Govt SMS Gateway Simulation)
              </h4>
            </div>
            <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20">
              Pre-Auth Token Active
            </span>
          </div>

          <p className="text-xs text-slate-400">
            For local development, OTP codes are logged to console. In this demo, any 6-digit code (e.g. 123456) completes verification.
          </p>

          <div className="flex items-center gap-3 max-w-md">
            <input
              type="text"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder="Enter 6-digit OTP"
              className="flex-1 px-4 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
            />
            <button
              onClick={handleVerifyOtp}
              disabled={loading}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Verify & Sign In</span>
            </button>
          </div>
        </div>
      )}

      {/* ACTIVE SESSION PANEL */}
      {activeSession && (
        <div className="p-5 rounded-xl bg-slate-950 border border-slate-800 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 font-semibold text-sm">
                {activeSession.role.substring(0, 2)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-slate-200">{activeSession.name}</h4>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    {activeSession.role}
                  </span>
                </div>
                <p className="text-xs font-mono text-slate-400">{activeSession.email}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
              <Building2 className="w-4 h-4 text-slate-500" />
              <span>District: {activeSession.districtId || 'STATEWIDE'}</span>
            </div>
          </div>

          {/* Scoped Actions */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h5 className="text-xs font-medium uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-emerald-400" />
                <span>Test Server Scoping Rules</span>
              </h5>

              <button
                onClick={handleFetchCases}
                disabled={loading}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium transition-colors flex items-center gap-2"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Execute Scoped Case Query (/api/cases)</span>
              </button>
            </div>

            {/* State Admin Reason Code Input */}
            {activeSession.role === 'STATE_ADMIN' && (
              <div className="p-4 rounded-lg bg-purple-500/5 border border-purple-500/20 space-y-3">
                <div className="flex items-center gap-2 text-xs text-purple-300 font-medium">
                  <Eye className="w-4 h-4 text-purple-400" />
                  <span>State Admin Mandatory Audit Drilldown</span>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    value={reasonCode}
                    onChange={(e) => setReasonCode(e.target.value)}
                    placeholder="Enter mandatory reason code (e.g., DMHP_AUDIT)"
                    className="flex-1 px-3 py-1.5 bg-slate-900 border border-purple-500/30 rounded text-xs font-mono text-slate-200 focus:outline-none"
                  />
                  <button
                    onClick={() => handleStateAdminDrilldown('case-test-01')}
                    disabled={loading}
                    className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded text-xs font-medium transition-colors shrink-0"
                  >
                    Drilldown Case 0001
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Results Box */}
          {casesResult && (
            <div className="p-4 rounded-lg bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono border-b border-slate-800 pb-2">
                <span className="text-emerald-400">
                  {casesResult.drilldownSuccess
                    ? '✅ STATE ADMIN AUDITED DRILLDOWN SUCCESSFUL'
                    : `✅ SERVER SCOPED QUERY RETURNED ${casesResult.count} CASES`}
                </span>
                <span className="text-slate-500">Role Scope: {activeSession.role}</span>
              </div>

              <pre className="text-xs font-mono text-slate-300 bg-slate-950 p-3 rounded overflow-x-auto max-h-60">
                {JSON.stringify(casesResult, null, 2)}
              </pre>
            </div>
          )}

          {/* Live Audit Log Stream */}
          {auditLogs.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-semibold flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-500" />
                  Live Audit Log Stream
                </span>
                <span className="font-mono text-[10px] text-slate-500">Rule #2 & #4 Compliant</span>
              </div>

              <div className="space-y-1.5 max-h-40 overflow-y-auto font-mono text-[11px]">
                {auditLogs.slice(0, 5).map((log, idx) => (
                  <div key={idx} className="p-2 rounded bg-slate-900 border border-slate-800 text-slate-300 flex items-center justify-between gap-2">
                    <span className="text-purple-400 font-semibold">{log.action}</span>
                    <span className="text-slate-400">{log.entity}:{log.entityId}</span>
                    <span className="text-emerald-400 truncate">Actor: {log.actorEmail}</span>
                    <span className="text-slate-500 text-[10px]">{new Date(log.timestamp).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
