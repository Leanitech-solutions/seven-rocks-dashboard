'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Search,
  CheckCircle2,
  Info,
  ArrowUpRight,
  Link2,
  Check,
  Shield,
  Users,
  Sparkles,
  FileText,
  X,
} from 'lucide-react';
import {
  APP_DOC_SECTIONS,
  AppDocSection,
  DocPortalContext,
} from '../lib/appDocs';

interface AppDocsViewProps {
  portalContext: DocPortalContext;
}

export default function AppDocsView({ portalContext }: AppDocsViewProps) {
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'resident' | 'staff'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const jumpToSection = (sectionId: string, resetFilters = false) => {
    if (resetFilters) {
      setAudienceFilter('all');
      setSearchQuery('');
    }
    setHighlightedId(sectionId);
    window.setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
    window.setTimeout(() => {
      setHighlightedId((prev) => (prev === sectionId ? null : prev));
    }, 3200);
  };

  useEffect(() => {
    const syncHash = () => {
      const rawHash = window.location.hash.replace(/^#/, '');
      if (rawHash) {
        jumpToSection(rawHash, true);
      }
    };

    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return APP_DOC_SECTIONS.filter((section) => {
      const matchesAudience =
        audienceFilter === 'all' ||
        section.audience === audienceFilter ||
        section.audience === 'all';
      if (!matchesAudience) return false;
      if (!q) return true;

      return (
        section.title.toLowerCase().includes(q) ||
        section.shortSummary.toLowerCase().includes(q) ||
        section.category.toLowerCase().includes(q) ||
        section.locationLabel.toLowerCase().includes(q) ||
        section.roles.some((r) => r.toLowerCase().includes(q)) ||
        section.steps.some((step) => step.toLowerCase().includes(q)) ||
        section.notes.some((note) => note.toLowerCase().includes(q))
      );
    });
  }, [audienceFilter, searchQuery]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, AppDocSection[]>();
    for (const section of filteredSections) {
      const list = map.get(section.category) ?? [];
      list.push(section);
      map.set(section.category, list);
    }
    return Array.from(map.entries());
  }, [filteredSections]);

  const handleCopyAnchor = async (sectionId: string) => {
    try {
      const base = portalContext === 'staff' ? '/dashboard/docs' : '/docs';
      const url = `${window.location.origin}${base}#${sectionId}`;
      await navigator.clipboard.writeText(url);
      setCopiedId(sectionId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === sectionId ? null : prev));
      }, 2000);
    } catch {
      // Fallback: update location hash if clipboard is unavailable
      window.location.hash = sectionId;
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Hero Banner */}
      <div className="bg-[#5A5A40] rounded-2xl p-6 text-white shadow-brand border border-[#4A4A33] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center space-x-2.5">
            <BookOpen className="h-6 w-6 text-emerald-300 shrink-0" />
            <h2 className="text-xl font-bold font-serif tracking-tight !text-white">
              Seven Rocks Application Usage Guide
            </h2>
          </div>
          <p className="text-xs text-[#E5E0D8]/85 leading-relaxed font-medium">
            Step-by-step operating instructions, role permissions, onboarding workflows, and compliance rules for residents and staff. Click any help tooltip across the app to jump straight to its guide below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-[#4A4A33] text-emerald-200 text-xs font-bold rounded-xl border border-white/10">
            <FileText className="h-3.5 w-3.5" />
            <span>{APP_DOC_SECTIONS.length} Interactive Guides</span>
          </span>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-brand-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-stone" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search workflows, roles, invoices, GDPR, check-out..."
            className="w-full pl-9 pr-8 py-2 bg-brand-surface border border-brand-border rounded-xl text-xs text-brand-dark focus:outline-none focus:border-brand-primary"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear documentation search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-brand-stone hover:text-brand-dark cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {[
            { id: 'all', label: 'All Guides', icon: Sparkles },
            { id: 'resident', label: 'Resident Guide', icon: Users },
            { id: 'staff', label: 'Staff & Admin Guide', icon: Shield },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = audienceFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAudienceFilter(tab.id as 'all' | 'resident' | 'staff')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer flex items-center space-x-1.5 ${
                  active
                    ? 'bg-brand-primary text-white shadow-xs'
                    : 'bg-brand-surface text-brand-secondary hover:text-brand-dark border border-brand-border'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Layout: Quick Navigation Sidebar + Content Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Table of Contents */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white rounded-2xl border border-brand-border p-4 shadow-xs lg:sticky lg:top-6 space-y-4">
          <div className="border-b border-brand-border pb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-stone font-sans">
              Quick Jump Index
            </h3>
            <span className="text-[10px] font-mono text-brand-stone">
              {filteredSections.length} shown
            </span>
          </div>

          {groupedByCategory.length === 0 ? (
            <p className="text-xs text-brand-stone italic py-2">
              No sections match your filter.
            </p>
          ) : (
            <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
              {groupedByCategory.map(([category, sections]) => (
                <div key={category} className="space-y-1.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-brand-primary">
                    {category}
                  </p>
                  <div className="space-y-1">
                    {sections.map((section) => {
                      const isActive = highlightedId === section.id;
                      return (
                        <a
                          key={section.id}
                          href={`#${section.id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            window.history.replaceState(null, '', `#${section.id}`);
                            jumpToSection(section.id);
                          }}
                          className={`block px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            isActive
                              ? 'bg-brand-primary text-white font-bold'
                              : 'text-brand-secondary hover:bg-brand-surface hover:text-brand-dark'
                          }`}
                        >
                          {section.title}
                        </a>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Sections List */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-5">
          {filteredSections.length === 0 ? (
            <div className="bg-white rounded-2xl border border-brand-border p-10 text-center space-y-2 shadow-xs">
              <p className="text-sm font-bold text-brand-dark">No matching documentation found</p>
              <p className="text-xs text-brand-secondary">
                Try clearing the search query or switching to &ldquo;All Guides&rdquo;.
              </p>
            </div>
          ) : (
            filteredSections.map((section) => {
              const isHighlighted = highlightedId === section.id;
              const actionHref =
                portalContext === 'staff' ? section.staffHref : section.residentHref;

              return (
                <article
                  key={section.id}
                  id={section.id}
                  className={`scroll-mt-24 bg-white rounded-2xl border p-6 shadow-xs transition-all duration-300 space-y-4 ${
                    isHighlighted
                      ? 'border-brand-primary ring-2 ring-brand-primary/35 bg-brand-surface/35'
                      : 'border-brand-border'
                  }`}
                >
                  {/* Section Header */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-brand-border/70 pb-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-surface text-brand-primary border border-brand-border">
                          {section.category}
                        </span>
                        {section.roles.map((role) => (
                          <span
                            key={role}
                            className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                          >
                            {role}
                          </span>
                        ))}
                      </div>
                      <h3 className="text-lg font-bold font-serif text-brand-dark">
                        {section.title}
                      </h3>
                      <p className="text-[11px] font-mono text-brand-stone">
                        Where to find it: {section.locationLabel}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyAnchor(section.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-brand-border bg-brand-surface hover:bg-[#E5E0D8] text-[11px] font-bold text-brand-secondary flex items-center gap-1 cursor-pointer transition-colors"
                        title="Copy direct link to this guide"
                      >
                        {copiedId === section.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            <span className="text-emerald-800">Copied</span>
                          </>
                        ) : (
                          <>
                            <Link2 className="h-3.5 w-3.5" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>

                      {actionHref && (
                        <Link
                          href={actionHref}
                          className="px-3 py-1.5 rounded-lg bg-brand-primary hover:bg-[#4E4E37] text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
                        >
                          <span>Open Screen</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Concise Summary */}
                  <p className="text-xs text-brand-secondary leading-relaxed font-medium">
                    {section.shortSummary}
                  </p>

                  {/* Step-by-step workflow */}
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-brand-stone font-sans">
                      How to Use This Feature
                    </h4>
                    <ol className="space-y-2">
                      {section.steps.map((step, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-xs text-brand-dark bg-brand-surface/40 border border-brand-border/60 rounded-xl p-3"
                        >
                          <span className="h-5 w-5 rounded-full bg-brand-primary text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <span className="leading-relaxed">{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Key Rules / Notes */}
                  {section.notes.length > 0 && (
                    <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3.5 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-950">
                        <Info className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                        <span>Important Rules &amp; Notes</span>
                      </div>
                      <ul className="space-y-1 text-[11px] text-amber-900 leading-relaxed font-medium">
                        {section.notes.map((note, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <CheckCircle2 className="h-3 w-3 text-amber-700 shrink-0 mt-1" />
                            <span>{note}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
