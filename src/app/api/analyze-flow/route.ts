import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

interface GeneratedArgument {
  id: string;
  claim: string;
  summary: string;
  reasoning?: string;
}

interface ChapterArgument {
  id: string;
  claim: string;
  summary: string;
}

interface ChapterArgs {
  memo: string;
  arguments: ChapterArgument[];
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

interface FlowAnalysisResult {
  overallAssessment: string;
  suggestions: FlowSuggestion[];
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    return NextResponse.json({ error: 'API key not configured' }, { status: 500 });
  }

  const client = new OpenAI({ apiKey });

  try {
    const { arguments: args, calvinoMemos } = await request.json() as { 
      arguments: GeneratedArgument[];
      calvinoMemos: ChapterArgs[];
    };

    const consistencyArgsText = args.map((arg, i) => 
      `[${i}] ${arg.id}: "${arg.claim}"\nSummary: ${arg.summary}`
    ).join('\n\n');

    const calvinoArgsText = calvinoMemos.map(chapter => {
      const argsText = chapter.arguments.map(a => `  ${a.id}: "${a.claim}"`).join('\n');
      return `${chapter.memo.toUpperCase()}:\n${argsText}`;
    }).join('\n\n');

    const prompt = `You are an expert on Italo Calvino's "Six Memos for the Next Millennium" analyzing the argumentative flow.

=== CALVINO'S ARGUMENT STRUCTURES ===
${calvinoArgsText}

=== GENERATED "CONSISTENCY" ARGUMENTS ===
${consistencyArgsText}

Analyze the flow of the Consistency arguments compared to how Calvino structures his other memos.

Consider:
- Does the sequence build logically?
- Are there gaps where an argument should be inserted?
- Are any arguments out of place and should be switched?
- Are any arguments weak and should be deleted entirely?
- Does it follow Calvino's patterns of establishing core value → building nuance → addressing applications?

Respond with a JSON object:
{
  "overallAssessment": "<brief assessment of the current flow>",
  "suggestions": [
    {
      "type": "insert",
      "position": <index where to insert>,
      "reason": "<why this is needed>",
      "suggestedClaim": "<what the new argument should claim>",
      "suggestedSummary": "<brief summary of what it should cover>"
    },
    {
      "type": "delete",
      "targetIndex": <index to delete>,
      "reason": "<why this should be removed>"
    },
    {
      "type": "switch",
      "targetIndex": <first index>,
      "switchWith": <second index>,
      "reason": "<why these should be swapped>"
    }
  ]
}

If the flow is good, return: { "overallAssessment": "<positive assessment>", "suggestions": [] }`;

    const response = await client.responses.create({
      model: 'gpt-5.2',
      input: prompt,
      instructions: 'You are an expert literary editor specializing in Calvino. Respond only with valid JSON.',
      reasoning: { effort: 'medium' },
    });

    const result = JSON.parse(response.output_text) as FlowAnalysisResult;
    return NextResponse.json(result);

  } catch (error) {
    console.error('Error analyzing flow:', error);
    return NextResponse.json(
      { error: 'Failed to analyze flow', details: String(error) },
      { status: 500 }
    );
  }
}
