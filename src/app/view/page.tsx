'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { MemoAnalysis, MemoName, ARGUMENT_COLORS } from '@/types';
import MemoSelector from '@/components/MemoSelector';
import ArgumentsView from '@/components/ArgumentsView';
import TextView from '@/components/TextView';

type ViewMode = 'arguments' | 'text';

export default function ViewPage() {
  const [selectedMemo, setSelectedMemo] = useState<MemoName>('lightness');
  const [viewMode, setViewMode] = useState<ViewMode>('arguments');
  const [memoData, setMemoData] = useState<MemoAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [colorMap, setColorMap] = useState<Record<string, string>>({ ...ARGUMENT_COLORS });

  useEffect(() => {
    async function loadMemo() {
      setLoading(true);
      try {
        const res = await fetch(`/data/${selectedMemo}.json`);
        const data = await res.json();
        setMemoData(data);
      } catch (error) {
        console.error('Failed to load memo:', error);
      }
      setLoading(false);
    }
    loadMemo();
  }, [selectedMemo]);

  const handleColorChange = (argId: string, color: string) => {
    setColorMap(prev => ({ ...prev, [argId]: color }));
  };

  return (
    <div className="min-h-screen">
      <header className="bg-neutral-900 border-b border-neutral-700 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <Link 
                href="/"
                className="text-neutral-400 hover:text-neutral-100 transition-colors"
              >
                ← Back
              </Link>
              <div>
                <h1 className="font-bold text-neutral-100">
                  Calvino Rhetoric Explorer
                </h1>
                <p className="text-neutral-500">
                  Six Memos for the Next Millennium
                </p>
              </div>
            </div>
            
            <div className="flex gap-2">
              <button
                onClick={() => setViewMode('arguments')}
                className={`px-4 py-2 font-medium transition-all ${
                  viewMode === 'arguments'
                    ? 'bg-neutral-100 text-neutral-900'
                    : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                }`}
              >
                Arguments View
              </button>
              <button
                onClick={() => setViewMode('text')}
                className={`px-4 py-2 font-medium transition-all ${
                  viewMode === 'text'
                    ? 'bg-neutral-100 text-neutral-900'
                    : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                }`}
              >
                Text View
              </button>
            </div>
          </div>
          
          <div className="mt-4">
            <MemoSelector 
              selectedMemo={selectedMemo} 
              onSelect={setSelectedMemo} 
            />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-neutral-400">Loading...</div>
          </div>
        ) : memoData ? (
          viewMode === 'arguments' ? (
            <ArgumentsView memo={memoData} colorMap={colorMap} />
          ) : (
            <TextView 
              memo={memoData} 
              colorMap={colorMap}
              onColorChange={handleColorChange}
            />
          )
        ) : (
          <div className="text-red-400">Failed to load memo data</div>
        )}
      </main>
    </div>
  );
}
