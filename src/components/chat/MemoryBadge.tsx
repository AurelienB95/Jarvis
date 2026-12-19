import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { Memory } from '../../types';
import { formatSimilarity } from '../../utils/format';

interface MemoryBadgeProps {
  memories: Memory[];
}

export function MemoryBadge({ memories }: MemoryBadgeProps) {
  const [expanded, setExpanded] = useState(false);

  if (!memories || memories.length === 0) {
    return null;
  }

  const label =
    memories.length === 1
      ? '1 mémoire consultée'
      : `${memories.length} mémoires consultées`;

  return (
    <div className="mt-2.5">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-sky-400/90 transition-colors hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 rounded-md whitespace-nowrap"
      >
        <span>{label}</span>
        {expanded ? (
          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <ul className="mt-2 space-y-2 border-t border-zinc-800/80 pt-2.5">
          {memories.map((memory) => (
            <li key={memory.id} className="text-xs leading-relaxed text-zinc-400">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                <span className="capitalize">{memory.category}</span>
                {typeof memory.similarity === 'number' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatSimilarity(memory.similarity)}
                    </span>
                  </>
                )}
              </div>
              <p className="mt-0.5 text-zinc-300 line-clamp-3">{memory.content}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
