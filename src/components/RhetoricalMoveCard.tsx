'use client';

import { RhetoricalMove, ARGUMENT_COLORS } from '@/types';

interface RhetoricalMoveCardProps {
  move: RhetoricalMove;
  colorMap: Record<string, string>;
}

export default function RhetoricalMoveCard({ move, colorMap }: RhetoricalMoveCardProps) {
  return (
    <div className="bg-neutral-900 border border-neutral-700 p-4">
      <div className="flex flex-wrap gap-1 mb-3">
        {move.supports_arguments.map((argId) => (
          <span
            key={argId}
            className="px-2 py-0.5 text-white font-bold"
            style={{ backgroundColor: colorMap[argId] || ARGUMENT_COLORS[argId] || '#64748b' }}
          >
            {argId}
          </span>
        ))}
      </div>
      
      <h4 className="font-medium text-neutral-100 mb-2">{move.move}</h4>
      
      <p className="text-neutral-400 mb-3">{move.contribution}</p>
      
      <div className="flex flex-wrap gap-1 mb-3">
        {move.textual_tools.map((tool) => (
          <span
            key={tool}
            className="px-2 py-0.5 bg-neutral-800 text-neutral-400"
          >
            {tool}
          </span>
        ))}
      </div>
      
      <details className="group">
        <summary className="cursor-pointer text-neutral-500 hover:text-neutral-300">
          View text snippet
        </summary>
        <blockquote className="mt-2 pl-3 border-l-2 border-neutral-600 text-neutral-400 italic">
          {move.full_text_snippet}
        </blockquote>
      </details>
    </div>
  );
}
