/**
 * Localized Route Page /app/[locale]/page.tsx
 */

import { SupportedLocale } from '@/lib/i18n';

interface PageProps {
  params: {
    locale: SupportedLocale;
  };
}

export default function LocalizedPage({ params }: PageProps) {
  const locale = params?.locale || 'en';

  return (
    <div className="p-6">
      <h1 className="text-xl font-bold">
        KPCMP App Router Route ({locale.toUpperCase()})
      </h1>
      <p className="text-slate-400 text-sm mt-1">
        Locale route active: /{locale}
      </p>
    </div>
  );
}
