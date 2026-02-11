import type { HighlightColor } from '../../utils/db';

export type PanelTab = 'vocab' | 'sentences' | 'settings';

export interface PopoverPosition {
  x: number;
  y: number;
}

export interface HighlightDraft {
  color: HighlightColor;
  note: string;
}
