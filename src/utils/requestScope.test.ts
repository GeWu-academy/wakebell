import { describe, expect, it } from 'vitest';
import { RequestScope } from './requestScope';

describe('RequestScope', () => {
  it('tracks the latest request', () => {
    const scope = new RequestScope();
    const controller = scope.start();
    expect(scope.isCurrent(controller)).toBe(true);
  });

  it('aborts and invalidates the previous request when replaced', () => {
    const scope = new RequestScope();
    const first = scope.start();
    const second = scope.start();

    expect(first.signal.aborted).toBe(true);
    expect(scope.isCurrent(first)).toBe(false);
    expect(scope.isCurrent(second)).toBe(true);
  });

  it('aborts the active request and rejects future responses after disposal', () => {
    const scope = new RequestScope();
    const controller = scope.start();
    scope.dispose();

    expect(controller.signal.aborted).toBe(true);
    expect(scope.isCurrent(controller)).toBe(false);
  });

  it('does not revive a disposed scope', () => {
    const scope = new RequestScope();
    scope.dispose();
    const controller = scope.start();

    expect(scope.isCurrent(controller)).toBe(false);
  });
});
