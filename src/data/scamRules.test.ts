import { describe, expect, it } from 'vitest';
import { analyzeText, extractUrls } from './scamRules';

describe('URL extraction', () => {
  it.each([
    'https://evil.xyz,',
    'https://evil.xyz.',
    '(https://evil.xyz)',
    'https://evil.xyz!',
    'https://evil.xyz?',
    'https://evil.xyz;',
    'https://evil.xyz]',
  ])('trims sentence punctuation from %s', (text) => {
    const [url] = extractUrls(text);

    expect(url.raw).toBe('https://evil.xyz');
    expect(text.slice(url.start, url.end)).toBe(url.raw);
    expect(analyzeText(text).urls[0]).toMatchObject({
      host: 'evil.xyz',
      score: 25,
      verdict: '典型李鬼网址',
    });
  });

  it('trims punctuation from bare URL paths', () => {
    const [url] = extractUrls('evil.xyz/verify,');

    expect(url.raw).toBe('evil.xyz/verify');
  });

  it('preserves balanced parentheses and punctuation inside a path', () => {
    const raw = 'https://example.com/wiki/Function_(mathematics)?value=a,b';
    const text = `参考 ${raw}。`;
    const [url] = extractUrls(text);

    expect(url.raw).toBe(raw);
    expect(text.slice(url.start, url.end)).toBe(raw);
  });

  it('extracts multiple URLs without merging their trailing punctuation', () => {
    const text = 'https://evil.xyz, https://example.com.';
    const urls = extractUrls(text);

    expect(urls.map((url) => url.raw)).toEqual(['https://evil.xyz', 'https://example.com']);
    expect(urls.map((url) => text.slice(url.start, url.end))).toEqual(urls.map((url) => url.raw));
  });
});
