// ./dev solve [--write]
import { writeFileSync } from 'node:fs';
import { levels } from '../../levels/index.ts';
import { play } from '../sim/recording.ts';
import { expectedSeconds } from './expected.ts';
import { solve, toRecording, withoutScreens } from './solve.ts';

const write = process.argv.includes('--write');
let failed = false;
const check = (ok: boolean): string => {
  if (!ok) failed = true;
  return ok ? 'ok' : 'FAIL';
};

for (const level of levels) {
  const { solution, states } = solve(level);
  const want = expectedSeconds[level.id];
  console.log(`${level.id}  ${solution ? `${solution.seconds} s` : 'UNSOLVABLE'} (expected ${want ?? 'none'})  ${states} states  ${check(solution !== null && (want === undefined || solution.seconds === want))}`);

  if (solution) {
    const rec = toRecording(level, solution);
    const end = play(level, rec);
    console.log(`  replay: ${end.phase} after ${(end.tick / 120).toFixed(3)} s, ${end.shatters} shatters, ${rec.segments.length} segments  ${check(end.phase === 'won' && end.shatters === 0)}`);
    if (write) writeFileSync(new URL(`../../replays/${level.id}.json`, import.meta.url), JSON.stringify(rec) + '\n');
  }

  const ablations: [string, boolean][] = [['sun frozen', solve(level, { freezeSun: true }).solution === null]];
  if (level.kilns.length) ablations.push(['kilns disabled', solve(level, { noKilns: true }).solution === null]);
  if (level.panels.some(p => p.outside === 'clear')) ablations.push(['screens removed', solve(withoutScreens(level)).solution === null]);
  for (const [name, unsolvable] of ablations) console.log(`  ${name}: ${unsolvable ? 'unsolvable' : 'SOLVABLE'}  ${check(unsolvable)}`);
}
if (failed) process.exitCode = 1;
