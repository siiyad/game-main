import type {
  BuildingSpec,
  DistrictId,
  DynamicPropState,
  PaySprayZone,
  StuntRamp,
  VehicleKind,
  VehicleSpec,
} from './types';

export const WORLD_HALF_EXTENT = 124; // Land island from -112 to +112, ocean extends far beyond
export const ISLAND_MIN_X = -104;
export const ISLAND_MAX_X = 96; // East beach transitions to ocean around x = 96
export const ISLAND_MIN_Z = -104;
export const ISLAND_MAX_Z = 104;

export const ROAD_WIDTH = 14;
export const ROAD_HALF = ROAD_WIDTH / 2;

/** Major avenue center coordinates (both X-running and Z-running avenues) */
export const ROAD_X_CENTERS = [-58, 0, 58] as const;
export const ROAD_Z_CENTERS = [-58, 0, 58] as const;

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  supercar: {
    kind: 'supercar',
    name: 'Solara GT',
    mass: 1350,
    maxSpeed: 42,
    reverseSpeed: 14,
    accel: 28,
    brake: 38,
    turnRate: 2.35,
    grip: 7.5,
    driftGrip: 2.0,
    maxHealth: 100,
    halfWidth: 1.15,
    halfLength: 2.35,
    color: 0xff5a6e,
    accentColor: 0xffd166,
  },
  muscle: {
    kind: 'muscle',
    name: 'Sabre Coast',
    mass: 1650,
    maxSpeed: 36,
    reverseSpeed: 13,
    accel: 24,
    brake: 34,
    turnRate: 2.15,
    grip: 6.4,
    driftGrip: 1.75,
    maxHealth: 120,
    halfWidth: 1.18,
    halfLength: 2.4,
    color: 0x2ec4b6,
    accentColor: 0xfff3d6,
  },
  sedan: {
    kind: 'sedan',
    name: 'Oceanic Coupe',
    mass: 1500,
    maxSpeed: 28,
    reverseSpeed: 11,
    accel: 18,
    brake: 28,
    turnRate: 2.0,
    grip: 7.0,
    driftGrip: 2.2,
    maxHealth: 95,
    halfWidth: 1.08,
    halfLength: 2.2,
    color: 0xf4a261,
    accentColor: 0x264653,
  },
  patrol: {
    kind: 'patrol',
    name: 'VCPD Patrol',
    mass: 1750,
    maxSpeed: 34,
    reverseSpeed: 13,
    accel: 23,
    brake: 34,
    turnRate: 2.2,
    grip: 7.2,
    driftGrip: 2.2,
    maxHealth: 110,
    halfWidth: 1.12,
    halfLength: 2.3,
    color: 0x161a2b,
    accentColor: 0xf8fafc,
  },
  interceptor: {
    kind: 'interceptor',
    name: 'VCPD Interceptor',
    mass: 1550,
    maxSpeed: 41,
    reverseSpeed: 14,
    accel: 28,
    brake: 38,
    turnRate: 2.5,
    grip: 7.8,
    driftGrip: 2.0,
    maxHealth: 100,
    halfWidth: 1.14,
    halfLength: 2.32,
    color: 0x111827,
    accentColor: 0x38bdf8,
  },
  enforcer: {
    kind: 'enforcer',
    name: 'VCPD Enforcer',
    mass: 2700,
    maxSpeed: 31,
    reverseSpeed: 11,
    accel: 19,
    brake: 30,
    turnRate: 1.75,
    grip: 6.8,
    driftGrip: 2.6,
    maxHealth: 175,
    halfWidth: 1.32,
    halfLength: 2.65,
    color: 0x1e2433,
    accentColor: 0xf59e0b,
  },
};

export interface DistrictSpawn {
  id: DistrictId;
  label: string;
  tagline: string;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  carX: number;
  carZ: number;
  carHeading: number;
  carKind: VehicleKind;
}

/**
 * Every spawn sits on an open 14m avenue facing tall skyline landmarks
 * (never facing a wall) with the hero car parked right beside the player.
 */
