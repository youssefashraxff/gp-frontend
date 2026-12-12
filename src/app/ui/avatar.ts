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

/** Catalogue states that keep the sphere's shape (no radar/dots morphs, so the 3D light fits). */
export type AvatarState = 'idle' | 'working' | 'listening' | 'finished' | 'failed';

let character: Promise<unknown> | undefined;
const loadCharacter = () =>
  (character ??= fetch('avatar/concept.avatar.json')
    .then((r) => r.json())
    .catch(() => null)); // no avatar is better than a broken page

const SVG = 'http://www.w3.org/2000/svg';
let ids = 0;

/**
 * The 3D assistant. The avatar-lab engine (MIT runtime) draws the face and moves the head; we
 * light it as a glossy sphere: a fixed light (top left), a specular highlight, a rim, an orange
 * bounce light, and a contact shadow. The light is fixed in space, so the head turns under it.
 */
@Component({
  selector: 'app-avatar',
  template: '<div class="face"></div>',
  styleUrl: './avatar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'img',
    '[attr.aria-label]': 'label() || null',
    '[attr.aria-hidden]': 'label() ? null : true',
    '[attr.data-state]': 'state()',
    '[style.--size.px]': 'size()',
  },
})
export class Avatar {
  readonly state = input<AvatarState>('idle');
  readonly size = input(48);
  readonly label = input('');
  /** The head follows the pointer (hero avatar only). */
  readonly follow = input(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private controller?: AvatarController;

  constructor() {
    afterNextRender(async () => {
      const char = await loadCharacter();
      const face = this.host.nativeElement.querySelector<HTMLElement>('.face');
      if (!char || !face) return;
      this.controller = createAvatar(face, {
        character: char,
        state: this.state(),
        size: '100%',
        followPointer: this.follow(),
        // Small avatars hold still after a moment, like icons.
        settleAfterMs: this.size() < 48 ? 1500 : 0,
      });
      light(face.querySelector('svg'));
    });
    effect(() => {
      const state = this.state(); // read first, so the effect tracks it before the avatar exists
      this.controller?.setState(state);
    });
    inject(DestroyRef).onDestroy(() => this.controller?.destroy());
  }
}

/** Adds the sphere lighting inside the engine's SVG, clipped to the head silhouette. */
function light(svg: SVGSVGElement | null) {
  const head = svg?.querySelector('clipPath[id$="-head"]');
  const group = svg?.querySelector(':scope > g');
  if (!svg || !head || !group) return;
  const id = `av-light-${++ids}`;
  const el = (name: string, attrs: Record<string, string>, parent: Element) => {
    const n = document.createElementNS(SVG, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    parent.append(n);
    return n;
  };
  const grad = (gid: string, attrs: Record<string, string>, stops: [string, string][]) => {
    const g = el(
      'radialGradient',
      { id: gid, gradientUnits: 'userSpaceOnUse', ...attrs },
      svg.querySelector('defs')!,
    );
    // style (not the attribute) so a stop can use a CSS token, e.g. var(--accent)
    for (const [offset, color] of stops) el('stop', { offset, style: `stop-color: ${color}` }, g);
  };
  // Volume: lit top-left, falling into shadow bottom-right.
  grad(`${id}-vol`, { cx: '-45', cy: '-55', r: '200' }, [
    ['0', 'rgb(255 255 255 / 0.20)'],
    ['0.38', 'rgb(255 255 255 / 0)'],
    ['0.78', 'rgb(0 0 0 / 0.28)'],
    ['1', 'rgb(0 0 0 / 0.5)'],
  ]);
  // Orange bounce light from below (the accent, as a small detail).
  grad(`${id}-bounce`, { cx: '70', cy: '140', r: '90' }, [
    ['0', 'rgb(var(--accent-rgb) / 0.3)'],
    ['1', 'rgb(var(--accent-rgb) / 0)'],
  ]);
  // Rim: a thin bright edge, like light wrapping round glass.
  grad(`${id}-rim`, { cx: '0', cy: '0', r: '132' }, [
    ['0.84', 'rgb(255 255 255 / 0)'],
    ['0.97', 'rgb(255 255 255 / 0.16)'],
    ['1', 'rgb(255 255 255 / 0)'],
  ]);
  // Softbox: a wide, soft reflection across the top, like a studio light on gloss.
  grad(
    `${id}-box`,
    { cx: '0', cy: '0', r: '1', gradientTransform: 'translate(-10 -98) scale(92 34)' },
    [
      ['0', 'rgb(255 255 255 / 0.34)'],
      ['1', 'rgb(255 255 255 / 0)'],
    ],
  );
  // Specular highlight.
  grad(`${id}-spec`, { cx: '-58', cy: '-78', r: '46' }, [
    ['0', 'rgb(255 255 255 / 0.85)'],
    ['0.35', 'rgb(255 255 255 / 0.35)'],
    ['1', 'rgb(255 255 255 / 0)'],
  ]);
  const clip = `url(#${head.id})`;
  const layer = el('g', { 'clip-path': clip, 'pointer-events': 'none' }, group);
  for (const g of ['vol', 'bounce', 'rim', 'box', 'spec'])
    el(
      'rect',
      { x: '-160', y: '-160', width: '320', height: '320', fill: `url(#${id}-${g})` },
      layer,
    );
}
