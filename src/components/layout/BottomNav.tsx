import { Brain, Gauge, MessageSquare, Settings } from 'lucide-react';
import type { ComponentType } from 'react';

export type AppTab = 'chat' | 'memory' | 'quota' | 'settings';

interface BottomNavProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  Icon: ComponentType<{ className?: string }>;
}> = [
  { id: 'chat', label: 'Chat', Icon: MessageSquare },
  { id: 'memory', label: 'Mémoire', Icon: Brain },
  { id: 'quota', label: 'Quota', Icon: Gauge },
  { id: 'settings', label: 'Réglages', Icon: Settings },
];

export function BottomNav({ activeTab, onChangeTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800/80 bg-[#09090b]/92 backdrop-blur-md pb-safe"
    >
      <div className="mx-auto grid h-16 max-w-5xl grid-cols-4 items-center px-2">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70 whitespace-nowrap shrink-0 ${
                isActive
                  ? 'text-sky-400'
                  : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              {isActive && (
                <span
                  className="absolute top-0 h-0.5 w-8 rounded-full bg-sky-400"
                  aria-hidden="true"
                />
              )}
              <Icon className="h-5 w-5" />
              <span className="leading-none tracking-tight">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
