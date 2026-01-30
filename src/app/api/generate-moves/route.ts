import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

interface Argument {
  id: string;
  claim: string;
  summary: string;
}

interface ChapterData {
  memo_title: string;
  arguments: Argument[];
  rhetorical_moves?: RhetoricalMove[];
}

interface RhetoricalMove {
  move: string;
  contribution: string;
  textual_tools: string[];
  supports_arguments: string[];
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    return NextResponse.json({ error: 'API key not configured' }, { status: 500 });
  }

  const client = new OpenAI({ apiKey });

  try {
    const { 
      consistencyArguments, 
      calvinoChapters,
      userSpecification,
      minMovesPerArg = 12,
      maxMovesPerArg = 20
    } = await request.json() as { 
      consistencyArguments: Argument[];
      calvinoChapters: ChapterData[];
      userSpecification?: string;
      minMovesPerArg?: number;
      maxMovesPerArg?: number;
    };

    // Build context from Calvino's chapters showing how he uses rhetorical moves
    const calvinoExamples = calvinoChapters.map(chapter => {
      const moveSamples = (chapter.rhetorical_moves || []).slice(0, 5);
      return `${chapter.memo_title}:
Arguments: ${chapter.arguments.map(a => `${a.id}: ${a.claim}`).join('\n')}
Sample Rhetorical Moves:
${moveSamples.map(m => `- ${m.move}
  Contribution: ${m.contribution}
  Tools: ${m.textual_tools.join(', ')}
  Supports: ${m.supports_arguments.join(', ')}`).join('\n')}`;
    }).join('\n\n---\n\n');

    const consistencyArgsText = consistencyArguments.map(a => 
      `${a.id}: "${a.claim}"\nSummary: ${a.summary}`
    ).join('\n\n');

    const userSpecText = userSpecification 
      ? `\n\n=== USER SPECIFICATIONS ===\n${userSpecification}` 
      : '';

    const prompt = `You are an expert on Italo Calvino's "Six Memos for the Next Millennium" and rhetorical analysis.

=== TASK ===
Generate rhetorical moves for a hypothetical sixth memo called "CONSISTENCY". You must catalog the rhetorical strategies that would support each argument, following Calvino's patterns from his other five memos.

=== CALVINO'S RHETORICAL PATTERNS (FROM HIS 5 MEMOS) ===
${calvinoExamples}

=== CONSISTENCY ARGUMENTS TO SUPPORT ===
${consistencyArgsText}
${userSpecText}

=== REQUIREMENTS ===
1. Generate ${minMovesPerArg}-${maxMovesPerArg} rhetorical moves per argument
2. Each move can support 1-3 arguments (use the supports_arguments field)
3. Follow Calvino's actual rhetorical patterns from the examples above

=== MOVE FORMAT ===
Each move should have:
- "move": Format as "TYPE: Description" where TYPE is LOGOS, PATHOS, ETHOS, or combinations like LOGOS+PATHOS
- "contribution": What the move contributes to the argument(s)
- "textual_tools": Array from: "definition", "citation", "exemplum", "anecdote", "metaphor", "catalog", "reversal", "confession", "analogy", "contrast", "myth/symbol", "scientific_reference", "philosophical_reference", "concession", "question"
- "supports_arguments": Array of argument IDs (e.g., ["A1", "A3"])

=== YOUR RESPONSE ===
Respond with a JSON object:
{
  "rhetorical_moves": [
    {
      "move": "TYPE: Description",
      "contribution": "...",
      "textual_tools": ["..."],
      "supports_arguments": ["A1"]
    },
    ...
  ]
}

Generate comprehensive rhetorical moves that would make this sixth memo feel authentic to Calvino's style.`;

    const response = await client.responses.create({
      model: 'gpt-5.2',
      input: prompt,
      instructions: 'You are an expert literary critic specializing in Italo Calvino and rhetoric. Respond only with valid JSON matching the requested schema.',
      reasoning: { effort: 'high' },
    });

    const result = JSON.parse(response.output_text);
    return NextResponse.json(result);

  } catch (error) {
    console.error('Error generating moves:', error);
    return NextResponse.json(
      { error: 'Failed to generate rhetorical moves', details: String(error) },
      { status: 500 }
    );
  }
}
