import React from 'react';
import type { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  radarCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
}

const StarIcon: React.FC<{ active: boolean; evading: boolean }> = ({ active, evading }) => (
  <svg
    viewBox="0 0 24 24"
    className={`w-6 h-6 transition-transform duration-150 ${active ? 'scale-105' : 'scale-95'}`}
    aria-hidden="true"
  >
    <path
      d="M12 2.4l2.9 5.88 6.49.94-4.7 4.58 1.11 6.46L12 17.2l-5.8 3.06 1.11-6.46-4.7-4.58 6.49-.94L12 2.4z"
      fill={active ? (evading ? '#38bdf8' : '#ffbe0b') : 'rgba(18, 16, 26, 0.65)'}
      stroke="#0c0a14"
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
  </svg>
);

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  radarCanvasRef,
  onToggleMute,
  onToggleCamera,
  onTogglePause,
  onRestart,
}) => {
  const healthPct = Math.max(0, Math.min(100, (hud.health / Math.max(1, hud.maxHealth)) * 100));
  const secondaryPct = hud.inVehicle
    ? Math.max(0, Math.min(100, (hud.vehicleHealth / Math.max(1, hud.vehicleMaxHealth)) * 100))
    : Math.max(0, Math.min(100, hud.stamina));
  const nitroPct = Math.max(0, Math.min(100, hud.nitro));

  const blurClick = (fn: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    fn();
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Top-Center: Active Contract Objective + Transient Event Callout */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 max-w-md w-[90vw]">
        {hud.mission?.active && (
          <div
            data-testid="mission-hud"
            className="w-full px-4 py-2 bg-[#12101a]/88 border border-[#ffbe0b]/55 flex items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <div className="font-display text-lg font-bold tracking-wide text-[#ffbe0b] leading-tight truncate">
                {hud.mission.title}
              </div>
              <div className="text-xs text-[#fff8f0]/85 truncate">
                {hud.mission.type === 'stunt_run'
                  ? 'Launch off any amber coastal stunt ramp'
                  : `Checkpoints ${hud.mission.currentIndex}/${hud.mission.checkpoints.length}`}
              </div>
            </div>
            <div className="font-mono-hud text-xl font-bold text-[#fff8f0] shrink-0">
              {Math.ceil(hud.mission.timeRemaining)}s
            </div>
          </div>
        )}

        {hud.bannerText && (
          <div className="px-5 py-2 bg-[#12101a]/88 border-t-2 border-[#ff5a6e] text-center">
            <div className="font-display text-2xl font-extrabold tracking-wider text-[#fff8f0] uppercase leading-none">
              {hud.bannerText}
            </div>
            {hud.bannerSubtext && (
              <div className="text-xs text-[#f3d9c6]/90 mt-1">{hud.bannerSubtext}</div>
            )}
          </div>
        )}
      </div>

      {/* Top-Right: Vice Cash, Wanted Stars & Compact Utility Icon Controls */}
      <div className="absolute top-4 right-5 flex flex-col items-end gap-2">
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={blurClick(onToggleMute)}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            title="Mute [M]"
            className="w-9 h-9 bg-[#12101a]/85 hover:bg-[#231f33] border border-white/20 flex items-center justify-center text-[#fff8f0] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              {hud.muted ? (
                <>
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M22 9l-6 6M16 9l6 6" />
                </>
              ) : (
                <>
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14" />
                </>
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurClick(onToggleCamera)}
            aria-label="Toggle camera angle"
            title="Camera [C]"
            className="w-9 h-9 bg-[#12101a]/85 hover:bg-[#231f33] border border-white/20 flex items-center justify-center text-[#fff8f0] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M23 7l-7 5 7 5V7z" />
              <rect x="1" y="5" width="15" height="14" rx="2" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurClick(onRestart)}
            aria-label="Restart run"
            title="Restart [R]"
            className="w-9 h-9 bg-[#12101a]/85 hover:bg-[#231f33] border border-white/20 flex items-center justify-center text-[#fff8f0] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 12a9 9 0 103-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurClick(onTogglePause)}
            aria-label="Pause game"
            title="Pause [Esc]"
            className="w-9 h-9 bg-[#12101a]/85 hover:bg-[#231f33] border border-white/20 flex items-center justify-center text-[#fff8f0] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" />
              <rect x="14" y="4" width="4" height="16" />
            </svg>
          </button>
        </div>

        {/* Cash Readout */}
        <div
          data-testid="hud-cash"
          className="font-mono-hud text-3xl font-bold tracking-tight text-[#4ade80] hud-text-stroke leading-none"
        >
          ${hud.cash.toLocaleString()}
        </div>

        {/* 5 Wanted Stars */}
        <div
          data-testid="hud-wanted"
          aria-label={`Wanted level ${hud.wantedStars} of 5`}
          className="flex items-center gap-0.5"
        >
          {[1, 2, 3, 4, 5].map((star) => (
            <StarIcon
              key={star}
              active={star <= hud.wantedStars}
              evading={hud.wantedEvading}
            />
          ))}
        </div>

        {hud.wantedStars > 0 && (
          <div className="text-[11px] font-semibold tracking-wider uppercase text-[#ffbe0b] hud-text-stroke">
            {hud.wantedEvading ? 'Evading Vice PD' : 'Vice PD Pursuit'}
          </div>
        )}
      </div>

      {/* Bottom-Left: Live 2D Radar Minimap + Classic Health / Armor / Nitro Bars */}
      <div className="absolute bottom-5 left-5 flex flex-col gap-1.5">
        <div className="w-[164px] h-[164px] bg-[#0d2638] border-2 border-[#fff8f0]/30 shadow-lg relative overflow-hidden">
          <canvas
            ref={radarCanvasRef}
            width={164}
            height={164}
            data-testid="radar-canvas"
            className="block w-full h-full"
          />
          <div className="absolute top-1 left-1.5 text-[10px] font-mono-hud font-bold text-[#fff8f0]/75 hud-text-stroke">
            N
          </div>
        </div>

        {/* Bars directly beneath radar */}
        <div className="w-[164px] grid grid-cols-2 gap-1.5">
          {/* Health Bar */}
          <div className="h-2.5 bg-[#12101a]/90 border border-white/20 overflow-hidden">
            <div
              className="h-full bg-[#2ec4b6] transition-transform duration-100 origin-left"
              style={{ transform: `scaleX(${healthPct / 100})` }}
            />
          </div>
          {/* Vehicle Armor or Foot Stamina */}
          <div className="h-2.5 bg-[#12101a]/90 border border-white/20 overflow-hidden">
            <div
              className={`h-full transition-transform duration-100 origin-left ${
                hud.inVehicle ? 'bg-[#ff5a6e]' : 'bg-[#38bdf8]'
              }`}
              style={{ transform: `scaleX(${secondaryPct / 100})` }}
            />
          </div>
        </div>

        {/* Nitro Bar (when driving) */}
        {hud.inVehicle && (
          <div className="w-[164px] h-2 bg-[#12101a]/90 border border-white/20 overflow-hidden">
            <div
              className="h-full bg-[#ffbe0b] transition-transform duration-100 origin-left"
              style={{ transform: `scaleX(${nitroPct / 100})` }}
            />
          </div>
        )}
      </div>

      {/* Bottom-Right: Speedometer / District / Contextual Action Prompt */}
      <div className="absolute bottom-5 right-5 flex flex-col items-end gap-2">
        {hud.interactPrompt && (
          <div
            data-testid="interact-prompt"
            className="px-3.5 py-1.5 bg-[#12101a]/90 border border-[#ffbe0b]/60 text-xs font-semibold text-[#fff8f0]"
          >
            {hud.interactPrompt}
          </div>
        )}

        <div className="px-4 py-2.5 bg-[#12101a]/86 border border-white/15 flex items-end gap-4">
          <div className="text-right">
            <div className="font-display text-lg font-bold tracking-wide text-[#ffbe0b] leading-none">
              {hud.district}
            </div>
            <div className="text-xs text-[#f3d9c6]/80 mt-0.5 whitespace-nowrap">
              {hud.vehicleName}
              {hud.drifting ? ' · Drift' : ''}
            </div>
          </div>

          {hud.inVehicle && (
            <div className="flex items-baseline gap-1.5 border-l border-white/15 pl-4">
              <span
                data-testid="hud-speed"
                className="font-mono-hud text-3xl font-bold text-[#fff8f0] leading-none"
              >
                {hud.speedMph}
              </span>
              <div className="flex flex-col leading-none">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#f3d9c6]/65">
                  MPH
                </span>
                <span className="font-mono-hud text-xs font-bold text-[#2ec4b6] mt-0.5">
                  G{hud.gear}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
