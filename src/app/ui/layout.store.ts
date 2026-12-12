import { effect, Injectable, signal } from '@angular/core';

export interface PanelSpec {
  min: number;
  max: number;
  def: number;
}
export const LEFT: PanelSpec = { min: 220, max: 360, def: 248 };
export const RIGHT: PanelSpec = { min: 280, max: 480, def: 340 };

const KEY = 'gp-layout';
const clamp = (v: number, s: PanelSpec) => Math.min(s.max, Math.max(s.min, Math.round(v)));

function load(): Partial<Record<'leftW' | 'rightW' | 'leftOpen' | 'rightOpen', number | boolean>> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {}; // storage can be blocked; the defaults are fine
  }
}

/** Sidebar widths and open/closed state, remembered in this browser. */
@Injectable({ providedIn: 'root' })
export class LayoutStore {
  private readonly saved = load();
  readonly leftW = signal(clamp(Number(this.saved.leftW ?? LEFT.def), LEFT));
  readonly rightW = signal(clamp(Number(this.saved.rightW ?? RIGHT.def), RIGHT));
  readonly leftOpen = signal(this.saved.leftOpen !== false);
  // Closed by default on narrow screens, where it opens as a sheet over the chat.
  readonly rightOpen = signal(
    typeof this.saved.rightOpen === 'boolean' ? this.saved.rightOpen : innerWidth > 1100,
  );

  // Phones: the sidebar is a drawer over the chat. Not remembered; it starts closed.
  readonly menuOpen = signal(false);

  constructor() {
    effect(() => {
      const state = {
        leftW: this.leftW(),
        rightW: this.rightW(),
        leftOpen: this.leftOpen(),
        rightOpen: this.rightOpen(),
      };
      try {
        localStorage.setItem(KEY, JSON.stringify(state));
      } catch {
        // not saved; the layout still works for this visit
      }
    });
  }

  setLeft(w: number) {
    this.leftW.set(clamp(w, LEFT));
  }

  setRight(w: number) {
    this.rightW.set(clamp(w, RIGHT));
  }
}
