"use client";

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { 
  ShieldCheck, 
  Trash2, 
  Calendar, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  Loader2, 
  Building2, 
  FileText,
  ArrowRight
} from 'lucide-react';
import { LegalFooter } from '../../components/LegalFooter';
import HelpTooltip from '../../components/HelpTooltip';

interface TenantRetentionData {
  id: string;
  name: string;
  email: string;
  roomNumber: string;
  propertyLocation: string;
  status: string;
  checkedOutAt: string;
  dataRetentionDays: number;
  scheduledDataPurgeDate: string;
  purgeDate30: string;
  purgeDate90: string;
  isPurged: boolean;
  dataPurgedAt?: string | null;
}

function RetentionPageContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id');
  const token = searchParams.get('token');
  const initialAction = searchParams.get('action');

  const [loading, setLoading] = useState<boolean>(true);
  const [processing, setProcessing] = useState<boolean>(false);
  const [tenant, setTenant] = useState<TenantRetentionData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Fetch initial retention status
  useEffect(() => {
    if (!id || !token) {
      setError('Invalid access link. Please verify the link from your check-out email.');
      setLoading(false);
      return;
    }

    fetch(`/api/retention?id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Unable to retrieve retention details.');
        }
        return res.json();
      })
      .then((data) => {
        setTenant(data.tenant);
        setLoading(false);

        // If URL requested an immediate action, trigger it
        if (initialAction === 'extend90' && data.tenant && !data.tenant.isPurged) {
          handleAction('extend_90');
        } else if (initialAction === 'delete_now' && data.tenant && !data.tenant.isPurged) {
          // Keep manual confirmation before wiping
        }
      })
      .catch((err) => {
        setError(err.message || 'Failed to load retention records.');
        setLoading(false);
      });
  }, [id, token, initialAction]);

  const handleAction = async (action: 'extend_90' | 'keep_30' | 'delete_now') => {
    if (!id || !token) return;

    if (action === 'delete_now') {
      const confirmed = window.confirm(
        'Are you sure you want to permanently erase your personal identification documents, uploaded contracts, handover photos, and stay profile now? (Note: Statutory accounting invoices are preserved for 7 years under Austrian BAO § 132 tax law.) This action cannot be undone.'
      );
      if (!confirmed) return;
    }

    setProcessing(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const res = await fetch('/api/retention', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, token, action }),
      });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || 'Failed to update retention preferences.');
      }

      setSuccessMessage(result.message);
      if (result.tenant) {
        setTenant(result.tenant);
      }

      if (!result.isPurged) {
        const freshRes = await fetch(`/api/retention?id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`);
        if (freshRes.ok) {
          const freshData = await freshRes.json();
          setTenant(freshData.tenant);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Operation failed. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F9F8F6] flex flex-col items-center justify-center p-4">
        <Loader2 className="h-8 w-8 text-[#3C3C2A] animate-spin mb-3" />
        <p className="text-xs font-semibold text-stone-600">Loading your data retention preferences...</p>
      </div>
    );
  }

  if (error && !tenant) {
    return (
      <div className="min-h-screen bg-[#F9F8F6] flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-8 max-w-md w-full shadow-sm text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 mx-auto flex items-center justify-center">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold font-serif text-stone-800">Retention Link Unavailable</h2>
          <p className="text-xs text-stone-600 leading-relaxed">{error}</p>
          <div className="pt-2">
            <a
              href="/"
              className="text-xs font-bold text-[#059669] hover:underline"
            >
              &larr; Return to Seven Rocks Home
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F9F8F6] py-12 px-4 sm:px-6">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center gap-2">
            <h1 className="text-2xl font-black font-serif tracking-tight text-[#3C3C2A] uppercase">
              Seven Rocks
            </h1>
            <HelpTooltip
              title="Post Check-Out GDPR Retention"
              description="Checked-out residents can choose 30 or 90 days before non-financial operational data and ID/handover uploads are permanently wiped."
              docId="resident-support-gdpr"
              context="resident"
            />
          </div>
          <p className="text-xs font-mono text-stone-500 uppercase tracking-widest">
            Privacy Governance &bull; Post Check-Out Data Retention
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-3xl border border-stone-200/80 shadow-md p-6 sm:p-8 space-y-6">
          {/* Status Alerts */}
          {successMessage && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start space-x-3 text-emerald-900 text-xs">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Preferences Updated</p>
                <p className="mt-0.5 text-emerald-800">{successMessage}</p>
              </div>
            </div>
          )}

          {error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start space-x-3 text-red-900 text-xs">
              <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Action Failed</p>
                <p className="mt-0.5 text-red-800">{error}</p>
              </div>
            </div>
          )}

          {/* Resident Details */}
          {tenant && (
            <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm font-bold text-stone-900 block">{tenant.name}</span>
                  <span className="text-xs text-stone-500 font-mono">
                    Unit {tenant.roomNumber} &bull; {tenant.propertyLocation}
                  </span>
                </div>
                <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase bg-stone-200 text-stone-700">
                  {tenant.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-stone-200/80">
                <div>
                  <span className="text-stone-500 text-[11px] block">Check-Out Date:</span>
                  <strong className="text-stone-800 font-mono">{tenant.checkedOutAt}</strong>
                </div>
                <div>
                  <span className="text-stone-500 text-[11px] block">Current Retention Schedule:</span>
                  <strong className="text-[#059669] font-mono">{tenant.dataRetentionDays} Days</strong>
                </div>
              </div>
            </div>
          )}

          {/* Current Status Box */}
          {tenant?.isPurged ? (
            <div className="bg-stone-100 border border-stone-300 rounded-2xl p-5 text-center space-y-2">
              <div className="w-10 h-10 rounded-full bg-stone-200 text-stone-600 mx-auto flex items-center justify-center">
                <Trash2 className="h-5 w-5" />
              </div>
              <h3 className="font-bold text-sm text-stone-800">Operational Personal Data Permanently Erased</h3>
              <p className="text-xs text-stone-600 leading-relaxed max-w-sm mx-auto">
                All personal identification documents, uploaded contracts, handover photos, credentials, and operational stay history have been erased and anonymized. Statutory accounting invoices remain archived for 7 years under Austrian tax law (BAO § 132).
              </p>
              {tenant.dataPurgedAt && (
                <span className="text-[10px] text-stone-400 font-mono block">
                  Purged at: {new Date(tenant.dataPurgedAt).toLocaleString()}
                </span>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center space-x-2 text-emerald-900 font-bold text-xs">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>Scheduled Data Deletion</span>
                </div>
                <p className="text-xs text-emerald-850 leading-relaxed">
                  Your identification documents, uploaded contracts, handover photos, and operational stay data are currently scheduled for permanent erasure &amp; anonymization on:
                </p>
                <div className="text-lg font-black font-mono text-emerald-950">
                  {tenant?.scheduledDataPurgeDate}
                </div>
                <p className="text-[11px] text-stone-500 leading-normal">
                  Absolute Time-To-Live (TTL): Records not deleted sooner are automatically purged on the 90th day ({tenant?.purgeDate90}).
                </p>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-bold text-stone-800 uppercase tracking-wider">
                  Update Your Retention Preference
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Extend to 90 Days */}
                  <button
                    type="button"
                    disabled={processing || tenant?.dataRetentionDays === 90}
                    onClick={() => handleAction('extend_90')}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between space-y-2 ${
                      tenant?.dataRetentionDays === 90
                        ? 'bg-emerald-50/80 border-emerald-300 ring-2 ring-emerald-500/20'
                        : 'bg-white hover:bg-stone-50 border-stone-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-stone-900">Extend to 90 Days</span>
                      <Calendar className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="text-[11px] text-stone-500 leading-tight">
                      Keep records for tax filings, corporate expense claims, or travel insurance.
                    </p>
                    <span className="text-[10px] font-bold text-emerald-700 block font-mono">
                      Purge Date: {tenant?.purgeDate90}
                    </span>
                  </button>

                  {/* Keep 30-Day Default */}
                  <button
                    type="button"
                    disabled={processing || tenant?.dataRetentionDays === 30}
                    onClick={() => handleAction('keep_30')}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between space-y-2 ${
                      tenant?.dataRetentionDays === 30
                        ? 'bg-emerald-50/80 border-emerald-300 ring-2 ring-emerald-500/20'
                        : 'bg-white hover:bg-stone-50 border-stone-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-stone-900">Standard 30 Days</span>
                      <Clock className="h-4 w-4 text-stone-600" />
                    </div>
                    <p className="text-[11px] text-stone-500 leading-tight">
                      Default standard deletion window following check-out clearance.
                    </p>
                    <span className="text-[10px] font-bold text-stone-600 block font-mono">
                      Purge Date: {tenant?.purgeDate30}
                    </span>
                  </button>
                </div>

                {/* Immediate Deletion */}
                <div className="pt-2">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => handleAction('delete_now')}
                    className="w-full py-3 px-4 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 rounded-2xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center space-x-2"
                  >
                    <Trash2 className="h-4 w-4 text-red-600" />
                    <span>Delete All My ID &amp; Operational Records Immediately</span>
                  </button>
                  <p className="text-[10px] text-stone-400 text-center mt-1.5">
                    Irrevocably deletes passport/ID uploads, contracts, handover photos, and operational history. Accounting invoices are retained for 7 years per BAO § 132.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Security & GDPR Disclosure */}
          <div className="pt-4 border-t border-stone-200 text-[11px] text-stone-500 leading-relaxed space-y-1">
            <p>
              <strong>GDPR Article 17 Notice:</strong> Seven Rocks processes resident data strictly under operational necessity. Personal records are minimized and purged in accordance with stated retention windows.
            </p>
          </div>
        </div>

        {/* Footer provided by RetentionPage outer shell */}
      </div>
    </div>
  );
}

export default function RetentionPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F6]">
      <div className="flex-1">
        <Suspense
          fallback={
            <div className="min-h-[60vh] bg-[#F9F8F6] flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#3C3C2A]" />
            </div>
          }
        >
          <RetentionPageContent />
        </Suspense>
      </div>
      <LegalFooter variant="light" />
    </div>
  );
}
