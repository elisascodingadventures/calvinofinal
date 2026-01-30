'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { MemoAnalysis, MEMO_NAMES, MemoName, ARGUMENT_COLORS } from '@/types';

interface Argument {
  id: string;
  claim: string;
  briefSummary: string;
  summary: string;
  reasoning?: string;
}

interface RhetoricalMove {
  move: string;
  contribution: string;
  textual_tools: string[];
  supports_arguments: string[];
}

interface AnalogMatch {
  text: string;
  devices: string[];
  matchCount: number;
  matchedDevices: string[];
  chapter: string;
}

interface MoveSlot {
  move: RhetoricalMove;
  status: 'pending' | 'confirmed' | 'rejected' | 'regenerating';
  comment: string;
  showComment: boolean;
  analogs: AnalogMatch[];
  selectedAnalogs: Set<number>;
  showAnalogPicker: boolean;
  generatedText: string;
  findingAnalogs: boolean;
  generatingText: boolean;
  textGenStatus: 'idle' | 'queued' | 'generating' | 'done';
}

export default function MovesPage() {
  const searchParams = useSearchParams();
  const [arguments_, setArguments] = useState<Argument[]>([]);
  const [calvinoChapters, setCalvinoChapters] = useState<MemoAnalysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moveSlots, setMoveSlots] = useState<MoveSlot[]>([]);
  const [globalSpec, setGlobalSpec] = useState('');
  const [showGlobalSpec, setShowGlobalSpec] = useState(false);
  const [selectedArg, setSelectedArg] = useState<string | null>(null);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [expandedArgs, setExpandedArgs] = useState<Set<string>>(new Set());
  const [textGenMode, setTextGenMode] = useState(false);
  const [generatingAllText, setGeneratingAllText] = useState(false);
  const [minMovesPerArg, setMinMovesPerArg] = useState(12);
  const [maxMovesPerArg, setMaxMovesPerArg] = useState(20);
  const [transitionMode, setTransitionMode] = useState(false);
  const [transitions, setTransitions] = useState<{ [key: number]: string }>({});
  const [generatingTransition, setGeneratingTransition] = useState<number | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [selectedSentenceIdx, setSelectedSentenceIdx] = useState<number | null>(null);
  const [regeneratingSentence, setRegeneratingSentence] = useState(false);

  useEffect(() => {
    const argsParam = searchParams.get('args');
    if (argsParam) {
      try {
        const parsed = JSON.parse(decodeURIComponent(argsParam));
        setArguments(parsed);
      } catch (e) {
        setError('Failed to parse arguments');
      }
    }

    async function loadCalvinoChapters() {
      try {
        const chapters: MemoAnalysis[] = [];
        for (const name of MEMO_NAMES) {
          const res = await fetch(`/data/${name}.json`);
          const data = await res.json();
          chapters.push(data);
        }
        setCalvinoChapters(chapters);
      } catch (err) {
        console.error('Failed to load chapters:', err);
        setError('Failed to load Calvino chapters');
      }
      setLoading(false);
    }
    loadCalvinoChapters();
  }, [searchParams]);

  const generateMoves = async () => {
    if (arguments_.length === 0) return;
    
    setGenerating(true);
    setError(null);

    try {
      const res = await fetch('/api/generate-moves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consistencyArguments: arguments_,
          calvinoChapters,
          userSpecification: globalSpec,
          minMovesPerArg,
          maxMovesPerArg
        })
      });

      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.details || data.error || 'Failed to generate moves');
      }

      const slots: MoveSlot[] = (data.rhetorical_moves || []).map((m: RhetoricalMove) => ({
        move: m,
        status: 'pending',
        comment: '',
        showComment: false,
        analogs: [],
        selectedAnalogs: new Set<number>(),
        showAnalogPicker: false,
        generatedText: '',
        findingAnalogs: false,
        generatingText: false,
        textGenStatus: 'idle' as const
      }));
      setMoveSlots(slots);
    } catch (err) {
      console.error('Generation failed:', err);
      setError(err instanceof Error ? err.message : 'Failed to generate moves');
    }
    setGenerating(false);
  };

  const regenerateMove = async (index: number) => {
    const slot = moveSlots[index];
    
    setMoveSlots(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], status: 'regenerating' };
      return updated;
    });

    try {
      const res = await fetch('/api/regenerate-move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalMove: slot.move,
          consistencyArguments: arguments_,
          userComment: slot.comment
        })
      });

      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.details || data.error || 'Failed to regenerate');
      }

      setMoveSlots(prev => {
        const updated = [...prev];
        updated[index] = { 
          ...updated[index], 
          move: data, 
          status: 'pending',
          comment: '',
          showComment: false,
          analogs: [],
          selectedAnalogs: new Set<number>(),
          showAnalogPicker: false,
          generatedText: '',
          findingAnalogs: false,
          generatingText: false,
          textGenStatus: 'idle'
        };
        return updated;
      });
    } catch (err) {
      console.error('Regeneration failed:', err);
      setMoveSlots(prev => {
        const updated = [...prev];
        updated[index] = { ...updated[index], status: 'pending' };
        return updated;
      });
    }
  };

  const confirmAll = () => {
    setMoveSlots(prev => prev.map(s => 
      s.status !== 'rejected' ? { ...s, status: 'confirmed' } : s
    ));
  };

  const rejectAll = () => {
    setMoveSlots(prev => prev.map(s => ({ ...s, status: 'rejected' })));
  };

  const toggleMoveStatus = (index: number) => {
    setMoveSlots(prev => {
      const updated = [...prev];
      const current = updated[index].status;
      updated[index] = {
        ...updated[index],
        status: current === 'confirmed' ? 'pending' : current === 'pending' ? 'confirmed' : 'pending'
      };
      return updated;
    });
  };

  const toggleComment = (index: number) => {
    setMoveSlots(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], showComment: !updated[index].showComment };
      return updated;
    });
  };

  const updateComment = (index: number, comment: string) => {
    setMoveSlots(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], comment };
      return updated;
    });
  };

  const findAnalogs = (index: number) => {
    const slot = moveSlots[index];
    const tools = slot.move.textual_tools;
    
    setMoveSlots(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], findingAnalogs: true };
      return updated;
    });

    // Search all Calvino chapters for moves with matching textual_tools
    const analogs: AnalogMatch[] = [];
    calvinoChapters.forEach(chapter => {
      const chapterName = chapter.memo_title || 'Unknown';
      chapter.rhetorical_moves?.forEach(move => {
        const moveTools = move.textual_tools || [];
        const matchedDevices = moveTools.filter(tool => tools.includes(tool));
        if (matchedDevices.length > 0 && move.full_text_snippet) {
          analogs.push({
            text: move.full_text_snippet,
            devices: moveTools,
            matchCount: matchedDevices.length,
            matchedDevices,
            chapter: chapterName
          });
        }
      });
    });

    // Sort by match count (most matches first)
    analogs.sort((a, b) => b.matchCount - a.matchCount);

    // Select all by default
    const allSelected = new Set<number>(analogs.map((_, i) => i));

    setMoveSlots(prev => {
      const updated = [...prev];
      updated[index] = { 
        ...updated[index], 
        analogs, 
        selectedAnalogs: allSelected,
        findingAnalogs: false 
      };
      return updated;
    });
  };

  const generateText = async (index: number) => {
    const slot = moveSlots[index];
    
    setMoveSlots(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], generatingText: true };
      return updated;
    });

    // Get previous generated text from earlier moves
    const previousText = moveSlots
      .slice(0, index)
      .filter(s => s.generatedText)
      .map(s => s.generatedText)
      .join('\n\n');

    // Get argument text for the arguments this move supports
    const supportedArgs = arguments_.filter(a => slot.move.supports_arguments.includes(a.id));
    const argumentText = supportedArgs.map(a => `${a.id}: ${a.claim}\n${a.summary}`).join('\n\n');

    // Only use selected analogs
    const selectedAnalogTexts = slot.analogs
      .filter((_, i) => slot.selectedAnalogs.has(i))
      .map(a => a.text);

    try {
      const res = await fetch('/api/generate-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          move: slot.move,
          argumentText,
          analogs: selectedAnalogTexts,
          previousText
        })
      });

      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.details || data.error || 'Failed to generate text');
      }

      setMoveSlots(prev => {
        const updated = [...prev];
        updated[index] = { ...updated[index], generatedText: data.text, generatingText: false };
        return updated;
      });
    } catch (err) {
      console.error('Text generation failed:', err);
      setMoveSlots(prev => {
        const updated = [...prev];
        updated[index] = { ...updated[index], generatingText: false };
        return updated;
      });
    }
  };

  const handleUploadJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        
        // Handle both formats: array of moves or object with rhetorical_moves
        const moves = Array.isArray(data) ? data : data.rhetorical_moves || [];
        
        const slots: MoveSlot[] = moves.map((m: RhetoricalMove) => ({
          move: m,
          status: 'pending' as const,
          comment: '',
          showComment: false,
          analogs: [],
          selectedAnalogs: new Set<number>(),
          showAnalogPicker: false,
          generatedText: '',
          findingAnalogs: false,
          generatingText: false,
          textGenStatus: 'idle' as const
        }));
        
        setMoveSlots(slots);
        setError(null);
      } catch (err) {
        setError('Failed to parse JSON file');
      }
    };
    reader.readAsText(file);
    
    // Reset input so same file can be uploaded again
    e.target.value = '';
  };

  const toggleAnalogPicker = (index: number) => {
    setMoveSlots(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], showAnalogPicker: !updated[index].showAnalogPicker };
      return updated;
    });
  };

  const toggleAnalogSelection = (moveIndex: number, analogIndex: number) => {
    setMoveSlots(prev => {
      const updated = [...prev];
      const newSelected = new Set(updated[moveIndex].selectedAnalogs);
      if (newSelected.has(analogIndex)) {
        newSelected.delete(analogIndex);
      } else {
        newSelected.add(analogIndex);
      }
      updated[moveIndex] = { ...updated[moveIndex], selectedAnalogs: newSelected };
      return updated;
    });
  };

  const toggleAllAnalogs = (moveIndex: number) => {
    setMoveSlots(prev => {
      const updated = [...prev];
      const slot = updated[moveIndex];
      const allSelected = slot.selectedAnalogs.size === slot.analogs.length;
      const newSelected = allSelected 
        ? new Set<number>() 
        : new Set<number>(slot.analogs.map((_, i) => i));
      updated[moveIndex] = { ...updated[moveIndex], selectedAnalogs: newSelected };
      return updated;
    });
  };

  const selectTopAnalogs = (moveIndex: number, count: number) => {
    setMoveSlots(prev => {
      const updated = [...prev];
      const topIndices = updated[moveIndex].analogs.slice(0, count).map((_, i) => i);
      updated[moveIndex] = { ...updated[moveIndex], selectedAnalogs: new Set(topIndices) };
      return updated;
    });
  };

  const autoSelectTopTenAll = () => {
    setMoveSlots(prev => prev.map(slot => {
      const topIndices = slot.analogs.slice(0, 10).map((_, i) => i);
      return { ...slot, selectedAnalogs: new Set(topIndices) };
    }));
  };

  const findAnalogsForAll = () => {
    moveSlots.forEach((_, index) => {
      findAnalogs(index);
    });
  };

  const generateAllText = async () => {
    setGeneratingAllText(true);
    setTextGenMode(true);
    
    // Get current slots and mark all as queued
    const slotsSnapshot = [...moveSlots];
    setMoveSlots(prev => prev.map(slot => ({ ...slot, textGenStatus: 'queued' as const })));
    
    // Track generated texts for context
    const generatedTexts: string[] = [];
    
    // Process moves sequentially
    for (let i = 0; i < slotsSnapshot.length; i++) {
      // Mark current move as generating
      setMoveSlots(prev => {
        const updated = [...prev];
        updated[i] = { ...updated[i], textGenStatus: 'generating' };
        return updated;
      });

      // Get previous generated text from our tracking array
      const previousText = generatedTexts.join('\n\n');

      const slot = slotsSnapshot[i];
      const supportedArgs = arguments_.filter(a => slot.move.supports_arguments.includes(a.id));
      const argumentText = supportedArgs.map(a => `${a.id}: ${a.claim}\n${a.summary}`).join('\n\n');
      
      const selectedAnalogTexts = slot.analogs
        .filter((_, idx) => slot.selectedAnalogs.has(idx))
        .map(a => a.text);

      try {
        const res = await fetch('/api/generate-text', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            move: slot.move,
            argumentText,
            analogs: selectedAnalogTexts,
            previousText
          })
        });

        const data = await res.json();
        
        if (res.ok) {
          generatedTexts.push(data.text);
          setMoveSlots(prev => {
            const updated = [...prev];
            updated[i] = { ...updated[i], generatedText: data.text, textGenStatus: 'done' };
            return updated;
          });
        } else {
          setMoveSlots(prev => {
            const updated = [...prev];
            updated[i] = { ...updated[i], textGenStatus: 'idle' };
            return updated;
          });
        }
      } catch (err) {
        console.error('Text generation failed for move', i, err);
        setMoveSlots(prev => {
          const updated = [...prev];
          updated[i] = { ...updated[i], textGenStatus: 'idle' };
          return updated;
        });
      }
    }
    
    setGeneratingAllText(false);
  };

  const toggleArgExpanded = (argId: string) => {
    setExpandedArgs(prev => {
      const next = new Set(prev);
      if (next.has(argId)) {
        next.delete(argId);
      } else {
        next.add(argId);
      }
      return next;
    });
  };

  const generateTransition = async (index: number) => {
    const beforeText = moveSlots[index]?.generatedText;
    const afterText = moveSlots[index + 1]?.generatedText;
    
    if (!beforeText || !afterText) return;
    
    setGeneratingTransition(index);
    
    try {
      const res = await fetch('/api/generate-transition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paragraphBefore: beforeText,
          paragraphAfter: afterText
        })
      });
      
      const data = await res.json();
      
      if (res.ok && data.transition) {
        setTransitions(prev => ({ ...prev, [index]: data.transition }));
      }
    } catch (err) {
      console.error('Transition generation failed:', err);
    }
    
    setGeneratingTransition(null);
  };

  const enterTransitionMode = () => {
    setTransitionMode(true);
    setTextGenMode(false);
  };

  const enterPreviewMode = () => {
    setPreviewMode(true);
    setTransitionMode(false);
    setTextGenMode(false);
  };

  // Build full text from paragraphs and transitions
  const getFullText = () => {
    let fullText = '';
    moveSlots.forEach((slot, index) => {
      fullText += slot.generatedText;
      if (index < moveSlots.length - 1 && transitions[index]) {
        fullText += ' ' + transitions[index] + ' ';
      } else if (index < moveSlots.length - 1) {
        fullText += '\n\n';
      }
    });
    return fullText;
  };

  // Split full text into sentences
  const getSentences = () => {
    const fullText = getFullText();
    // Split by sentence-ending punctuation followed by space or end
    const sentences = fullText.match(/[^.!?]*[.!?]+(?:\s|$)|[^.!?]+$/g) || [];
    return sentences.map(s => s.trim()).filter(s => s.length > 0);
  };

  const regenerateSentence = async (sentenceIdx: number) => {
    const sentences = getSentences();
    const sentenceToReplace = sentences[sentenceIdx];
    const fullText = getFullText();
    
    setRegeneratingSentence(true);
    
    try {
      const res = await fetch('/api/regenerate-sentence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullText,
          sentenceToReplace,
          sentenceIndex: sentenceIdx
        })
      });
      
      const data = await res.json();
      
      if (res.ok && data.sentence) {
        // Find which paragraph/transition contains this sentence and update it
        let charCount = 0;
        let sentenceStart = 0;
        
        // Find the character position of this sentence
        for (let i = 0; i < sentenceIdx; i++) {
          sentenceStart += sentences[i].length + 1; // +1 for space
        }
        
        // Now find which section (paragraph or transition) this belongs to
        let currentPos = 0;
        for (let i = 0; i < moveSlots.length; i++) {
          const paraEnd = currentPos + moveSlots[i].generatedText.length;
          
          if (sentenceStart >= currentPos && sentenceStart < paraEnd) {
            // Sentence is in this paragraph
            const newText = moveSlots[i].generatedText.replace(sentenceToReplace, data.sentence);
            setMoveSlots(prev => {
              const updated = [...prev];
              updated[i] = { ...updated[i], generatedText: newText };
              return updated;
            });
            break;
          }
          
          currentPos = paraEnd + 1; // +1 for space
          
          if (transitions[i]) {
            const transEnd = currentPos + transitions[i].length;
            if (sentenceStart >= currentPos && sentenceStart < transEnd) {
              // Sentence is in this transition
              const newTrans = transitions[i].replace(sentenceToReplace, data.sentence);
              setTransitions(prev => ({ ...prev, [i]: newTrans }));
              break;
            }
            currentPos = transEnd + 1;
          }
        }
      }
    } catch (err) {
      console.error('Sentence regeneration failed:', err);
    }
    
    setRegeneratingSentence(false);
    setSelectedSentenceIdx(null);
  };

  const filteredMoves = selectedArg
    ? moveSlots.filter(s => s.move.supports_arguments.includes(selectedArg))
    : moveSlots;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-neutral-400">Loading...</div>
      </div>
    );
  }

  const getMovesForArgument = (argId: string) => {
    return moveSlots.filter(s => s.move.supports_arguments.includes(argId));
  };

  return (
    <div className="min-h-screen p-8">
      <div className="max-w-[1600px] mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <Link href="/create" className="text-neutral-400 hover:text-neutral-100">
              ← Back
            </Link>
            <div>
              <h1 className="font-bold text-neutral-100">Consistency</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {moveSlots.length > 0 && (
              <>
                <button
                  onClick={confirmAll}
                  className="px-3 py-2 bg-blue-600 text-white font-medium hover:bg-blue-500 transition-colors"
                >
                  Confirm All
                </button>
                <button
                  onClick={rejectAll}
                  className="px-3 py-2 bg-red-600 text-white font-medium hover:bg-red-500 transition-colors"
                >
                  Reject All
                </button>
                <div className="relative">
                  <button
                    onClick={() => setShowDownloadMenu(!showDownloadMenu)}
                    disabled={!moveSlots.some(s => s.status === 'confirmed')}
                    className="p-2 text-neutral-500 hover:text-emerald-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    title="Download"
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                  </button>
                  {showDownloadMenu && (
                    <div className="absolute right-0 top-full mt-1 bg-neutral-800 border border-neutral-600 rounded shadow-lg z-10">
                      <button
                        onClick={() => {
                          const confirmedMoves = moveSlots.filter(s => s.status === 'confirmed').map(s => s.move);
                          const output = { memo_title: 'CONSISTENCY', arguments: arguments_, rhetorical_moves: confirmedMoves };
                          const json = JSON.stringify(output, null, 2);
                          const blob = new Blob([json], { type: 'application/json' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = 'consistency_full.json';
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
                          const confirmedMoves = moveSlots.filter(s => s.status === 'confirmed').map(s => s.move);
                          let md = `# CONSISTENCY\n\nThe Sixth Memo\n\n## Arguments\n\n`;
                          md += arguments_.map(a => `### ${a.id}\n\n**${a.claim}**\n\n${a.summary}\n`).join('\n');
                          md += `\n## Rhetorical Moves\n\n`;
                          md += confirmedMoves.map(m => 
                            `### ${m.move}\n\n**Supports:** ${m.supports_arguments.join(', ')}\n\n${m.contribution}\n\n**Tools:** ${m.textual_tools.join(', ')}\n`
                          ).join('\n');
                          const blob = new Blob([md], { type: 'text/markdown' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = 'consistency_full.md';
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
              </>
            )}
          </div>
        </div>

        {/* Error Display */}
        {error && (
          <div className="mb-6 p-4 bg-red-900/30 border border-red-700 text-red-300">
            {error}
          </div>
        )}

        {/* Pre-generation: Show arguments and specs */}
        {moveSlots.length === 0 && !generating && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Arguments to process */}
            <div>
              <h2 className="font-bold text-neutral-100 mb-4">
                Arguments ({arguments_.length})
              </h2>
              <div className="space-y-2 max-h-[80vh] overflow-y-auto pr-2">
                {arguments_.map((arg) => {
                  const color = ARGUMENT_COLORS[arg.id] || '#64748b';
                  const isExpanded = expandedArgs.has(arg.id);
                  return (
                    <div
                      key={arg.id}
                      className="p-3 border border-neutral-700 bg-neutral-900"
                      style={{ borderLeftColor: color, borderLeftWidth: '3px' }}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span 
                          className="px-1.5 py-0.5 text-white font-bold text-xs"
                          style={{ backgroundColor: color }}
                        >
                          {arg.id}
                        </span>
                        <button
                          onClick={() => toggleArgExpanded(arg.id)}
                          className="text-neutral-500 hover:text-neutral-300 text-xs"
                        >
                          {isExpanded ? '− detail' : '+ detail'}
                        </button>
                      </div>
                      <h3 className="font-medium text-neutral-100 text-sm">
                        {arg.claim}
                      </h3>
                      {isExpanded && (
                        <p className="text-neutral-400 text-xs mt-1">
                          {arg.summary}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Generation controls */}
            <div>
              <h2 className="font-bold text-neutral-100 mb-4">
                Generate Moves
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="text-neutral-400 text-sm mb-2 block">
                    Moves per Argument: <span className="text-purple-400 font-medium">{minMovesPerArg} - {maxMovesPerArg}</span>
                  </label>
                  <div className="relative h-8 select-none">
                    {/* Track background */}
                    <div className="absolute top-1/2 -translate-y-1/2 w-full h-2 bg-neutral-700 rounded-full" />
                    {/* Active range */}
                    <div 
                      className="absolute top-1/2 -translate-y-1/2 h-2 bg-purple-500 rounded-full"
                      style={{
                        left: `${((minMovesPerArg - 1) / 49) * 100}%`,
                        width: `${((maxMovesPerArg - minMovesPerArg) / 49) * 100}%`
                      }}
                    />
                    {/* Min thumb */}
                    <input
                      type="range"
                      min={1}
                      max={50}
                      value={minMovesPerArg}
                      onChange={(e) => setMinMovesPerArg(Math.min(parseInt(e.target.value), maxMovesPerArg - 1))}
                      className="absolute top-0 w-full h-8 appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-purple-500 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:shadow-md [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-purple-500 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:cursor-pointer"
                    />
                    {/* Max thumb */}
                    <input
                      type="range"
                      min={1}
                      max={50}
                      value={maxMovesPerArg}
                      onChange={(e) => setMaxMovesPerArg(Math.max(parseInt(e.target.value), minMovesPerArg + 1))}
                      className="absolute top-0 w-full h-8 appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-purple-500 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:shadow-md [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-purple-500 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:cursor-pointer"
                    />
                  </div>
                  <div className="flex justify-between text-xs text-neutral-500 mt-1">
                    <span>1</span>
                    <span>25</span>
                    <span>50</span>
                  </div>
                </div>
                <div>
                  <label className="text-neutral-400 text-sm mb-2 block">
                    Specifications (optional)
                  </label>
                  <textarea
                    value={globalSpec}
                    onChange={(e) => setGlobalSpec(e.target.value)}
                    placeholder="e.g., 'Focus on LOGOS moves', 'Emphasize literary citations'..."
                    className="w-full p-3 bg-neutral-800 border border-neutral-600 text-neutral-100 placeholder-neutral-500 resize-none h-24 focus:outline-none focus:border-purple-500"
                  />
                </div>
                <button
                  onClick={generateMoves}
                  disabled={arguments_.length === 0}
                  className="w-full py-3 bg-purple-600 text-white font-bold hover:bg-purple-500 disabled:bg-neutral-700 disabled:text-neutral-500 disabled:cursor-not-allowed transition-colors"
                >
                  Generate Rhetorical Moves
                </button>

                <div className="text-center text-neutral-500 text-sm">or</div>

                <label className="w-full py-3 bg-neutral-700 text-white font-bold hover:bg-neutral-600 transition-colors cursor-pointer text-center block">
                  Upload Moves JSON
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleUploadJSON}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Generating Spinner */}
        {generating && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Arguments */}
            <div>
              <h2 className="font-bold text-neutral-100 mb-4">
                Arguments ({arguments_.length})
              </h2>
              <div className="space-y-2 max-h-[80vh] overflow-y-auto pr-2">
                {arguments_.map((arg) => {
                  const color = ARGUMENT_COLORS[arg.id] || '#64748b';
                  const isExpanded = expandedArgs.has(arg.id);
                  return (
                    <div
                      key={arg.id}
                      className="p-3 border border-neutral-700 bg-neutral-900"
                      style={{ borderLeftColor: color, borderLeftWidth: '3px' }}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span 
                          className="px-1.5 py-0.5 text-white font-bold text-xs"
                          style={{ backgroundColor: color }}
                        >
                          {arg.id}
                        </span>
                        <button
                          onClick={() => toggleArgExpanded(arg.id)}
                          className="text-neutral-500 hover:text-neutral-300 text-xs"
                        >
                          {isExpanded ? '− detail' : '+ detail'}
                        </button>
                      </div>
                      <h3 className="font-medium text-neutral-100 text-sm">
                        {arg.claim}
                      </h3>
                      {isExpanded && (
                        <p className="text-neutral-400 text-xs mt-1">
                          {arg.summary}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Generating indicator */}
            <div>
              <h2 className="font-bold text-neutral-100 mb-4">
                Generating Moves
              </h2>
              <div className="flex items-center justify-center py-12 bg-neutral-900 border border-neutral-700">
                <svg className="animate-spin h-8 w-8 text-purple-400" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span className="ml-3 text-purple-300">Generating...</span>
              </div>
            </div>
          </div>
        )}

        {/* Main Layout - switches between 3-column (edit mode) and 2-column (text gen mode) */}
        {moveSlots.length > 0 && (
          <div className={`transition-all duration-500 ease-in-out ${textGenMode ? 'space-y-4' : ''}`}>
            {/* Arguments Bar - shown at top in text gen mode */}
            {textGenMode && (
              <div className="bg-neutral-900 border border-neutral-700 p-4 animate-in fade-in slide-in-from-top duration-300">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-neutral-400 text-sm font-medium">Arguments:</span>
                  {arguments_.map((arg) => {
                    const color = ARGUMENT_COLORS[arg.id] || '#64748b';
                    return (
                      <div key={arg.id} className="flex items-center gap-1">
                        <span 
                          className="px-1.5 py-0.5 text-white font-bold text-xs"
                          style={{ backgroundColor: color }}
                        >
                          {arg.id}
                        </span>
                        <span className="text-neutral-400 text-xs">{arg.briefSummary || arg.claim}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Control bar for text generation */}
            {!textGenMode && (
              <div className="mb-4 p-3 bg-neutral-900 border border-neutral-700 flex items-center gap-3">
                <button
                  onClick={findAnalogsForAll}
                  className="px-3 py-1.5 text-sm bg-amber-700 text-white hover:bg-amber-600 transition-colors"
                >
                  Find All Analogs
                </button>
                <button
                  onClick={autoSelectTopTenAll}
                  className="px-3 py-1.5 text-sm bg-amber-600 text-white hover:bg-amber-500 transition-colors"
                >
                  Auto Select Top 10
                </button>
                <button
                  onClick={generateAllText}
                  disabled={generatingAllText || !moveSlots.some(s => s.analogs.length > 0)}
                  className="px-4 py-1.5 text-sm bg-purple-600 text-white font-medium hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Generate All Text →
                </button>
              </div>
            )}

            {/* Text Gen Mode: Back button and Continue */}
            {textGenMode && !transitionMode && (
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setTextGenMode(false)}
                    className="px-3 py-1.5 text-sm bg-neutral-700 text-white hover:bg-neutral-600 transition-colors"
                  >
                    ← Back to Edit
                  </button>
                  {generatingAllText && (
                    <span className="text-purple-400 text-sm flex items-center gap-2">
                      <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Generating text...
                    </span>
                  )}
                </div>
                {!generatingAllText && moveSlots.every(s => s.generatedText) && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={enterTransitionMode}
                      className="px-4 py-1.5 text-sm bg-neutral-700 text-white font-medium hover:bg-neutral-600 transition-colors"
                    >
                      Add Transitions (optional)
                    </button>
                    <button
                      onClick={enterPreviewMode}
                      className="px-4 py-1.5 text-sm bg-emerald-600 text-white font-medium hover:bg-emerald-500 transition-colors"
                    >
                      Preview Full Text →
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Transition Mode: Controls */}
            {transitionMode && !previewMode && (
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => { setTransitionMode(false); setTextGenMode(true); }}
                    className="px-3 py-1.5 text-sm bg-neutral-700 text-white hover:bg-neutral-600 transition-colors"
                  >
                    ← Back to Text
                  </button>
                  <span className="text-neutral-400 text-sm">
                    Generate transitions between paragraphs
                  </span>
                </div>
                <button
                  onClick={enterPreviewMode}
                  className="px-4 py-1.5 text-sm bg-emerald-600 text-white font-medium hover:bg-emerald-500 transition-colors"
                >
                  Preview Full Text →
                </button>
              </div>
            )}

            {/* Preview Mode: Full Text View */}
            {previewMode && (
              <div className="mb-4">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => { setPreviewMode(false); setTextGenMode(true); }}
                      className="px-3 py-1.5 text-sm bg-neutral-700 text-white hover:bg-neutral-600 transition-colors"
                    >
                      ← Back
                    </button>
                    <span className="text-neutral-400 text-sm">
                      Click any sentence to regenerate it
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      const fullText = getFullText();
                      const blob = new Blob([fullText], { type: 'text/markdown' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'consistency_memo.md';
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="px-4 py-1.5 text-sm bg-emerald-600 text-white font-medium hover:bg-emerald-500 transition-colors flex items-center gap-2"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    Download Full Text
                  </button>
                </div>
                
                {/* Full text display with clickable sentences */}
                <div className="max-w-3xl mx-auto bg-neutral-900 border border-neutral-700 p-8 min-h-[60vh] max-h-[80vh] overflow-y-auto">
                  <div className="prose prose-invert prose-sm max-w-none">
                    {getSentences().map((sentence, idx) => (
                      <span
                        key={idx}
                        onClick={() => !regeneratingSentence && setSelectedSentenceIdx(selectedSentenceIdx === idx ? null : idx)}
                        className={`cursor-pointer transition-all inline ${
                          selectedSentenceIdx === idx 
                            ? 'bg-purple-900/50 text-purple-200' 
                            : 'hover:bg-neutral-800'
                        } ${regeneratingSentence && selectedSentenceIdx === idx ? 'animate-pulse' : ''}`}
                      >
                        {sentence}{' '}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Regenerate button for selected sentence */}
                {selectedSentenceIdx !== null && (
                  <div className="max-w-3xl mx-auto mt-4 p-4 bg-neutral-800 border border-purple-600 animate-in fade-in slide-in-from-bottom-2">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <p className="text-xs text-neutral-400 mb-1">Selected sentence:</p>
                        <p className="text-sm text-neutral-200 italic">"{getSentences()[selectedSentenceIdx]}"</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setSelectedSentenceIdx(null)}
                          className="px-3 py-1.5 text-sm bg-neutral-700 text-white hover:bg-neutral-600 transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => regenerateSentence(selectedSentenceIdx)}
                          disabled={regeneratingSentence}
                          className="px-4 py-1.5 text-sm bg-purple-600 text-white font-medium hover:bg-purple-500 disabled:opacity-50 transition-colors flex items-center gap-2"
                        >
                          {regeneratingSentence ? (
                            <>
                              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                              </svg>
                              Regenerating...
                            </>
                          ) : 'Regenerate Sentence'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!previewMode && (
            <div className={`grid gap-4 transition-all duration-500 ease-in-out ${
              transitionMode ? 'grid-cols-1 lg:grid-cols-2' : textGenMode ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1 lg:grid-cols-3'
            }`}>
              {/* Transition Mode Layout */}
              {transitionMode && (
                <>
                  {/* Left: Generated Text */}
                  <div className="transition-all duration-300">
                    <h2 className="font-bold text-neutral-100 mb-3 text-sm">
                      Generated Paragraphs ({moveSlots.length})
                    </h2>
                    <div className="space-y-0 max-h-[calc(100vh-200px)] overflow-y-auto pr-1">
                      {moveSlots.map((slot, index) => (
                        <div key={index}>
                          <div className="bg-neutral-900 border border-neutral-700 p-3">
                            <div className="flex items-center justify-between mb-2">
                              <span className="px-1.5 py-0.5 bg-neutral-700 text-neutral-300 font-mono text-xs">
                                #{index + 1}
                              </span>
                              <button
                                onClick={() => {
                                  const md = `# Paragraph ${index + 1}\n\n${slot.generatedText}`;
                                  const blob = new Blob([md], { type: 'text/markdown' });
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = `paragraph_${index + 1}.md`;
                                  a.click();
                                  URL.revokeObjectURL(url);
                                }}
                                className="p-1 text-neutral-500 hover:text-emerald-400 transition-colors"
                                title="Download as Markdown"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                </svg>
                              </button>
                            </div>
                            <p className="text-xs text-neutral-200 whitespace-pre-wrap leading-relaxed max-h-32 overflow-y-auto">
                              {slot.generatedText}
                            </p>
                          </div>
                          {/* Transition slot between paragraphs */}
                          {index < moveSlots.length - 1 && (
                            <div className="relative py-1 flex items-center justify-center">
                              <div className="absolute left-0 right-0 h-px bg-neutral-700" />
                              {transitions[index] && (
                                <div className="relative bg-emerald-950 border border-emerald-700 px-3 py-2 mx-4 z-10">
                                  <p className="text-xs text-emerald-200 italic">{transitions[index]}</p>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right: Transition Controls */}
                  <div className="transition-all duration-300">
                    <h2 className="font-bold text-neutral-100 mb-3 text-sm">
                      Transitions ({moveSlots.length - 1})
                    </h2>
                    <div className="space-y-2 max-h-[calc(100vh-200px)] overflow-y-auto pr-1">
                      {moveSlots.slice(0, -1).map((_, index) => (
                        <div 
                          key={index}
                          className={`bg-neutral-900 border p-3 ${
                            transitions[index] ? 'border-emerald-600' : 'border-neutral-700'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-neutral-400 text-xs">
                              Between #{index + 1} and #{index + 2}
                            </span>
                            {transitions[index] && (
                              <span className="text-xs text-emerald-400">✓</span>
                            )}
                          </div>
                          {transitions[index] ? (
                            <div className="mb-2">
                              <p className="text-xs text-neutral-200 italic">{transitions[index]}</p>
                            </div>
                          ) : null}
                          <button
                            onClick={() => generateTransition(index)}
                            disabled={generatingTransition === index}
                            className={`w-full py-2 text-xs font-medium transition-colors ${
                              transitions[index] 
                                ? 'bg-neutral-700 text-neutral-300 hover:bg-neutral-600' 
                                : 'bg-emerald-700 text-white hover:bg-emerald-600'
                            } disabled:opacity-50`}
                          >
                            {generatingTransition === index ? (
                              <span className="flex items-center justify-center gap-2">
                                <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                </svg>
                                Generating...
                              </span>
                            ) : transitions[index] ? 'Regenerate Transition' : 'Generate Transition'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
              {/* Left Column: Arguments (edit mode only) */}
              {!textGenMode && !transitionMode && (
                <div className="transition-all duration-300">
                  <h2 className="font-bold text-neutral-100 mb-3 text-sm">
                    Arguments ({arguments_.length})
                  </h2>
                  <div className="space-y-2 max-h-[calc(100vh-200px)] overflow-y-auto pr-1">
                    {arguments_.map((arg) => {
                      const color = ARGUMENT_COLORS[arg.id] || '#64748b';
                      const moveCount = getMovesForArgument(arg.id).length;
                      const isSelected = selectedArg === arg.id;
                      const isExpanded = expandedArgs.has(arg.id);
                      
                      return (
                        <div
                          key={arg.id}
                          className={`w-full text-left p-3 border transition-all ${
                            isSelected ? 'scale-[1.01]' : 'hover:border-neutral-600'
                          }`}
                          style={{ 
                            borderColor: isSelected ? color : '#404040',
                            backgroundColor: isSelected ? `${color}20` : '#171717'
                          }}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <button
                              onClick={() => setSelectedArg(isSelected ? null : arg.id)}
                              className="flex items-center gap-2"
                            >
                              <span 
                                className="px-1.5 py-0.5 text-white font-bold text-xs"
                                style={{ backgroundColor: color }}
                              >
                                {arg.id}
                              </span>
                              <span className="text-neutral-500 text-xs">
                                {moveCount} move{moveCount !== 1 ? 's' : ''}
                              </span>
                            </button>
                            <button
                              onClick={() => toggleArgExpanded(arg.id)}
                              className="text-neutral-500 hover:text-neutral-300 text-xs"
                            >
                              {isExpanded ? '−' : '+'}
                            </button>
                          </div>
                          <button
                            onClick={() => setSelectedArg(isSelected ? null : arg.id)}
                            className="w-full text-left"
                          >
                            <h3 className="font-medium text-neutral-100 text-sm">
                              {arg.claim}
                            </h3>
                          </button>
                          {isExpanded && (
                            <p className="text-neutral-400 text-xs mt-1">
                              {arg.summary}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Moves Column (edit mode and text gen mode only) */}
              {!transitionMode && (
              <div className="transition-all duration-300">
                <h2 className="font-bold text-neutral-100 mb-3 text-sm">
                  {textGenMode ? 'All Moves' : (selectedArg ? `Moves for ${selectedArg}` : 'All Moves')} ({textGenMode ? moveSlots.length : filteredMoves.length})
                </h2>
                <div className="space-y-2 max-h-[calc(100vh-200px)] overflow-y-auto pr-1">
                  {(textGenMode ? moveSlots : filteredMoves).map((slot, displayIdx) => {
                    const originalIndex = moveSlots.indexOf(slot);
                    return (
                      <div 
                        key={originalIndex} 
                        className={`bg-neutral-900 border transition-all ${
                          slot.status === 'confirmed' ? 'border-blue-500' :
                          slot.status === 'rejected' ? 'border-red-500 opacity-50' :
                          slot.status === 'regenerating' ? 'border-yellow-500' :
                          'border-neutral-700'
                        }`}
                      >
                        <div className="p-3">
                          {/* Move number and argument badges */}
                          <div className="flex flex-wrap items-center gap-1 mb-2">
                            <span className="px-1.5 py-0.5 bg-neutral-700 text-neutral-300 font-mono text-xs">
                              #{originalIndex + 1}
                            </span>
                            {slot.move.supports_arguments.map((argId) => (
                              <span
                                key={argId}
                                className="px-1.5 py-0.5 text-white font-bold text-xs"
                                style={{ backgroundColor: ARGUMENT_COLORS[argId] || '#64748b' }}
                              >
                                {argId}
                              </span>
                            ))}
                          </div>
                          
                          {/* Move title */}
                          <h4 className="font-medium text-neutral-100 text-sm mb-1">{slot.move.move}</h4>
                          
                          {/* Contribution */}
                          <p className="text-neutral-400 text-xs mb-2 line-clamp-2">{slot.move.contribution}</p>
                          
                          {/* Textual tools */}
                          <div className="flex flex-wrap gap-1 mb-2">
                            {slot.move.textual_tools.map((tool, ti) => (
                              <span key={ti} className="px-1.5 py-0.5 bg-neutral-800 text-neutral-500 text-xs">
                                {tool}
                              </span>
                            ))}
                          </div>

                          {/* Actions - only in edit mode */}
                          {!textGenMode && (
                            <div className="flex items-center gap-1 pt-2 border-t border-neutral-800">
                              <button
                                onClick={() => toggleComment(originalIndex)}
                                className={`p-1 transition-colors ${
                                  slot.showComment ? 'text-yellow-400' : 'text-neutral-500 hover:text-neutral-300'
                                }`}
                                title="Add comment"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                                </svg>
                              </button>
                              <button
                                onClick={() => regenerateMove(originalIndex)}
                                disabled={slot.status === 'regenerating'}
                                className="px-1.5 py-0.5 text-xs bg-neutral-700 text-neutral-300 hover:bg-neutral-600 disabled:opacity-50 transition-colors"
                              >
                                {slot.status === 'regenerating' ? '...' : 'Regen'}
                              </button>
                              <button
                                onClick={() => toggleMoveStatus(originalIndex)}
                                className={`px-1.5 py-0.5 text-xs font-medium transition-colors ${
                                  slot.status === 'confirmed'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-neutral-700 text-neutral-300 hover:bg-neutral-600'
                                }`}
                              >
                                Confirm
                              </button>
                            </div>
                          )}

                          {/* Analog count in text gen mode */}
                          {textGenMode && slot.analogs.length > 0 && (
                            <div className="text-xs text-amber-400 pt-2 border-t border-neutral-800">
                              {slot.selectedAnalogs.size} analogs selected
                            </div>
                          )}

                          {/* Comment Input - only in edit mode */}
                          {!textGenMode && slot.showComment && (
                            <div className="mt-2 pt-2 border-t border-neutral-700">
                              <textarea
                                value={slot.comment}
                                onChange={(e) => updateComment(originalIndex, e.target.value)}
                                placeholder="Add feedback..."
                                className="w-full p-1.5 bg-neutral-800 border border-neutral-600 text-neutral-100 placeholder-neutral-500 resize-none h-12 text-xs focus:outline-none focus:border-yellow-500"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              )}

              {/* Right Column: Analog Selection (edit mode) or Generated Text (text gen mode) */}
              {!transitionMode && (
              <div className="transition-all duration-300">
                <h2 className="font-bold text-neutral-100 mb-3 text-sm">
                  {textGenMode ? 'Generated Text' : 'Find Analogs'}
                </h2>
                <div className="space-y-2 max-h-[calc(100vh-200px)] overflow-y-auto pr-1">
                  {(textGenMode ? moveSlots : filteredMoves).map((slot) => {
                    const originalIndex = moveSlots.indexOf(slot);
                    
                    if (textGenMode) {
                      // Text generation mode - show generated text or status
                      return (
                        <div 
                          key={originalIndex} 
                          className={`bg-neutral-900 border p-3 transition-all ${
                            slot.textGenStatus === 'done' ? 'border-emerald-600' :
                            slot.textGenStatus === 'generating' ? 'border-purple-500' :
                            slot.textGenStatus === 'queued' ? 'border-yellow-600' :
                            'border-neutral-700'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <span className="px-1.5 py-0.5 bg-neutral-700 text-neutral-300 font-mono text-xs">
                                #{originalIndex + 1}
                              </span>
                              {slot.textGenStatus === 'queued' && (
                                <span className="text-xs text-yellow-400">Queued...</span>
                              )}
                              {slot.textGenStatus === 'generating' && (
                                <span className="text-xs text-purple-400 flex items-center gap-1">
                                  <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                  </svg>
                                  Generating...
                                </span>
                              )}
                              {slot.textGenStatus === 'done' && (
                                <span className="text-xs text-emerald-400">✓ Done</span>
                              )}
                            </div>
                            {slot.generatedText && (
                              <button
                                onClick={() => {
                                  const md = `# Paragraph ${originalIndex + 1}\n\n${slot.generatedText}`;
                                  const blob = new Blob([md], { type: 'text/markdown' });
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = `paragraph_${originalIndex + 1}.md`;
                                  a.click();
                                  URL.revokeObjectURL(url);
                                }}
                                className="p-1 text-neutral-500 hover:text-emerald-400 transition-colors"
                                title="Download as Markdown"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                </svg>
                              </button>
                            )}
                          </div>
                          {slot.generatedText ? (
                            <div className="max-h-40 overflow-y-auto">
                              <p className="text-xs text-neutral-200 whitespace-pre-wrap leading-relaxed">
                                {slot.generatedText}
                              </p>
                            </div>
                          ) : slot.textGenStatus === 'idle' && (
                            <p className="text-xs text-neutral-500 italic">No text generated yet</p>
                          )}
                        </div>
                      );
                    }
                    
                    // Edit mode - show analog finder
                    return (
                      <div 
                        key={originalIndex} 
                        className="bg-neutral-900 border border-neutral-700 p-3"
                      >
                        {/* Move reference */}
                        <div className="flex items-center gap-1 mb-2">
                          <span className="px-1.5 py-0.5 bg-neutral-700 text-neutral-300 font-mono text-xs">
                            #{originalIndex + 1}
                          </span>
                          {slot.move.supports_arguments.map((argId) => (
                            <span
                              key={argId}
                              className="px-1 py-0.5 text-white font-bold text-xs"
                              style={{ backgroundColor: ARGUMENT_COLORS[argId] || '#64748b' }}
                            >
                              {argId}
                            </span>
                          ))}
                        </div>

                        {/* Find Analogs button */}
                        <button
                          onClick={() => findAnalogs(originalIndex)}
                          disabled={slot.findingAnalogs}
                          className="w-full mb-2 px-2 py-1.5 text-xs bg-amber-700 text-white hover:bg-amber-600 disabled:opacity-50 transition-colors"
                        >
                          {slot.findingAnalogs ? 'Finding...' : `Find Analogs (${slot.analogs.length})`}
                        </button>

                        {/* Analogs picker */}
                        {slot.analogs.length > 0 && (
                          <div className="mb-2">
                            <button
                              onClick={() => toggleAnalogPicker(originalIndex)}
                              className="text-xs text-amber-400 hover:text-amber-300 mb-1"
                            >
                              {slot.selectedAnalogs.size}/{slot.analogs.length} selected {slot.showAnalogPicker ? '▼' : '▶'}
                            </button>
                            
                            {slot.showAnalogPicker && (
                              <div className="p-2 bg-neutral-800 border border-neutral-600 max-h-48 overflow-y-auto">
                                <div className="flex gap-2 mb-2">
                                  <button
                                    onClick={() => toggleAllAnalogs(originalIndex)}
                                    className="text-xs text-neutral-300 hover:text-white underline"
                                  >
                                    {slot.selectedAnalogs.size === slot.analogs.length ? 'Deselect All' : 'Select All'}
                                  </button>
                                  {slot.analogs.length > 10 && (
                                    <button
                                      onClick={() => selectTopAnalogs(originalIndex, 10)}
                                      className="text-xs text-neutral-300 hover:text-white underline"
                                    >
                                      Top 10
                                    </button>
                                  )}
                                </div>
                                <div className="space-y-2">
                                  {slot.analogs.map((analog, analogIdx) => (
                                    <label 
                                      key={analogIdx}
                                      className="flex items-start gap-2 cursor-pointer hover:bg-neutral-700 p-1 -m-1"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={slot.selectedAnalogs.has(analogIdx)}
                                        onChange={() => toggleAnalogSelection(originalIndex, analogIdx)}
                                        className="mt-0.5"
                                      />
                                      <div className="flex-1 min-w-0">
                                        <div className="text-xs text-amber-400 mb-0.5">
                                          <span className="text-purple-400">[{analog.chapter}]</span> {analog.matchCount} match{analog.matchCount > 1 ? 'es' : ''}: {analog.matchedDevices.join(', ')}
                                        </div>
                                        <div className="text-xs text-neutral-400 line-clamp-2">
                                          {analog.text.slice(0, 150)}...
                                        </div>
                                      </div>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              )}
            </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