export const DISTRICT_SPAWNS: Record<DistrictId, DistrictSpawn> = {
  ocean_drive: {
    id: 'ocean_drive',
    label: 'Ocean Drive',
    tagline: 'Pastel Art Deco strip along the palm boardwalk',
    playerX: 55.0,
    playerZ: 31.2,
    playerHeading: Math.PI, // Facing north (-Z) along Ocean Drive toward towers & neon strip
    carX: 58.2,
    carZ: 30.0,
    carHeading: Math.PI,
    carKind: 'supercar',
  },
  downtown: {
    id: 'downtown',
    label: 'Downtown Core',
    tagline: 'Glass high-rises and wide express avenues',
    playerX: -3.0,
    playerZ: 31.2,
    playerHeading: Math.PI,
    carX: 0.2,
    carZ: 30.0,
    carHeading: Math.PI,
    carKind: 'supercar',
  },
  marina: {
    id: 'marina',
    label: 'Solara Marina',
    tagline: 'Sunset boardwalk, yacht docks, and coastal jump',
    playerX: 26.8,
    playerZ: 61.4,
    playerHeading: -Math.PI / 2, // Facing east (+X) toward marina pier & bay
    carX: 28.0,
    carZ: 58.2,
    carHeading: -Math.PI / 2,
    carKind: 'muscle',
  },
};

export const PAY_SPRAY_ZONE: PaySprayZone = {
  x: -29,
  z: 29,
  radius: 6.5,
  heading: 0,
};

export const STUNT_RAMPS: StuntRamp[] = [
  {
    id: 'ramp_ocean_promenade',
    name: 'Ocean Breeze Launch',
    x: 58,
    z: -24,
    width: 6.4,
    length: 12,
    height: 3.1,
    heading: Math.PI, // Ascends toward -Z
  },
  {
    id: 'ramp_marina_pier',
    name: 'Marina Bay Leap',
    x: 26,
    z: 58,
    width: 6.4,
    length: 12,
    height: 3.2,
    heading: Math.PI / 2, // Ascends toward +X
  },
];

export const MISSION_STARTERS: Array<{
  id: string;
  type: 'checkpoint_blitz' | 'contraband_drop' | 'stunt_run';
  x: number;
  z: number;
  label: string;
}> = [
  {
    id: 'starter_blitz',
    type: 'checkpoint_blitz',
    x: 58,
    z: 6,
    label: 'Ocean Drive Blitz',
  },
  {
    id: 'starter_contraband',
    type: 'contraband_drop',
    x: 0,
    z: -16,
    label: 'Downtown Contraband Run',
  },
  {
    id: 'starter_stunt',
    type: 'stunt_run',
    x: 58,
    z: -4,
    label: 'Coastal Stunt Run',
  },
];

function makeBuilding(
  id: string,
  cx: number,
  cz: number,
  w: number,
  d: number,
  height: number,
  district: DistrictId,
  style: BuildingSpec['style'],
  color: number,
  accentColor: number,
  neonColor?: number,
): BuildingSpec {
  return {
    id,
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
    height,
    district,
    style,
    color,
    accentColor,
    hasNeonSign: neonColor !== undefined,
    neonColor,
  };
}

/**
 * Buildings occupy the four interior city quadrants between the 14m-wide roads
 * at X = [-58, 0, 58] and Z = [-58, 0, 58], plus westside edge blocks.
 * Minimum 6m sidewalk buffer from every road edge keeps avenues wide and clean.
 */
