'use client';

import { RhetoricalMove, Argument, ARGUMENT_COLORS } from '@/types';

interface TextViewWithAnnotationsProps {
  moves: RhetoricalMove[];
  colorMap: Record<string, string>;
  arguments: Argument[];
}

export default function TextViewWithAnnotations({ 
  moves, 
  colorMap,
  arguments: args 
}: TextViewWithAnnotationsProps) {
  const getArgumentColor = (argId: string) => {
    return colorMap[argId] || ARGUMENT_COLORS[argId] || '#64748b';
  };

  const getGradientStyle = (argIds: string[]) => {
    if (argIds.length === 0) return { borderLeftColor: '#64748b' };
    if (argIds.length === 1) return { borderLeftColor: getArgumentColor(argIds[0]) };
    
    const colors = argIds.map(id => getArgumentColor(id));
    const gradient = `linear-gradient(to bottom, ${colors.join(', ')})`;
    return { borderImage: gradient, borderImageSlice: 1 };
  };

  return (
    <div className="space-y-6">
      {moves.map((move, index) => (
        <div key={index} className="flex gap-4">
          <div className="flex-1">
            <blockquote className="text-neutral-300 leading-relaxed bg-neutral-900 p-4 border border-neutral-700">
              {move.full_text_snippet}
            </blockquote>
          </div>
          
          <div 
            className="w-80 shrink-0 pl-4 border-l-4"
            style={getGradientStyle(move.supports_arguments)}
          >
            <div className="flex flex-wrap gap-1 mb-2">
              {move.supports_arguments.map((argId) => (
                <span
                  key={argId}
                  className="px-2 py-0.5 text-white font-bold"
                  style={{ backgroundColor: getArgumentColor(argId) }}
                  title={args.find(a => a.id === argId)?.claim}
                >
                  {argId}
                </span>
              ))}
            </div>
            
            <h4 className="font-medium text-neutral-100 mb-1">
              {move.move}
            </h4>
            
            <p className="text-neutral-400 mb-2">
              {move.contribution}
            </p>
            
            <div className="flex flex-wrap gap-1">
              {move.textual_tools.map((tool) => (
                <span
                  key={tool}
                  className="px-1.5 py-0.5 bg-neutral-800 text-neutral-400"
                >
                  {tool}
                </span>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
