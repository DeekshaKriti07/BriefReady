export type ParticleIntro = "gather" | "rain" | "spiral" | "scan";
export type ParticleTrigger = "mount" | "hover" | "click";
export type ParticleShape = "circle" | "square" | "line";
export type ParticleHighlight = "motion" | "gradient";

export interface ParticleTypeOptions {
  /** The headline. One line. */
  text: string;
  /** Dot / square size (or line width), CSS px. */
  particleSize: number;
  /** Sampling step in px — lower is more (and smaller-spaced) particles. */
  density: number;
  /** Resting colour; "currentColor" / "inherit" read the container's colour. */
  color: string;
  /** The colour a particle heats towards as it moves (and the glow colour). */
  highlightColor: string;
  highlightMode: ParticleHighlight;
  shape: ParticleShape;
  intro: ParticleIntro;
  /** How far the gather intro throws particles out, px. */
  scatter: number;
  /** Intro length, ms. */
  gatherDuration: number;
  /** Spread of the per-particle start delays, ms. */
  stagger: number;
  clickBurst: boolean;
  burstStrength: number;
  /** How far the pointer pushes particles, px (0 = off). */
  pointerRepel: number;
  repelRadius: number;
  /** Idle wobble amplitude, px (0 = still). */
  idleDrift: number;
  /** When the intro plays: on mount, on every pointer enter, or on click. */
  trigger: ParticleTrigger;
  /** A number (px) or any CSS length — `clamp(…)`, `cqw`, `rem`… */
  fontSize: number | string;
  fontWeight: number;
  /** "inherit" uses the container's computed font-family. */
  fontFamily: string;
  glow: boolean;
}

export interface ParticleTypeHandle {
  /** Merge new options; wakes the loop (and re-samples when the layout changed). */
  update: (next: Partial<ParticleTypeOptions>) => void;
  /** Re-run the intro from scratch (re-samples, particles start from their intro positions). */
  replay: () => void;
  /** Tear down: listeners, observers, the loop. */
  destroy: () => void;
  /** For tests / QA: the particle count and whether an intro is running. */
  stats: () => { particles: number; gathering: boolean; awake: boolean };
}

export interface ParticleTypeExtras {
  /** No loop, no listeners, no observers: the caller drives `renderAt`. */
  still?: boolean;
  /** Called after every (re-)sample. */
  onSample?: () => void;
  /** Settle at once, no wobble or pointer push. Default: the visitor's
   *  `prefers-reduced-motion` (followed live). A host that ignores the OS
   *  setting passes its own flag. */
  reducedMotion?: boolean;
}

export interface StillParticleTypeHandle extends ParticleTypeHandle {
  /** Render the intro as it looks `ms` into it (simulated at 60 fps). */
  renderAt: (ms: number) => void;
}

export function createParticleType(container:HTMLElement,canvas:HTMLCanvasElement,initial:ParticleTypeOptions,extras:ParticleTypeExtras & {still:true}):StillParticleTypeHandle;
export function createParticleType(container:HTMLElement,canvas:HTMLCanvasElement,initial:ParticleTypeOptions,extras?:ParticleTypeExtras):ParticleTypeHandle;
