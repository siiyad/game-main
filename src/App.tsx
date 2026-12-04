import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameModals } from './components/GameModals';
import { TitleScreen } from './components/TitleScreen';
import { SolaraViceEngine } from './game/engine';
import type { DistrictId, HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  cash: 1250,
  bestCash: 1250,
  health: 100,
  maxHealth: 100,
  vehicleHealth: 100,
  vehicleMaxHealth: 100,
  nitro: 100,
  stamina: 100,
  inVehicle: false,
  vehicleName: 'On Foot',
  speedMph: 0,
  gear: 'FOOT',
  drifting: false,
  district: 'Ocean Drive',
  wantedStars: 0,
  wantedEvading: false,
  mission: null,
  missionsCompleted: 0,
  interactPrompt: null,
  bannerText: null,
  bannerSubtext: null,
  muted: false,
  cameraMode: 'chase',
  runStats: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SolaraViceEngine | null>(null);

  const [selectedDistrict, setSelectedDistrict] = useState<DistrictId>('ocean_drive');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  // Mount Three.js engine once inside an isolated sibling container so HUD updates never recreate WebGL
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new SolaraViceEngine(mount, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame('ocean_drive');
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Wire radar canvas whenever playing HUD mounts/unmounts
  useEffect(() => {
    if (hud.phase === 'playing' || hud.phase === 'paused') {
      engineRef.current?.setRadarCanvas(radarCanvasRef.current);
    } else {
      engineRef.current?.setRadarCanvas(null);
    }
  }, [hud.phase]);

  const handleSelectDistrict = useCallback((district: DistrictId) => {
    setSelectedDistrict(district);
    engineRef.current?.selectDistrict(district);
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startGame(selectedDistrict);
  }, [selectedDistrict]);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restartGame();
  }, []);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleToggleCamera = useCallback(() => {
    engineRef.current?.toggleCameraMode();
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#12101a]">
      {/* Isolated WebGL canvas mount — sibling to all React UI overlays */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {hud.phase === 'title' && (
        <TitleScreen
          selectedDistrict={selectedDistrict}
          bestCash={hud.bestCash}
          onSelectDistrict={handleSelectDistrict}
          onStart={handleStart}
        />
      )}

      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <GameHud
          hud={hud}
          radarCanvasRef={radarCanvasRef}
          onToggleMute={handleToggleMute}
          onToggleCamera={handleToggleCamera}
          onTogglePause={handleTogglePause}
          onRestart={handleRestart}
        />
      )}

      <GameModals
        phase={hud.phase}
        cash={hud.cash}
        missionsCompleted={hud.missionsCompleted}
        runStats={hud.runStats}
        onResume={handleTogglePause}
        onRestart={handleRestart}
        onReturnTitle={handleReturnTitle}
      />
    </main>
  );
}
