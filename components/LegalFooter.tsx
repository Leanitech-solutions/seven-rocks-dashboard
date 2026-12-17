'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LEGAL_ENTITY } from '../lib/legalEntity';

export interface LegalFooterProps {
  variant?: 'dark' | 'light' | 'compact';
  onOpenCookieNotice?: () => void;
  className?: string;
  innerClassName?: string;
  /** Override outer padding around footer content (defaults to 'py-4 px-4 sm:px-6'). */
  paddingClassName?: string;
}

/**
 * Shared site-wide compliance footer linking /privacy, /datenschutz,
 * /impressum, and the strictly-necessary Cookie & Storage Notice.
 */
export function LegalFooter({
  variant = 'light',
  onOpenCookieNotice,
  className = '',
  innerClassName = 'max-w-5xl',
  paddingClassName = 'py-4 px-4 sm:px-6',
}: LegalFooterProps) {
  const year = new Date().getFullYear();
  const pathname = usePathname();
  const docsHref = pathname?.startsWith('/dashboard') ? '/dashboard/docs' : '/docs';

  const containerTone =
    variant === 'dark'
      ? 'text-slate-300/90 border-white/10'
      : variant === 'compact'
        ? 'text-slate-500 border-slate-200 bg-white/70'
        : 'text-stone-600 border-stone-200 bg-white/80';

  const linkTone =
    variant === 'dark'
      ? 'hover:text-white underline-offset-4 hover:underline transition-colors'
      : 'text-stone-700 hover:text-stone-950 underline-offset-4 hover:underline transition-colors font-medium';

  const mutedTone =
    variant === 'dark' ? 'text-slate-400' : 'text-stone-500';

  return (
    <footer
      aria-label="Legal and Privacy Navigation"
      className={`w-full border-t ${paddingClassName} text-xs ${containerTone} ${className}`}
    >
      <div className={`${innerClassName} mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5`}>
        <p className={`text-center sm:text-left ${mutedTone}`}>
          &copy; {year} {LEGAL_ENTITY.legalName} &middot; {LEGAL_ENTITY.fullAddress}
        </p>

        <nav
          aria-label="Legal Links"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5"
        >
          <Link href={docsHref} className={linkTone}>
            App User Guide
          </Link>
          <Link href="/privacy" className={linkTone}>
            Privacy Notice (EN)
          </Link>
          <Link href="/datenschutz" className={linkTone}>
            Datenschutz (DE)
          </Link>
          <Link href="/impressum" className={linkTone}>
            Impressum (&sect; 5 ECG)
          </Link>
          {onOpenCookieNotice ? (
            <button
              type="button"
              onClick={onOpenCookieNotice}
              className={`${linkTone} cursor-pointer bg-transparent border-0 p-0 text-xs`}
            >
              Cookie &amp; Storage Notice
            </button>
          ) : (
            <Link href="/privacy#cookies-storage" className={linkTone}>
              Cookie &amp; Storage Notice
            </Link>
          )}
        </nav>
      </div>
    </footer>
  );
}

export default LegalFooter;
