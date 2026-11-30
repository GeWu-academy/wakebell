import { describe, expect, it, vi } from 'vitest';
import { copyTextToClipboard } from './clipboard';

describe('copyTextToClipboard', () => {
  it('writes the provided text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    await copyTextToClipboard('家庭提醒', { writeText });
    expect(writeText).toHaveBeenCalledWith('家庭提醒');
  });

  it('propagates clipboard permission failures', async () => {
    const error = new Error('permission denied');
    const writeText = vi.fn().mockRejectedValue(error);
    await expect(copyTextToClipboard('家庭提醒', { writeText })).rejects.toBe(error);
  });

  it('rejects when the Clipboard API is unavailable', async () => {
    await expect(copyTextToClipboard('家庭提醒', null)).rejects.toThrow('当前浏览器不支持剪贴板');
  });
});
