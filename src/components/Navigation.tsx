import { BarChart3, BookOpen, Home, Mic } from 'lucide-react';
import type { AppTab } from '../types';

interface NavigationProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onStartTalking: () => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; mobileLabel: string }> = [
  { id: 'home', label: 'Home', mobileLabel: 'Home' },
  { id: 'talk', label: 'Talk', mobileLabel: 'Talk' },
  { id: 'practice', label: 'Practice', mobileLabel: 'Practice' },
  { id: 'learning', label: 'My Learning', mobileLabel: 'Learning' },
];

export function Navigation({ activeTab, onSelectTab, onStartTalking }: NavigationProps) {
  return (
    <>
      {/* Desktop & Tablet 3-zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="font-display text-2xl font-bold tracking-tight text-brand whitespace-nowrap shrink-0 hover:text-brand-hover transition-colors"
          >
            SpeakBuddy AI
          </button>

          {/* Zone 2: 4 single-line text links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-base font-semibold"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative py-2 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-brand font-bold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-1 rounded-full bg-marigold-accent"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onStartTalking}
              className="btn-story-primary inline-flex min-h-[42px] items-center justify-center rounded-2xl bg-brand px-5 py-2 text-sm font-bold text-white whitespace-nowrap shrink-0 transition-all hover:bg-brand-hover"
            >
              Start Talking
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar (56px compact to keep sticky chrome well under 15% viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-4 items-center border-t border-line bg-surface/95 backdrop-blur-md"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          const Icon =
            item.id === 'home'
              ? Home
              : item.id === 'talk'
                ? Mic
                : item.id === 'practice'
                  ? BookOpen
                  : BarChart3;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-brand font-semibold' : 'text-ink-muted'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8} />
              <span className="text-[11px] leading-none whitespace-nowrap">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
