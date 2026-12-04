import React from 'react';
import type { GamePhase, RunStats } from '../game/types';

interface GameModalsProps {
  phase: GamePhase;
  cash: number;
  missionsCompleted: number;
  runStats: RunStats | null;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const GameModals: React.FC<GameModalsProps> = ({
  phase,
  cash,
  missionsCompleted,
  runStats,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  if (phase !== 'paused' && phase !== 'gameover') return null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#0c0914]/75 p-6"
      role="dialog"
      aria-modal="true"
      aria-label={phase === 'paused' ? 'Game paused' : 'Run summary'}
    >
      {phase === 'paused' ? (
        <div className="w-full max-w-sm bg-[#161322] border border-white/20 p-7">
          <div className="text-xs uppercase tracking-widest text-[#2ec4b6] font-semibold mb-1">
            Solara Vice
          </div>
          <h2 className="font-display text-4xl font-extrabold tracking-wide text-[#fff8f0] uppercase mb-5">
            Paused
          </h2>

          <div className="grid grid-cols-2 gap-3 mb-6 py-3 border-y border-white/10">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#f3d9c6]/60">Cash</div>
              <div className="font-mono-hud text-xl font-bold text-[#4ade80]">
                ${cash.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#f3d9c6]/60">Contracts</div>
              <div className="font-mono-hud text-xl font-bold text-[#fff8f0]">
                {missionsCompleted}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 bg-[#ff5a6e] hover:bg-[#ff4058] text-[#fff8f0] font-display text-xl font-bold uppercase tracking-wider cursor-pointer"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 bg-[#221d33] hover:bg-[#2d2742] text-[#fff8f0] text-sm font-semibold border border-white/15 cursor-pointer"
            >
              Restart
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="w-full py-2.5 bg-transparent hover:bg-white/5 text-[#f3d9c6]/85 text-sm font-semibold border border-white/10 cursor-pointer"
            >
              Return to Title
            </button>
          </div>
        </div>
      ) : (
        <div className="w-full max-w-md bg-[#161322] border border-[#ff5a6e]/50 p-7">
          <div className="text-xs uppercase tracking-widest text-[#ff5a6e] font-semibold mb-1">
            Run Ended
          </div>
          <h2 className="font-display text-5xl font-extrabold tracking-wider text-[#fff8f0] uppercase mb-2">
            {runStats?.reason === 'busted' ? 'Busted' : 'Wasted'}
          </h2>
          <p className="text-sm text-[#f3d9c6]/80 mb-5">
            {runStats?.reason === 'busted'
              ? 'Vice PD boxed you in on the streets of Solara.'
              : 'Your vehicle took too much punishment. Hit Pay & Spray to repair mid-chase.'}
          </p>

          <div className="grid grid-cols-3 gap-3 mb-6 py-4 border-y border-white/10">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#f3d9c6]/60">Cash</div>
              <div className="font-mono-hud text-xl font-bold text-[#4ade80]">
                ${(runStats?.cash ?? cash).toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#f3d9c6]/60">Best</div>
              <div className="font-mono-hud text-xl font-bold text-[#ffbe0b]">
                ${(runStats?.bestCash ?? cash).toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#f3d9c6]/60">Peak Heat</div>
              <div className="font-mono-hud text-xl font-bold text-[#ff5a6e]">
                {runStats?.peakStars ?? 0}★
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="flex-1 py-3 bg-[#ff5a6e] hover:bg-[#ff4058] text-[#fff8f0] font-display text-xl font-bold uppercase tracking-wider cursor-pointer"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="px-5 py-3 bg-[#221d33] hover:bg-[#2d2742] text-[#fff8f0] text-sm font-semibold border border-white/15 cursor-pointer"
            >
              Title
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
