export interface Argument {
  id: string;
  claim: string;
  summary: string;
}

export interface RhetoricalMove {
  move: string;
  contribution: string;
  text_reference: string;
  full_text_snippet: string;
  textual_tools: string[];
  supports_arguments: string[];
}

export interface MemoAnalysis {
  memo_title: string;
  arguments: Argument[];
  rhetorical_moves: RhetoricalMove[];
}

export type MemoName = 'lightness' | 'quickness' | 'exactitude' | 'visibility' | 'multiplicity';

export const MEMO_NAMES: MemoName[] = ['lightness', 'quickness', 'exactitude', 'visibility', 'multiplicity'];

export const ARGUMENT_COLORS: Record<string, string> = {
  A1: '#ef4444', // red
  A2: '#f97316', // orange
  A3: '#eab308', // yellow
  A4: '#22c55e', // green
  A5: '#06b6d4', // cyan
  A6: '#3b82f6', // blue
  A7: '#8b5cf6', // violet
  A8: '#ec4899', // pink
};
