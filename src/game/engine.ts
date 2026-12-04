import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ViceAudioEngine } from './audio';
import { buildSculptedCoastalCity, type BuiltCityRefs } from './cityBuilder';
import {
  buildCharacterRig,
  buildDynamicPropMesh,
  buildVehicleRig,
  type CharacterRig,
  type VehicleRig,
} from './meshes';
import {
  resolveVehiclePairCollision,
  stepDynamicProps,
  stepOnFootPhysics,
  stepVehiclePhysics,
} from './physics';
import {
  addWantedHeat,
  buildRunStats,
  clearHeatAtPaySpray,
  computePoliceDriveInput,
  createInitialWantedState,
  createMission,
  getDesiredPoliceComposition,
  MAX_CONCURRENT_POLICE_RAMMERS,
  stepMissionProgress,
  updateWantedHeat,
} from './rules';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import type {
  DistrictId,
  DynamicPropState,
  GamePhase,
  HudSnapshot,
  MissionState,
  MissionType,
  PlayerState,
  PoliceArchetype,
  RadarEntity,
  RunStats,
  VehicleKind,
  VehicleState,
  WantedState,
} from './types';
import {
  CITY_BUILDINGS,
  createInitialDynamicProps,
  DISTRICT_SPAWNS,
  getDistrictAt,
  ISLAND_MAX_X,
  ISLAND_MAX_Z,
  ISLAND_MIN_X,
  ISLAND_MIN_Z,
  MISSION_STARTERS,
  PAY_SPRAY_ZONE,
  ROAD_WIDTH,
  ROAD_X_CENTERS,
  ROAD_Z_CENTERS,
  STUNT_RAMPS,
  VEHICLE_SPECS,
} from './worldData';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

const MAX_PARTICLES = 180;
const BEST_CASH_KEY = 'solara_vice_best_cash_v1';
const RESPRAY_COLORS = [0xff5a6e, 0x2ec4b6, 0xffbe0b, 0x3a86ff, 0xfb5607, 0xf8f9fa];

