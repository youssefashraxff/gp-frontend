import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * A drag handle on a panel edge. Tracks the pointer 1:1 (pointer capture, grab offset kept) and
 * also works from the keyboard: arrows move 16px, Home/End jump to the limits.
 */
@Component({
  selector: 'app-resizer',
  template: '<span class="grip" aria-hidden="true"></span>',
  styleUrl: './resizer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'separator',
    tabindex: '0',
    'aria-orientation': 'vertical',
    '[attr.aria-label]': 'label()',
    '[attr.aria-valuenow]': 'value()',
    '[attr.aria-valuemin]': 'min()',
    '[attr.aria-valuemax]': 'max()',
    '[attr.data-edge]': 'edge()',
    '(pointerdown)': 'down($event)',
    '(keydown)': 'key($event)',
    '(dblclick)': 'restore.emit()',
  },
})
export class Resizer {
  readonly value = input.required<number>();
  readonly min = input.required<number>();
  readonly max = input.required<number>();
  readonly label = input('Resize panel');
  /** Which edge of its panel the handle sits on: dragging toward the panel shrinks it. */
  readonly edge = input<'right' | 'left'>('right');
  readonly resized = output<number>();
  readonly restore = output<void>();

  protected down(e: PointerEvent) {
    if (e.button !== 0) return;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startW = this.value();
    const dir = this.edge() === 'right' ? 1 : -1;
    el.dataset['dragging'] = '';
    const move = (m: PointerEvent) => this.resized.emit(startW + dir * (m.clientX - startX));
    const up = () => {
      delete el.dataset['dragging'];
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  protected key(e: KeyboardEvent) {
    const step = this.edge() === 'right' ? 16 : -16;
    const map: Record<string, number> = {
      ArrowRight: this.value() + step,
      ArrowLeft: this.value() - step,
      Home: this.min(),
      End: this.max(),
    };
    if (!(e.key in map)) return;
    e.preventDefault();
    this.resized.emit(map[e.key]);
  }
}
