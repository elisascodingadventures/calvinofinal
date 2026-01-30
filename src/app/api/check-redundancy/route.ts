import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

interface GeneratedArgument {
  id: string;
  claim: string;
  summary: string;
  reasoning?: string;
}

interface Redundancy {
  argument1Index: number;
  argument2Index: number;
  explanation: string;
  removeIndex: number;
  reason: string;
}

interface RedundancyCheckResult {
  redundancies: Redundancy[];
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    return NextResponse.json({ error: 'API key not configured' }, { status: 500 });
  }

  const client = new OpenAI({ apiKey });

  try {
    const { arguments: args } = await request.json() as { arguments: GeneratedArgument[] };

    if (!args || args.length < 2) {
      return NextResponse.json({ redundancies: [] });
    }

    const argsText = args.map((arg, i) => 
      `[${i}] ${arg.id}: "${arg.claim}"\nSummary: ${arg.summary}`
    ).join('\n\n');

    const prompt = `You are an expert editor analyzing arguments for a hypothetical sixth memo by Italo Calvino on "Consistency".

Here are the generated arguments:

${argsText}

Analyze these arguments for REDUNDANCY - arguments that make essentially the same point or overlap significantly in their claims.

For each redundancy found:
1. Identify the two overlapping arguments (by their index numbers)
2. Explain why they are redundant
3. Recommend which one to REMOVE (the one that phrases the point less effectively)
4. Explain why that one should be removed

Respond with a JSON object:
{
  "redundancies": [
    {
      "argument1Index": <number>,
      "argument2Index": <number>,
      "explanation": "<why these are redundant>",
      "removeIndex": <number - which one to remove>,
      "reason": "<why this one is weaker>"
    }
  ]
}

If there are no redundancies, return: { "redundancies": [] }`;

    const response = await client.responses.create({
      model: 'gpt-5.2',
      input: prompt,
      instructions: 'You are an expert literary editor. Respond only with valid JSON.',
      reasoning: { effort: 'medium' },
    });

    const result = JSON.parse(response.output_text) as RedundancyCheckResult;
    return NextResponse.json(result);

  } catch (error) {
    console.error('Error checking redundancy:', error);
    return NextResponse.json(
      { error: 'Failed to check redundancy', details: String(error) },
      { status: 500 }
    );
  }
}
