import { resolveChatEndpoint } from './llmScamEngine';

export interface LlmConnectionResult {
  ok: boolean;
  message: string;
}

export async function testLlmConnection(params: {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<LlmConnectionResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), params.timeoutMs ?? 10_000);
  const fetchImpl = params.fetchImpl ?? fetch;

  try {
    const res = await fetchImpl(resolveChatEndpoint(params.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify({
        model: params.model,
        max_tokens: 64,
        messages: [{ role: 'user', content: '回复OK' }],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        ok: false,
        message: `连接未通过（HTTP ${res.status}）：请检查平台、模型名与 API Key 是否匹配。${errText.slice(0, 60)}`,
      };
    }

    return { ok: true, message: '连接成功' };
  } catch {
    return {
      ok: false,
      message: controller.signal.aborted
        ? '连接超时：请检查网络或接口地址后重试。'
        : '网络或跨域请求失败，请确认接口地址正确（推荐使用智谱/DeepSeek/硅基流动）。',
    };
  } finally {
    clearTimeout(timeout);
  }
}
