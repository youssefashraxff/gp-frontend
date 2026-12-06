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
    // dev/market-run-viewer only: open the recorded market run as a chat on start.
    provideAppInitializer(() => {
      const store = inject(ResearchStore);
      void openReplay(
        (c) => store.addChat(c),
        (e) => store.error.set(e),
      );
    }),
  ],
};
