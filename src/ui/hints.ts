import type { Layout } from './layout.ts';

type Id = 'walk' | 'sun' | 'kiln';
const TEXT: Record<Id, { keys: string; touch: string }> = {
  walk: { keys: 'WASD  walk', touch: 'Left thumb  walk' },
  sun: { keys: 'Q E  turn the sun', touch: 'Right thumb  drag the sun' },
  kiln: { keys: 'Space  re-fire', touch: 'Tap the kiln' },
};

/** The only words in play. Each hint fades for good once its control has been used. */
export class Hints {
  private readonly box = document.createElement('div');
  private readonly spans = {} as Record<Id, HTMLSpanElement>;
  private readonly used = new Set<Id>();

  constructor(root: HTMLElement) {
    this.box.className = 'hints';
    for (const id of Object.keys(TEXT) as Id[]) this.box.append(this.spans[id] = document.createElement('span'));
    root.append(this.box);
  }

  layout({ stage, portrait }: Layout): void {
    Object.assign(this.box.style, {
      left: `${stage.left}px`, width: `${stage.width}px`,
      top: `${stage.top + stage.height + (portrait ? 14 : -30)}px`,
    });
  }

  done(id: Id): void {
    this.used.add(id);
  }

  update(touch: boolean, atKiln: boolean): void {
    for (const id of Object.keys(TEXT) as Id[]) {
      const on = !this.used.has(id) && (id !== 'kiln' || atKiln);
      this.spans[id].classList.toggle('on', on);
      if (!on) continue; // Keep the old words while they fade.
      const text = TEXT[id][touch ? 'touch' : 'keys'];
      if (this.spans[id].textContent !== text) this.spans[id].textContent = text;
    }
  }
}
