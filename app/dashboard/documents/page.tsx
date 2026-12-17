"use client";

import React from 'react';
import DocumentGeneratorView from '../../../components/DocumentGeneratorView';
import { useDashboardContext } from '../../../DashboardContext';
import { Skeleton } from '../../../components/Skeleton';

export default function DocumentGeneratorPage() {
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
            <Skeleton className="h-9 w-32 rounded-xl" />
            <Skeleton className="h-9 w-32 rounded-xl" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-brand-border shadow-xs space-y-5">
            <Skeleton className="h-5 w-40 rounded" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-5 w-36 rounded" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
          <div className="lg:col-span-7 bg-white p-8 md:p-12 rounded-2xl border border-brand-border shadow-lg min-h-[600px] space-y-6">
            <div className="flex justify-between">
              <Skeleton className="h-12 w-36 rounded" />
              <Skeleton className="h-8 w-28 rounded" />
            </div>
            <Skeleton className="h-4 w-48 rounded" />
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <DocumentGeneratorView
      tenants={ctx.tenants}
      invoices={ctx.invoices}
      onCreateInvoice={ctx.onCreateInvoice}
      onSendInvoiceToTenant={ctx.onSendInvoiceToTenant}
      onUpdateTenant={ctx.onUpdateTenant}
      onAddActivity={ctx.onAddActivity}
    />
  );
}
