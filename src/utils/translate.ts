
interface DeepSeekChatCompletionChoice {
  message?: {
    content?: string | null;
  };
}

interface DeepSeekErrorBody {
  error?: {
    message?: string;
  };
}

interface DeepSeekChatCompletionResponse {
  choices?: DeepSeekChatCompletionChoice[];
}

interface SentenceProxyResponse {
  ok?: boolean;
  translation?: string;
  message?: string;
}

function getDeepSeekConfig() {
  const apiKey = import.meta.env.VITE_DEEPSEEK_API_KEY?.trim() || '';
  const model = import.meta.env.VITE_DEEPSEEK_MODEL?.trim() || 'deepseek-chat';
  const baseUrl = (import.meta.env.VITE_DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com').replace(/\/+$/, '');

  if (!apiKey) {
    throw new Error('Missing VITE_DEEPSEEK_API_KEY');
  }

  return { apiKey, model, baseUrl };
}

function normalizeModelOutput(content: string): string {
  return content
    .replace(/^```[\w-]*\s*/i, '')
    .replace(/```$/i, '')
    .replace(/^翻译[:：]\s*/i, '')
    .trim();
}

function getApiBaseUrl(): string {
  return (import.meta.env.VITE_API_BASE_URL?.trim() || '').replace(/\/+$/, '');
}

async function translateSentenceViaProxy(sentence: string, apiBaseUrl: string): Promise<string> {
  const response = await fetch(`${apiBaseUrl}/api/translate/sentence`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ sentence }),
  });

  const body = (await response.json()) as SentenceProxyResponse;
  if (!response.ok || !body.ok || !body.translation) {
    const message = body.message || `API request failed: ${response.status}`;
    throw new Error(message);
  }

  return normalizeModelOutput(body.translation);
}

export async function translateSentenceWithDeepSeek(sentence: string): Promise<string> {
  const text = sentence.trim();
  if (!text) return '';

  const apiBaseUrl = getApiBaseUrl();
  if (apiBaseUrl) {
    return translateSentenceViaProxy(text, apiBaseUrl);
  }

  const { apiKey, model, baseUrl } = getDeepSeekConfig();
  const endpoint = `${baseUrl}/chat/completions`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      stream: false,
      messages: [
        {
          role: 'system',
          content:
            'You translate English sentences into concise natural Simplified Chinese. Output translation only.',
        },
        {
          role: 'user',
          content: text,
        },
      ],
    }),
  });

  if (!response.ok) {
    let message = `DeepSeek API request failed: ${response.status}`;
    try {
      const errorBody = (await response.json()) as DeepSeekErrorBody;
      if (errorBody.error?.message) {
        message = `DeepSeek API error: ${errorBody.error.message}`;
      }
    } catch {
      // Ignore JSON parse failures and keep fallback message.
    }
    throw new Error(message);
  }

  const data = (await response.json()) as DeepSeekChatCompletionResponse;
  const content = data.choices?.[0]?.message?.content?.trim() || '';
  if (!content) {
    throw new Error('DeepSeek returned empty translation');
  }

  return normalizeModelOutput(content);
}
