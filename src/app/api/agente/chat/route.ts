import { NextResponse } from 'next/server';
import {
  streamText,
  convertToModelMessages,
  stepCountIs,
  type UIMessage,
} from 'ai';
import { requireUser } from '@/lib/auth';
import {
  AGENTE_SYSTEM_PROMPT,
  criarToolsAgente,
  getAgenteApiKey,
  getAgenteModel,
} from '@/lib/agente/core';

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    await requireUser();
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Não autorizado a acessar o Agente SDR.';
    return NextResponse.json({ error: message }, { status: 401 });
  }

  if (!getAgenteApiKey()) {
    return NextResponse.json(
      {
        error:
          'Variável de ambiente GEMINI_API_KEY (ou GOOGLE_GENERATIVE_AI_API_KEY) não configurada no servidor.',
      },
      { status: 500 }
    );
  }

  let body: { messages?: UIMessage[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
  }

  const messages = body.messages ?? [];

  const result = streamText({
    model: getAgenteModel(),
    system: AGENTE_SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
    stopWhen: stepCountIs(5),
    tools: criarToolsAgente({ requireApproval: true }),
  });

  return result.toUIMessageStreamResponse();
}
