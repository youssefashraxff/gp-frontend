import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { GoogleMap, MapMarker } from '@angular/google-maps';
import { environment } from '../../environments/environment';

let script: Promise<void> | undefined;
function loadMaps(key: string): Promise<void> {
  return (script ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly`;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('maps'));
    document.head.append(s);
  }));
}

/** Satellite map; a click drops the pin. Hidden when no Maps key is configured. */
@Component({
  selector: 'app-site-map',
  imports: [GoogleMap, MapMarker],
  template: `
    @switch (status()) {
      @case ('ready') {
        <google-map
          height="100%"
          width="100%"
          [center]="center"
          [zoom]="11"
          [options]="options"
          (mapClick)="drop($event)"
        >
          @if (pin(); as p) {
            <map-marker [position]="p" />
          }
        </google-map>
      }
      @case ('loading') {
        <p class="note">Loading the map…</p>
      }
      @case ('failed') {
        <p class="note">The map didn’t load. Type the coordinates below instead.</p>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
      min-height: 280px;
      border-radius: var(--radius-md);
      overflow: hidden;
      background: var(--surface-2);
    }
    .note {
      margin: 0;
      padding: var(--space-6);
      color: var(--text-muted);
      font-size: var(--text-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SiteMap {
  readonly pin = input<google.maps.LatLngLiteral | null>(null);
  readonly picked = output<google.maps.LatLngLiteral>();

  protected readonly status = signal<'loading' | 'ready' | 'failed'>('loading');
  protected readonly center = { lat: 30.0444, lng: 31.2357 }; // Cairo
  protected readonly options: google.maps.MapOptions = {
    mapTypeId: 'hybrid',
    streetViewControl: false,
    fullscreenControl: false,
    clickableIcons: false,
  };

  constructor() {
    loadMaps(environment.googleMapsApiKey).then(
      () => this.status.set('ready'),
      () => this.status.set('failed'),
    );
  }

  protected drop(e: google.maps.MapMouseEvent) {
    if (e.latLng) this.picked.emit({ lat: e.latLng.lat(), lng: e.latLng.lng() });
  }
}
