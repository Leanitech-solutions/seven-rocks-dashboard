'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, LayoutDashboard } from 'lucide-react';
import AppDocsView from '../../components/AppDocsView';
import { SevenRocksLogo } from '../../components/SevenRocksLogo';
import { LegalFooter } from '../../components/LegalFooter';

export default function PublicDocsPage() {
  const [userRole, setUserRole] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.authenticated && data?.user?.role) {
          setUserRole(data.user.role);
        }
      })
      .catch(() => {
        // Unauthenticated visitors simply get Back to Login link
      });
  }, []);

  const isStaff =
    userRole !== null &&
    ['admin', 'super_admin', 'operations', 'finance', 'staff'].includes(userRole);
  const backHref = userRole === 'tenant' ? '/portal' : isStaff ? '/dashboard' : '/';
  const backLabel =
    userRole === 'tenant'
      ? 'Back to Resident Portal'
      : isStaff
        ? 'Back to Staff Dashboard'
        : 'Back to Portal Login';

  return (
    <div className="min-h-screen bg-brand-bg text-brand-dark flex flex-col justify-between font-sans">
      <header className="bg-white border-b border-brand-border sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-brand-surface text-brand-primary flex items-center justify-center border border-brand-border p-1.5 shrink-0">
              <SevenRocksLogo className="h-full w-full text-brand-primary" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-2">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-brand-dark font-serif truncate">
                  Seven Rocks Help &amp; Documentation
                </h1>
              </div>
              <p className="text-[10px] text-brand-stone font-semibold uppercase tracking-widest truncate">
                Resident &amp; Operations Usage Manual
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isStaff && (
              <Link
                href="/dashboard/docs"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-surface hover:bg-[#E5E0D8] border border-brand-border text-brand-primary text-xs font-bold transition-colors"
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span>Open in Staff Shell</span>
              </Link>
            )}
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-primary hover:bg-[#4E4E37] text-white text-xs font-bold transition-colors shadow-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{backLabel}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 flex-1">
        <AppDocsView portalContext={userRole === 'tenant' ? 'resident' : isStaff ? 'staff' : 'public'} />
      </main>

      <LegalFooter variant="light" />
    </div>
  );
}