export const CITY_BUILDINGS: BuildingSpec[] = [
  // NE Quadrant (x: 13..45, z: -45..-13) — Art Deco Ocean Drive Hotels
  makeBuilding('hotel_colony', 36, -34, 15, 16, 15, 'ocean_drive', 'art_deco', 0xfff1e0, 0x2ec4b6, 0x2ec4b6),
  makeBuilding('hotel_solara', 36, -18, 14, 10, 12, 'ocean_drive', 'hotel', 0xffc6b8, 0xff5a6e, 0xff5a6e),
  makeBuilding('tower_palm_plaza', 19, -30, 12, 16, 26, 'downtown', 'skyscraper', 0xd8e4f0, 0xf4a261, 0xffb703),
  makeBuilding('club_flamingo', 19, -17, 11, 8, 10, 'ocean_drive', 'art_deco', 0xffd6e0, 0xff7096, 0xff7096),

  // SE Quadrant (x: 13..45, z: 13..45) — Ocean Drive South & Boutique Strip
  makeBuilding('hotel_verona', 36, 20, 14, 12, 13, 'ocean_drive', 'art_deco', 0xdbf3ec, 0x16a39a, 0x2ec4b6),
  makeBuilding('hotel_coral', 36, 36, 15, 13, 16, 'ocean_drive', 'hotel', 0xffe4c4, 0xff6b6b, 0xff9f1c),
  makeBuilding('plaza_marina_view', 19, 24, 12, 14, 21, 'marina', 'hotel', 0xe8edf2, 0x3b82f6),
  makeBuilding('marina_boathouse', 19, 39, 13, 10, 9, 'marina', 'pier_hut', 0xf6e6d0, 0x0ea5e9),

  // NW Quadrant (x: -45..-13, z: -45..-13) — Downtown Financial Skyline (tall landmarks!)
  makeBuilding('spire_solara_one', -20, -24, 14, 14, 46, 'downtown', 'skyscraper', 0x2c3b55, 0x67e8f9, 0x38bdf8),
  makeBuilding('spire_leonida', -38, -22, 13, 14, 34, 'downtown', 'skyscraper', 0x3d4860, 0xfbbf24),
  makeBuilding('spire_meridian', -22, -40, 15, 11, 38, 'downtown', 'skyscraper', 0x273449, 0xfb7185, 0xf43f5e),
  makeBuilding('downtown_gallery', -39, -39, 12, 12, 18, 'downtown', 'art_deco', 0xf5e9dc, 0xe76f51),

  // SW Quadrant (x: -45..-13, z: 13..45) — Leaves center (-29, 29) OPEN for Pay & Spray!
  makeBuilding('west_arcade', -41, 18, 9, 10, 14, 'downtown', 'art_deco', 0xf3e5d8, 0x2a9d8f),
  makeBuilding('harbor_condos', -17, 18, 10, 10, 24, 'downtown', 'skyscraper', 0x36455e, 0x38bdf8),
  makeBuilding('marina_lofts', -17, 40, 11, 10, 18, 'marina', 'hotel', 0xfce7d6, 0xf97316),
  makeBuilding('customs_depot', -41, 40, 10, 10, 12, 'marina', 'hotel', 0xdbe7e4, 0x0f766e),

  // North Skyline Backdrop Blocks (z: -92..-72) — Tall coastal skyline silhouette
  makeBuilding('north_tower_a', -30, -82, 16, 14, 42, 'downtown', 'skyscraper', 0x243045, 0xf59e0b, 0xfbbf24),
  makeBuilding('north_tower_b', 28, -82, 16, 14, 32, 'ocean_drive', 'hotel', 0xffe8d6, 0xff5a6e, 0xff5a6e),
  makeBuilding('north_resort', 76, -34, 12, 16, 13, 'ocean_drive', 'art_deco', 0xfff5e9, 0x2ec4b6),

  // Westside Blocks (x: -88..-72)
  makeBuilding('west_tower_a', -80, -28, 14, 18, 28, 'downtown', 'skyscraper', 0x334155, 0x38bdf8),
  makeBuilding('west_hotel_b', -80, 28, 14, 16, 17, 'downtown', 'art_deco', 0xfae1dd, 0xf4a261),

  // Beach Lifeguard Towers (East Sand Strip x: 84, out of road!)
  makeBuilding('lifeguard_north', 84, -18, 3.6, 3.6, 5.2, 'ocean_drive', 'lifeguard', 0xfff7ed, 0xef4444),
  makeBuilding('lifeguard_south', 84, 26, 3.6, 3.6, 5.2, 'ocean_drive', 'lifeguard', 0xfff7ed, 0x06b6d4),
];

export function isOnRoad(x: number, z: number): boolean {
  for (const rx of ROAD_X_CENTERS) {
    if (Math.abs(x - rx) <= ROAD_HALF && z >= -74 && z <= 74) return true;
  }
  for (const rz of ROAD_Z_CENTERS) {
    if (Math.abs(z - rz) <= ROAD_HALF && x >= -74 && x <= 74) return true;
  }
  return false;
}

export function getDistrictAt(x: number, z: number): string {
  if (x > 68) return 'Vice Beach';
  if (z > 42) return 'Solara Marina';
  if (x >= 26) return 'Ocean Drive';
  if (x < -46) return 'Westside Strip';
  return 'Downtown Core';
}

/**
 * Returns elevation contributed by a stunt ramp if (x, z) is on the ramp surface.
 */
export function getRampSurfaceAt(
  x: number,
  z: number,
  ramps: StuntRamp[] = STUNT_RAMPS,
): { height: number; slope: number; ramp: StuntRamp } | null {
  for (const ramp of ramps) {
    const dx = x - ramp.x;
    const dz = z - ramp.z;
    const fwdX = Math.sin(ramp.heading);
    const fwdZ = Math.cos(ramp.heading);
    const rightX = Math.cos(ramp.heading);
    const rightZ = -Math.sin(ramp.heading);

    const along = dx * fwdX + dz * fwdZ; // -length/2 (entry) .. +length/2 (crest)
    const across = dx * rightX + dz * rightZ;

    if (
      Math.abs(across) <= ramp.width / 2 &&
      along >= -ramp.length / 2 &&
      along <= ramp.length / 2
    ) {
      const t = (along + ramp.length / 2) / ramp.length; // 0..1
      return {
        height: t * ramp.height,
        slope: ramp.height / ramp.length,
        ramp,
      };
    }
  }
  return null;
}

