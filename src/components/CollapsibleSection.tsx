import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface CollapsibleSectionProps {
  title: string;
  subtitle?: React.ReactNode;
  meta?: React.ReactNode;
  icon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  headerAction?: React.ReactNode;
  connected?: boolean;
  defaultOpen?: boolean;
  collapseOnConnect?: boolean;
  openSignal?: number;
  borderTone?: 'default' | 'emerald' | 'blue' | 'amber';
  cornerRibbon?: React.ReactNode;
  children: React.ReactNode;
}

const BORDER_TONE_CLASS: Record<NonNullable<CollapsibleSectionProps['borderTone']>, string> = {
  default: 'border-slate-200 dark:border-slate-800',
  emerald: 'border-emerald-600 dark:border-emerald-500',
  blue: 'border-blue-500 dark:border-blue-600',
  amber: 'border-amber-500 dark:border-amber-600',
};

export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  subtitle,
  meta,
  icon,
  rightIcon,
  headerAction,
  connected = false,
  defaultOpen = true,
  collapseOnConnect = true,
  openSignal,
  borderTone = 'default',
  cornerRibbon,
  children,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(() => (connected && collapseOnConnect ? false : defaultOpen));
  const prevConnectedRef = useRef<boolean>(connected);
  const contentId = useId();

  useEffect(() => {
    if (connected && !prevConnectedRef.current && collapseOnConnect) {
      setIsOpen(false);
    } else if (!connected && prevConnectedRef.current) {
      setIsOpen(defaultOpen);
    }
    prevConnectedRef.current = connected;
  }, [connected, defaultOpen, collapseOnConnect]);

  useEffect(() => {
    if (openSignal && openSignal > 0) {
      setIsOpen(true);
    }
  }, [openSignal]);

  return (
    <section className={`relative rounded-xl border bg-white transition-colors dark:bg-slate-900 ${BORDER_TONE_CLASS[borderTone]}`}>
      {cornerRibbon}
      <div className={`px-3.5 py-3 sm:px-6 sm:py-4 ${cornerRibbon ? 'pr-12 sm:pr-14' : ''}`}>
        <div className="flex items-start justify-between gap-2.5 sm:items-center sm:gap-3">
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            aria-controls={contentId}
            className="flex min-w-0 flex-1 items-start gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:gap-2.5"
          >
            <span className="flex h-5 shrink-0 items-center text-slate-400 sm:h-6 dark:text-slate-500">
              {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </span>
            {icon && <span className="flex h-5 shrink-0 items-center sm:h-6">{icon}</span>}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 sm:gap-x-2.5">
                <h2 className="font-display text-sm leading-5 font-semibold text-slate-900 sm:text-base sm:leading-6 dark:text-slate-100">
                  {title}
                </h2>
                {meta && (
                  <span className="text-xs leading-5 font-normal text-slate-500 dark:text-slate-400">
                    {meta}
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {subtitle}
                </p>
              )}
            </div>
          </button>

          {(headerAction || rightIcon) && (
            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              {headerAction && <div className="hidden sm:flex sm:items-center sm:gap-2">{headerAction}</div>}
              {rightIcon && (
                <span className="inline-flex h-5 shrink-0 items-center sm:h-6">{rightIcon}</span>
              )}
            </div>
          )}
        </div>

        {headerAction && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-6 sm:hidden">
            {headerAction}
          </div>
        )}
      </div>

      {isOpen && (
        <div id={contentId} className="border-t border-slate-200 px-3.5 py-4 sm:px-6 sm:py-5 dark:border-slate-800">
          {children}
        </div>
      )}
    </section>
  );
};
