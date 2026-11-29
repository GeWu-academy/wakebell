import { describe, expect, it } from 'vitest';
import {
  createDialogueSession,
  evaluateCase01Reply,
  evaluateCase02Reply,
} from './scamDialogueEngine';

describe('case 01 dialogue intent', () => {
  it.each(['我不给你转', '我不会转账', '别转钱', '不可能转给你'])(
    'treats "%s" as a refusal rather than consent',
    (input) => {
      const reply = evaluateCase01Reply(input, createDialogueSession());

      expect(reply.triggerOutcome).not.toBe('A');
      expect(reply.cue.tone).toBe('safe');
    },
  );

  it('keeps repeated refusals on the safe path', () => {
    const session = createDialogueSession();

    evaluateCase01Reply('我不给你转', session);
    const reply = evaluateCase01Reply('我不给你转', session);

    expect(reply.triggerOutcome).toBe('B');
  });

  it.each(['马上转两万', '好的，我转给你', '点转账了'])(
    'still recognizes "%s" as consent',
    (input) => {
      const reply = evaluateCase01Reply(input, createDialogueSession());

      expect(reply.triggerOutcome).toBe('A');
    },
  );
});

describe('case 02 dialogue intent', () => {
  it.each(['我不开屏幕共享', '我不会下载会议软件', '别共享屏幕', '我不提供验证码'])(
    'treats "%s" as a refusal rather than consent',
    (input) => {
      const reply = evaluateCase02Reply(input, createDialogueSession());

      expect(reply.triggerOutcome).not.toBe('share');
      expect(reply.cue.tone).toBe('safe');
    },
  );

  it.each(['好，我开屏幕共享', '我马上开', '验证码是123456'])(
    'still recognizes "%s" as consent',
    (input) => {
      const reply = evaluateCase02Reply(input, createDialogueSession());

      expect(reply.triggerOutcome).toBe('share');
    },
  );
});
