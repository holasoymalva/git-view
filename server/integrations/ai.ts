import { runGit } from '../git/runner.js';
import { loadAppConfig } from '../git/pro.js';

export async function generateAiCommitMessage(cwd: string): Promise<{ message: string; provider: string }> {
  const { stdout: stagedDiff } = await runGit(['diff', '--cached', '--no-color'], { cwd });
  const diffToAnalyze = stagedDiff.trim()
    ? stagedDiff
    : (await runGit(['diff', '--no-color'], { cwd })).stdout;

  if (!diffToAnalyze.trim()) {
    throw new Error('No staged or modified changes found to analyze.');
  }

  const truncatedDiff = diffToAnalyze.slice(0, 12_000);
  const cfg = await loadAppConfig();
  const ai = cfg.ai;

  const prompt = [
    'You are an expert software engineer. Write a concise, accurate Conventional Commits message for the following git diff.',
    'Rules:',
    '- First line: <type>(<optional scope>): <imperative summary under 72 chars>',
    '- Optional blank line followed by 1-3 short bullet points only if the change is multi-part.',
    '- Output ONLY the commit message, with no markdown fences or extra explanation.',
    '',
    'Diff:',
    truncatedDiff,
  ].join('\n');

  if (ai.provider === 'ollama') {
    const baseUrl = (ai.baseUrl || 'http://127.0.0.1:11434').replace(/\/$/, '');
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: ai.model || 'llama3.2',
        prompt,
        stream: false,
      }),
    });
    if (!res.ok) throw new Error(`Ollama error (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as { response?: string };
    return { message: (data.response ?? '').trim(), provider: `ollama:${ai.model}` };
  }

  if (ai.provider === 'openai') {
    const key = ai.apiKey || process.env.OPENAI_API_KEY;
    if (!key) throw new Error('OpenAI API key not configured in Settings.');
    const baseUrl = (ai.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: ai.model || 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
      }),
    });
    if (!res.ok) throw new Error(`OpenAI error (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return { message: (data.choices?.[0]?.message?.content ?? '').trim(), provider: `openai:${ai.model}` };
  }

  if (ai.provider === 'gemini') {
    const key = ai.apiKey || process.env.GEMINI_API_KEY;
    if (!key) throw new Error('Gemini API key not configured in Settings.');
    const model = ai.model || 'gemini-2.5-flash';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );
    if (!res.ok) throw new Error(`Gemini error (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return {
      message: (data.candidates?.[0]?.content?.parts?.[0]?.text ?? '').trim(),
      provider: `gemini:${model}`,
    };
  }

  if (ai.provider === 'anthropic') {
    const key = ai.apiKey || process.env.ANTHROPIC_API_KEY;
    if (!key) throw new Error('Anthropic API key not configured in Settings.');
    const model = ai.model || 'claude-3-5-haiku-latest';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 300,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic error (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as { content?: Array<{ text?: string }> };
    return { message: (data.content?.[0]?.text ?? '').trim(), provider: `anthropic:${model}` };
  }

  throw new Error(`Unsupported AI provider: ${ai.provider}`);
}
