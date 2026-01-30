import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    return NextResponse.json({ error: 'API key not configured' }, { status: 500 });
  }

  const client = new OpenAI({ apiKey });

  try {
    const { 
      fullText,
      sentenceToReplace,
      sentenceIndex
    } = await request.json() as { 
      fullText: string;
      sentenceToReplace: string;
      sentenceIndex: number;
    };

    const prompt = `You are an expert on Italo Calvino's "Six Memos for the Next Millennium" and literary prose style.

=== TASK ===
Rewrite ONE sentence to improve flow, clarity, or style while maintaining consistency with the surrounding text. The sentence should feel natural within Calvino's essayistic voice.

=== FULL TEXT CONTEXT ===
${fullText}

=== SENTENCE TO REWRITE (sentence #${sentenceIndex + 1}) ===
"${sentenceToReplace}"

=== REQUIREMENTS ===
1. Rewrite ONLY this one sentence
2. Maintain the same general meaning and purpose
3. Improve clarity, flow, or style
4. Keep it consistent with Calvino's literary essay voice
5. Ensure it connects smoothly with surrounding sentences

=== YOUR RESPONSE ===
Respond with ONLY the new sentence, nothing else. No quotes, no explanation, just the rewritten sentence.`;

    const response = await client.responses.create({
      model: 'gpt-5.2',
      input: prompt,
      instructions: 'You are an expert literary editor specializing in Italo Calvino\'s style. Output only the rewritten sentence with no additional formatting or explanation.',
      reasoning: { effort: 'high' },
    });

    return NextResponse.json({ sentence: response.output_text.trim() });

  } catch (error) {
    console.error('Error regenerating sentence:', error);
    return NextResponse.json(
      { error: 'Failed to regenerate sentence', details: String(error) },
      { status: 500 }
    );
  }
}
