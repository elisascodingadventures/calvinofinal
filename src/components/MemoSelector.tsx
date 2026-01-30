'use client';

import { MemoName, MEMO_NAMES } from '@/types';

interface MemoSelectorProps {
  selectedMemo: MemoName;
  onSelect: (memo: MemoName) => void;
}

export default function MemoSelector({ selectedMemo, onSelect }: MemoSelectorProps) {
  return (
    <div className="flex gap-2 flex-wrap">
      {MEMO_NAMES.map((memo) => (
        <button
          key={memo}
          onClick={() => onSelect(memo)}
          className={`px-4 py-2 font-medium capitalize transition-all ${
            selectedMemo === memo
              ? 'bg-neutral-100 text-neutral-900'
              : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
          }`}
        >
          {memo}
        </button>
      ))}
    </div>
  );
}
