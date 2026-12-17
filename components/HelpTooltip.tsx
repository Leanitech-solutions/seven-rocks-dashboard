'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HelpCircle, ArrowUpRight, BookOpen, X } from 'lucide-react';
import { DocPortalContext, DocSectionId, getDocHref } from '../lib/appDocs';

export interface HelpTooltipProps {
  title: string;
  description: string;
  docId: DocSectionId;
  context?: DocPortalContext;
  linkLabel?: string;
  label?: string;
  variant?: 'default' | 'onDark';
  className?: string;
}

const POPOVER_WIDTH = 288;

export function HelpTooltip({
  title,
  description,
  docId,
  context,
  linkLabel = 'Open step-by-step guide',
  label,
  variant = 'default',
  className = '',
}: HelpTooltipProps) {
  const pathname = usePathname();
  const popoverId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const hoverOpenedAtRef = useRef<number>(0);

  const [mounted, setMounted] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [coords, setCoords] = useState<{ top?: number; bottom?: number; left: number }>({
    top: 0,
    left: 12,
  });

  const resolvedContext: DocPortalContext =
    context ?? (pathname?.startsWith('/dashboard') ? 'staff' : 'public');
  const docHref = getDocHref(docId, resolvedContext);
  const isOpen = isHovered || isPinned;

  useEffect(() => {
    setMounted(true);
    return () => {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(POPOVER_WIDTH, vw - 24);
    const openAbove = vh - rect.bottom < 195 && rect.top > 195;

    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(12, Math.min(left, vw - width - 12));

    if (openAbove) {
      setCoords({ bottom: Math.max(12, vh - rect.top + 8), left });
    } else {
      setCoords({ top: Math.max(12, rect.bottom + 8), left });
    }
  }, []);

  const closeAll = useCallback(() => {
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    setIsHovered(false);
    setIsPinned(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleScrollOrResize = () => updatePosition();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAll();
      }
    };
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      closeAll();
    };

    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);

    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [isOpen, updatePosition, closeAll]);

  const scheduleHoverOpen = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (isHovered || hoverTimerRef.current) return;
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      hoverOpenedAtRef.current = Date.now();
      updatePosition();
      setIsHovered(true);
    }, 110);
  };

  const scheduleHoverClose = () => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setIsHovered(false);
    }, 180);
  };

  const handleToggleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    updatePosition();
    if (isPinned) {
      closeAll();
      return;
    }
    setIsPinned(true);
    setIsHovered(true);
  };

  const buttonClasses =
    variant === 'onDark'
      ? 'text-emerald-200/90 hover:text-white bg-white/10 hover:bg-white/20 border-white/20'
      : 'text-brand-stone hover:text-brand-primary bg-brand-surface/80 hover:bg-brand-surface border-brand-border/80';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggleClick}
        onMouseEnter={scheduleHoverOpen}
        onMouseLeave={scheduleHoverClose}
        onFocus={updatePosition}
        aria-label={label || `Help for ${title}`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? popoverId : undefined}
        data-doc-id={docId}
        className={`inline-flex items-center justify-center h-5 w-5 rounded-full border transition-colors cursor-pointer shrink-0 focus:outline-none focus:ring-2 focus:ring-brand-primary/50 ${buttonClasses} ${className}`}
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {mounted &&
        isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            id={popoverId}
            role="dialog"
            aria-label={title}
            onMouseEnter={() => {
              if (closeTimerRef.current) {
                window.clearTimeout(closeTimerRef.current);
                closeTimerRef.current = null;
              }
            }}
            onMouseLeave={scheduleHoverClose}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              ...(coords.top !== undefined ? { top: `${coords.top}px` } : {}),
              ...(coords.bottom !== undefined ? { bottom: `${coords.bottom}px` } : {}),
              left: `${coords.left}px`,
              width: `min(${POPOVER_WIDTH}px, calc(100vw - 24px))`,
              zIndex: 9999,
            }}
            className="bg-white rounded-2xl border border-brand-border shadow-xl p-3.5 text-left space-y-2.5 font-sans not-italic"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <BookOpen className="h-3.5 w-3.5 text-brand-primary shrink-0" />
                <h6 className="text-xs font-bold text-brand-dark leading-snug">
                  {title}
                </h6>
              </div>
              <button
                type="button"
                onClick={closeAll}
                aria-label="Close tooltip"
                className="text-brand-stone hover:text-brand-dark p-0.5 rounded cursor-pointer shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="text-[11px] text-brand-secondary leading-relaxed font-normal">
              {description}
            </p>

            <div className="pt-2 border-t border-brand-border/70 flex items-center justify-between">
              <Link
                href={docHref}
                onClick={() => closeAll()}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-primary hover:underline"
              >
                <span>{linkLabel}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <span className="text-[9px] font-mono text-brand-stone uppercase">
                Docs
              </span>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export default HelpTooltip;
