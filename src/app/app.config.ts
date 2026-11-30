import { provideHttpClient, withFetch } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { ConceptApi, HttpConceptApi } from './research/concept-api';
import { MockConceptApi } from './research/mock-concept-api';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withFetch()),
    { provide: ConceptApi, useClass: environment.useMock ? MockConceptApi : HttpConceptApi },
  ],
};
