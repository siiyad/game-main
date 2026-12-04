import React from 'react';
import type { DistrictId } from '../game/types';
import { DISTRICT_SPAWNS } from '../game/worldData';

interface TitleScreenProps {
  selectedDistrict: DistrictId;
  bestCash: number;
  onSelectDistrict: (district: DistrictId) => void;
  onStart: () => void;
}

const DISTRICTS: DistrictId[] = ['ocean_drive', 'downtown', 'marina'];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedDistrict,
  bestCash,
  onSelectDistrict,
  onStart,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Measured left-to-right scrim keeping the right 60% coastal city vista crisp */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(14, 11, 24, 0.86) 0%, rgba(14, 11, 24, 0.56) 36%, rgba(14, 11, 24, 0.08) 68%, rgba(14, 11, 24, 0.18) 100%)',
        }}
      />

      {/* Main Left-Third Emblem & Action Column */}
      <div className="relative z-10 flex-1 flex items-center px-8 sm:px-14 lg:px-20">
        <div className="w-full max-w-md pointer-events-auto">
          {/* Bespoke Inline SVG Art Deco Coastal Emblem */}
          <svg
            viewBox="0 0 420 156"
            className="w-full max-w-[390px] h-auto mb-5"
            role="img"
            aria-label="Solara Vice"
          >
            {/* Horizon Sun & Palm Silhouettes */}
            <circle cx="348" cy="64" r="40" fill="#ff9f5a" opacity="0.92" />
            <rect x="304" y="66" width="88" height="4" fill="#12101a" />
            <rect x="304" y="76" width="88" height="5" fill="#12101a" />
            <rect x="304" y="88" width="88" height="6" fill="#12101a" />
            {/* Stylized Palm Fronds */}
            <path
              d="M360 104 Q355 72 346 52 M346 52 Q328 48 318 60 M346 52 Q335 34 322 36 M346 52 Q364 34 378 44 M346 52 Q366 52 376 66"
              stroke="#12101a"
              strokeWidth="4.2"
              strokeLinecap="round"
              fill="none"
            />
            {/* Top Geometric Accent Rule */}
            <rect x="4" y="12" width="64" height="4" fill="#2ec4b6" />
            <rect x="74" y="12" width="18" height="4" fill="#ff5a6e" />
            {/* SOLARA Wordmark */}
            <text
              x="2"
              y="74"
              fill="#fff8f0"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontSize="68"
              letterSpacing="4"
            >
              SOLARA
            </text>
            {/* VICE Wordmark */}
            <text
              x="4"
              y="134"
              fill="#ff5a6e"
              stroke="#12101a"
              strokeWidth="5"
              paintOrder="stroke fill"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontStyle="italic"
              fontSize="74"
              letterSpacing="7"
            >
              VICE
            </text>
            {/* Bottom Art Deco Underline */}
            <rect x="4" y="146" width="212" height="4" fill="#ffbe0b" />
          </svg>

          {/* Drop-In District Selector */}
          <div className="mb-6">
            <div className="text-xs font-semibold tracking-wider text-[#f3d9c6]/80 mb-2">
              Drop-In District
            </div>
            <div className="grid grid-cols-3 gap-2">
              {DISTRICTS.map((id) => {
                const spawn = DISTRICT_SPAWNS[id];
                const active = selectedDistrict === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectDistrict(id)}
                    className={`px-3 py-2.5 text-left border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#fff8f0] text-[#12101a] border-[#fff8f0] font-bold'
                        : 'bg-[#12101a]/80 text-[#fff8f0]/90 border-white/20 hover:border-[#ffbe0b]/70 hover:text-white font-medium'
                    }`}
                  >
                    <div className="text-sm font-display tracking-wide leading-tight truncate">
                      {spawn.label}
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[#f3d9c6]/80">
              {DISTRICT_SPAWNS[selectedDistrict].tagline}
            </p>
          </div>

          {/* Primary Start CTA + Record Cash */}
          <div className="flex items-center gap-5">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="px-9 py-3.5 bg-[#ff5a6e] hover:bg-[#ff4058] active:scale-[0.99] text-[#fff8f0] font-display text-2xl font-bold tracking-wider uppercase border-2 border-[#fff8f0]/20 transition-transform cursor-pointer whitespace-nowrap shrink-0"
            >
              Play
            </button>
            <div className="text-sm text-[#f3d9c6]/90">
              <div className="text-[11px] uppercase tracking-widest text-[#f3d9c6]/60">
                Best Bank
              </div>
              <div className="font-mono-hud text-xl font-bold text-[#ffbe0b]">
                ${bestCash.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Single Flat Borderless Control-Hint Line in Bottom Safe Margin */}
      <div className="relative z-10 px-8 sm:px-14 lg:px-20 pb-6 flex items-center justify-between text-xs text-[#fff8f0]/80 hud-text-stroke">
        <div className="truncate">
          WASD Move · F Enter / Exit Car · Shift Nitro / Sprint · Space Drift / Jump · E Start Contract · Esc Pause
        </div>
      </div>
    </div>
  );
};
