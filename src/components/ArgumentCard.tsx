'use client';

import { Argument, ARGUMENT_COLORS } from '@/types';

interface ArgumentCardProps {
  argument: Argument;
  isSelected: boolean;
  onClick: () => void;
  moveCount: number;
}

export default function ArgumentCard({ argument, isSelected, onClick, moveCount }: ArgumentCardProps) {
  const color = ARGUMENT_COLORS[argument.id] || '#64748b';
  
  return (
    <button
      onClick={onClick}
      className={`w-full text-left p-4 border transition-all ${
        isSelected 
          ? 'scale-[1.02]' 
          : 'hover:border-neutral-600'
      }`}
      style={{ 
        borderColor: isSelected ? color : '#404040',
        backgroundColor: isSelected ? `${color}20` : '#171717'
      }}
    >
      <div className="flex items-center gap-2 mb-2">
        <span 
          className="px-2 py-1 text-white font-bold"
          style={{ backgroundColor: color }}
        >
          {argument.id}
        </span>
        <span className="text-neutral-500">
          {moveCount} rhetorical move{moveCount !== 1 ? 's' : ''}
        </span>
      </div>
      <h3 className="font-medium text-neutral-100 mb-2 line-clamp-2">
        {argument.claim}
      </h3>
      {isSelected && (
        <p className="text-neutral-400 mt-2">
          {argument.summary}
        </p>
      )}
    </button>
  );
}
