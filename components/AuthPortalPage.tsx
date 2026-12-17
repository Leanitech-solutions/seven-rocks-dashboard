"use client";

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import LoginView from './LoginView';
import { OnboardingCardSkeleton } from './Skeleton';
import { PortalAuthMode, getLoginErrorMessage } from '../lib/oauthMessages';

function AuthPortalContent({ portalMode }: { portalMode: PortalAuthMode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [authError, setAuthError] = useState<string>('');

  const signupSource = searchParams?.get('signup');
  const signupEmail = searchParams?.get('email') || '';
  const signupName = searchParams?.get('name') || '';
  const initialSignUpPrefill =
    portalMode === 'resident' && signupSource === 'google' && signupEmail
      ? { email: signupEmail, name: signupName }
      : null;

  useEffect(() => {
    const errorCode = searchParams?.get('error');
    const resolved = getLoginErrorMessage(errorCode, portalMode);
    if (resolved) {
      setAuthError(resolved);
    }
  }, [searchParams, portalMode]);

  const handleLogin = (role: 'admin' | 'tenant') => {
    router.push(role === 'admin' ? '/dashboard' : '/portal');
  };

  return (
    <>
      {authError && (
        <div
          role="alert"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-rose-500 text-white px-5 py-3 rounded-xl font-bold shadow-lg shadow-rose-500/30 animate-fade-in flex items-center space-x-2 max-w-[calc(100vw-24px)] text-xs sm:text-sm"
        >
          <span>{authError}</span>
          <button
            type="button"
            onClick={() => setAuthError('')}
            aria-label="Dismiss error alert"
            className="p-1 hover:bg-rose-600 rounded-full ml-2 cursor-pointer shrink-0"
          >
            ×
          </button>
        </div>
      )}
      <LoginView
        portalMode={portalMode}
        initialSignUpPrefill={initialSignUpPrefill}
        tenants={[]}
        onLogin={handleLogin}
        onSignUp={() => {}}
      />
    </>
  );
}

export default function AuthPortalPage({ portalMode }: { portalMode: PortalAuthMode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full flex items-center justify-center bg-brand-bg p-4">
          <OnboardingCardSkeleton />
        </div>
      }
    >
      <AuthPortalContent portalMode={portalMode} />
    </Suspense>
  );
}
