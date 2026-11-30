"use client";
import AddOnsView from '../../../components/AddOnsView';
import { useDashboardContext } from '../../../DashboardContext';
import { CardSkeleton, StatsGridSkeleton, Skeleton } from '../../../components/Skeleton';

export default function AddonsPage() {
  const ctx = useDashboardContext();

  if (ctx?.isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center bg-white p-6 rounded-2xl border border-brand-border shadow-xs">
          <div className="space-y-1.5">
            <Skeleton className="h-6 w-48 rounded" />
            <Skeleton className="h-3.5 w-72 rounded" />
          </div>
          <div className="flex space-x-2">
            <Skeleton className="h-9 w-28 rounded-xl" />
            <Skeleton className="h-9 w-32 rounded-xl" />
          </div>
        </div>
        <StatsGridSkeleton count={4} />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  return <AddOnsView {...ctx} />;
}