// Reusable scratch math objects (zero per-frame GC allocation)
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SolaraViceEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private radarCanvas: HTMLCanvasElement | null = null;
  private radarCtx: CanvasRenderingContext2D | null = null;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private audio = new ViceAudioEngine();

  private frameId = 0;
  private disposed = false;
  private lastPerfTime = 0;
  private elapsed = 0;
  private runElapsed = 0;
  private hudEmitAccum = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private defeatDelayTimer = 0;
  private pendingDefeatReason: RunStats['reason'] | null = null;

  // Game State
  private phase: GamePhase = 'title';
  private activeDistrict: DistrictId = 'ocean_drive';
  private cameraMode: 'chase' | 'cinematic' = 'chase';
  private cameraYaw = Math.PI;
  private cash = 1250;
  private bestCash = 1250;
  private missionsCompleted = 0;
  private stuntsLanded = 0;
  private missionCycle = 0;
  private resprayIndex = 0;
  private wanted: WantedState = createInitialWantedState();
  private mission: MissionState | null = null;
  private runStats: RunStats | null = null;

  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerTimer = 0;
  private interactPrompt: string | null = null;

  // Entities
  private player!: PlayerState;
  private playerRig!: CharacterRig;
  private vehicles: VehicleState[] = [];
  private vehicleRigs = new Map<string, VehicleRig>();
  private dynamicProps: DynamicPropState[] = [];
  private propMeshes = new Map<string, THREE.Group>();
  private hydrantPipeAnchors = new Map<string, { x: number; z: number }>();
  private policeCounter = 0;

  // Dynamic Scene Meshes
  private waterMesh!: THREE.Mesh;
  private yachts: BuiltCityRefs['yachts'] = [];
  private activeBeaconMesh!: THREE.Mesh;
  private activeBeaconRing!: THREE.Mesh;
  private starterBeacons: THREE.Mesh[] = [];
  private particleInstanced!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Input State (separated held vs edge-triggered justPressed)
  private heldKeys = new Set<string>();
  private justPressed = new Set<string>();
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    try {
      const saved = Number(localStorage.getItem(BEST_CASH_KEY) ?? '1250');
      if (Number.isFinite(saved) && saved > this.bestCash) {
        this.bestCash = saved;
      }
    } catch {
      // Ignore storage access restrictions
    }

    this.initRendererAndScene();
    this.buildCoastalCity();
    this.initParticlePool();
    this.resetWorldState('ocean_drive', false);
    this.bindEvents();
    this.emitHud(true);

    this.lastPerfTime = performance.now();
    this.loop();
  }

  public setRadarCanvas(canvas: HTMLCanvasElement | null): void {
    this.radarCanvas = canvas;
    this.radarCtx = canvas ? canvas.getContext('2d') : null;
  }

  public selectDistrict(district: DistrictId): void {
    this.activeDistrict = district;
    if (this.phase === 'title') {
      this.resetWorldState(district, false);
      this.emitHud(true);
    }
  }

  public startGame(district?: DistrictId): void {
    this.audio.unlock();
    if (district) this.activeDistrict = district;
    this.resetWorldState(this.activeDistrict, false);
    this.setPhase('playing');
    // Immediately place player beside their car looking down the skyline avenue
    this.snapCameraToGameplay();
    this.showBanner(
      DISTRICT_SPAWNS[this.activeDistrict].label,
      'Press F to enter your Solara GT · Hit beacons for contracts',
      4.0,
    );
    this.emitHud(true);
  }

  public restartGame(): void {
    this.audio.unlock();
    this.resetWorldState(this.activeDistrict, false);
    this.setPhase('playing');
    this.snapCameraToGameplay();
    this.showBanner('Back on the Strip', 'Press F to drive · Outrun Vice PD', 3.2);
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.audio.silenceLoops();
    this.resetWorldState(this.activeDistrict, false);
    this.setPhase('title');
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.audio.silenceLoops();
      this.heldKeys.clear();
      this.setPhase('paused');
      this.emitHud(true);
    } else if (this.phase === 'paused') {
      this.audio.unlock();
      this.heldKeys.clear();
      this.lastPerfTime = performance.now();
      this.setPhase('playing');
      this.emitHud(true);
    }
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud(true);
  }

  public toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'chase' ? 'cinematic' : 'chase';
    this.emitHud(true);
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    document.body.dataset.state = phase;
    if (phase === 'playing' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  private initRendererAndScene(): void {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe69578);
    this.scene.fog = new THREE.FogExp2(0xe69578, 0.0044);

    // Studio RoomEnvironment reflection map on every device so metallic cars & glass pop
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.4, 480);

    // Warm Golden-Hour Sunset Key Light + Cool Twilight/Sand Hemisphere Fill
    const sun = new THREE.DirectionalLight(0xffc994, 2.3);
    sun.position.set(-90, 74, -55);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 260;
    sun.shadow.camera.left = -115;
    sun.shadow.camera.right = 115;
    sun.shadow.camera.top = 115;
    sun.shadow.camera.bottom = -115;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    const hemi = new THREE.HemisphereLight(0x8ba4e8, 0xd99e77, 0.95);
    this.scene.add(hemi);

    // Sunset Sky Dome (vibrant Vice coastal gradient: peach gold -> warm rose coral -> twilight indigo)
    const skyGeo = new THREE.SphereGeometry(360, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x28366e) },
        midColor: { value: new THREE.Color(0xe06d88) },
        bottomColor: { value: new THREE.Color(0xffb570) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.26, max(0.0, h)));
          col = mix(col, topColor, smoothstep(0.22, 0.68, max(0.0, h)));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyDome);

    // Golden Sun Disc high above the coastal skyline
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(24, 24),
      new THREE.MeshBasicMaterial({ color: 0xffebb8, fog: false }),
    );
    sunDisc.position.set(-200, 74, -140);
    sunDisc.lookAt(0, 0, 0);
    this.scene.add(sunDisc);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
  }

  private buildCoastalCity(): void {
    const refs = buildSculptedCoastalCity(this.scene, this.textures, !this.isSoftwareGl);
    this.waterMesh = refs.waterMesh;
    this.yachts = refs.yachts;
    this.starterBeacons = refs.starterBeacons;
    this.activeBeaconMesh = refs.activeBeaconMesh;
    this.activeBeaconRing = refs.activeBeaconRing;
  }

  private initParticlePool(): void {
    const geo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleInstanced = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.particleInstanced.frustumCulled = false;
    this.scene.add(this.particleInstanced);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 0,
        color: new THREE.Color(0xffffff),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleInstanced.setMatrixAt(i, _mat4);
      this.particleInstanced.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    if (this.particleInstanced.instanceColor) {
      this.particleInstanced.instanceColor.needsUpdate = true;
    }
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed: number,
    scale = 0.65,
    maxLife = 0.45,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.6;
      slot.y = y + Math.random() * 0.4;
      slot.z = z + (Math.random() - 0.5) * 0.6;
      const a = Math.random() * Math.PI * 2;
      const r = (0.4 + Math.random() * 0.8) * speed;
      slot.vx = Math.cos(a) * r;
      slot.vy = (0.6 + Math.random() * 1.1) * speed * 0.7;
      slot.vz = Math.sin(a) * r;
      slot.life = maxLife * (0.7 + Math.random() * 0.5);
      slot.maxLife = slot.life;
      slot.scale = scale * (0.75 + Math.random() * 0.5);
      slot.color.setHex(colorHex);
    }
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleInstanced.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.1, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const s = p.scale * (p.life / p.maxLife);
      _quat.identity();
      _scale.set(s, s, s);
      _mat4.compose(_v3A.set(p.x, p.y, p.z), _quat, _scale);
      this.particleInstanced.setMatrixAt(i, _mat4);
      this.particleInstanced.setColorAt(i, p.color);
    }
    if (anyChanged) {
      this.particleInstanced.instanceMatrix.needsUpdate = true;
      if (this.particleInstanced.instanceColor) {
        this.particleInstanced.instanceColor.needsUpdate = true;
      }
    }
  }

  private clearVehicleRigs(): void {
    for (const rig of this.vehicleRigs.values()) {
      this.scene.remove(rig.root);
    }
    this.vehicleRigs.clear();
    this.vehicles = [];
  }

  private clearDynamicProps(): void {
    for (const mesh of this.propMeshes.values()) {
      this.scene.remove(mesh);
    }
    this.propMeshes.clear();
    this.hydrantPipeAnchors.clear();
    this.dynamicProps = [];
  }

  private addVehicle(
    id: string,
    kind: VehicleKind,
    x: number,
    z: number,
    heading: number,
    opts?: {
      color?: number;
      isPolice?: boolean;
      policeArchetype?: PoliceArchetype;
      laneAxis?: 'x' | 'z';
      laneDir?: 1 | -1;
      laneCoord?: number;
    },
  ): VehicleState {
    const spec = VEHICLE_SPECS[kind];
    const color = opts?.color ?? spec.color;
    const state: VehicleState = {
      id,
      kind,
      name: spec.name,
      x,
      y: 0,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      heading,
      yawRate: 0,
      steerAngle: 0,
      wheelSpin: 0,
      speed: 0,
      mass: spec.mass,
      health: spec.maxHealth,
      maxHealth: spec.maxHealth,
      nitro: 100,
      drifting: false,
      airborne: false,
      airTime: 0,
      color,
      accentColor: spec.accentColor,
      isPolice: Boolean(opts?.isPolice),
      policeArchetype: opts?.policeArchetype,
      telegraphTimer: 0,
      attackCooldown: 1.5,
      hitFlashTimer: 0,
      laneAxis: opts?.laneAxis,
      laneDir: opts?.laneDir,
      laneCoord: opts?.laneCoord,
      pitch: 0,
      pitchVel: 0,
      roll: 0,
      rollVel: 0,
      heave: 0,
      heaveVel: 0,
      wheelOffsets: [0, 0, 0, 0],
    };

    const rig = buildVehicleRig(
      kind,
      color,
      spec.accentColor,
      this.textures.contactShadowMap,
      !this.isSoftwareGl,
    );
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = heading;
    this.scene.add(rig.root);
    this.vehicleRigs.set(id, rig);
    this.vehicles.push(state);
    return state;
  }

  private resetWorldState(district: DistrictId, keepBest = true): void {
    this.clearVehicleRigs();
    this.clearDynamicProps();
    if (!this.playerRig) {
      this.playerRig = buildCharacterRig(this.textures.contactShadowMap, !this.isSoftwareGl);
      this.scene.add(this.playerRig.root);
    }

    // Spawn sculpted interactive 6-DOF street props (hydrants, cones, umbrellas, lamps, harbor barrels)
    this.dynamicProps = createInitialDynamicProps();
    for (const prop of this.dynamicProps) {
      const mesh = buildDynamicPropMesh(prop.kind, prop.color, !this.isSoftwareGl);
      mesh.position.set(prop.x, prop.y, prop.z);
      mesh.rotation.set(prop.rx, prop.ry, prop.rz);
      this.scene.add(mesh);
      this.propMeshes.set(prop.id, mesh);
      if (prop.kind === 'hydrant') {
        this.hydrantPipeAnchors.set(prop.id, { x: prop.x, z: prop.z });
      }
    }

    const spawn = DISTRICT_SPAWNS[district];
    this.player = {
      x: spawn.playerX,
      y: 0,
      z: spawn.playerZ,
      vx: 0,
      vy: 0,
      vz: 0,
      heading: spawn.playerHeading,
      health: 100,
      maxHealth: 100,
      stamina: 100,
      inVehicleId: null,
      grounded: true,
      coyoteTimer: 0.11,
      jumpBufferTimer: 0,
      strideDistance: 0,
      squashX: 1,
      squashY: 1,
      hitFlashTimer: 0,
    };

    this.cameraYaw = spawn.playerHeading + Math.PI;
    this.cash = 1250;
    if (!keepBest) {
      this.missionsCompleted = 0;
      this.stuntsLanded = 0;
    }
    this.runElapsed = 0;
    this.wanted = createInitialWantedState();
    this.mission = null;
    this.runStats = null;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.defeatDelayTimer = 0;
    this.pendingDefeatReason = null;
    this.bannerText = null;
    this.bannerSubtext = null;
    this.bannerTimer = 0;
    this.policeCounter = 0;

    // 1. Player's Hero Car parked right beside them on the sunlit avenue
    this.addVehicle('hero_car', spawn.carKind, spawn.carX, spawn.carZ, spawn.carHeading);

    // 2. Parked bonus exotic cars across other districts so the player can steal any ride!
    this.addVehicle('parked_muscle', 'muscle', 3.6, -24, Math.PI, { color: 0x2ec4b6 });
    this.addVehicle('parked_gt', 'supercar', -54.5, 16, 0, { color: 0xffbe0b });

    // 3. Ambient Coastal Traffic Cruisers patrolling the avenues
    const trafficDefs: Array<{
      kind: VehicleKind;
      x: number;
      z: number;
      heading: number;
      axis: 'x' | 'z';
      dir: 1 | -1;
      coord: number;
      color: number;
    }> = [
      { kind: 'sedan', x: 54.6, z: -38, heading: 0, axis: 'z', dir: 1, coord: 54.6, color: 0xf4a261 },
      { kind: 'muscle', x: 61.4, z: 12, heading: Math.PI, axis: 'z', dir: -1, coord: 61.4, color: 0x38bdf8 },
      { kind: 'sedan', x: -3.4, z: -48, heading: 0, axis: 'z', dir: 1, coord: -3.4, color: 0xe76f51 },
      { kind: 'sedan', x: 3.4, z: 42, heading: Math.PI, axis: 'z', dir: -1, coord: 3.4, color: 0xa855f7 },
      { kind: 'muscle', x: -30, z: -54.6, heading: Math.PI / 2, axis: 'x', dir: 1, coord: -54.6, color: 0xfbbf24 },
      { kind: 'sedan', x: 24, z: 3.4, heading: -Math.PI / 2, axis: 'x', dir: -1, coord: 3.4, color: 0x10b981 },
      { kind: 'sedan', x: -61.4, z: 22, heading: Math.PI, axis: 'z', dir: -1, coord: -61.4, color: 0xfb7185 },
    ];

    trafficDefs.forEach((td, i) => {
      this.addVehicle(`traffic_${i}`, td.kind, td.x, td.z, td.heading, {
        color: td.color,
        laneAxis: td.axis,
        laneDir: td.dir,
        laneCoord: td.coord,
      });
    });

    this.syncVisualMeshes(0);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleWindowBlur = (): void => {
    // Clear all held keys on blur so inputs never stick (without opening pause modal)
    this.heldKeys.clear();
    this.justPressed.clear();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.heldKeys.clear();
      this.justPressed.clear();
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
      ].includes(code)
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      this.justPressed.add(code);
    }
    this.heldKeys.add(code);

    if (this.phase === 'title') {
      if ((code === 'Enter' || code === 'Space') && !e.repeat) {
        this.startGame();
      }
      return;
    }

    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if (code === 'KeyC' && !e.repeat && this.phase === 'playing') {
      this.toggleCameraMode();
      return;
    }

    if (code === 'KeyR' && !e.repeat && this.phase === 'playing') {
      this.restartGame();
      return;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private showBanner(text: string, subtext: string | null = null, duration = 3.0): void {
    this.bannerText = text;
    this.bannerSubtext = subtext;
    this.bannerTimer = duration;
  }

  private addCash(amount: number): void {
    this.cash += Math.round(amount);
    if (this.cash > this.bestCash) {
      this.bestCash = this.cash;
      try {
        localStorage.setItem(BEST_CASH_KEY, String(this.bestCash));
      } catch {
        // Ignore storage failure
      }
    }
    this.audio.playCashChime();
  }

  private getPlayerVehicle(): VehicleState | null {
    if (!this.player.inVehicleId) return null;
    return this.vehicles.find((v) => v.id === this.player.inVehicleId) ?? null;
  }

  private getPlayerPosition(): { x: number; y: number; z: number; vx: number; vz: number; heading: number } {
    const veh = this.getPlayerVehicle();
    if (veh) {
      return { x: veh.x, y: veh.y, z: veh.z, vx: veh.vx, vz: veh.vz, heading: veh.heading };
    }
    return {
      x: this.player.x,
      y: this.player.y,
      z: this.player.z,
      vx: this.player.vx,
      vz: this.player.vz,
      heading: this.player.heading,
    };
  }

  private handleEnterExitVehicle(): void {
    const current = this.getPlayerVehicle();
    if (current) {
      // Exit vehicle to left side door
      const leftX = Math.cos(current.heading) * 2.1;
      const leftZ = -Math.sin(current.heading) * 2.1;
      this.player.inVehicleId = null;
      this.player.x = current.x + leftX;
      this.player.z = current.z + leftZ;
      this.player.y = current.y;
      this.player.vx = current.vx * 0.25;
      this.player.vz = current.vz * 0.25;
      this.player.heading = current.heading;
      this.audio.playCarDoor();
      this.emitHud(true);
      return;
    }

    // Find nearest drivable vehicle within 6.8m
    let best: VehicleState | null = null;
    let bestDist = 6.8;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - this.player.x, v.z - this.player.z);
      if (d < bestDist && v.health > 5) {
        bestDist = d;
        best = v;
      }
    }
    if (best) {
      this.player.inVehicleId = best.id;
      if (best.isPolice) {
        addWantedHeat(this.wanted, 120);
        this.showBanner('Police Cruiser Hijacked', 'Wanted level spiked — evade Vice PD!', 2.6);
      }
      best.laneAxis = undefined;
      best.isPolice = false;
      this.audio.playCarDoor();
      this.emitHud(true);
    }
  }

  private tryStartNearbyMission(): void {
    if (this.mission?.active) return;
    const pos = this.getPlayerPosition();
    for (const starter of MISSION_STARTERS) {
      if (Math.hypot(pos.x - starter.x, pos.z - starter.z) <= 10.5) {
        this.startMission(starter.type);
        return;
      }
    }
  }

  public startMission(type: MissionType): void {
    this.mission = createMission(type, this.missionCycle);
    this.missionCycle += 1;
    if (type === 'contraband_drop') {
      addWantedHeat(this.wanted, 130);
    }
    this.showBanner(this.mission.title, this.mission.subtitle, 3.4);
    this.audio.playCashChime();
    this.emitHud(true);
  }

  private syncPoliceSquad(): void {
    const desired = getDesiredPoliceComposition(this.wanted.stars);
    const activePolice = this.vehicles.filter((v) => v.isPolice);

    // Despawn excess police if stars dropped to 0
    if (desired.length === 0 && activePolice.length > 0) {
      for (const cop of activePolice) {
        const rig = this.vehicleRigs.get(cop.id);
        if (rig) this.scene.remove(rig.root);
        this.vehicleRigs.delete(cop.id);
      }
      this.vehicles = this.vehicles.filter((v) => !v.isPolice);
      return;
    }

    // Spawn missing archetypes at distant road avenues (never popping in right on top of player)
    const pos = this.getPlayerPosition();
    const existingCounts: Record<PoliceArchetype, number> = {
      patrol: 0,
      interceptor: 0,
      enforcer: 0,
    };
    for (const cop of activePolice) {
      if (cop.policeArchetype) existingCounts[cop.policeArchetype] += 1;
    }

    const desiredCounts: Record<PoliceArchetype, number> = {
      patrol: 0,
      interceptor: 0,
      enforcer: 0,
    };
    for (const arch of desired) desiredCounts[arch] += 1;

    const spawnCandidates: Array<[number, number, number]> = [
      [58, -62, 0],
      [58, 62, Math.PI],
      [0, -62, 0],
      [0, 62, Math.PI],
      [-58, -62, 0],
      [-58, 62, Math.PI],
    ];

    for (const arch of ['patrol', 'interceptor', 'enforcer'] as PoliceArchetype[]) {
      while (existingCounts[arch] < desiredCounts[arch]) {
        const farCandidates = spawnCandidates.filter(
          ([sx, sz]) => Math.hypot(sx - pos.x, sz - pos.z) > 48,
        );
        const pick =
          farCandidates[this.policeCounter % Math.max(1, farCandidates.length)] ??
          spawnCandidates[0];
        this.policeCounter += 1;
        this.addVehicle(`vcpd_${this.policeCounter}`, arch, pick[0], pick[1], pick[2], {
          isPolice: true,
          policeArchetype: arch,
        });
        existingCounts[arch] += 1;
      }
    }
  }

  private triggerDefeat(reason: RunStats['reason']): void {
    if (this.pendingDefeatReason) return;
    this.pendingDefeatReason = reason;
    this.defeatDelayTimer = 0.55; // Brief dramatic slow-mo beat before modal
    this.trauma = 0.9;
    this.audio.playGameOver();
    this.showBanner(
      reason === 'busted' ? 'BUSTED' : 'WASTED',
      'Vice PD ended your streak',
      1.2,
    );
  }

  private stepSimulation(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    // Gentle ocean wave shimmer & moored marina yacht wave bobbing
    if (this.textures?.waterMap) {
      this.textures.waterMap.offset.x = (this.elapsed * 0.025) % 1;
      this.textures.waterMap.offset.y = (this.elapsed * 0.014) % 1;
    }
    for (const yacht of this.yachts) {
      yacht.group.position.y = yacht.baseY + Math.sin(this.elapsed * 1.45 + yacht.phase) * 0.14;
      yacht.group.rotation.z = Math.sin(this.elapsed * 1.1 + yacht.phase) * 0.045;
      yacht.group.rotation.x = Math.cos(this.elapsed * 0.9 + yacht.phase) * 0.025;
    }

    // Banner decay
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) {
        this.bannerText = null;
        this.bannerSubtext = null;
      }
    }

    // Decaying camera shake trauma
    this.trauma = Math.max(0, this.trauma - 1.8 * dt);

    // Title Screen: live coastal helicopter flyover + ambient traffic motion
    if (this.phase === 'title') {
      this.stepAmbientTraffic(dt);
      this.updateParticles(dt);
      this.syncVisualMeshes(dt);
      this.updateTitleCamera();
      this.justPressed.clear();
      return;
    }

    if (this.phase !== 'playing') {
      this.justPressed.clear();
      return;
    }

    // Handle defeat slow-mo beat before freezing run snapshot
    if (this.pendingDefeatReason) {
      this.defeatDelayTimer -= dt;
      this.updateParticles(dt * 0.35);
      this.updateGameplayCamera(dt);
      if (this.defeatDelayTimer <= 0) {
        this.runStats = buildRunStats(
          this.cash,
          this.bestCash,
          this.missionsCompleted,
          this.stuntsLanded,
          this.wanted.peakStars,
          this.pendingDefeatReason,
          this.runElapsed,
        );
        this.pendingDefeatReason = null;
        this.audio.silenceLoops();
        this.setPhase('gameover');
        this.emitHud(true);
      }
      this.justPressed.clear();
      return;
    }

    // Hitstop freeze frame on heavy crashes / stunt landings (camera shake + particles still tick!)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateParticles(dt);
      this.updateGameplayCamera(dt);
      this.justPressed.clear();
      return;
    }

    this.runElapsed += dt;

    // Edge-triggered player actions
    if (this.justPressed.has('KeyF')) {
      this.handleEnterExitVehicle();
    }
    if (this.justPressed.has('KeyE')) {
      this.tryStartNearbyMission();
    }

    const playerVeh = this.getPlayerVehicle();
    let landedStuntThisFrame = false;

    // 1. Step Player (Driving or On-Foot)
    if (playerVeh) {
      const throttle =
        (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp') ? 1 : 0) -
        (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') ? 1 : 0);
      const steer =
        (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft') ? 1 : 0) -
        (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight') ? 1 : 0);
      const handbrake = this.heldKeys.has('Space');
      const nitro = this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');

      const fb = stepVehiclePhysics(
        playerVeh,
        { throttle, steer, handbrake, nitro },
        dt,
        CITY_BUILDINGS,
        STUNT_RAMPS,
      );

      // Keep player synced inside vehicle
      this.player.x = playerVeh.x;
      this.player.y = playerVeh.y;
      this.player.z = playerVeh.z;
      this.player.heading = playerVeh.heading;

      // Drift smoke & nitro particles
      if (playerVeh.drifting && Math.random() < 0.7) {
        this.spawnParticles(playerVeh.x, playerVeh.y + 0.25, playerVeh.z, 2, 0xe2e8f0, 2.2, 0.55, 0.45);
      }
      if (nitro && playerVeh.nitro > 2 && throttle > 0 && Math.random() < 0.75) {
        this.spawnParticles(
          playerVeh.x - Math.sin(playerVeh.heading) * 2.4,
          playerVeh.y + 0.45,
          playerVeh.z - Math.cos(playerVeh.heading) * 2.4,
          2,
          0x38f2ff,
          3.4,
          0.35,
          0.26,
        );
      }

      if (fb.hitWall && fb.impactSpeed > 11) {
        this.trauma = Math.min(1, this.trauma + fb.impactSpeed * 0.022);
        this.hitstopTimer = 0.04;
        this.audio.playImpact(fb.impactSpeed);
        this.spawnParticles(playerVeh.x, playerVeh.y + 0.8, playerVeh.z, 12, 0xffb703, 7.5, 0.4, 0.42);
      }

      if (fb.landedStunt) {
        landedStuntThisFrame = true;
        this.stuntsLanded += 1;
        const bonus = Math.round(650 + fb.stuntAirTime * 500);
        this.addCash(bonus);
        this.trauma = Math.min(1, this.trauma + 0.35);
        this.hitstopTimer = 0.045;
        this.spawnParticles(playerVeh.x, playerVeh.y + 0.5, playerVeh.z, 16, 0xffd166, 8.5, 0.5, 0.55);
        this.showBanner(`INSANE STUNT BONUS +$${bonus}`, `${fb.stuntAirTime.toFixed(1)}s airtime`, 2.6);
      }

      if (playerVeh.health <= 0) {
        this.spawnParticles(playerVeh.x, playerVeh.y + 1.1, playerVeh.z, 28, 0xff5a1f, 12, 0.75, 0.7);
        this.triggerDefeat('wasted');
      }
    } else {
      const forward =
        (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp') ? 1 : 0) -
        (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') ? 1 : 0);
      const right =
        (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight') ? 1 : 0) -
        (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft') ? 1 : 0);
      const sprint = this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');
      const jumpHeld = this.heldKeys.has('Space');
      const jumpJustPressed = this.justPressed.has('Space');

      // Rotate camera gently with Q/E or follow player heading when strafing
      const footRes = stepOnFootPhysics(
        this.player,
        { forward, right, sprint, jumpHeld, jumpJustPressed },
        this.cameraYaw,
        dt,
        CITY_BUILDINGS,
      );

      if (footRes.jumped) {
        this.audio.playJump();
        this.spawnParticles(this.player.x, this.player.y + 0.1, this.player.z, 4, 0xf1f5f9, 2.5, 0.3, 0.25);
      }
      if (footRes.landed) {
        this.spawnParticles(this.player.x, this.player.y + 0.1, this.player.z, 5, 0xe2e8f0, 2.8, 0.32, 0.28);
      }
    }

    // 2. Step Ambient Traffic & Police AI (with Attack Token Pool <= 3 concurrent rammers)
    const pPos = this.getPlayerPosition();
    this.syncPoliceSquad();

    let activeAttackTokens = 0;
    let policeNearPlayer = false;

    for (const v of this.vehicles) {
      if (v.id === this.player.inVehicleId) continue;

      if (v.isPolice) {
        const distToPlayer = Math.hypot(v.x - pPos.x, v.z - pPos.z);
        if (distToPlayer < 48) policeNearPlayer = true;

        const canTakeToken = activeAttackTokens < MAX_CONCURRENT_POLICE_RAMMERS;
        const prevTele = v.telegraphTimer;
        const ai = computePoliceDriveInput(
          v,
          pPos.x,
          pPos.z,
          pPos.vx,
          pPos.vz,
          dt,
          canTakeToken,
        );
        if (ai.wantsAttackToken && canTakeToken) {
          activeAttackTokens += 1;
        }
        if (prevTele <= 0 && v.telegraphTimer > 0) {
          this.audio.playTelegraphHorn();
        }
        stepVehiclePhysics(v, ai.input, dt, CITY_BUILDINGS, STUNT_RAMPS);

        // If player is on foot and gets rammed/pinned by police
        if (!playerVeh && distToPlayer < 2.8 && v.speed > 4) {
          this.player.health = Math.max(0, this.player.health - 22);
          this.player.hitFlashTimer = 0.12;
          this.trauma = Math.min(1, this.trauma + 0.5);
          this.audio.playImpact(18);
          // Knock player away from bumper
          const pushAngle = Math.atan2(this.player.x - v.x, this.player.z - v.z);
          this.player.vx = Math.sin(pushAngle) * 11;
          this.player.vz = Math.cos(pushAngle) * 11;
          this.player.vy = 5.2;
          this.player.grounded = false;
          if (this.player.health <= 0) {
            this.triggerDefeat('busted');
          }
        }
      } else if (v.laneAxis) {
        this.stepSingleTrafficVehicle(v, dt);
      } else {
        // Parked vehicle coasts to rest
        stepVehiclePhysics(
          v,
          { throttle: 0, steer: 0, handbrake: true, nitro: false },
          dt,
          CITY_BUILDINGS,
          STUNT_RAMPS,
        );
      }
    }

    // 3. Vehicle-to-Vehicle Collisions
    for (let i = 0; i < this.vehicles.length; i++) {
      for (let j = i + 1; j < this.vehicles.length; j++) {
        const a = this.vehicles[i];
        const b = this.vehicles[j];
        const col = resolveVehiclePairCollision(a, b);
        if (col.collided && col.impactSpeed > 7) {
          const involvesPlayer =
            a.id === this.player.inVehicleId || b.id === this.player.inVehicleId;
          if (involvesPlayer) {
            this.trauma = Math.min(1, this.trauma + col.impactSpeed * 0.025);
            this.hitstopTimer = Math.min(0.06, 0.03 + col.impactSpeed * 0.0012);
            this.audio.playImpact(col.impactSpeed);
            this.spawnParticles(
              (a.x + b.x) / 2,
              0.9,
              (a.z + b.z) / 2,
              14,
              0xffb703,
              8.5,
              0.42,
              0.45,
            );
            // Crashing into traffic or police raises Wanted heat!
            const heatGain = a.isPolice || b.isPolice ? 65 : 35;
            const starUp = addWantedHeat(this.wanted, heatGain);
            if (starUp) {
              this.showBanner(
                `WANTED LEVEL ${this.wanted.stars}★`,
                'Drive to Pay & Spray (cyan arch) or evade Vice PD',
                2.8,
              );
            }
          }
        }
      }
    }

    // 3b. Full 6-DOF Dynamic Street Prop Physics (hydrants, cones, umbrellas, lamps, barrels)
    const propImpacts = stepDynamicProps(
      this.dynamicProps,
      this.vehicles,
      this.player,
      this.player.inVehicleId,
      dt,
      CITY_BUILDINGS,
    );
    for (const ev of propImpacts) {
      const debrisColor =
        ev.kind === 'hydrant'
          ? 0x7dd3fc
          : ev.kind === 'lamp'
            ? 0xffe49c
            : ev.kind === 'cone'
              ? 0xff7b00
              : 0xd9a066;
      this.spawnParticles(ev.x, ev.y, ev.z, ev.kind === 'lamp' ? 10 : 6, debrisColor, 6.2, 0.34, 0.42);
      if (ev.byPlayer) {
        this.trauma = Math.min(1, this.trauma + Math.min(0.18, ev.impactSpeed * 0.008));
        this.audio.playImpact(Math.min(13, 4 + ev.impactSpeed * 0.45));
        if (ev.kind === 'hydrant' || ev.kind === 'lamp') {
          addWantedHeat(this.wanted, 14);
        }
      }
    }

    // Bursting fire hydrant geyser water fountain particles
    for (const prop of this.dynamicProps) {
      if (prop.kind === 'hydrant' && prop.sprayTimer > 0 && Math.random() < 0.85) {
        const anchor = this.hydrantPipeAnchors.get(prop.id) ?? { x: prop.x, z: prop.z };
        const slot = this.particles[this.particleCursor];
        this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
        slot.active = true;
        slot.x = anchor.x + (Math.random() - 0.5) * 0.18;
        slot.y = 0.22;
        slot.z = anchor.z + (Math.random() - 0.5) * 0.18;
        slot.vx = (Math.random() - 0.5) * 1.4;
        slot.vy = 8.2 + Math.random() * 3.4;
        slot.vz = (Math.random() - 0.5) * 1.4;
        slot.life = 0.72;
        slot.maxLife = 0.72;
        slot.scale = 0.44 + Math.random() * 0.25;
        slot.color.setHex(Math.random() < 0.5 ? 0x7dd3fc : 0xe0f2fe);
      }
    }

    // 4. Wanted Heat Cooldown & Pay & Spray Respray Bay
    const wantedRes = updateWantedHeat(this.wanted, dt, policeNearPlayer);
    if (wantedRes.cleared) {
      this.addCash(500);
      this.showBanner('HEAT EVADED +$500', 'Vice PD lost visual contact', 2.6);
    }

    const distPaySpray = Math.hypot(pPos.x - PAY_SPRAY_ZONE.x, pPos.z - PAY_SPRAY_ZONE.z);
    if (playerVeh && distPaySpray <= PAY_SPRAY_ZONE.radius) {
      const needsService =
        this.wanted.stars > 0 || playerVeh.health < playerVeh.maxHealth * 0.95;
      if (needsService && clearHeatAtPaySpray(this.wanted)) {
        this.resprayIndex = (this.resprayIndex + 1) % RESPRAY_COLORS.length;
        const newColor = RESPRAY_COLORS[this.resprayIndex];
        playerVeh.color = newColor;
        playerVeh.health = playerVeh.maxHealth;
        playerVeh.nitro = 100;
        const rig = this.vehicleRigs.get(playerVeh.id);
        rig?.paintMaterial.color.setHex(newColor);
        this.audio.playPaySpray();
        this.spawnParticles(playerVeh.x, 1.4, playerVeh.z, 24, 0x22d3ee, 6.5, 0.55, 0.65);
        this.showBanner('PAY & SPRAY COMPLETE', 'Vehicle repaired · Wanted heat cleared', 2.8);
      }
    }

    // 5. Mission Progression & Contextual Prompts
    if (this.mission?.active) {
      const mRes = stepMissionProgress(
        this.mission,
        pPos.x,
        pPos.z,
        dt,
        landedStuntThisFrame,
      );
      if (mRes.checkpointHit && !mRes.completed) {
        this.addCash(350);
        this.spawnParticles(pPos.x, 1.5, pPos.z, 14, 0xffd166, 7, 0.45, 0.45);
        if (this.mission.type === 'contraband_drop') {
          addWantedHeat(this.wanted, 70);
        }
      }
      if (mRes.completed) {
        this.missionsCompleted += 1;
        this.addCash(mRes.reward);
        this.spawnParticles(pPos.x, 1.8, pPos.z, 26, 0x2ec4b6, 9.5, 0.55, 0.65);
        this.showBanner(
          `CONTRACT COMPLETE +$${mRes.reward.toLocaleString()}`,
          `${this.missionsCompleted} contracts cleared · Hit another beacon to keep climbing`,
          3.6,
        );
        this.mission = null;
      } else if (mRes.failed) {
        this.showBanner('CONTRACT EXPIRED', 'Return to any gold beacon to try again', 2.6);
        this.mission = null;
      }
    }

    // Update contextual prompt
    this.interactPrompt = null;
    if (!playerVeh) {
      let nearestCar: VehicleState | null = null;
      let nearestDist = 6.8;
      for (const v of this.vehicles) {
        const d = Math.hypot(v.x - this.player.x, v.z - this.player.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestCar = v;
        }
      }
      if (nearestCar) {
        this.interactPrompt = `Press F to enter ${nearestCar.name}`;
      }
    }
    if (!this.interactPrompt && !this.mission?.active) {
      for (const starter of MISSION_STARTERS) {
        if (Math.hypot(pPos.x - starter.x, pPos.z - starter.z) <= 10.5) {
          this.interactPrompt = `Press E to start ${starter.label}`;
          break;
        }
      }
    }

    // 6. Audio, Particles, Visual Meshes, Camera, Radar & Throttled HUD Emit
    const nitroHeld =
      Boolean(playerVeh) &&
      (this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight')) &&
      (playerVeh?.nitro ?? 0) > 2;

    this.audio.updateContinuous(
      true,
      Boolean(playerVeh),
      playerVeh?.speed ?? 0,
      Boolean(playerVeh?.drifting),
      nitroHeld,
      this.wanted.stars,
      this.elapsed,
    );

    this.updateParticles(dt);
    this.syncVisualMeshes(dt);
    this.updateGameplayCamera(dt);
    this.drawRadar();

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.09) {
      this.hudEmitAccum = 0;
      this.emitHud(false);
    }

    this.justPressed.clear();
  }

  private stepAmbientTraffic(dt: number): void {
    for (const v of this.vehicles) {
      if (!v.laneAxis) continue;
      this.stepSingleTrafficVehicle(v, dt);
    }
  }

  private stepSingleTrafficVehicle(v: VehicleState, dt: number): void {
    const cruiseSpeed = 12.5;
    const targetHeading =
      v.laneAxis === 'z'
        ? v.laneDir === 1
          ? 0
          : Math.PI
        : v.laneDir === 1
          ? Math.PI / 2
          : -Math.PI / 2;

    let diff = targetHeading - v.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const throttle = v.speed < cruiseSpeed ? 0.55 : 0.1;
    const steer = Math.max(-1, Math.min(1, diff * 1.8));
    stepVehiclePhysics(
      v,
      { throttle, steer, handbrake: false, nitro: false },
      dt,
      CITY_BUILDINGS,
      [],
    );

    // Loop cleanly around the coastal avenue bounds
    if (v.laneAxis === 'z') {
      if (v.z > 68 && v.laneDir === 1) v.z = -68;
      if (v.z < -68 && v.laneDir === -1) v.z = 68;
    } else if (v.laneAxis === 'x') {
      if (v.x > 68 && v.laneDir === 1) v.x = -68;
      if (v.x < -68 && v.laneDir === -1) v.x = 68;
    }
  }

  private syncVisualMeshes(dt: number): void {
    const sirenPhase = Math.floor(this.elapsed * 8) % 2 === 0;
    const nitroHeld =
      this.phase === 'playing' &&
      (this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight')) &&
      (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp'));

    // Sync all vehicle rigs (including 4-corner spring-damper heave, pitch, roll & wheel travel!)
    for (const v of this.vehicles) {
      const rig = this.vehicleRigs.get(v.id);
      if (!rig) continue;
      rig.root.position.set(v.x, v.y, v.z);
      rig.root.rotation.y = v.heading;
      rig.bodyGroup.position.y = v.heave;
      rig.bodyGroup.rotation.x = v.pitch;
      rig.bodyGroup.rotation.z = v.roll;

      for (let wi = 0; wi < rig.wheelSuspensionPivots.length; wi++) {
        rig.wheelSuspensionPivots[wi].position.y = rig.wheelBaseY + (v.wheelOffsets[wi] ?? 0);
      }
      for (const pivot of rig.frontWheelPivots) {
        pivot.rotation.y = v.steerAngle;
      }
      for (const wheel of rig.wheels) {
        wheel.rotation.x = v.wheelSpin;
      }

      const showNitro = v.id === this.player.inVehicleId && nitroHeld && v.nitro > 2;
      for (const flame of rig.nitroFlames) {
        flame.visible = showNitro;
        if (showNitro) {
          flame.scale.set(1, 1, 0.8 + Math.random() * 0.55);
        }
      }

      // Hit flash emissive feedback
      if (v.hitFlashTimer > 0) {
        v.hitFlashTimer = Math.max(0, v.hitFlashTimer - dt);
        rig.paintMaterial.emissive.setHex(0xffffff);
        rig.paintMaterial.emissiveIntensity = 0.7;
      } else {
        rig.paintMaterial.emissive.setHex(0x000000);
        rig.paintMaterial.emissiveIntensity = 0;
      }

      // Police flashing lightbar
      if (rig.sirenRed && rig.sirenBlue) {
        rig.sirenRed.emissiveIntensity = sirenPhase ? 3.2 : 0.25;
        rig.sirenBlue.emissiveIntensity = sirenPhase ? 0.25 : 3.2;
      }

      // Enforcer heavy ram windup telegraph bar
      if (rig.telegraphMat) {
        if (v.telegraphTimer > 0) {
          rig.telegraphMat.emissiveIntensity = 3.6;
        } else {
          rig.telegraphMat.emissiveIntensity = 0.35;
        }
      }
    }

    // Sync 6-DOF dynamic street prop meshes
    for (const prop of this.dynamicProps) {
      const mesh = this.propMeshes.get(prop.id);
      if (!mesh) continue;
      mesh.position.set(prop.x, prop.y, prop.z);
      mesh.rotation.set(prop.rx, prop.ry, prop.rz);
    }

    // Sync sculpted 2-segment organic protagonist rig (hip/knee/shoulder/elbow stride + sprint lean)
    this.playerRig.root.visible = this.player.inVehicleId === null;
    if (this.playerRig.root.visible) {
      this.playerRig.root.position.set(this.player.x, this.player.y, this.player.z);
      this.playerRig.root.rotation.y = this.player.heading;
      this.playerRig.body.scale.set(
        this.player.squashX,
        this.player.squashY,
        this.player.squashX,
      );

      const moveSpeed = Math.hypot(this.player.vx, this.player.vz);
      const moving = moveSpeed > 0.35;
      const swing = moving ? Math.sin(this.player.strideDistance * 2.15) * 0.68 : 0;
      this.playerRig.torsoGroup.rotation.x = moving ? Math.min(0.22, moveSpeed * 0.018) : 0;
      this.playerRig.leftArm.rotation.x = swing;
      this.playerRig.rightArm.rotation.x = -swing;
      this.playerRig.leftForearm.rotation.x = moving ? -0.35 - Math.max(0, swing * 0.65) : -0.15;
      this.playerRig.rightForearm.rotation.x = moving ? -0.35 - Math.max(0, -swing * 0.65) : -0.15;
      this.playerRig.leftLeg.rotation.x = -swing;
      this.playerRig.rightLeg.rotation.x = swing;
      this.playerRig.leftCalf.rotation.x = moving ? Math.max(0, swing * 1.05) : 0;
      this.playerRig.rightCalf.rotation.x = moving ? Math.max(0, -swing * 1.05) : 0;

      if (this.player.hitFlashTimer > 0) {
        this.player.hitFlashTimer = Math.max(0, this.player.hitFlashTimer - dt);
        this.playerRig.torsoMat.emissive.setHex(0xff3344);
        this.playerRig.torsoMat.emissiveIntensity = 1.1;
      } else {
        this.playerRig.torsoMat.emissive.setHex(0x000000);
        this.playerRig.torsoMat.emissiveIntensity = 0;
      }
    }

    // Sync Mission Beacons
    const hasMission = Boolean(this.mission?.active);
    this.starterBeacons.forEach((beam, idx) => {
      beam.visible = !hasMission;
      beam.scale.x = 1 + Math.sin(this.elapsed * 3 + idx) * 0.1;
      beam.scale.z = beam.scale.x;
    });

    if (this.mission?.active) {
      const target = this.mission.checkpoints[this.mission.currentIndex] ?? this.mission.checkpoints[0];
      if (target) {
        this.activeBeaconMesh.visible = true;
        this.activeBeaconMesh.position.set(target.x, 14, target.z);
        this.activeBeaconRing.visible = true;
        this.activeBeaconRing.position.set(target.x, 0.14, target.z);
        const pulse = 1 + Math.sin(this.elapsed * 5) * 0.12;
        this.activeBeaconRing.scale.set(pulse, pulse, 1);
      }
    } else {
      this.activeBeaconMesh.visible = false;
      this.activeBeaconRing.visible = false;
    }
  }

  private updateTitleCamera(): void {
    // Golden-hour sweeping coastal helicopter orbit framing Ocean Drive, skyline & turquoise ocean
    const t = this.elapsed * 0.11;
    const radius = 56;
    const focusX = 32;
    const focusZ = 2;
    this.camera.position.set(
      focusX + Math.cos(t) * radius + 24,
      20 + Math.sin(t * 1.4) * 4.5,
      focusZ + Math.sin(t) * radius,
    );
    this.camera.lookAt(focusX - 18, 8, focusZ - 14);
  }

  private snapCameraToGameplay(): void {
    const pos = this.getPlayerPosition();
    const backX = -Math.sin(pos.heading) * 9.5;
    const backZ = -Math.cos(pos.heading) * 9.5;
    this.camera.position.set(pos.x + backX, pos.y + 4.4, pos.z + backZ);
    this.camera.lookAt(
      pos.x + Math.sin(pos.heading) * 14,
      pos.y + 2.2,
      pos.z + Math.cos(pos.heading) * 14,
    );
    this.camera.fov = 60;
    this.camera.updateProjectionMatrix();
  }

  private updateGameplayCamera(dt: number): void {
    const veh = this.getPlayerVehicle();
    const pos = this.getPlayerPosition();

    const dist = veh
      ? this.cameraMode === 'cinematic'
        ? 11.2
        : 8.8
      : 6.2;
    const height = veh
      ? this.cameraMode === 'cinematic'
        ? 3.1
        : 3.9
      : 2.9;

    const targetYaw = veh ? veh.heading + Math.PI : this.cameraYaw;
    const followYaw = veh ? veh.heading : this.cameraYaw - Math.PI;
    if (veh) {
      let yawDiff = targetYaw - this.cameraYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.cameraYaw += yawDiff * (1 - Math.exp(-5.5 * dt));
    }

    const desiredX = pos.x - Math.sin(followYaw) * dist;
    const desiredZ = pos.z - Math.cos(followYaw) * dist;
    const desiredY = pos.y + height + (veh?.airborne ? 1.4 : 0);

    const k = 1 - Math.exp(-7.5 * dt);
    _v3A.set(desiredX, desiredY, desiredZ);
    this.camera.position.lerp(_v3A, k);

    // Trauma-squared impact camera shake
    const shake = this.trauma * this.trauma * 0.65;
    if (shake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
    }

    // Dynamic FOV kick at high speed / nitro
    const speedRatio = veh ? Math.min(1, veh.speed / 44) : 0;
    const targetFov = 60 + speedRatio * 14;
    this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6 * dt));
    this.camera.updateProjectionMatrix();

    _v3B.set(
      pos.x + Math.sin(followYaw) * (veh ? 11 : 6),
      pos.y + (veh ? 1.5 : 1.7),
      pos.z + Math.cos(followYaw) * (veh ? 11 : 6),
    );
    this.camera.lookAt(_v3B);
  }

  private drawRadar(): void {
    const ctx = this.radarCtx;
    const canvas = this.radarCanvas;
    if (!ctx || !canvas) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 0.85; // pixels per world meter

    const pos = this.getPlayerPosition();

    ctx.clearRect(0, 0, w, h);

    // Ocean backdrop
    ctx.fillStyle = '#0d2638';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);

    const toX = (wx: number) => (wx - pos.x) * scale;
    const toY = (wz: number) => (wz - pos.z) * scale;

    // Island land footprint
    ctx.fillStyle = '#1b202e';
    ctx.fillRect(
      toX(ISLAND_MIN_X),
      toY(ISLAND_MIN_Z),
      (ISLAND_MAX_X - ISLAND_MIN_X) * scale,
      (ISLAND_MAX_Z - ISLAND_MIN_Z) * scale,
    );

    // Sandy beach strip on east edge
    ctx.fillStyle = '#5a4b38';
    ctx.fillRect(toX(72), toY(ISLAND_MIN_Z), 24 * scale, (ISLAND_MAX_Z - ISLAND_MIN_Z) * scale);

    // Road avenues
    ctx.fillStyle = '#475166';
    for (const rx of ROAD_X_CENTERS) {
      ctx.fillRect(toX(rx - ROAD_WIDTH / 2), toY(-74), ROAD_WIDTH * scale, 148 * scale);
    }
    for (const rz of ROAD_Z_CENTERS) {
      ctx.fillRect(toX(-74), toY(rz - ROAD_WIDTH / 2), 148 * scale, ROAD_WIDTH * scale);
    }

    // Pay & Spray cyan marker
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(toX(PAY_SPRAY_ZONE.x), toY(PAY_SPRAY_ZONE.z), 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Mission starter beacons or active checkpoint
    const entities: RadarEntity[] = [];
    if (this.mission?.active) {
      const target = this.mission.checkpoints[this.mission.currentIndex];
      if (target) {
        entities.push({ x: target.x, z: target.z, kind: 'checkpoint' });
      }
    } else {
      for (const ms of MISSION_STARTERS) {
        entities.push({ x: ms.x, z: ms.z, kind: 'mission_start' });
      }
    }

    for (const v of this.vehicles) {
      if (v.id === this.player.inVehicleId) continue;
      entities.push({
        x: v.x,
        z: v.z,
        kind: v.isPolice ? 'police' : v.laneAxis ? 'traffic' : 'parked',
        archetype: v.policeArchetype,
      });
    }

    const flashBlue = Math.floor(this.elapsed * 8) % 2 === 0;
    for (const e of entities) {
      const ex = toX(e.x);
      const ey = toY(e.z);
      if (e.kind === 'checkpoint') {
        // Clamp active mission blip to radar edge so player always knows where to go!
        const r = Math.hypot(ex, ey);
        const maxR = cx - 9;
        const px = r > maxR ? (ex / r) * maxR : ex;
        const py = r > maxR ? (ey / r) * maxR : ey;
        ctx.fillStyle = '#ff5a6e';
        ctx.strokeStyle = '#fff8f0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (e.kind === 'mission_start') {
        ctx.fillStyle = '#ffbe0b';
        ctx.fillRect(ex - 3.5, ey - 3.5, 7, 7);
      } else if (e.kind === 'police') {
        ctx.fillStyle = flashBlue ? '#38bdf8' : '#ff2a4b';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'parked') {
        ctx.fillStyle = '#2ec4b6';
        ctx.fillRect(ex - 2.5, ey - 2.5, 5, 5);
      } else {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.fillRect(ex - 2, ey - 2, 4, 4);
      }
    }

    // Player heading triangle at radar center
    ctx.rotate(-pos.heading + Math.PI);
    ctx.fillStyle = '#fff8f0';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private emitHud(force: boolean): void {
    if (!force && this.phase === 'title') return;
    const veh = this.getPlayerVehicle();
    const pos = this.getPlayerPosition();
    const speedMph = veh ? Math.round(veh.speed * 2.85) : 0;
    const gear = !veh
      ? 'FOOT'
      : speedMph < 2
        ? 'N'
        : speedMph < 28
          ? '1'
          : speedMph < 52
            ? '2'
            : speedMph < 78
              ? '3'
              : speedMph < 104
                ? '4'
                : '5';

    this.onHudUpdate({
      phase: this.phase,
      cash: this.cash,
      bestCash: this.bestCash,
      health: Math.round(this.player.health),
      maxHealth: this.player.maxHealth,
      vehicleHealth: veh ? Math.round(veh.health) : 0,
      vehicleMaxHealth: veh ? veh.maxHealth : 100,
      nitro: veh ? Math.round(veh.nitro) : 0,
      stamina: Math.round(this.player.stamina),
      inVehicle: Boolean(veh),
      vehicleName: veh ? veh.name : 'On Foot',
      speedMph,
      gear,
      drifting: Boolean(veh?.drifting),
      district: getDistrictAt(pos.x, pos.z),
      wantedStars: this.wanted.stars,
      wantedEvading: this.wanted.stars > 0 && this.wanted.cooldownTimer < 8.5,
      mission: this.mission ? { ...this.mission } : null,
      missionsCompleted: this.missionsCompleted,
      interactPrompt: this.interactPrompt,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      muted: this.audio.isMuted(),
      cameraMode: this.cameraMode,
      runStats: this.runStats,
    });
  }

  /**
   * Software-WebGL-safe afterDraw pacing (per threejs/SKILL.md): waits for SwiftShader
   * commands to complete and pauses 80ms so headless Chromium never starves the main thread.
   */
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastPerfTime) / 1000);
    this.lastPerfTime = now;

    this.stepSimulation(rawDt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();

    this.audio.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
