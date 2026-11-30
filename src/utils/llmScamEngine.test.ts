import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestLlmScamReply } from './llmScamEngine';

const params = {
  scenarioId: 'case01' as const,
  userInput: '我不转',
  history: [],
  round: 1,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function stubLlmEnvironment(fetchImpl: typeof fetch) {
  vi.stubEnv('VITE_LLM_API_KEY', 'test-key');
  vi.stubGlobal('window', {
    localStorage: { getItem: () => null },
    setTimeout,
    clearTimeout,
  });
  vi.stubGlobal('fetch', fetchImpl);
}

describe('requestLlmScamReply cancellation', () => {
  it('does not start a request when the parent signal is already aborted', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new DOMException('Aborted', 'AbortError'));
    stubLlmEnvironment(fetchImpl);
    const controller = new AbortController();
    controller.abort();

    await expect(requestLlmScamReply({ ...params, signal: controller.signal })).resolves.toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('returns null when the parent aborts an in-flight request', async () => {
    const fetchImpl = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    );
    stubLlmEnvironment(fetchImpl);
    const controller = new AbortController();

    const pending = requestLlmScamReply({ ...params, signal: controller.signal });
    controller.abort();

    await expect(pending).resolves.toBeNull();
  });
});
