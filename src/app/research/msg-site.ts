import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { environment } from '../../environments/environment';
import { Message } from './research.model';
import { ResearchStore } from './research.store';
import { SiteMap } from './site-map';
import { parseCoords } from './places';

/** E3 as a chat message: the map, the pin, optional business types, and Start. */
@Component({
  selector: 'app-msg-site',
  imports: [SiteMap],
  templateUrl: './msg-site.html',
  styleUrl: './msg-site.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MsgSite implements OnInit {
  readonly message = input.required<Message>();
  protected readonly store = inject(ResearchStore);
  protected readonly hasMap = !!environment.googleMapsApiKey;

  protected readonly name = signal('');
  protected readonly lat = signal('');
  protected readonly lng = signal('');
  protected readonly goal = signal('');
  protected readonly types = signal<string[]>([]);
  protected readonly typeDraft = signal('');
  protected readonly tried = signal(false);

  protected readonly pin = computed(() => {
    const lat = Number(this.lat());
    const lng = Number(this.lng());
    const ok =
      this.lat().trim() !== '' &&
      this.lng().trim() !== '' &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180;
    return ok ? { lat, lng } : null;
  });

  ngOnInit() {
    const s = this.message().site;
    this.name.set(s?.name ?? '');
    this.lat.set(s?.lat?.toString() ?? '');
    this.lng.set(s?.lng?.toString() ?? '');
    this.goal.set(s?.goal ?? '');
  }

  /** A pasted Google Maps pin or link in either box fills both. */
  protected coords(e: Event, field: 'lat' | 'lng') {
    const text = this.value(e);
    const c = /[°@=!]|,/.test(text) ? parseCoords(text) : null;
    if (c) {
      this.lat.set(String(c.lat));
      this.lng.set(String(c.lng));
    } else this[field].set(text);
  }

  protected pick(p: google.maps.LatLngLiteral) {
    this.lat.set(p.lat.toFixed(5));
    this.lng.set(p.lng.toFixed(5));
  }

  protected addType(e: Event) {
    e.preventDefault();
    const t = this.typeDraft().trim();
    if (t && !this.types().includes(t)) this.types.update((ts) => [...ts, t]);
    this.typeDraft.set('');
    // The [value] binding may not see the typed text yet, so clear the box directly.
    (e.target as HTMLInputElement).value = '';
  }

  protected removeType(t: string) {
    this.types.update((ts) => ts.filter((x) => x !== t));
  }

  protected start(e: Event) {
    e.preventDefault();
    this.tried.set(true);
    const pin = this.pin();
    if (!pin) return;
    this.store.start(
      this.message().id,
      { name: this.name().trim(), ...pin, goal: this.goal().trim() },
      this.types(),
    );
  }

  protected value = (e: Event) => (e.target as HTMLInputElement).value;
}
