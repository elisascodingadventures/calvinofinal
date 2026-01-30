'use client';

import { useState } from 'react';
import { MemoAnalysis, ARGUMENT_COLORS } from '@/types';
import ArgumentCard from './ArgumentCard';
import RhetoricalMoveCard from './RhetoricalMoveCard';

interface ArgumentsViewProps {
  memo: MemoAnalysis;
  colorMap: Record<string, string>;
}

export default function ArgumentsView({ memo, colorMap }: ArgumentsViewProps) {
  const [selectedArg, setSelectedArg] = useState<string | null>(null);

  const getMovesForArgument = (argId: string) => {
    return memo.rhetorical_moves.filter(move => 
      move.supports_arguments.includes(argId)
    );
  };

  const selectedMoves = selectedArg ? getMovesForArgument(selectedArg) : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div>
        <h2 className="font-bold text-neutral-100 mb-4">
          Arguments ({memo.arguments.length})
        </h2>
        <div className="space-y-3">
          {memo.arguments.map((arg) => (
            <ArgumentCard
              key={arg.id}
              argument={arg}
              isSelected={selectedArg === arg.id}
              onClick={() => setSelectedArg(selectedArg === arg.id ? null : arg.id)}
              moveCount={getMovesForArgument(arg.id).length}
            />
          ))}
        </div>
      </div>

      <div>
        <h2 className="font-bold text-neutral-100 mb-4">
          {selectedArg 
            ? `Rhetorical Moves for ${selectedArg} (${selectedMoves.length})`
            : `All Rhetorical Moves (${memo.rhetorical_moves.length})`
          }
        </h2>
        <div className="space-y-3 max-h-[calc(100vh-200px)] overflow-y-auto pr-2">
          {(selectedArg ? selectedMoves : memo.rhetorical_moves).map((move, index) => (
            <RhetoricalMoveCard
              key={index}
              move={move}
              colorMap={colorMap}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
