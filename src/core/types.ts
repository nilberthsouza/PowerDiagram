import type { Scene, Box } from './scene.ts';
import type { Theme } from './theme.ts';

export type Severity = 'ERROR' | 'WARNING' | 'INFO';

export interface Diagnostic {
  severity: Severity;
  code: string;
  message: string;
  ref?: string;
}

export const err = (code: string, message: string, ref?: string): Diagnostic => ({ severity: 'ERROR', code, message, ref });
export const warn = (code: string, message: string, ref?: string): Diagnostic => ({ severity: 'WARNING', code, message, ref });
export const info = (code: string, message: string, ref?: string): Diagnostic => ({ severity: 'INFO', code, message, ref });
export const hasErrors = (d: Diagnostic[]) => d.some((x) => x.severity === 'ERROR');

export type FigureKind = 'schematic' | 'functional' | 'chart' | 'illustration';

export interface Placement {
  x?: number;
  y?: number;
  rotate?: number;
  scale?: number;
}

/** Manual adjustments, kept apart from the technical representation. */
export interface LayoutState {
  positions?: Record<string, Placement>;
  groups?: string[][];
  hiddenLayers?: string[];
}

/** An element the editor can select. */
export interface Item {
  id: string;
  layer: string;
  label: string;
  box: Box;
  x: number;
  y: number;
  rotate: number;
  movable: boolean;
  terminals?: { ref: string; x: number; y: number }[];
}

export interface RenderResult {
  scene: Scene;
  items: Item[];
  diagnostics: Diagnostic[];
}

export interface RenderContext {
  theme: Theme;
  layout: LayoutState;
}

export interface Engine<IR = any> {
  kind: FigureKind;
  validate(ir: IR): Diagnostic[];
  render(ir: IR, ctx: RenderContext): RenderResult;
}
