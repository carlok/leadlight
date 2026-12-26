import type { Level } from '../src/rules/types.ts';
import lauds from './01-lauds.json' with { type: 'json' };
import terce from './02-terce.json' with { type: 'json' };
import sext from './03-sext.json' with { type: 'json' };
import vespers from './04-vespers.json' with { type: 'json' };

// JSON imports widen literals and tuples. tests/levels.test.ts checks the real shape.
export const levels = [lauds, terce, sext, vespers] as unknown as readonly Level[];

export const levelById = (id: string | null): Level | undefined => levels.find(l => l.id === id);
