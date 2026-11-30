"use client";
import SettingsView from '../../../components/SettingsView';
import { useDashboardContext } from '../../../DashboardContext';
import { CardSkeleton, Skeleton } from '../../../components/Skeleton';

export default function SettingsPage() {
  const ctx = useDashboardContext();

  if (ctx?.isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center bg-white p-6 rounded-2xl border border-brand-border shadow-xs">
          <div className="space-y-1.5">
            <Skeleton className="h-6 w-44 rounded" />
            <Skeleton className="h-3.5 w-72 rounded" />
          </div>
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    );
  }

  return <SettingsView {...ctx} />;
}
