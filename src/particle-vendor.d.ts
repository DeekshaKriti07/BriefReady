/** Vite query boundary keeps the supplied engine source unmodified. Its own tsconfig checks it. */
declare module '*particle-type-engine?galaxy' {
  export const createParticleType: typeof import('./components/particle-type-api').createParticleType;
}
