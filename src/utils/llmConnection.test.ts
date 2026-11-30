import { afterEach, describe, expect, it, vi } from 'vitest';
import { testLlmConnection } from './llmConnection';

const baseParams = {
  apiKey: 'test-key',
  baseUrl: 'https://example.com/v1/',
  model: 'test-model',
};

afterEach(() => {
  vi.useRealTimers();
});

describe('testLlmConnection', () => {
  it('posts a minimal completion request and accepts a successful response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    const result = await testLlmConnection({ ...baseParams, fetchImpl });

    expect(result).toEqual({ ok: true, message: '连接成功' });
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://example.com/v1/chat/completions',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer test-key' }),
        signal: expect.any(AbortSignal),
      }),
    );
  });

  it('returns the HTTP status and a short server error', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('invalid model', { status: 404 }));
    const result = await testLlmConnection({ ...baseParams, fetchImpl });

    expect(result.ok).toBe(false);
    expect(result.message).toContain('HTTP 404');
    expect(result.message).toContain('invalid model');
  });

  it('aborts a hanging request after the timeout', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    );

    const pending = testLlmConnection({ ...baseParams, timeoutMs: 50, fetchImpl });
    await vi.advanceTimersByTimeAsync(50);

    await expect(pending).resolves.toEqual({
      ok: false,
      message: '连接超时：请检查网络或接口地址后重试。',
    });
    expect(fetchImpl.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });

  it('reports network failures without exposing the raw exception', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('secret network detail'));
    const result = await testLlmConnection({ ...baseParams, fetchImpl });

    expect(result.ok).toBe(false);
    expect(result.message).toContain('网络或跨域请求失败');
    expect(result.message).not.toContain('secret network detail');
  });
});
