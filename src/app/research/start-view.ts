import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { Avatar } from '../ui/avatar';
import { ResearchStore } from './research.store';
import { SiteMap } from './site-map';

/** E3: the start screen. Drop a pin (or type coordinates), add optional business types, start. */
@Component({
  selector: 'app-start-view',
  imports: [Avatar, SiteMap],
  templateUrl: './start-view.html',
  styleUrl: './start-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StartView {
  protected readonly store = inject(ResearchStore);
  protected readonly hasMap = !!environment.googleMapsApiKey;

  protected readonly name = signal('');
  protected readonly lat = signal('');
  protected readonly lng = signal('');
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

  protected submit(e: Event) {
    e.preventDefault();
    this.tried.set(true);
    const pin = this.pin();
    if (!pin) return;
    this.store.start({
      site: { ...pin, ...(this.name().trim() ? { name: this.name().trim() } : {}) },
      business_types: this.types(),
    });
  }

  protected value = (e: Event) => (e.target as HTMLInputElement).value;
}
