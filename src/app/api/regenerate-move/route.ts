import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

interface Argument {
  id: string;
  claim: string;
  summary: string;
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
      originalMove,
      consistencyArguments,
      userComment
    } = await request.json() as { 
      originalMove: RhetoricalMove;
      consistencyArguments: Argument[];
      userComment?: string;
    };

    const argsContext = consistencyArguments
      .filter(a => originalMove.supports_arguments.includes(a.id))
      .map(a => `${a.id}: "${a.claim}"\nSummary: ${a.summary}`)
      .join('\n\n');

    const commentText = userComment 
      ? `\n\nUSER FEEDBACK: ${userComment}` 
      : '';

    const prompt = `You are an expert on Italo Calvino's rhetorical style.

=== TASK ===
Regenerate this rhetorical move with improvements.

=== ORIGINAL MOVE ===
Move: ${originalMove.move}
Contribution: ${originalMove.contribution}
Textual Tools: ${originalMove.textual_tools.join(', ')}
Supports Arguments: ${originalMove.supports_arguments.join(', ')}

=== ARGUMENTS IT SUPPORTS ===
${argsContext}
${commentText}

=== REQUIREMENTS ===
Generate an improved version of this move that:
1. Better captures Calvino's rhetorical style
2. More effectively supports the argument(s)
3. Uses appropriate textual tools

Respond with a JSON object:
{
  "move": "TYPE: Description",
  "contribution": "...",
  "textual_tools": ["..."],
  "supports_arguments": ${JSON.stringify(originalMove.supports_arguments)}
}`;

    const response = await client.responses.create({
      model: 'gpt-5.2',
      input: prompt,
      instructions: 'You are an expert literary critic. Respond only with valid JSON.',
      reasoning: { effort: 'medium' },
    });

    const result = JSON.parse(response.output_text);
    return NextResponse.json(result);

  } catch (error) {
    console.error('Error regenerating move:', error);
    return NextResponse.json(
      { error: 'Failed to regenerate move', details: String(error) },
      { status: 500 }
    );
  }
}
