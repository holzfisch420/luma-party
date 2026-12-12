import { SuitIcon } from '../../tschau/components/JassCards';
import { isTrumpMode, type Mode } from '../core';

/** Symbol für die Spielart: Farbe, Obenabe (Pfeil hoch), Undenufe (Pfeil runter) */
export function ModeIcon({ mode, size }: { mode: Mode; size: string }) {
  if (isTrumpMode(mode)) return <SuitIcon suit={mode} size={size} />;
  const up = mode === 'obe';
  return (
    <svg viewBox="-12 -12 24 24" style={{ width: size, height: size }}>
      <circle r="11" fill={up ? '#3a86ff' : '#8338ec'} stroke="#fff" strokeWidth="1.4" />
      <path d={up ? 'M0 -7 L6 0 H2.4 V7 H-2.4 V0 H-6 Z' : 'M0 7 L6 0 H2.4 V-7 H-2.4 V0 H-6 Z'} fill="#fff" />
    </svg>
  );
}

export const TEAM_COLOR = ['#f2c230', '#ef476f'] as const;
export const TEAM_BG = 'radial-gradient(ellipse at 50% 45%, #1d6b4a 0%, #0f4a33 45%, #072a1d 100%)';
