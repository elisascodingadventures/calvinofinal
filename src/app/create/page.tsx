'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { MemoAnalysis, MEMO_NAMES, MemoName, Argument } from '@/types';

interface GeneratedArgument {
  id: string;
  claim: string;
  summary: string;
  reasoning?: string;
}

type ArgumentSlot = {
  status: 'empty' | 'generating' | 'generated' | 'skipped';
  argument: GeneratedArgument | null;
  userSpec: string;
  showSpec: boolean;
  showContext: boolean;
  showEdit: boolean;
  selectedContext: Set<string>;
  confirmed: boolean;
};

interface Redundancy {
  argument1Index: number;
  argument2Index: number;
  explanation: string;
  removeIndex: number;
  reason: string;
}

interface FlowSuggestion {
  type: 'insert' | 'delete' | 'switch';
  position?: number;
  targetIndex?: number;
  switchWith?: number;
  reason: string;
  suggestedClaim?: string;
  suggestedSummary?: string;
}

const ARGUMENT_IDS = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'] as const;

export default function CreatePage() {
  const [allMemos, setAllMemos] = useState<Record<MemoName, MemoAnalysis> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [argumentSlots, setArgumentSlots] = useState<ArgumentSlot[]>(
    ARGUMENT_IDS.map(() => ({ 
      status: 'empty', 
      argument: null, 
      userSpec: '', 
      showSpec: false, 
      showContext: false,
      showEdit: false,
      selectedContext: new Set<string>(),
      confirmed: false
    }))
  );
  
  // Auto-editor state
  const [showAutoEditor, setShowAutoEditor] = useState(false);
  const [autoEditorStep, setAutoEditorStep] = useState<'idle' | 'checking-redundancy' | 'redundancy-results' | 'analyzing-flow' | 'flow-results'>('idle');
  const [redundancies, setRedundancies] = useState<Redundancy[]>([]);
  const [pendingRemoval, setPendingRemoval] = useState<number | null>(null);
  const [flowAnalysis, setFlowAnalysis] = useState<{ overallAssessment: string; suggestions: FlowSuggestion[] } | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [recentlyDeleted, setRecentlyDeleted] = useState<GeneratedArgument[]>([]);
  const [showTrashPanel, setShowTrashPanel] = useState(false);
  const [generationQueue, setGenerationQueue] = useState<Set<number>>(new Set());
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [showContinueMenu, setShowContinueMenu] = useState(false);

  // Build default context for a given argument slot
  const getDefaultContext = (argIndex: number, memos: Record<MemoName, MemoAnalysis>, slots: ArgumentSlot[]) => {
    const context = new Set<string>();
    const argNum = argIndex + 1;
    
    // Add all arguments A1 through A{argNum} from each memo
    for (const memoName of MEMO_NAMES) {
      const memo = memos[memoName];
      memo.arguments.forEach(arg => {
        const num = parseInt(arg.id.replace('A', ''));
        if (num <= argNum) {
          context.add(`${memoName}-${arg.id}`);
        }
      });
    }
    
    // Add all previously generated Consistency arguments
    for (let i = 0; i < argIndex; i++) {
      if (slots[i].argument) {
        context.add(`consistency-${i}`);
      }
    }
    
    return context;
  };

  useEffect(() => {
    async function loadAllMemos() {
      try {
        const memos: Partial<Record<MemoName, MemoAnalysis>> = {};
        for (const name of MEMO_NAMES) {
          const res = await fetch(`/data/${name}.json`);
          memos[name] = await res.json();
        }
        const loadedMemos = memos as Record<MemoName, MemoAnalysis>;
        setAllMemos(loadedMemos);
        
        // Initialize default context for each slot
        setArgumentSlots(prev => prev.map((slot, i) => ({
          ...slot,
          selectedContext: getDefaultContext(i, loadedMemos, prev)
        })));
      } catch (err) {
        console.error('Failed to load memos:', err);
        setError('Failed to load memo data');
      }
      setLoading(false);
    }
    loadAllMemos();
  }, []);

  const updateSlot = (index: number, updates: Partial<ArgumentSlot>) => {
    setArgumentSlots(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], ...updates };
      return updated;
    });
  };

  const toggleSlotSpec = (index: number) => {
    updateSlot(index, { showSpec: !argumentSlots[index].showSpec, showContext: false, showEdit: false });
  };

  const toggleSlotContext = (index: number) => {
    updateSlot(index, { showContext: !argumentSlots[index].showContext, showSpec: false, showEdit: false });
  };

  const toggleSlotEdit = (index: number) => {
    updateSlot(index, { showEdit: !argumentSlots[index].showEdit, showSpec: false, showContext: false });
  };

  const updateArgumentField = (index: number, field: 'claim' | 'summary' | 'reasoning', value: string) => {
    setArgumentSlots(prev => {
      const updated = [...prev];
      if (updated[index].argument) {
        updated[index] = {
          ...updated[index],
          argument: { ...updated[index].argument!, [field]: value }
        };
      }
      return updated;
    });
  };

  const toggleContextArg = (slotIndex: number, key: string) => {
    setArgumentSlots(prev => {
      const updated = [...prev];
      const newContext = new Set(updated[slotIndex].selectedContext);
      if (newContext.has(key)) {
        newContext.delete(key);
      } else {
        newContext.add(key);
      }
      updated[slotIndex] = { ...updated[slotIndex], selectedContext: newContext };
      return updated;
    });
  };

  const toggleSkipped = (index: number) => {
    const slot = argumentSlots[index];
    if (slot.status === 'skipped') {
      updateSlot(index, { status: 'empty' });
    } else if (slot.status === 'empty') {
      updateSlot(index, { status: 'skipped' });
    }
  };

  // Auto-editor functions
  const checkRedundancy = async () => {
    const generatedArgs = argumentSlots
      .map((slot, i) => slot.argument ? { ...slot.argument, originalIndex: i } : null)
      .filter((a): a is GeneratedArgument & { originalIndex: number } => a !== null);
    
    if (generatedArgs.length < 2) {
      setRedundancies([]);
      setAutoEditorStep('redundancy-results');
      return;
    }

    setAutoEditorStep('checking-redundancy');
    try {
      const res = await fetch('/api/check-redundancy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ arguments: generatedArgs })
      });
      const data = await res.json();
      
      // Map indices back to original slot indices
      const mappedRedundancies = (data.redundancies || []).map((r: Redundancy) => ({
        ...r,
        argument1Index: generatedArgs[r.argument1Index]?.originalIndex ?? r.argument1Index,
        argument2Index: generatedArgs[r.argument2Index]?.originalIndex ?? r.argument2Index,
        removeIndex: generatedArgs[r.removeIndex]?.originalIndex ?? r.removeIndex,
      }));
      
      setRedundancies(mappedRedundancies);
      setAutoEditorStep('redundancy-results');
    } catch (err) {
      setError('Failed to check redundancy');
      setAutoEditorStep('idle');
    }
  };

  const handleRemoveRedundant = async (removeIndex: number) => {
    if (pendingRemoval === removeIndex) {
      // Second click - regenerate this argument with redundancy context
      const redundancy = redundancies.find(r => r.removeIndex === removeIndex);
      if (redundancy) {
        // Find the other argument's claim for context
        const otherIndex = redundancy.argument1Index === removeIndex 
          ? redundancy.argument2Index 
          : redundancy.argument1Index;
        const otherArg = argumentSlots[otherIndex]?.argument;
        const redundantWith = otherArg 
          ? `A${otherIndex + 1} ("${otherArg.claim}")` 
          : `A${otherIndex + 1}`;
        
        await handleGenerate(removeIndex, {
          redundantWith,
          explanation: redundancy.explanation,
          reason: redundancy.reason
        });
      } else {
        await handleGenerate(removeIndex);
      }
      setPendingRemoval(null);
      setRedundancies(prev => prev.filter(r => r.removeIndex !== removeIndex));
    } else {
      // First click - show confirmation
      setPendingRemoval(removeIndex);
    }
  };

  const analyzeFlow = async () => {
    if (!allMemos) return;
    
    const generatedArgs = argumentSlots
      .filter(slot => slot.argument)
      .map(slot => slot.argument!);
    
    if (generatedArgs.length === 0) {
      setFlowAnalysis({ overallAssessment: 'No arguments generated yet.', suggestions: [] });
      setAutoEditorStep('flow-results');
      return;
    }

    setAutoEditorStep('analyzing-flow');
    try {
      const calvinoMemos = MEMO_NAMES.map(name => ({
        memo: name,
        arguments: allMemos[name].arguments
      }));

      const res = await fetch('/api/analyze-flow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ arguments: generatedArgs, calvinoMemos })
      });
      const data = await res.json();
      setFlowAnalysis(data);
      setAutoEditorStep('flow-results');
    } catch (err) {
      setError('Failed to analyze flow');
      setAutoEditorStep('idle');
    }
  };

  const addNewArgument = (position: number) => {
    setArgumentSlots(prev => {
      const newSlot: ArgumentSlot = {
        status: 'empty',
        argument: null,
        userSpec: '',
        showSpec: false,
        showContext: false,
        showEdit: false,
        selectedContext: allMemos ? getDefaultContext(position, allMemos, prev) : new Set(),
        confirmed: false
      };
      const updated = [...prev];
      updated.splice(position, 0, newSlot);
      // Renumber IDs
      return updated.map((slot, i) => ({
        ...slot,
        argument: slot.argument ? { ...slot.argument, id: `A${i + 1}` } : null
      }));
    });
  };

  const deleteArgument = (index: number) => {
    setArgumentSlots(prev => {
      const slot = prev[index];
      if (slot?.argument) {
        setRecentlyDeleted(deleted => [slot.argument!, ...deleted].slice(0, 10));
      }
      const updated = prev.filter((_, i) => i !== index);
      // Renumber IDs
      return updated.map((s, i) => ({
        ...s,
        argument: s.argument ? { ...s.argument, id: `A${i + 1}` } : null
      }));
    });
  };

  const restoreArgument = (arg: GeneratedArgument) => {
    addNewArgument(argumentSlots.length);
    setTimeout(() => {
      setArgumentSlots(prev => {
        const updated = [...prev];
        const lastIndex = updated.length - 1;
        updated[lastIndex] = {
          ...updated[lastIndex],
          status: 'generated',
          argument: { ...arg, id: `A${lastIndex + 1}` }
        };
        return updated;
      });
    }, 50);
    setRecentlyDeleted(prev => prev.filter(a => a !== arg));
  };

  const swapArguments = (index1: number, index2: number) => {
    setArgumentSlots(prev => {
      const updated = [...prev];
      [updated[index1], updated[index2]] = [updated[index2], updated[index1]];
      // Renumber IDs
      return updated.map((slot, i) => ({
        ...slot,
        argument: slot.argument ? { ...slot.argument, id: `A${i + 1}` } : null
      }));
    });
  };

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  const handleDrop = (targetIndex: number) => {
    if (draggedIndex !== null && draggedIndex !== targetIndex) {
      swapArguments(draggedIndex, targetIndex);
    }
    handleDragEnd();
  };

  const handleTrashDrop = () => {
    if (draggedIndex !== null) {
      deleteArgument(draggedIndex);
    }
    handleDragEnd();
  };

  const applyFlowSuggestion = async (suggestion: FlowSuggestion) => {
    if (suggestion.type === 'delete' && suggestion.targetIndex !== undefined) {
      deleteArgument(suggestion.targetIndex);
    } else if (suggestion.type === 'switch' && suggestion.targetIndex !== undefined && suggestion.switchWith !== undefined) {
      swapArguments(suggestion.targetIndex, suggestion.switchWith);
    } else if (suggestion.type === 'insert' && suggestion.position !== undefined) {
      addNewArgument(suggestion.position);
      // Pre-fill the user spec with the suggested content
      if (suggestion.suggestedClaim) {
        setTimeout(() => {
          updateSlot(suggestion.position!, { 
            userSpec: `Claim: ${suggestion.suggestedClaim}\nSummary: ${suggestion.suggestedSummary || ''}` 
          });
        }, 100);
      }
    }
    // Remove this suggestion from the list
    setFlowAnalysis(prev => prev ? {
      ...prev,
      suggestions: prev.suggestions.filter(s => s !== suggestion)
    } : null);
  };

  const buildContextForSlot = (slotIndex: number) => {
    if (!allMemos) return { consistencyArgs: [], otherChapterArgs: [] };

    const slot = argumentSlots[slotIndex];
    const consistencyArgs: GeneratedArgument[] = [];
    
    // Get selected generated Consistency arguments
    argumentSlots.forEach((s, i) => {
      if (s.argument && slot.selectedContext.has(`consistency-${i}`)) {
        consistencyArgs.push(s.argument);
      }
    });

    // Get selected arguments from other chapters
    const otherChapterArgs: { memo: string; arguments: Argument[] }[] = [];
    for (const memoName of MEMO_NAMES) {
      const memo = allMemos[memoName];
      const selectedArgs = memo.arguments.filter(a => 
        slot.selectedContext.has(`${memoName}-${a.id}`)
      );
      if (selectedArgs.length > 0) {
        otherChapterArgs.push({ memo: memoName, arguments: selectedArgs });
      }
    }

    return { consistencyArgs, otherChapterArgs };
  };

  const toggleQueue = (index: number) => {
    setGenerationQueue(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const toggleConfirm = (index: number) => {
    updateSlot(index, { confirmed: !argumentSlots[index].confirmed });
  };

  const regenerateAllNonConfirmed = () => {
    const nonConfirmedIndices = argumentSlots
      .map((slot, i) => ({ slot, i }))
      .filter(({ slot }) => slot.status === 'generated' && !slot.confirmed)
      .map(({ i }) => i);
    
    // Add all non-confirmed to queue
    setGenerationQueue(new Set(nonConfirmedIndices));
    
    // Reset their status to empty so they can be regenerated
    setArgumentSlots(prev => prev.map((slot, i) => 
      nonConfirmedIndices.includes(i) 
        ? { ...slot, status: 'empty' as const, argument: null }
        : slot
    ));
  };

  const processQueue = () => {
    // Find the first queued slot that isn't already generating
    const isAnyGenerating = argumentSlots.some(s => s.status === 'generating');
    if (isAnyGenerating) return;

    const sortedQueue = Array.from(generationQueue).sort((a, b) => a - b);
    for (const idx of sortedQueue) {
      const slot = argumentSlots[idx];
      if (slot && slot.status !== 'generated' && slot.status !== 'generating') {
        setGenerationQueue(prev => {
          const next = new Set(prev);
          next.delete(idx);
          return next;
        });
        handleGenerate(idx);
        return;
      }
    }
  };

  // Process queue when generation completes
  useEffect(() => {
    if (generationQueue.size > 0) {
      const isAnyGenerating = argumentSlots.some(s => s.status === 'generating');
      if (!isAnyGenerating) {
        processQueue();
      }
    }
  }, [argumentSlots, generationQueue]);

  const handleGenerate = async (argIndex: number, redundancyInfo?: { redundantWith: string; explanation: string; reason: string }) => {
    if (!allMemos) return;
    
    setError(null);
    updateSlot(argIndex, { status: 'generating' });

    try {
      const { consistencyArgs, otherChapterArgs } = buildContextForSlot(argIndex);
      const userSpec = argumentSlots[argIndex].userSpec;

      const res = await fetch('/api/generate-argument', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          argumentNumber: argIndex + 1,
          consistencyArgs,
          otherChapterArgs,
          userSpecification: userSpec,
          targetMemo: 'CONSISTENCY',
          redundancyInfo
        })
      });

      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.details || data.error || 'Failed to generate argument');
      }

      updateSlot(argIndex, { status: 'generated', argument: data, showSpec: false, showContext: false });
      
      // Update default context for subsequent slots to include this new generated argument
      if (allMemos) {
        setArgumentSlots(prev => prev.map((slot, i) => {
          if (i > argIndex && slot.status === 'empty') {
            const newContext = new Set(slot.selectedContext);
            newContext.add(`consistency-${argIndex}`);
            return { ...slot, selectedContext: newContext };
          }
          return slot;
        }));
      }
    } catch (err) {
      console.error('Generation failed:', err);
      setError(err instanceof Error ? err.message : 'Failed to generate argument');
      updateSlot(argIndex, { status: 'empty' });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-neutral-400">Loading memo data...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-8">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Link href="/" className="text-neutral-400 hover:text-neutral-100">
              ← Back
            </Link>
            <div>
              <h1 className="font-bold text-neutral-100">Consistency</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                onClick={() => setShowDownloadMenu(!showDownloadMenu)}
                disabled={!argumentSlots.some(s => s.argument)}
                className="p-2 text-neutral-500 hover:text-emerald-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                title="Download arguments"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
              </button>
              {showDownloadMenu && (
                <div className="absolute right-0 top-full mt-1 bg-neutral-800 border border-neutral-600 rounded shadow-lg z-10">
                  <button
                    onClick={() => {
                      const args = argumentSlots.filter(s => s.argument).map(s => s.argument);
                      const json = JSON.stringify({ memo_title: 'CONSISTENCY', arguments: args }, null, 2);
                      const blob = new Blob([json], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'consistency.json';
                      a.click();
                      URL.revokeObjectURL(url);
                      setShowDownloadMenu(false);
                    }}
                    className="block w-full px-4 py-2 text-left text-neutral-300 hover:bg-neutral-700 whitespace-nowrap"
                  >
                    Download as JSON
                  </button>
                  <button
                    onClick={() => {
                      const args = argumentSlots.filter(s => s.argument).map(s => s.argument!);
                      const md = `# CONSISTENCY\n\nThe Sixth Memo\n\n${args.map(a => 
                        `## ${a.id}\n\n**${a.claim}**\n\n${a.summary}\n`
                      ).join('\n')}`;
                      const blob = new Blob([md], { type: 'text/markdown' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'consistency.md';
                      a.click();
                      URL.revokeObjectURL(url);
                      setShowDownloadMenu(false);
                    }}
                    className="block w-full px-4 py-2 text-left text-neutral-300 hover:bg-neutral-700 whitespace-nowrap"
                  >
                    Download as Markdown
                  </button>
                </div>
              )}
            </div>
            <button
              onClick={regenerateAllNonConfirmed}
              disabled={!argumentSlots.some(s => s.status === 'generated' && !s.confirmed)}
              className="px-3 py-2 bg-orange-600 text-white font-medium hover:bg-orange-500 disabled:bg-neutral-700 disabled:text-neutral-500 disabled:cursor-not-allowed transition-colors"
              title="Regenerate all arguments that haven't been confirmed"
            >
              Regen Non-Confirmed
            </button>
            <button
              onClick={() => addNewArgument(argumentSlots.length)}
              className="p-2 text-neutral-500 hover:text-emerald-400 transition-colors"
              title="Add new argument"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            </button>
            <button
              onClick={() => {
                setShowAutoEditor(!showAutoEditor);
                if (!showAutoEditor) {
                  setAutoEditorStep('idle');
                  setRedundancies([]);
                  setFlowAnalysis(null);
                  setPendingRemoval(null);
                }
              }}
              className={`px-4 py-2 font-medium transition-colors ${
                showAutoEditor 
                  ? 'bg-purple-600 text-white' 
                  : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              }`}
            >
              Auto-Editor
            </button>
            <div className="relative">
              <button
                onClick={() => setShowContinueMenu(!showContinueMenu)}
                disabled={!argumentSlots.some(s => s.argument)}
                className="px-4 py-2 bg-emerald-600 text-white font-medium hover:bg-emerald-500 disabled:bg-neutral-700 disabled:text-neutral-500 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
              >
                Continue
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {showContinueMenu && (
                <div className="absolute right-0 top-full mt-1 bg-neutral-800 border border-neutral-600 rounded shadow-lg z-10">
                  <button
                    onClick={() => {
                      const allArgs = argumentSlots.filter(s => s.argument).map(s => s.argument);
                      const encoded = encodeURIComponent(JSON.stringify(allArgs));
                      window.location.href = `/create/moves?args=${encoded}`;
                    }}
                    className="block w-full px-4 py-2 text-left text-neutral-300 hover:bg-neutral-700 whitespace-nowrap"
                  >
                    Continue with All ({argumentSlots.filter(s => s.argument).length})
                  </button>
                  <button
                    onClick={() => {
                      const confirmedArgs = argumentSlots.filter(s => s.argument && s.confirmed).map(s => s.argument);
                      if (confirmedArgs.length === 0) {
                        alert('No confirmed arguments');
                        return;
                      }
                      const encoded = encodeURIComponent(JSON.stringify(confirmedArgs));
                      window.location.href = `/create/moves?args=${encoded}`;
                    }}
                    disabled={!argumentSlots.some(s => s.argument && s.confirmed)}
                    className="block w-full px-4 py-2 text-left text-neutral-300 hover:bg-neutral-700 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Continue with Confirmed ({argumentSlots.filter(s => s.argument && s.confirmed).length})
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Auto-Editor Panel */}
        {showAutoEditor && (
          <div className="mb-6 bg-purple-900/20 border border-purple-700 p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-purple-300">Auto-Editor</h3>
              <button
                onClick={() => setShowAutoEditor(false)}
                className="text-neutral-500 hover:text-neutral-300"
              >
                ✕
              </button>
            </div>

            {autoEditorStep === 'idle' && (
              <div className="flex gap-3">
                <button
                  onClick={checkRedundancy}
                  className="px-4 py-2 bg-purple-600 text-white font-medium hover:bg-purple-500 transition-colors"
                >
                  1. Check Redundancy
                </button>
                <button
                  onClick={analyzeFlow}
                  className="px-4 py-2 bg-purple-600 text-white font-medium hover:bg-purple-500 transition-colors"
                >
                  2. Analyze Flow
                </button>
              </div>
            )}

            {autoEditorStep === 'checking-redundancy' && (
              <div className="flex items-center gap-2 text-purple-300">
                <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span>Checking for redundant arguments...</span>
              </div>
            )}

            {autoEditorStep === 'redundancy-results' && (
              <div className="space-y-4">
                {redundancies.length === 0 ? (
                  <div className="text-emerald-400">No redundancies found!</div>
                ) : (
                  redundancies.map((r, i) => (
                    <div key={i} className="bg-neutral-800 p-3 border border-neutral-700">
                      <div className="text-neutral-300 mb-2">
                        <span className="text-purple-400">A{r.argument1Index + 1}</span> and{' '}
                        <span className="text-purple-400">A{r.argument2Index + 1}</span> are redundant:
                      </div>
                      <p className="text-neutral-400 mb-2">{r.explanation}</p>
                      <p className="text-neutral-500 mb-3">
                        Recommend removing <span className="text-red-400">A{r.removeIndex + 1}</span>: {r.reason}
                      </p>
                      <button
                        onClick={() => handleRemoveRedundant(r.removeIndex)}
                        className={`px-3 py-1 font-medium transition-colors ${
                          pendingRemoval === r.removeIndex
                            ? 'bg-red-600 text-white'
                            : 'bg-neutral-700 text-neutral-300 hover:bg-neutral-600'
                        }`}
                      >
                        {pendingRemoval === r.removeIndex 
                          ? `Regenerate A${r.removeIndex + 1}` 
                          : 'Remove Redundancy'}
                      </button>
                    </div>
                  ))
                )}
                <button
                  onClick={analyzeFlow}
                  className="px-4 py-2 bg-purple-600 text-white font-medium hover:bg-purple-500 transition-colors"
                >
                  Next: Analyze Flow →
                </button>
              </div>
            )}

            {autoEditorStep === 'analyzing-flow' && (
              <div className="flex items-center gap-2 text-purple-300">
                <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span>Analyzing argument flow...</span>
              </div>
            )}

            {autoEditorStep === 'flow-results' && flowAnalysis && (
              <div className="space-y-4">
                <div className="text-neutral-300">
                  <span className="text-purple-400">Assessment:</span> {flowAnalysis.overallAssessment}
                </div>
                {flowAnalysis.suggestions.length === 0 ? (
                  <div className="text-emerald-400">No changes suggested - flow looks good!</div>
                ) : (
                  flowAnalysis.suggestions.map((s, i) => (
                    <div key={i} className="bg-neutral-800 p-3 border border-neutral-700">
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`px-2 py-0.5 text-xs font-bold uppercase ${
                          s.type === 'insert' ? 'bg-emerald-900 text-emerald-300' :
                          s.type === 'delete' ? 'bg-red-900 text-red-300' :
                          'bg-yellow-900 text-yellow-300'
                        }`}>
                          {s.type}
                        </span>
                        {s.type === 'insert' && <span className="text-neutral-400">at position {(s.position ?? 0) + 1}</span>}
                        {s.type === 'delete' && <span className="text-neutral-400">A{(s.targetIndex ?? 0) + 1}</span>}
                        {s.type === 'switch' && <span className="text-neutral-400">A{(s.targetIndex ?? 0) + 1} ↔ A{(s.switchWith ?? 0) + 1}</span>}
                      </div>
                      <p className="text-neutral-400 mb-2">{s.reason}</p>
                      {s.suggestedClaim && (
                        <p className="text-neutral-500 mb-2 italic">Suggested: "{s.suggestedClaim}"</p>
                      )}
                      <button
                        onClick={() => applyFlowSuggestion(s)}
                        className="px-3 py-1 bg-purple-600 text-white font-medium hover:bg-purple-500 transition-colors"
                      >
                        Accept
                      </button>
                    </div>
                  ))
                )}
                <button
                  onClick={() => setAutoEditorStep('idle')}
                  className="px-4 py-2 bg-neutral-700 text-neutral-300 font-medium hover:bg-neutral-600 transition-colors"
                >
                  ← Back to Start
                </button>
              </div>
            )}
          </div>
        )}

        {/* Error Display */}
        {error && (
          <div className="mb-6 p-4 bg-red-900/30 border border-red-700 text-red-300">
            {error}
          </div>
        )}

        {/* Argument Rows */}
        <div className="space-y-4">
          {argumentSlots.map((slot, index) => {
            const contextCount = slot.selectedContext.size;
            const id = `A${index + 1}`;
            
            return (
              <div 
                key={index} 
                className={`bg-neutral-900 border transition-all ${
                  draggedIndex === index 
                    ? 'border-purple-500 opacity-50' 
                    : 'border-neutral-700'
                }`}
                draggable
                onDragStart={() => handleDragStart(index)}
                onDragEnd={handleDragEnd}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(index)}
              >
                {/* Main Row */}
                <div className="flex items-start gap-4 p-4">
                  {/* Drag Handle + Argument Label */}
                  <div className="w-12 font-bold text-neutral-100 cursor-grab active:cursor-grabbing flex items-center gap-1">
                    <svg className="w-4 h-4 text-neutral-600" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm8-12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0z"/>
                    </svg>
                    {id}
                  </div>
                  
                  {/* Status/Content */}
                  <div className="flex-1 min-w-0">
                    {slot.status === 'generating' ? (
                      <div className="flex items-center gap-2 text-yellow-400">
                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        <span>Generating...</span>
                      </div>
                    ) : slot.status === 'generated' && slot.argument ? (
                      <div>
                        <p className="text-emerald-300">{slot.argument.claim}</p>
                      </div>
                    ) : slot.status === 'skipped' ? (
                      <span className="text-neutral-500 italic">Skipped</span>
                    ) : (
                      <span className="text-neutral-500">Not generated</span>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {/* Comment/Spec Button */}
                    <button
                      onClick={() => toggleSlotSpec(index)}
                      className={`p-2 transition-colors ${
                        slot.showSpec ? 'text-emerald-400' : 'text-neutral-500 hover:text-neutral-300'
                      }`}
                      title="Add specifications"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                      </svg>
                    </button>

                    {/* Context Button */}
                    <button
                      onClick={() => toggleSlotContext(index)}
                      className={`p-2 transition-colors flex items-center ${
                        slot.showContext ? 'text-emerald-400' : 'text-neutral-500 hover:text-neutral-300'
                      }`}
                      title="Select context"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                      </svg>
                      <span className="text-xs w-6 text-right">{contextCount}</span>
                    </button>

                    {/* Edit Button */}
                    <button
                      onClick={() => toggleSlotEdit(index)}
                      disabled={slot.status !== 'generated'}
                      className={`p-2 transition-colors ${
                        slot.showEdit ? 'text-emerald-400' : 'text-neutral-500 hover:text-neutral-300'
                      } disabled:opacity-0 disabled:cursor-default`}
                      title="Edit argument"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>

                    {/* Skip Checkbox */}
                    <button
                      onClick={() => toggleSkipped(index)}
                      disabled={slot.status === 'generating' || slot.status === 'generated'}
                      className={`p-2 transition-colors ${
                        slot.status === 'skipped' ? 'text-neutral-400' : 'text-neutral-600 hover:text-neutral-400'
                      } disabled:opacity-30 disabled:cursor-not-allowed`}
                      title="Skip this argument"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                      </svg>
                    </button>

                    {/* Queue Button */}
                    <button
                      onClick={() => toggleQueue(index)}
                      disabled={slot.status === 'generating' || slot.status === 'generated' || slot.status === 'skipped'}
                      className={`px-3 py-2 font-medium transition-colors ${
                        generationQueue.has(index)
                          ? 'bg-yellow-600 text-white'
                          : 'bg-neutral-700 text-neutral-300 hover:bg-neutral-600'
                      } disabled:opacity-30 disabled:cursor-not-allowed`}
                      title="Add to generation queue"
                    >
                      {generationQueue.has(index) ? 'Queued' : 'Queue'}
                    </button>

                    {/* Generate Button */}
                    <button
                      onClick={() => handleGenerate(index)}
                      disabled={slot.status === 'generating' || slot.status === 'skipped'}
                      className="px-4 py-2 bg-emerald-600 text-neutral-100 font-medium hover:bg-emerald-500 disabled:bg-neutral-700 disabled:text-neutral-500 disabled:cursor-not-allowed transition-colors"
                    >
                      {slot.status === 'generated' ? 'Regenerate' : 'Generate'}
                    </button>

                    {/* Delete Button */}
                    <button
                      onClick={() => deleteArgument(index)}
                      disabled={slot.status === 'generating'}
                      className="p-2 text-neutral-500 hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      title="Delete argument"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>

                    {/* Confirm Button */}
                    <button
                      onClick={() => toggleConfirm(index)}
                      disabled={slot.status !== 'generated'}
                      className={`px-3 py-2 font-medium transition-colors ${
                        slot.confirmed
                          ? 'bg-blue-600 text-white'
                          : 'bg-neutral-700 text-neutral-300 hover:bg-neutral-600'
                      } disabled:opacity-30 disabled:cursor-not-allowed`}
                      title="Confirm this argument"
                    >
                      Confirm
                    </button>
                  </div>
                </div>

                {/* Expanded Spec Panel */}
                {slot.showSpec && (
                  <div className="border-t border-neutral-700 p-4 bg-neutral-800/50">
                    <textarea
                      value={slot.userSpec}
                      onChange={(e) => updateSlot(index, { userSpec: e.target.value })}
                      placeholder="Add specifications for generation..."
                      className="w-full p-3 bg-neutral-800 border border-neutral-600 text-neutral-100 placeholder-neutral-500 resize-none h-20 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                )}

                {/* Expanded Context Panel */}
                {slot.showContext && (
                  <div className="border-t border-neutral-700 p-4 bg-neutral-800/50 max-h-64 overflow-y-auto">
                    {/* Generated Consistency Arguments */}
                    {argumentSlots.some(s => s.argument) && (
                      <div className="mb-3">
                        <div className="text-neutral-500 mb-2">Generated Consistency</div>
                        {argumentSlots.map((s, i) => {
                          if (!s.argument) return null;
                          const key = `consistency-${i}`;
                          const isSelected = slot.selectedContext.has(key);
                          return (
                            <button
                              key={i}
                              onClick={() => toggleContextArg(index, key)}
                              className={`w-full text-left p-2 flex items-start gap-2 mb-1 ${
                                isSelected ? 'bg-emerald-900/30 text-emerald-300' : 'text-neutral-400 hover:bg-neutral-700'
                              }`}
                            >
                              <span className={`mt-0.5 w-4 h-4 border flex-shrink-0 flex items-center justify-center ${
                                isSelected ? 'border-emerald-500 bg-emerald-500' : 'border-neutral-600'
                              }`}>
                                {isSelected && <span className="text-white">✓</span>}
                              </span>
                              <span><span className="font-bold">A{i+1}:</span> {s.argument.claim}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    
                    {/* Other Memos */}
                    {allMemos && MEMO_NAMES.map(memoName => (
                      <div key={memoName} className="mb-3">
                        <div className="text-neutral-500 uppercase mb-2">{memoName}</div>
                        {allMemos[memoName].arguments.map(arg => {
                          const key = `${memoName}-${arg.id}`;
                          const isSelected = slot.selectedContext.has(key);
                          return (
                            <button
                              key={arg.id}
                              onClick={() => toggleContextArg(index, key)}
                              className={`w-full text-left p-2 flex items-start gap-2 mb-1 ${
                                isSelected ? 'bg-emerald-900/30 text-emerald-300' : 'text-neutral-400 hover:bg-neutral-700'
                              }`}
                            >
                              <span className={`mt-0.5 w-4 h-4 border flex-shrink-0 flex items-center justify-center ${
                                isSelected ? 'border-emerald-500 bg-emerald-500' : 'border-neutral-600'
                              }`}>
                                {isSelected && <span className="text-white">✓</span>}
                              </span>
                              <span><span className="font-medium">{arg.id}:</span> {arg.claim}</span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}

                {/* Expanded Edit Panel */}
                {slot.showEdit && slot.argument && (
                  <div className="border-t border-neutral-700 p-4 bg-neutral-800/50 space-y-3">
                    <div>
                      <label className="block text-neutral-500 mb-1">Claim</label>
                      <textarea
                        value={slot.argument.claim}
                        onChange={(e) => updateArgumentField(index, 'claim', e.target.value)}
                        className="w-full p-3 bg-neutral-800 border border-neutral-600 text-neutral-100 resize-none h-20 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-neutral-500 mb-1">Summary</label>
                      <textarea
                        value={slot.argument.summary}
                        onChange={(e) => updateArgumentField(index, 'summary', e.target.value)}
                        className="w-full p-3 bg-neutral-800 border border-neutral-600 text-neutral-100 resize-none h-24 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-neutral-500 mb-1">Reasoning</label>
                      <textarea
                        value={slot.argument.reasoning || ''}
                        onChange={(e) => updateArgumentField(index, 'reasoning', e.target.value)}
                        className="w-full p-3 bg-neutral-800 border border-neutral-600 text-neutral-100 resize-none h-24 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <button
                      onClick={() => toggleSlotEdit(index)}
                      className="px-4 py-2 bg-emerald-600 text-neutral-100 font-medium hover:bg-emerald-500 transition-colors"
                    >
                      Done
                    </button>
                  </div>
                )}

                {/* Expanded Generated Content */}
                {slot.status === 'generated' && slot.argument && !slot.showSpec && !slot.showContext && !slot.showEdit && (
                  <div className="border-t border-neutral-700 p-4 bg-emerald-900/20">
                    <details>
                      <summary className="cursor-pointer text-emerald-400 hover:text-emerald-300">
                        Details
                      </summary>
                      <div className="mt-2 space-y-3">
                        <div>
                          <div className="text-neutral-500 mb-1">Summary</div>
                          <p className="text-neutral-300">{slot.argument.summary}</p>
                        </div>
                        {slot.argument.reasoning && (
                          <div>
                            <div className="text-neutral-500 mb-1">Reasoning</div>
                            <p className="text-neutral-400">{slot.argument.reasoning}</p>
                          </div>
                        )}
                      </div>
                    </details>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Trash Can - static in bottom left */}
        <div className="fixed bottom-6 left-6">
          <div
            className={`relative px-3 py-2 rounded cursor-pointer transition-all ${
              draggedIndex !== null 
                ? 'bg-red-600 border-2 border-red-400 scale-110' 
                : 'bg-neutral-800 border border-neutral-600 hover:bg-neutral-700'
            }`}
            onClick={() => setShowTrashPanel(!showTrashPanel)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleTrashDrop}
          >
            <div className={`flex items-center gap-2 text-sm ${draggedIndex !== null ? 'text-white' : 'text-neutral-400'}`}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              {recentlyDeleted.length > 0 && (
                <span className="bg-red-500 text-white text-xs px-1.5 rounded-full">{recentlyDeleted.length}</span>
              )}
            </div>
          </div>

          {/* Recently Deleted Panel */}
          {showTrashPanel && (
            <div className="absolute bottom-full left-0 mb-2 w-72 bg-neutral-800 border border-neutral-600 rounded shadow-lg">
              <div className="p-3 border-b border-neutral-700">
                <div className="font-medium text-neutral-200">Recently Deleted</div>
              </div>
              <div className="max-h-64 overflow-y-auto">
                {recentlyDeleted.length === 0 ? (
                  <div className="p-3 text-neutral-500 text-sm">No deleted arguments</div>
                ) : (
                  recentlyDeleted.map((arg, i) => (
                    <button
                      key={i}
                      onClick={() => restoreArgument(arg)}
                      className="w-full text-left p-3 hover:bg-neutral-700 border-b border-neutral-700 last:border-b-0"
                    >
                      <div className="text-neutral-300 text-sm truncate">{arg.claim}</div>
                      <div className="text-neutral-500 text-xs mt-1">Click to restore</div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
