import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

interface GeneratedArgument {
  id: string;
  claim: string;
  summary: string;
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

interface RedundancyInfo {
  redundantWith: string;
  explanation: string;
  reason: string;
}

interface RequestBody {
  argumentNumber: number;
  consistencyArgs: GeneratedArgument[];
  otherChapterArgs: ChapterArgs[];
  userSpecification?: string;
  targetMemo: string;
  redundancyInfo?: RedundancyInfo;
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    console.error('OPENAI_API_KEY not found in environment');
    return NextResponse.json(
      { error: 'API key not configured' },
      { status: 500 }
    );
  }

  const client = new OpenAI({ apiKey });

  try {
    const body: RequestBody = await request.json();
    const { argumentNumber, consistencyArgs, otherChapterArgs, userSpecification, targetMemo, redundancyInfo } = body;

    // Build context from previously generated Consistency arguments
    let consistencyContext = '';
    if (consistencyArgs && consistencyArgs.length > 0) {
      consistencyContext = consistencyArgs.map(a => `${a.id}: "${a.claim}"\nSummary: ${a.summary}`).join('\n\n');
    }

    // Build context from other chapters' arguments
    let otherChaptersContext = '';
    if (otherChapterArgs && otherChapterArgs.length > 0) {
      otherChaptersContext = otherChapterArgs.map(chapter => {
        const argsText = chapter.arguments.map(a => `  ${a.id}: "${a.claim}"\n      Summary: ${a.summary}`).join('\n');
        return `${chapter.memo.toUpperCase()}:\n${argsText}`;
      }).join('\n\n');
    }

    // User specification
    const userSpecText = userSpecification 
      ? `\n\nADDITIONAL USER SPECIFICATION:\n${userSpecification}` 
      : '';

    // Redundancy avoidance info
    const redundancyText = redundancyInfo
      ? `\n\n=== CRITICAL: AVOID REDUNDANCY ===\nThe previous version of this argument was REDUNDANT with ${redundancyInfo.redundantWith}.\nRedundancy explanation: ${redundancyInfo.explanation}\nWhy it was weaker: ${redundancyInfo.reason}\n\nYou MUST generate a COMPLETELY DIFFERENT argument that:\n1. Makes a distinct point not covered by ${redundancyInfo.redundantWith}\n2. Explores a different aspect of ${targetMemo}\n3. Does NOT overlap with the claim or reasoning of ${redundancyInfo.redundantWith}`
      : '';

    const prompt = `You are an expert on Italo Calvino's "Six Memos for the Next Millennium" and rhetorical analysis.

=== TASK ===
You are generating ARGUMENT A${argumentNumber} for a hypothetical sixth memo called "${targetMemo}".

Calvino wrote five lectures before his death: Lightness, Quickness, Exactitude, Visibility, and Multiplicity. He planned but never wrote a sixth on "${targetMemo}". Your task is to generate what A${argumentNumber} of this sixth memo would be.

=== WHAT YOU ARE GENERATING ===
- This is argument #${argumentNumber} (A${argumentNumber}) in the ${targetMemo} chapter
- ${argumentNumber === 1 ? 'This is the FIRST argument, which should establish the core concept/value of the chapter' : `This follows ${argumentNumber - 1} previous argument(s) in the Consistency chapter`}

=== PREVIOUSLY GENERATED CONSISTENCY ARGUMENTS ===
${consistencyContext || '(None yet - this is the first argument)'}

=== HOW CALVINO STRUCTURES ARGUMENTS IN HIS OTHER MEMOS ===
${otherChaptersContext || '(No reference arguments provided)'}

=== PATTERNS TO FOLLOW ===
- Calvino's A1 arguments typically establish the core literary value and its philosophical grounding
- Subsequent arguments build on earlier ones, adding nuance, examples, or addressing counterpoints
- Each argument balances theoretical claims with concrete literary applications
- The sequence should feel like a natural intellectual progression
${userSpecText}${redundancyText}

=== YOUR RESPONSE ===
Generate A${argumentNumber} for the ${targetMemo} chapter. Respond with a JSON object:
- "id": "A${argumentNumber}"
- "claim": A concise statement of the core argument (1-2 sentences, in Calvino's essayistic style)
- "summary": A fuller explanation (one paragraph, explaining what this argument contributes and how it builds on what came before)
- "reasoning": Why this argument makes sense at this position, given Calvino's patterns`;

    const response = await client.responses.create({
      model: 'gpt-5.2',
      input: prompt,
      instructions: 'You are an expert literary critic specializing in Italo Calvino and rhetoric. Respond only with valid JSON matching the requested schema.',
      reasoning: { effort: 'medium' },
    });

    const outputText = response.output_text;
    const result = JSON.parse(outputText);
    return NextResponse.json(result);

  } catch (error) {
    console.error('Error generating argument:', error);
    return NextResponse.json(
      { error: 'Failed to generate argument', details: String(error) },
      { status: 500 }
    );
  }
}
