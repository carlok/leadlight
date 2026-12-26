import { describe, expect, it } from 'vitest';
import { levels } from '../levels/index.ts';
import { replayById } from '../replays/index.ts';
import { play } from '../src/sim/recording.ts';
import { expectedSeconds } from '../src/solver/expected.ts';
import { solve, toRecording, withoutScreens } from '../src/solver/solve.ts';

describe.each(levels.map(l => [l.id, l] as const))('%s', (id, level) => {
  it('is solved in the expected time, and the recording wins without a shatter', () => {
    const { solution } = solve(level);
    expect(solution?.seconds).toBe(expectedSeconds[id]);
    const recording = toRecording(level, solution!);
    expect(play(level, recording)).toMatchObject({ phase: 'won', shatters: 0 });
    // The committed file is what the solver writes today.
    expect(replayById(id), 'run ./dev solve --write').toEqual(recording);
  });

  it('is unsolvable with the sun frozen', () => {
    expect(solve(level, { freezeSun: true }).solution).toBeNull();
  });

  it.runIf(level.kilns.length > 0)('is unsolvable without kilns', () => {
    expect(solve(level, { noKilns: true }).solution).toBeNull();
  });

  it.runIf(level.panels.some(p => p.outside === 'clear'))('is unsolvable without hanging screens', () => {
    expect(solve(withoutScreens(level)).solution).toBeNull();
  });
});

it('covers the mechanics each level is meant to teach', () => {
  const has = (f: (l: (typeof levels)[number]) => boolean): string[] => levels.filter(f).map(l => l.id);
  expect(has(l => l.kilns.length > 0)).toEqual(['02-terce', '04-vespers']);
  expect(has(l => l.panels.some(p => p.outside === 'clear'))).toEqual(['03-sext', '04-vespers']);
});
