import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
} from '@angular/core';
import { AvatarController, createAvatar } from '@bible-strong/avatar-web';

/** States from the avatar catalogue that the research uses. */
export type AvatarState = 'idle' | 'searching' | 'working' | 'listening' | 'finished' | 'failed';

let character: Promise<unknown> | undefined;
const loadCharacter = () =>
  (character ??= fetch('avatar/concept.avatar.json')
    .then((r) => r.json())
    .catch(() => null)); // no avatar is better than a broken page

/** The assistant's face (bible-strong avatar, MIT runtime). Its expression shows the system state. */
@Component({
  selector: 'app-avatar',
  template: '',
  styles: ':host { display: inline-block; flex: none; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'img',
    '[attr.aria-label]': 'label()',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
  },
})
export class Avatar {
  readonly state = input<AvatarState>('idle');
  readonly size = input(48);
  readonly label = input('Concept assistant');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private controller?: AvatarController;

  constructor() {
    afterNextRender(async () => {
      const char = await loadCharacter();
      if (!char) return;
      this.controller = createAvatar(this.host.nativeElement, {
        character: char,
        state: this.state(),
        size: this.size(),
        // Small avatars hold still after a moment, like icons.
        settleAfterMs: this.size() < 48 ? 1500 : 0,
      });
    });
    effect(() => {
      const state = this.state(); // read first, so the effect tracks it before the avatar exists
      this.controller?.setState(state);
    });
    inject(DestroyRef).onDestroy(() => this.controller?.destroy());
  }
}
