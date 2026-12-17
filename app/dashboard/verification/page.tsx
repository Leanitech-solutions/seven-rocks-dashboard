"use client";

import React from 'react';
import StaffVerificationView from '../../../components/StaffVerificationView';
import { useDashboardContext } from '../../../DashboardContext';
import { TableSkeleton, Skeleton } from '../../../components/Skeleton';

export default function VerificationPage() {
  const ctx = useDashboardContext();

  if (ctx?.isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center bg-white p-6 rounded-2xl border border-brand-border shadow-xs">
          <div className="space-y-1.5">
            <Skeleton className="h-6 w-48 rounded" />
            <Skeleton className="h-3.5 w-72 rounded" />
          </div>
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
        <TableSkeleton rows={7} cols={6} />
      </div>
    );
  }

  return (
    <StaffVerificationView
      tenants={ctx.tenants}
      invoices={ctx.invoices}
      onUpdateTenant={ctx.onUpdateTenant}
      onAddActivity={ctx.onAddActivity}
      searchTerm={ctx.searchTerm}
      setSearchTerm={ctx.setSearchTerm}
      extensionRequests={ctx.extensionRequests}
      onApproveExtensionRequest={ctx.onApproveExtensionRequest}
      onRejectExtensionRequest={ctx.onRejectExtensionRequest}
    />
  );
}
