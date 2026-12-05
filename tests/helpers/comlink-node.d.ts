// Comlink ships this declaration beside node-adapter.mjs with a .d.ts basename
// that TS does not resolve for the explicit .mjs import. Describe the used surface.
declare module 'comlink/dist/esm/node-adapter.mjs' {
  export default function nodeEndpoint(worker:import('node:worker_threads').Worker):import('comlink').Endpoint;
}
