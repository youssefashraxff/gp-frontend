// Committed defaults. For your own Maps key, copy this file to environment.local.ts
// (git-ignored) and run `npm start -- -c local`.
export const environment = {
  apiUrl: 'http://localhost:8000',
  wsUrl: 'ws://localhost:8000',
  // true: the app runs on built-in demo data, no backend needed. false: a new chat starts a
  // real run on gp-backend (apiUrl) and follows it over the WebSocket.
  useMock: false,
  // Restricted key, never committed. Empty: the map is hidden and coordinates are typed in.
  googleMapsApiKey: '',
  // shortcut: shown in the sidebar until sign-in exists.
  user: { name: 'Ali Ashraf', role: 'Concept expert' },
};
