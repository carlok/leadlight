import type { Recording } from '../src/sim/recording.ts';
import lauds from './01-lauds.json' with { type: 'json' };
import terce from './02-terce.json' with { type: 'json' };
import sext from './03-sext.json' with { type: 'json' };
import vespers from './04-vespers.json' with { type: 'json' };

/** Written by `./dev solve --write`. */
export const replays = [lauds, terce, sext, vespers] as unknown as readonly Recording[];

export const replayById = (id: string | null): Recording | undefined => replays.find(r => r.level === id);
