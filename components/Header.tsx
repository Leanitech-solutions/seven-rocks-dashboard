"use client";
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Search, Calendar, ShieldCheck, HelpCircle, Menu, Download, BookOpen } from 'lucide-react';

interface HeaderProps {
  title: string;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  onOpenFaq: () => void;
  onOpenMobileSidebar?: () => void;
  onOpenExport?: () => void;
}

export default function Header({ title, searchTerm, setSearchTerm, onOpenFaq, onOpenMobileSidebar, onOpenExport }: HeaderProps) {
  const [formattedDate, setFormattedDate] = useState<string>('');

  useEffect(() => {
    const updateDate = () => {
      const now = new Date();
      setFormattedDate(
        now.toLocaleDateString('en-US', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })
      );
    };

    updateDate();
    const interval = setInterval(updateDate, 60000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="h-20 bg-white border-b border-brand-border px-4 md:px-8 flex items-center justify-between shrink-0">
      {/* Left section: Title & Hamburger */}
      <div className="flex items-center space-x-3 md:space-x-4 min-w-0">
        {onOpenMobileSidebar && (
          <button 
            onClick={onOpenMobileSidebar}
            className="lg:hidden p-2 text-brand-secondary hover:text-brand-primary hover:bg-brand-surface rounded-xl border border-brand-border cursor-pointer shrink-0"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        
        <h2 className="text-sm md:text-xl font-bold font-serif text-brand-primary tracking-tight truncate">{title}</h2>
        
        <div className="hidden sm:flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-brand-surface text-brand-secondary text-[10px] md:text-xs font-medium border border-brand-border shrink-0">
          <ShieldCheck className="h-3.5 w-3.5 text-brand-primary" />
          <span>Secure SSL</span>
        </div>
      </div>

      {/* Search and Quick Actions */}
      <div className="flex items-center space-x-2 md:space-x-6">
        {/* Search Input */}
        <div className="relative w-32 sm:w-48 md:w-64">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search className="h-4 w-4 text-brand-stone" />
          </span>
          <input
            type="text"
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 bg-brand-bg border border-brand-border rounded-lg text-xs font-medium placeholder-brand-stone focus:outline-none focus:ring-2 focus:ring-brand-primary focus:border-brand-primary transition-all text-brand-dark"
          />
        </div>

        {/* Date Display */}
        <div className="hidden md:flex items-center space-x-2 text-brand-secondary">
          <Calendar className="h-4 w-4 text-brand-stone" />
          <span className="text-xs font-semibold font-mono" suppressHydrationWarning>
            {formattedDate}
          </span>
        </div>

        {/* CSV Export Center Quick Link */}
        {onOpenExport && (
          <button
            onClick={onOpenExport}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 md:px-3 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-natural-orange rounded-lg text-[10px] md:text-xs font-bold transition-all shadow-2xs shrink-0 cursor-pointer"
            title="Open Seven Rocks CSV Export Center (Timeline & Monthly datasets)"
          >
            <Download className="h-3.5 w-3.5 text-natural-orange" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
        )}

        {/* App Usage Guide Quick Link */}
        <Link
          href="/dashboard/docs"
          className="flex items-center space-x-1 px-2.5 py-1.5 md:px-3 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-primary rounded-lg text-[10px] md:text-xs font-semibold transition-colors shrink-0"
          title="Open Seven Rocks Interactive Usage Guide & Feature Documentation"
        >
          <BookOpen className="h-3.5 w-3.5 text-brand-primary" />
          <span className="hidden sm:inline">App Guide</span>
        </Link>

        {/* FAQ Quick Link */}
        <button
          onClick={onOpenFaq}
          className="flex items-center space-x-1 px-2.5 py-1.5 md:px-3 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-primary rounded-lg text-[10px] md:text-xs font-semibold transition-colors shrink-0"
          title="View Active Policies & FAQ summary"
        >
          <HelpCircle className="h-3.5 w-3.5 text-brand-primary" />
          <span className="hidden sm:inline">Policies & FAQ</span>
        </button>
      </div>
    </header>
  );
}
