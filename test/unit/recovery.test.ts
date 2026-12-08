import { describe, expect, it } from 'vitest';
import { RecoveryPolicy } from '../../src/core/recovery';

function clock(start = 0) {
  let now = start;
  return { now: () => now, advance: (ms: number) => { now += ms; } };
}

describe('RecoveryPolicy', () => {
  it('gives three network attempts with growing delays, then stops', () => {
    const policy = new RecoveryPolicy();
    expect(policy.nextNetwork()).toEqual({ attempt: 1, delayMs: 2000 });
    expect(policy.nextNetwork()).toEqual({ attempt: 2, delayMs: 5000 });
    expect(policy.nextNetwork()).toEqual({ attempt: 3, delayMs: 10000 });
    expect(policy.nextNetwork()).toBeNull();
  });

  it('spaces media attempts at least 5 s apart and caps them at 3', () => {
    const c = clock(1000);
    const policy = new RecoveryPolicy({}, c.now);
    expect(policy.nextMedia()).toEqual({ attempt: 1, delayMs: 0 });
    c.advance(1000);
    expect(policy.nextMedia()).toEqual({ attempt: 2, delayMs: 4000 });
    c.advance(10000);
    expect(policy.nextMedia()).toEqual({ attempt: 3, delayMs: 0 });
    expect(policy.nextMedia()).toBeNull();
  });

  it('never loops: 50 media errors give 3 attempts', () => {
    const policy = new RecoveryPolicy({}, clock().now);
    const attempts = Array.from({ length: 50 }, () => policy.nextMedia()).filter(Boolean);
    expect(attempts).toHaveLength(3);
  });

  it('resets after 10 s of continuous playback', () => {
    const c = clock();
    const policy = new RecoveryPolicy({}, c.now);
    policy.nextNetwork();
    policy.nextNetwork();
    policy.notePlaying();
    c.advance(9000);
    policy.notePlaying();
    expect(policy.attempts.network).toBe(2);
    c.advance(1000);
    policy.notePlaying();
    expect(policy.attempts.network).toBe(0);
    expect(policy.nextNetwork()).toEqual({ attempt: 1, delayMs: 2000 });
  });

  it('does not reset when playback is interrupted', () => {
    const c = clock();
    const policy = new RecoveryPolicy({}, c.now);
    policy.nextMedia();
    policy.notePlaying();
    c.advance(6000);
    policy.noteInterrupted();
    c.advance(1000);
    policy.notePlaying();
    c.advance(6000);
    policy.notePlaying();
    expect(policy.attempts.media).toBe(1);
  });

  it('accepts custom delays', () => {
    const policy = new RecoveryPolicy({ networkDelaysMs: [10] });
    expect(policy.nextNetwork()).toEqual({ attempt: 1, delayMs: 10 });
    expect(policy.nextNetwork()).toBeNull();
  });
});
