/**
 * KPCMP Scaffold Overview Component
 * Visual confirmation panel for Phase 0 completion.
 */

import React from 'react';
import { SupportedLocale, getDictionary } from '@/lib/i18n';
import { FolderTree, CheckCircle, ShieldCheck, FileCode } from 'lucide-react';

interface ScaffoldOverviewProps {
  currentLocale: SupportedLocale;
}

export const ScaffoldOverview: React.FC<ScaffoldOverviewProps> = ({ currentLocale }) => {
  const dict = getDictionary(currentLocale);

  const folderStructure = [
    { path: '/app', type: 'routes', desc: 'Next.js App Router structure (/en/..., /ml/..., /api/...)' },
    { path: '/components', type: 'ui', desc: 'Reusable bilingual React UI components' },
    { path: '/lib', type: 'core', desc: 'Shared logic: auth-scoping (RBAC), audit-logger, field encryption, i18n' },
    { path: '/prisma', type: 'database', desc: 'schema.prisma (Postgres enums for 14 districts & 4 roles) & seed.ts' },
    { path: '/docker-compose.yml', type: 'infra', desc: 'Local PostgreSQL 15 container setup' },
    { path: '/README.md', type: 'docs', desc: 'Comprehensive guide for local setup, migrations, and fake demo seeding' },
  ];

  const rules = [
    { title: 'Server-Side RBAC Scoping', desc: 'Enforced on every query via getScopedCaseQuery(user) helper for 14 districts & 4 roles' },
    { title: 'Mandatory Audit Logging', desc: 'Interceptors write actor, action, entity, timestamp without PII/PHI leak' },
    { title: 'Field-Level Encryption', desc: 'Client-identifiable fields (name, phone, address) encrypted at rest (DPDP Act 2023 compliant)' },
    { title: 'Offline-Tolerant Queue Stub', desc: 'IndexedDB/Dexie.js ready for PHC/CHC cells in low-connectivity rural zones' },
    { title: 'Fake Seed Data Hygiene', desc: 'All demo data explicitly tagged "TEST CLIENT - DO NOT USE REAL NAMES" (Rule #9)' },
    { title: 'Bilingual Support (en / ml)', desc: 'Zero hardcoded string components — next-intl locale dictionaries active from Day 1' },
  ];

  return (
    <div id="scaffold-overview" className="space-y-6">
      {/* Hero Welcome Card */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950 border border-slate-800 rounded-2xl p-6 md:p-8 shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <div className="inline-flex items-center space-x-2 bg-emerald-950 text-emerald-300 border border-emerald-800 px-3 py-1 rounded-full text-xs font-mono mb-3">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
              <span>Phase 0 Scaffold Complete & Confirmed</span>
            </div>
            <h2 className="text-2xl font-bold text-white tracking-tight">{dict.scaffold.title}</h2>
            <p className="text-slate-300 mt-2 max-w-3xl text-sm leading-relaxed">
              {dict.scaffold.description}
            </p>
          </div>
        </div>

        {/* Core Non-Negotiable Mandates Grid */}
        <div className="mt-8 border-t border-slate-800/80 pt-6">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            {dict.scaffold.nonNegotiablesHeader}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rules.map((rule, idx) => (
              <div key={idx} className="bg-slate-950/70 border border-slate-800/80 p-4 rounded-lg flex items-start space-x-3">
                <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-semibold text-white">{rule.title}</h4>
                  <p className="text-xs text-slate-400 mt-1 leading-snug">{rule.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Directory & Project Structure Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-lg">
        <div className="flex items-center space-x-2 mb-4 pb-3 border-b border-slate-800">
          <FolderTree className="w-5 h-5 text-emerald-400" />
          <h3 className="text-base font-semibold text-white">Project Directory Architecture</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {folderStructure.map((item, idx) => (
            <div key={idx} className="bg-slate-950 p-4 rounded-xl border border-slate-800/90 flex items-start space-x-3">
              <div className="p-2 bg-slate-900 rounded-lg text-emerald-400 border border-slate-800 shrink-0">
                <FileCode className="w-4 h-4" />
              </div>
              <div>
                <span className="font-mono text-xs font-bold text-emerald-300">{item.path}</span>
                <p className="text-xs text-slate-400 mt-1">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
