import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import fs from 'fs';
import path from 'path';

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    return NextResponse.json({ error: 'API key not configured' }, { status: 500 });
  }

  const client = new OpenAI({ apiKey });

  try {
    const { 
      paragraphBefore,
      paragraphAfter
    } = await request.json() as { 
      paragraphBefore: string;
      paragraphAfter: string;
    };

    // Read millenium.md for context
    let millenniumContent = '';
    try {
      const millenniumPath = path.join(process.cwd(), '..', 'millenium.md');
      millenniumContent = fs.readFileSync(millenniumPath, 'utf-8');
    } catch (e) {
      // Try alternate path
      try {
        const altPath = path.join(process.cwd(), 'millenium.md');
        millenniumContent = fs.readFileSync(altPath, 'utf-8');
      } catch {
        console.warn('Could not load millenium.md');
      }
    }

    const prompt = `You are an expert on Italo Calvino's "Six Memos for the Next Millennium" and literary prose style.

=== TASK ===
Write 1-3 transition sentences that smoothly connect the following two paragraphs. The transition should feel natural, maintain Calvino's essayistic voice, and create flow between the ideas.

=== CONTEXT: CALVINO'S SIX MEMOS ===
${millenniumContent.slice(0, 15000)}

=== PARAGRAPH BEFORE ===
${paragraphBefore}

=== PARAGRAPH AFTER ===
${paragraphAfter}

=== REQUIREMENTS ===
1. Write ONLY 1-3 transition sentences
2. Do NOT repeat content from either paragraph
3. Create a natural bridge between the ideas
4. Match Calvino's literary essay style
5. Be concise but elegant

=== YOUR RESPONSE ===
Respond with ONLY the transition sentences, nothing else. No quotes, no explanation, just the transition text.`;

    const response = await client.responses.create({
      model: 'gpt-5.2',
      input: prompt,
      instructions: 'You are an expert literary writer specializing in Italo Calvino\'s style. Output only the transition sentences with no additional formatting or explanation.',
      reasoning: { effort: 'high' },
    });

    return NextResponse.json({ transition: response.output_text.trim() });

  } catch (error) {
    console.error('Error generating transition:', error);
    return NextResponse.json(
      { error: 'Failed to generate transition', details: String(error) },
      { status: 500 }
    );
  }
}
