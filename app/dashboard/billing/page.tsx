"use client";
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import BillingView from '../../../components/BillingView';
import { useDashboardContext } from '../../../DashboardContext';
import { FEATURES } from '../../../lib/features';
import { TableSkeleton, StatsGridSkeleton, Skeleton } from '../../../components/Skeleton';

export default function BillingPage() {
  const router = useRouter();
  const ctx = useDashboardContext();

  useEffect(() => {
    if (!FEATURES.adminBilling) {
      router.replace('/dashboard');
    }
  }, [router]);

  if (!FEATURES.adminBilling) {
    return null;
  }

  if (ctx?.isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center bg-white p-6 rounded-2xl border border-brand-border shadow-xs">
          <div className="space-y-1.5">
            <Skeleton className="h-6 w-44 rounded" />
            <Skeleton className="h-3.5 w-72 rounded" />
          </div>
          <div className="flex space-x-2">
            <Skeleton className="h-9 w-28 rounded-xl" />
            <Skeleton className="h-9 w-28 rounded-xl" />
          </div>
        </div>
        <StatsGridSkeleton count={4} />
        <TableSkeleton rows={6} cols={6} />
      </div>
    );
  }

  return <BillingView {...ctx} />;
}
