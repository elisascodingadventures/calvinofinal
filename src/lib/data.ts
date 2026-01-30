import { MemoAnalysis, MemoName, MEMO_NAMES } from '@/types';

export async function getMemoData(memoName: MemoName): Promise<MemoAnalysis> {
  const res = await fetch(`/data/${memoName}.json`);
  if (!res.ok) throw new Error(`Failed to fetch ${memoName}`);
  return res.json();
}

export async function getAllMemos(): Promise<Record<MemoName, MemoAnalysis>> {
  const memos: Partial<Record<MemoName, MemoAnalysis>> = {};
  for (const name of MEMO_NAMES) {
    memos[name] = await getMemoData(name);
  }
  return memos as Record<MemoName, MemoAnalysis>;
}
