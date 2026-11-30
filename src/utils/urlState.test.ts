import { describe, expect, it } from 'vitest';
import { consumeSearchParam } from './urlState';

describe('consumeSearchParam', () => {
  it('returns the first value and removes every occurrence', () => {
    expect(consumeSearchParam('?case=case01&result=A&result=B', 'result')).toEqual({
      value: 'A',
      search: '?case=case01',
    });
  });

  it('preserves unrelated parameters and their order', () => {
    expect(consumeSearchParam('?tab=drill&result=C&case=case01&elder=1', 'result')).toEqual({
      value: 'C',
      search: '?tab=drill&case=case01&elder=1',
    });
  });

  it('removes the question mark when no parameters remain', () => {
    expect(consumeSearchParam('?result=A', 'result')).toEqual({ value: 'A', search: '' });
  });

  it('returns no value when the parameter is absent', () => {
    expect(consumeSearchParam('?case=case02', 'result')).toEqual({
      value: null,
      search: '?case=case02',
    });
  });

  it('consumes an empty parameter', () => {
    expect(consumeSearchParam('?case=case03&result=', 'result')).toEqual({
      value: '',
      search: '?case=case03',
    });
  });
});
