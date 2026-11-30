"use client";
import AdminsView from '../../../components/AdminsView';
import { useDashboardContext } from '../../../DashboardContext';
import { TableSkeleton, Skeleton } from '../../../components/Skeleton';

export default function AdminsPage() {
  const ctx = useDashboardContext();

  if (ctx?.isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center bg-white p-6 rounded-2xl border border-brand-border shadow-xs">
          <div className="space-y-1.5">
            <Skeleton className="h-6 w-44 rounded" />
            <Skeleton className="h-3.5 w-72 rounded" />
          </div>
          <Skeleton className="h-9 w-36 rounded-xl" />
        </div>
        <TableSkeleton rows={5} cols={5} />
      </div>
    );
  }

  return <AdminsView {...ctx} />;
}