export function groundHeightAt(x: number, z: number): number {
  const ramp = getRampSurfaceAt(x, z);
  if (ramp) return ramp.height;
  // Subtle sandy beach drop toward the east shoreline
  if (x > 74) {
    const t = Math.min(1, (x - 74) / 26);
    return -0.55 * t;
  }
  return 0;
}

export function isPointInWater(x: number, z: number): boolean {
  return x > ISLAND_MAX_X || x < ISLAND_MIN_X || z < ISLAND_MIN_Z || z > ISLAND_MAX_Z;
}

/**
 * Generates deterministic interactive 3D street physics props (hydrants, traffic cones,
 * beach umbrellas, breakaway gooseneck streetlamps, and marina cargo crates) that can be
 * rammed, launched, tumbled, and bounced with real 6-DOF rigid-body physics.
 */
export function createInitialDynamicProps(): DynamicPropState[] {
  const props: DynamicPropState[] = [];
  let idx = 0;

  const pushProp = (
    kind: DynamicPropState['kind'],
    x: number,
    z: number,
    color: number,
  ) => {
    const cfg =
      kind === 'hydrant'
        ? { radius: 0.42, halfHeight: 0.55, mass: 75, restitution: 0.35 }
        : kind === 'cone'
          ? { radius: 0.35, halfHeight: 0.42, mass: 12, restitution: 0.55 }
          : kind === 'umbrella'
            ? { radius: 0.55, halfHeight: 1.25, mass: 28, restitution: 0.42 }
            : kind === 'lamp'
              ? { radius: 0.32, halfHeight: 2.65, mass: 115, restitution: 0.25 }
              : { radius: 0.65, halfHeight: 0.6, mass: 45, restitution: 0.38 };

    const baseY = groundHeightAt(x, z);
    props.push({
      id: `prop_${kind}_${idx++}`,
      kind,
      x,
      y: baseY,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: (idx * 1.13) % (Math.PI * 2),
      rz: 0,
      avx: 0,
      avy: 0,
      avz: 0,
      radius: cfg.radius,
      halfHeight: cfg.halfHeight,
      mass: cfg.mass,
      restitution: cfg.restitution,
      knocked: false,
      sprayTimer: 0,
      color,
    });
  };

  // Ocean Drive & Downtown sidewalk fire hydrants (spray water fountains when smashed!)
  const hydrantSpots: Array<[number, number]> = [
    [50.2, 22],
    [50.2, -10],
    [50.2, -40],
    [65.6, 14],
    [65.6, -34],
    [7.8, 18],
    [-7.8, -18],
    [7.8, -46],
    [-50.2, 24],
    [-50.2, -24],
  ];
  for (const [hx, hz] of hydrantSpots) {
    pushProp('hydrant', hx, hz, 0xe63946);
  }

  // Street construction / stunt ramp approach traffic cones
  const coneSpots: Array<[number, number]> = [
    [53.4, -14],
    [53.4, -16.5],
    [62.6, -14],
    [62.6, -16.5],
    [16, 53.5],
    [18.5, 53.5],
    [16, 62.5],
    [18.5, 62.5],
    [51.5, 38],
    [51.5, 40.5],
  ];
  for (const [cx, cz] of coneSpots) {
    pushProp('cone', cx, cz, 0xff6b00);
  }

  // Vice Beach striped coastal beach umbrellas along the golden sand
  const umbrellaColors = [0xff5a6e, 0x2ec4b6, 0xffbe0b, 0x38bdf8, 0xfb7185];
  for (let i = 0; i < 10; i++) {
    const ux = 77 + (i % 2) * 5.2;
    const uz = -48 + i * 11;
    pushProp('umbrella', ux, uz, umbrellaColors[i % umbrellaColors.length]);
  }

  // Breakaway coastal gooseneck streetlamps along Ocean Drive (angled inward over the avenue)
  for (let z = -44; z <= 44; z += 22) {
    pushProp('lamp', 50.4, z, 0x2a3548);
    props[props.length - 1].ry = 0; // +X leans east over Ocean Drive
    pushProp('lamp', 65.6, z, 0x2a3548);
    props[props.length - 1].ry = Math.PI; // -X leans west over Ocean Drive
  }

  // Marina Pier wooden cargo crates
  const crateSpots: Array<[number, number]> = [
    [38, 65.2],
    [40, 65.5],
    [42, 65.2],
    [12, 65.4],
    [14, 65.1],
    [-22, 34],
    [-24, 34.4],
  ];
  for (const [cx, cz] of crateSpots) {
    pushProp('crate', cx, cz, 0xc28b59);
  }

  return props;
}
