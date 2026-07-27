/**
 * KPCMP Government Header Component
 * Bilingual Support: English & Malayalam
 */

import React from 'react';
import { SupportedLocale, getDictionary } from '@/lib/i18n';
import { Globe, ShieldCheck, Building2 } from 'lucide-react';

interface HeaderProps {
  currentLocale: SupportedLocale;
  onToggleLocale: (newLocale: SupportedLocale) => void;
}

export const Header: React.FC<HeaderProps> = ({ currentLocale, onToggleLocale }) => {
  const dict = getDictionary(currentLocale);

  return (
    <header id="kpcmp-header" className="bg-slate-900 text-slate-100 border-b border-slate-800 shadow-md">
      {/* Top Govt Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 bg-slate-950/80 text-xs text-slate-400 flex flex-wrap justify-between items-center border-b border-slate-800/60">
        <div className="flex items-center space-x-2">
          <Building2 className="w-3.5 h-3.5 text-emerald-400" />
          <span className="font-medium tracking-wide">{dict.app.govtHeader}</span>
        </div>
        <div className="flex items-center space-x-4">
          <span className="bg-slate-800 text-emerald-400 px-2 py-0.5 rounded text-[10px] font-mono border border-emerald-500/20">
            {dict.app.phaseLabel}
          </span>
          <span className="text-slate-500">|</span>
          <span className="text-slate-400 text-[11px]">{dict.app.department}</span>
        </div>
      </div>

      {/* Main Brand & Locale Switcher */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-bold text-lg shadow-inner">
            KL
          </div>
          <div>
            <h1 className="text-lg md:text-xl font-bold tracking-tight text-white flex items-center gap-2">
              {dict.app.title}
              <span className="text-xs bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded-full font-mono">
                {dict.app.shortName}
              </span>
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">{dict.app.department}</p>
          </div>
        </div>

        {/* Locale & Status Actions */}
        <div className="flex items-center space-x-3 self-end md:self-auto">
          <button
            id="btn-toggle-locale"
            onClick={() => onToggleLocale(currentLocale === 'en' ? 'ml' : 'en')}
            className="flex items-center space-x-2 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-emerald-300 border border-slate-700 transition-colors"
            title="Switch Language / ഭാഷ മാറ്റുക"
          >
            <Globe className="w-4 h-4 text-emerald-400" />
            <span>{currentLocale === 'en' ? 'മലയാളം (ML)' : 'English (EN)'}</span>
          </button>

          <div className="flex items-center space-x-1.5 px-3 py-1.5 rounded-md bg-emerald-950/60 border border-emerald-800/80 text-emerald-300 text-xs font-mono">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>DPDP & MHCA 2017 Compliant</span>
          </div>
        </div>
      </div>
    </header>
  );
};
