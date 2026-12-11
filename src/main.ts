import { provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';

// /run and /run/<id> open the run dashboard, a standalone page with no router or store.
// Everything else is the research app.
const start = location.pathname.startsWith('/run')
  ? import('./app/run/run-dashboard').then((m) =>
      bootstrapApplication(m.RunDashboard, { providers: [provideBrowserGlobalErrorListeners()] }),
    )
  : Promise.all([import('./app/app'), import('./app/app.config')]).then(([a, c]) =>
      bootstrapApplication(a.App, c.appConfig),
    );

start.catch((err) => console.error(err));
