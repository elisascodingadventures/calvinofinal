'use client';

import { Argument, ARGUMENT_COLORS } from '@/types';
import { useState } from 'react';

interface ColorLegendProps {
  arguments: Argument[];
  colorMap: Record<string, string>;
  onColorChange: (argId: string, color: string) => void;
}

export default function ColorLegend({ arguments: args, colorMap, onColorChange }: ColorLegendProps) {
  const [editingId, setEditingId] = useState<string | null>(null);

  return (
    <div className="bg-neutral-900 border border-neutral-700 p-4">
      <h3 className="font-bold text-neutral-100 mb-3">Argument Legend</h3>
      <div className="space-y-2">
        {args.map((arg) => {
          const color = colorMap[arg.id] || ARGUMENT_COLORS[arg.id] || '#64748b';
          return (
            <div key={arg.id} className="flex items-center gap-2">
              {editingId === arg.id ? (
                <input
                  type="color"
                  value={color}
                  onChange={(e) => onColorChange(arg.id, e.target.value)}
                  onBlur={() => setEditingId(null)}
                  className="w-8 h-8 cursor-pointer"
                  autoFocus
                />
              ) : (
                <button
                  onClick={() => setEditingId(arg.id)}
                  className="w-8 h-8 border border-neutral-600 hover:border-neutral-400 transition-colors"
                  style={{ backgroundColor: color }}
                  title="Click to change color"
                />
              )}
              <span className="font-bold text-neutral-300">{arg.id}:</span>
              <span className="text-neutral-400 line-clamp-1 flex-1">
                {arg.claim}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
