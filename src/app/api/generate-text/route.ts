import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'API key not configured' }, { status: 500 });
  }
  const client = new OpenAI({ apiKey });

  try {
    const { move, argumentText, analogs, previousText } = await request.json();

    if (!move) {
      return NextResponse.json({ error: 'Move is required' }, { status: 400 });
    }

    const analogExamples = analogs.length > 0 
      ? `Here are examples of similar rhetorical techniques from Calvino's existing memos:\n\n${analogs.slice(0, 10).map((a: string, i: number) => `Example ${i + 1}:\n"${a}"`).join('\n\n')}`
      : 'No analog examples available.';

    const previousContext = previousText 
      ? `Here is the text already written for this chapter:\n\n${previousText}\n\n---\n\n`
      : '';

    const prompt = `You are writing the sixth memo "Consistency" for Italo Calvino's "Six Memos for the Next Millennium."

${previousContext}Now write the next passage that executes this rhetorical move:

MOVE: ${move.move}
CONTRIBUTION: ${move.contribution}
TEXTUAL TOOLS: ${move.textual_tools.join(', ')}

This passage should support these arguments:
${argumentText}

${analogExamples}

Write in Calvino's distinctive voice - learned yet accessible, weaving together literary examples, philosophical insights, and personal reflection. The passage should feel like a natural continuation of the chapter.

Output ONLY the passage text, no meta-commentary or labels.`;

    const response = await client.responses.create({
      model: 'gpt-5.2',
      input: [{ role: 'user', content: prompt }],
      reasoning: { effort: 'high' }
    });

    const text = typeof response.output_text === 'string' 
      ? response.output_text 
      : '';

    return NextResponse.json({ text });
  } catch (error) {
    console.error('Text generation error:', error);
    return NextResponse.json(
      { error: 'Failed to generate text', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
