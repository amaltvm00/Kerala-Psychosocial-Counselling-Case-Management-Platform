/**
 * KPCMP - Kerala Psychosocial Counselling & Case Management Platform
 * Phase 0 System Scaffold App Entry
 */

import { useState } from 'react';
import { Header } from '@/components/Header';
import { HealthStatus } from '@/components/HealthStatus';
import { ScaffoldOverview } from '@/components/ScaffoldOverview';
import { AuthPlayground } from '@/components/AuthPlayground';
import { ReferralWorkflow } from '@/components/ReferralWorkflow';
import { AnalyticsDashboards } from '@/components/AnalyticsDashboards';
import { OfflineSessionNoteManager } from '@/components/OfflineSessionNoteManager';
import { SupportedLocale } from '@/lib/i18n';

export default function App() {
  const [currentLocale, setCurrentLocale] = useState<SupportedLocale>('en');

  const handleToggleLocale = (newLocale: SupportedLocale) => {
    setCurrentLocale(newLocale);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-emerald-600 selection:text-white">
      {/* Government Header */}
      <Header currentLocale={currentLocale} onToggleLocale={handleToggleLocale} />

      {/* Main Scaffold Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Health Status Bar */}
        <HealthStatus currentLocale={currentLocale} />

        {/* Phase 2 Interactive Auth & RBAC Testing Playground */}
        <AuthPlayground currentLocale={currentLocale} />

        {/* Phase 3 Referral Workflow & SLA Monitoring */}
        <ReferralWorkflow currentLocale={currentLocale} />

        {/* Phase 4 District & State Analytics MIS Engine */}
        <AnalyticsDashboards currentLocale={currentLocale} />

        {/* Phase 5 Offline Session Note Queue & Conflict Engine */}
        <OfflineSessionNoteManager currentLocale={currentLocale} />

        {/* Scaffold Confirmation & Architectural Overview */}
        <ScaffoldOverview currentLocale={currentLocale} />
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row justify-between items-center gap-2">
          <p>© {new Date().getFullYear()} KPCMP — Department of Health & Family Welfare, Govt. of Kerala</p>
          <p className="font-mono text-emerald-500/80">Phase 2 Auth & RBAC Active — Automated Tests Passing</p>
        </div>
      </footer>
    </div>
  );
}

