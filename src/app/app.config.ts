import { provideHttpClient, withFetch } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { ConceptApi, HttpConceptApi } from './research/concept-api';
import { MockConceptApi } from './research/mock-concept-api';
import { ResearchStore } from './research/research.store';
import { openReplay } from './research/run-replay';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withFetch()),
    { provide: ConceptApi, useClass: environment.useMock ? MockConceptApi : HttpConceptApi },
    // dev/market-run-viewer only: list the recorded market run in the sidebar. With a live
    // backend the app opens on a new research; with mock data it opens the recording.
    provideAppInitializer(() => {
      const store = inject(ResearchStore);
      void openReplay(
        (c) => (environment.useMock ? store.addChat(c) : store.listChat(c)),
        (e) => store.error.set(e),
      );
    }),
  ],
};
