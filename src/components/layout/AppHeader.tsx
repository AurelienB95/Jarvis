import type { ReactNode } from 'react';

interface AppHeaderProps {
  title: string;
  action?: ReactNode;
}

export function AppHeader({ title, action }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 h-13 border-b border-zinc-800/80 bg-[#09090b]/85 backdrop-blur-md">
      <div className="mx-auto flex h-full w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="text-base font-semibold tracking-tight text-zinc-100 whitespace-nowrap shrink-0">
            Jarvis
          </span>
          <span className="text-zinc-700" aria-hidden="true">
            /
          </span>
          <h1 className="truncate text-sm font-medium text-zinc-400">
            {title}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {action}
        </div>
      </div>
    </header>
  );
}
