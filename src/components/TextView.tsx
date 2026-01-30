'use client';

import { MemoAnalysis } from '@/types';
import ColorLegend from './ColorLegend';
import TextViewWithAnnotations from './TextViewWithAnnotations';

interface TextViewProps {
  memo: MemoAnalysis;
  colorMap: Record<string, string>;
  onColorChange: (argId: string, color: string) => void;
}

export default function TextView({ memo, colorMap, onColorChange }: TextViewProps) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
      <div className="xl:col-span-1">
        <div className="sticky top-4">
          <ColorLegend 
            arguments={memo.arguments} 
            colorMap={colorMap}
            onColorChange={onColorChange}
          />
        </div>
      </div>
      
      <div className="xl:col-span-3">
        <h2 className="font-bold text-neutral-100 mb-4">
          Text with Annotations ({memo.rhetorical_moves.length} moves)
        </h2>
        <TextViewWithAnnotations 
          moves={memo.rhetorical_moves}
          colorMap={colorMap}
          arguments={memo.arguments}
        />
      </div>
    </div>
  );
}
