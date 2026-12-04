import {
  Color3,
  Matrix,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Quaternion,
  type Scene,
  type ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector2,
  Vector3,
  VertexBuffer,
} from '@babylonjs/core';
import { hexToColor3 } from './meshes';
import type { BabylonTextureSet } from './textures';
import {
  CITY_BUILDINGS,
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
} from './worldData';

export interface BuiltCityRefs {
  waterMesh: Mesh;
  yachts: Array<{ node: TransformNode; baseY: number; phase: number }>;
  starterBeacons: Mesh[];
  activeBeaconMesh: Mesh;
  activeBeaconRing: Mesh;
}

/**
 * Generates a closed 2D rounded-rectangle perimeter for Streamline Moderne Art Deco hotels.
 */
function makeRoundedRectPerimeter(w: number, d: number, r: number, cornerSegs = 4): Vector2[] {
  const hw = w / 2;
  const hd = d / 2;
  const cr = Math.min(r, hw * 0.44, hd * 0.44);
  const pts: Vector2[] = [];

  const corners: Array<{ cx: number; cz: number; a0: number; a1: number }> = [
    { cx: hw - cr, cz: hd - cr, a0: 0, a1: Math.PI / 2 },
    { cx: -hw + cr, cz: hd - cr, a0: Math.PI / 2, a1: Math.PI },
    { cx: -hw + cr, cz: -hd + cr, a0: Math.PI, a1: Math.PI * 1.5 },
    { cx: hw - cr, cz: -hd + cr, a0: Math.PI * 1.5, a1: Math.PI * 2 },
  ];

  for (const c of corners) {
    for (let i = 0; i <= cornerSegs; i++) {
      const a = c.a0 + (c.a1 - c.a0) * (i / cornerSegs);
      pts.push(new Vector2(c.cx + Math.cos(a) * cr, c.cz + Math.sin(a) * cr));
    }
  }
  pts.push(pts[0].clone());
  return pts;
}

/**
 * Generates a closed chamfered-octagon perimeter for luxury Downtown glass skyscrapers.
 */
function makeOctagonPerimeter(w: number, d: number, cut: number): Vector2[] {
  const hw = w / 2;
  const hd = d / 2;
  const c = Math.min(cut, hw * 0.36, hd * 0.36);
  const pts = [
    new Vector2(hw - c, -hd),
    new Vector2(hw, -hd + c),
    new Vector2(hw, hd - c),
    new Vector2(hw - c, hd),
    new Vector2(-hw + c, hd),
    new Vector2(-hw, hd - c),
    new Vector2(-hw, -hd + c),
    new Vector2(-hw + c, -hd),
  ];
  pts.push(pts[0].clone());
  return pts;
}

/**
 * Builds a vertical architectural tower/hotel wall shell with exact world-meter
 * perimeter UVs so photographic architectural facades wrap around rounded corners
 * and chamfered skyscraper facets with zero distortion!
 */
function buildArchitecturalWallShell(
  name: string,
  ring: Vector2[],
  baseY: number,
  height: number,
  tileMetersU: number,
  tileMetersV: number,
  material: PBRMaterial,
  scene: Scene,
): Mesh {
  const bottomRow = ring.map((p) => new Vector3(p.x, baseY, p.y));
  const topRow = ring.map((p) => new Vector3(p.x, baseY + height, p.y));
  const wall = MeshBuilder.CreateRibbon(
    name,
    {
      pathArray: [bottomRow, topRow],
      closeArray: false,
      closePath: false,
      sideOrientation: Mesh.FRONTSIDE,
    },
    scene,
  );
  material.backFaceCulling = false;

  // Assign crisp upright world-meter architectural UVs matching exact vertex count (2 * ring.length)
  const cumLen: number[] = [0];
  for (let i = 1; i < ring.length; i++) {
    cumLen.push(cumLen[i - 1] + Vector2.Distance(ring[i - 1], ring[i]));
  }
  const uvs: number[] = [];
  for (let row = 0; row < 2; row++) {
    const v = row === 0 ? 0 : height / tileMetersV;
    for (let i = 0; i < ring.length; i++) {
      uvs.push(cumLen[i] / tileMetersU, v);
    }
  }
  wall.setVerticesData(VertexBuffer.UVKind, uvs, false);
  wall.createNormals(true);
  wall.material = material;
  return wall;
}

/**
 * Builds a flat architectural roof / cornice slab matching a closed 2D perimeter.
 */
function buildRoofSlab(
  name: string,
  ring: Vector2[],
  y: number,
  thickness: number,
  material: PBRMaterial,
  scene: Scene,
): Mesh {
  const centerTop = new Vector3(0, y + thickness, 0);
  const topRim = ring.map((p) => new Vector3(p.x, y + thickness, p.y));
  const botRim = ring.map((p) => new Vector3(p.x, y, p.y));
  const centerRow = ring.map(() => centerTop.clone());

  const slab = MeshBuilder.CreateRibbon(
    name,
    {
      pathArray: [botRim, topRim, centerRow],
      closeArray: false,
      closePath: false,
      sideOrientation: Mesh.DOUBLESIDE,
    },
    scene,
  );
  slab.createNormals(true);
  slab.material = material;
  return slab;
}

/**
 * Builds the entire photorealistic Solara Vice coastal world in pure Babylon.js:
 * - Photorealistic 360 golden-hour sunset sky dome
 * - Shimmering PBR ocean with animated wave normal map reflecting the real sunset sky
 * - Real travertine stone sidewalks, wind-rippled golden beach sand, and aggregate asphalt boulevards
 * - Rounded Streamline Moderne Art Deco hotels & chamfered glass curtain-wall skyscrapers
 * - Organic curved-trunk coconut palms with fibrous bark, coconuts, and glossy arched fronds
 * - Luxury pointed-bow coastal yachts with teak decks, stainless bow rails & radar arches
 */
export function buildSculptedCoastalCity(
  scene: Scene,
  textures: BabylonTextureSet,
  shadowGen: ShadowGenerator | null,
): BuiltCityRefs {
  const addShadow = (m: Mesh) => {
    if (shadowGen) shadowGen.addShadowCaster(m, false);
    m.receiveShadows = true;
  };

  // 1. Photorealistic Golden-Hour Sunset Sky Dome
  const skyDome = MeshBuilder.CreateSphere(
    'skyDome',
    { diameter: 740, segments: 28, sideOrientation: Mesh.BACKSIDE },
    scene,
  );
  const skyMat = new StandardMaterial('skyDomeMat', scene);
  skyMat.emissiveTexture = textures.skyPanorama;
  skyMat.disableLighting = true;
  skyMat.fogEnabled = false;
  skyDome.material = skyMat;
  skyDome.isPickable = false;

  // 2. Shimmering PBR Coastal Ocean Plane reflecting real sunset IBL sky
  const waterMesh = MeshBuilder.CreateGround('ocean', { width: 820, height: 820 }, scene);
  waterMesh.position.y = -0.78;
  const waterMat = new PBRMaterial('oceanMat', scene);
  waterMat.albedoColor = new Color3(0.05, 0.27, 0.38);
  waterMat.metallic = 0.28;
  waterMat.roughness = 0.14;
  waterMat.bumpTexture = textures.waterNormal;
  waterMat.bumpTexture.level = 0.85;
  waterMesh.material = waterMat;

  // 3. Main City Island Slab with Real Travertine Coastal Sidewalk Pavers
  const islandW = ISLAND_MAX_X - ISLAND_MIN_X - 20;
  const islandD = ISLAND_MAX_Z - ISLAND_MIN_Z;
  const landMesh = MeshBuilder.CreateBox(
    'islandBase',
    { width: islandW, height: 1.4, depth: islandD },
    scene,
  );
  landMesh.position.set(ISLAND_MIN_X + islandW / 2, -0.7, 0);
  const landMat = new PBRMaterial('travertineMat', scene);
  landMat.albedoTexture = textures.travertinePaving;
  landMat.metallic = 0.04;
  landMat.roughness = 0.78;
  landMesh.material = landMat;
  landMesh.receiveShadows = true;

  // 4. Gently Sloped Vice Beach Golden Sand Strip (photorealistic wind-rippled sand!)
  const beachMesh = MeshBuilder.CreateGround(
    'viceBeach',
    { width: 32, height: islandD + 4 },
    scene,
  );
  beachMesh.position.set(86, -0.18, 0);
  beachMesh.rotation.z = -0.022;
  const beachMat = new PBRMaterial('sandMat', scene);
  beachMat.albedoTexture = textures.beachSand;
  beachMat.metallic = 0.02;
  beachMat.roughness = 0.9;
  beachMesh.material = beachMat;
  beachMesh.receiveShadows = true;

  // 5. Real Weathered Asphalt Boulevards with Crisp Painted Lane Markings
  const roadLen = 130;
  const nsRoadMat = new PBRMaterial('nsRoadMat', scene);
  const nsTex = textures.roadAlbedo;
  nsTex.vScale = 9;
  nsRoadMat.albedoTexture = nsTex;
  nsRoadMat.bumpTexture = textures.roadBump;
  nsRoadMat.bumpTexture.level = 0.32;
  nsRoadMat.metallic = 0.06;
  nsRoadMat.roughness = 0.76;

  for (const rx of ROAD_X_CENTERS) {
    const road = MeshBuilder.CreateGround(
      `roadX_${rx}`,
      { width: ROAD_WIDTH, height: roadLen },
      scene,
    );
    road.position.set(rx, 0.04, 0);
    road.material = nsRoadMat;
    road.receiveShadows = true;
  }

  for (const rz of ROAD_Z_CENTERS) {
    const road = MeshBuilder.CreateGround(
      `roadZ_${rz}`,
      { width: ROAD_WIDTH, height: roadLen },
      scene,
    );
    road.rotation.y = Math.PI / 2;
    road.position.set(0, 0.055, rz);
    road.material = nsRoadMat;
    road.receiveShadows = true;
  }

  // Real weathered asphalt intersection aprons
  const junctionMat = new PBRMaterial('junctionMat', scene);
  junctionMat.albedoTexture = textures.asphaltJunction;
  junctionMat.albedoColor = new Color3(0.75, 0.76, 0.8);
  junctionMat.bumpTexture = textures.roadBump;
  junctionMat.bumpTexture.level = 0.3;
  junctionMat.metallic = 0.05;
  junctionMat.roughness = 0.8;

  for (const rx of ROAD_X_CENTERS) {
    for (const rz of ROAD_Z_CENTERS) {
      const patch = MeshBuilder.CreateGround(
        `junc_${rx}_${rz}`,
        { width: ROAD_WIDTH + 0.2, height: ROAD_WIDTH + 0.2 },
        scene,
      );
      patch.position.set(rx, 0.072, rz);
      patch.material = junctionMat;
      patch.receiveShadows = true;
    }
  }

  // 6. Photorealistic Streamline Moderne Art Deco Hotels, Chamfered Glass Skyscrapers & Lifeguard Pavilions
  const sharedSkyscraperMat = new PBRMaterial('sharedGlassSkyscraper', scene);
  sharedSkyscraperMat.albedoTexture = textures.glassSkyscraper;
  sharedSkyscraperMat.albedoColor = Color3.White();
  sharedSkyscraperMat.emissiveTexture = textures.glassSkyscraper;
  sharedSkyscraperMat.emissiveColor = new Color3(0.36, 0.38, 0.42);
  sharedSkyscraperMat.metallic = 0.38;
  sharedSkyscraperMat.roughness = 0.16;
  sharedSkyscraperMat.clearCoat.isEnabled = true;
  sharedSkyscraperMat.clearCoat.intensity = 0.9;

  const sharedRoofConcrete = new PBRMaterial('roofConcrete', scene);
  sharedRoofConcrete.albedoColor = new Color3(0.84, 0.82, 0.79);
  sharedRoofConcrete.metallic = 0.05;
  sharedRoofConcrete.roughness = 0.84;

  const sharedSteelMat = new PBRMaterial('spireSteel', scene);
  sharedSteelMat.albedoColor = new Color3(0.86, 0.89, 0.92);
  sharedSteelMat.metallic = 0.88;
  sharedSteelMat.roughness = 0.2;

  for (const b of CITY_BUILDINGS) {
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;

    const group = new TransformNode(`bldg_${b.id}`, scene);
    group.position.set(cx, 0, cz);

    const accentMat = new PBRMaterial(`acc_${b.id}`, scene);
    accentMat.albedoColor = hexToColor3(b.accentColor);
    accentMat.metallic = 0.24;
    accentMat.roughness = 0.36;

    if (b.style === 'lifeguard') {
      // Sculpted Coastal Wooden Beach Lifeguard Station with hip roof & red life-buoy
      const woodMat = new PBRMaterial(`wood_${b.id}`, scene);
      woodMat.albedoColor = new Color3(0.56, 0.4, 0.28);
      woodMat.roughness = 0.82;

      for (const sx of [-1.25, 1.25]) {
        for (const sz of [-1.25, 1.25]) {
          const piling = MeshBuilder.CreateCylinder(
            `pil_${b.id}_${sx}_${sz}`,
            { diameterTop: 0.24, diameterBottom: 0.32, height: 2.6, tessellation: 10 },
            scene,
          );
          piling.position.set(sx, 1.25, sz);
          piling.rotation.z = sx > 0 ? 0.06 : -0.06;
          piling.material = woodMat;
          piling.parent = group;
        }
      }

      const deck = MeshBuilder.CreateBox(
        `deck_${b.id}`,
        { width: w, height: 0.24, depth: d },
        scene,
      );
      deck.position.y = 2.48;
      deck.material = woodMat;
      deck.parent = group;

      const kiosk = MeshBuilder.CreateCylinder(
        `kiosk_${b.id}`,
        { diameterTop: w * 0.78, diameterBottom: w * 0.86, height: 2.1, tessellation: 8 },
        scene,
      );
      kiosk.position.y = 3.6;
      kiosk.material = accentMat;
      kiosk.parent = group;
      addShadow(kiosk);

      const roof = MeshBuilder.CreateCylinder(
        `lRoof_${b.id}`,
        { diameterTop: 0.1, diameterBottom: w * 1.25, height: 1.25, tessellation: 8 },
        scene,
      );
      roof.position.y = 5.2;
      roof.material = sharedRoofConcrete;
      roof.parent = group;

      const buoyMat = new PBRMaterial(`buoy_${b.id}`, scene);
      buoyMat.albedoColor = new Color3(0.95, 0.24, 0.3);
      buoyMat.roughness = 0.4;
      const buoy = MeshBuilder.CreateTorus(
        `lBuoy_${b.id}`,
        { diameter: 0.68, thickness: 0.16, tessellation: 16 },
        scene,
      );
      buoy.position.set(-w * 0.44, 3.35, 0);
      buoy.rotation.z = Math.PI / 2;
      buoy.material = buoyMat;
      buoy.parent = group;
    } else if (b.style === 'skyscraper') {
      // Chamfered Octagonal Luxury Glass Curtain-Wall Skyscraper with Setback & Spire
      const baseRing = makeOctagonPerimeter(w, d, 2.2);
      const baseH = b.height * 0.76;
      const baseWall = buildArchitecturalWallShell(
        `skyBase_${b.id}`,
        baseRing,
        0,
        baseH,
        14,
        14,
        sharedSkyscraperMat,
        scene,
      );
      baseWall.parent = group;
      addShadow(baseWall);

      const midSlab = buildRoofSlab(`skyMid_${b.id}`, baseRing, baseH, 0.5, accentMat, scene);
      midSlab.parent = group;

      const upperRing = makeOctagonPerimeter(w * 0.76, d * 0.76, 1.7);
      const upperH = b.height * 0.26;
      const upperWall = buildArchitecturalWallShell(
        `skyTop_${b.id}`,
        upperRing,
        baseH + 0.4,
        upperH,
        12,
        12,
        sharedSkyscraperMat,
        scene,
      );
      upperWall.parent = group;
      addShadow(upperWall);

      const roofSlab = buildRoofSlab(
        `skyRoof_${b.id}`,
        upperRing,
        b.height + 0.2,
        0.6,
        sharedRoofConcrete,
        scene,
      );
      roofSlab.parent = group;

      // Rooftop mechanical crown & slender stainless steel spire
      const crown = MeshBuilder.CreateCylinder(
        `skyCrown_${b.id}`,
        { diameterTop: Math.min(w, d) * 0.46, diameterBottom: Math.min(w, d) * 0.58, height: 2.6, tessellation: 12 },
        scene,
      );
      crown.position.y = b.height + 1.8;
      crown.material = accentMat;
      crown.parent = group;

      if (b.height >= 32) {
        const spire = MeshBuilder.CreateCylinder(
          `spire_${b.id}`,
          { diameterTop: 0.14, diameterBottom: 0.72, height: 10.5, tessellation: 10 },
          scene,
        );
        spire.position.y = b.height + 8.0;
        spire.material = sharedSteelMat;
        spire.parent = group;
      }

      if (b.hasNeonSign && b.neonColor !== undefined) {
        const neonMat = new PBRMaterial(`neon_${b.id}`, scene);
        const col = hexToColor3(b.neonColor);
        neonMat.albedoColor = col;
        neonMat.emissiveColor = col;
        neonMat.emissiveIntensity = 1.9;
        const halo = MeshBuilder.CreateTorus(
          `halo_${b.id}`,
          { diameter: Math.min(w, d) * 0.76, thickness: 0.34, tessellation: 24 },
          scene,
        );
        halo.position.y = b.height + 0.9;
        halo.material = neonMat;
        halo.parent = group;
      }
    } else {
      // Photorealistic Streamline Moderne South Beach Art Deco Hotel
      const hotelMat = new PBRMaterial(`hotel_${b.id}`, scene);
      hotelMat.albedoTexture = textures.artDecoFacade;
      // Gently blend warm pastel tint with the real cream limestone stucco photograph
      const tint = hexToColor3(b.color);
      hotelMat.albedoColor = Color3.Lerp(Color3.White(), tint, 0.38);
      hotelMat.bumpTexture = textures.artDecoBump;
      hotelMat.bumpTexture.level = 0.28;
      hotelMat.metallic = 0.06;
      hotelMat.roughness = 0.66;

      const ring = makeRoundedRectPerimeter(w, d, 2.5, 4);
      const wall = buildArchitecturalWallShell(
        `hWall_${b.id}`,
        ring,
        0,
        b.height,
        13.5,
        12.5,
        hotelMat,
        scene,
      );
      wall.parent = group;
      addShadow(wall);

      const roof = buildRoofSlab(`hRoof_${b.id}`, ring, b.height, 0.45, sharedRoofConcrete, scene);
      roof.parent = group;

      // Wrap-around curved Streamline Moderne architectural brow awnings
      const browRing = makeRoundedRectPerimeter(w + 1.15, d + 1.15, 2.9, 4);
      const lowerBrow = buildRoofSlab(`lBrow_${b.id}`, browRing, 3.1, 0.55, accentMat, scene);
      lowerBrow.parent = group;
      const upperBrow = buildRoofSlab(`uBrow_${b.id}`, browRing, b.height - 0.3, 0.55, accentMat, scene);
      upperBrow.parent = group;

      // Cylindrical Art Deco Penthouse Turret + Cream Stucco Dome
      const turretR = Math.min(w, d) * 0.24;
      const turret = MeshBuilder.CreateCylinder(
        `tur_${b.id}`,
        { diameterTop: turretR * 2, diameterBottom: turretR * 2.2, height: 3.1, tessellation: 18 },
        scene,
      );
      turret.position.y = b.height + 1.8;
      turret.material = accentMat;
      turret.parent = group;

      const dome = MeshBuilder.CreateSphere(
        `dome_${b.id}`,
        { diameter: turretR * 2, slice: 0.5, segments: 16 },
        scene,
      );
      dome.position.y = b.height + 3.32;
      dome.material = sharedRoofConcrete;
      dome.parent = group;

      // Subtle glowing Art Deco neon architectural accent strip along roofline brow
      if (b.hasNeonSign && b.neonColor !== undefined) {
        const neonMat = new PBRMaterial(`hNeon_${b.id}`, scene);
        const col = hexToColor3(b.neonColor);
        neonMat.albedoColor = col;
        neonMat.emissiveColor = col;
        neonMat.emissiveIntensity = 1.9;
        const neonRing = makeRoundedRectPerimeter(w + 1.28, d + 1.28, 3.0, 4);
        const neonBand = buildArchitecturalWallShell(
          `hNeonBand_${b.id}`,
          neonRing,
          b.height - 0.14,
          0.22,
          10,
          1,
          neonMat,
          scene,
        );
        neonBand.parent = group;
      }
    }
  }

  // 7. Curved Tubular Steel Pay & Spray Arch (x = -29, z = 29)
  const psGroup = new TransformNode('paySpray', scene);
  psGroup.position.set(PAY_SPRAY_ZONE.x, 0, PAY_SPRAY_ZONE.z);
  const archSteel = new PBRMaterial('psSteel', scene);
  archSteel.albedoColor = new Color3(0.14, 0.19, 0.26);
  archSteel.metallic = 0.78;
  archSteel.roughness = 0.28;

  const cyanNeon = new PBRMaterial('psCyan', scene);
  cyanNeon.albedoColor = new Color3(0.14, 0.88, 0.96);
  cyanNeon.emissiveColor = new Color3(0.06, 0.82, 0.95);
  cyanNeon.emissiveIntensity = 2.0;

  const archPath: Vector3[] = [];
  for (let i = 0; i <= 18; i++) {
    const a = (i / 18) * Math.PI;
    archPath.push(new Vector3(Math.cos(a) * 5.2, 0.4 + Math.sin(a) * 5.4, 0));
  }
  const archTube = MeshBuilder.CreateTube(
    'psArch',
    { path: archPath, radius: 0.46, tessellation: 14 },
    scene,
  );
  archTube.material = archSteel;
  archTube.parent = psGroup;
  addShadow(archTube);

  const neonTube = MeshBuilder.CreateTube(
    'psNeonArch',
    {
      path: archPath.map((p) => new Vector3(p.x, p.y, 0.48)),
      radius: 0.16,
      tessellation: 10,
    },
    scene,
  );
  neonTube.material = cyanNeon;
  neonTube.parent = psGroup;

  const padRing = MeshBuilder.CreateTorus(
    'psPad',
    { diameter: 7.4, thickness: 0.35, tessellation: 28 },
    scene,
  );
  padRing.position.y = 0.08;
  padRing.scaling.y = 0.12;
  padRing.material = cyanNeon;
  padRing.parent = psGroup;

  // 8. Coastal Metallic Stunt Ramps with Hazard Chevron Deck
  const rampDeckMat = new PBRMaterial('rampDeckMat', scene);
  rampDeckMat.albedoTexture = textures.rampChevron;
  rampDeckMat.metallic = 0.22;
  rampDeckMat.roughness = 0.56;

  const rampSideMat = new PBRMaterial('rampSideMat', scene);
  rampSideMat.albedoColor = new Color3(0.92, 0.56, 0.12);
  rampSideMat.metallic = 0.48;
  rampSideMat.roughness = 0.38;

  for (const ramp of STUNT_RAMPS) {
    const rGroup = new TransformNode(`ramp_${ramp.id}`, scene);
    rGroup.position.set(ramp.x, 0, ramp.z);
    rGroup.rotation.y = ramp.heading;

    const hw = ramp.width / 2;
    const hl = ramp.length / 2;
    // Build smooth 3D wedge via Ribbon (left rail -> top slope -> right rail -> bottom)
    const leftProfile = [
      new Vector3(-hw, 0, -hl),
      new Vector3(-hw, 0, hl),
      new Vector3(-hw, ramp.height, hl),
      new Vector3(-hw, 0, -hl),
    ];
    const rightProfile = [
      new Vector3(hw, 0, -hl),
      new Vector3(hw, 0, hl),
      new Vector3(hw, ramp.height, hl),
      new Vector3(hw, 0, -hl),
    ];
    const wedge = MeshBuilder.CreateRibbon(
      `wedge_${ramp.id}`,
      { pathArray: [leftProfile, rightProfile], sideOrientation: Mesh.DOUBLESIDE },
      scene,
    );
    wedge.createNormals(true);
    wedge.material = rampSideMat;
    wedge.parent = rGroup;
    addShadow(wedge);

    // Side end caps for solid real-world steel ramp look
    for (const sx of [-hw, hw]) {
      const cap = MeshBuilder.CreateRibbon(
        `rcap_${ramp.id}_${sx}`,
        {
          pathArray: [
            [new Vector3(sx, 0, -hl), new Vector3(sx, 0, hl)],
            [new Vector3(sx, 0, -hl), new Vector3(sx, ramp.height, hl)],
          ],
          sideOrientation: Mesh.DOUBLESIDE,
        },
        scene,
      );
      cap.createNormals(true);
      cap.material = rampSideMat;
      cap.parent = rGroup;
    }

    const slopeLen = Math.hypot(ramp.length, ramp.height);
    const slopeAngle = Math.atan2(ramp.height, ramp.length);
    const deck = MeshBuilder.CreateGround(
      `rdeck_${ramp.id}`,
      { width: ramp.width - 0.25, height: slopeLen },
      scene,
    );
    deck.position.set(0, ramp.height * 0.5 + 0.05, 0);
    deck.rotation.x = -slopeAngle;
    deck.material = rampDeckMat;
    deck.parent = rGroup;
  }

  // 9. Marina Timber Boardwalk Pier & Luxury Pointed-Bow Speed Yachts
  const pierWoodMat = new PBRMaterial('pierWood', scene);
  pierWoodMat.albedoColor = new Color3(0.48, 0.34, 0.23);
  pierWoodMat.roughness = 0.84;
  const pier = MeshBuilder.CreateBox('marinaPier', { width: 36, height: 0.55, depth: 9 }, scene);
  pier.position.set(98, 0.25, 58);
  pier.material = pierWoodMat;
  pier.receiveShadows = true;

  for (let bx = 84; bx <= 114; bx += 6) {
    for (const bz of [53.8, 62.2]) {
      const bollard = MeshBuilder.CreateCylinder(
        `bol_${bx}_${bz}`,
        { diameterTop: 0.36, diameterBottom: 0.44, height: 1.35, tessellation: 10 },
        scene,
      );
      bollard.position.set(bx, 0.45, bz);
      bollard.material = pierWoodMat;
    }
  }

  const yachtHullMat = new PBRMaterial('yachtHull', scene);
  yachtHullMat.albedoColor = new Color3(0.97, 0.96, 0.94);
  yachtHullMat.metallic = 0.14;
  yachtHullMat.roughness = 0.16;
  yachtHullMat.clearCoat.isEnabled = true;
  yachtHullMat.clearCoat.intensity = 1.0;

  const yachtGlassMat = new PBRMaterial('yachtGlass', scene);
  yachtGlassMat.albedoColor = new Color3(0.06, 0.13, 0.22);
  yachtGlassMat.metallic = 0.92;
  yachtGlassMat.roughness = 0.06;

  const yachtBlueMat = new PBRMaterial('yachtBlue', scene);
  yachtBlueMat.albedoColor = new Color3(0.06, 0.56, 0.86);
  yachtBlueMat.metallic = 0.35;
  yachtBlueMat.roughness = 0.25;

  const yachts: BuiltCityRefs['yachts'] = [];
  const yachtDefs: Array<[number, number, number, number]> = [
    [108, 45, 0.25, 0.0],
    [114, 71, -0.35, 1.7],
    [106, -12, 0.12, 3.1],
    [118, 20, -0.18, 4.4],
  ];

  yachtDefs.forEach(([bx, bz, rot, phase], yi) => {
    const boat = new TransformNode(`yacht_${yi}`, scene);
    boat.position.set(bx, -0.15, bz);
    boat.rotation.y = rot;

    // Lofted 3D V-hull luxury cruiser (pointed bow -> flared beam -> flat transom)
    const zStations = [4.6, 3.2, 1.4, -0.8, -2.6, -3.6];
    const widths = [0.04, 1.05, 1.55, 1.62, 1.52, 1.4];
    const keelYs = [0.5, -0.32, -0.42, -0.38, -0.3, -0.22];
    const gunwaleYs = [1.05, 0.92, 0.84, 0.78, 0.74, 0.72];

    const hullRows: Vector3[][] = zStations.map((z, idx) => {
      const w = widths[idx];
      const ky = keelYs[idx];
      const gy = gunwaleYs[idx];
      return [
        new Vector3(0, ky, z),
        new Vector3(-w * 0.72, (ky + gy) * 0.45, z),
        new Vector3(-w, gy, z),
        new Vector3(0, gy + 0.06, z),
        new Vector3(w, gy, z),
        new Vector3(w * 0.72, (ky + gy) * 0.45, z),
        new Vector3(0, ky, z),
      ];
    });
    const hull = MeshBuilder.CreateRibbon(
      `yHull_${yi}`,
      { pathArray: hullRows, closePath: true, sideOrientation: Mesh.DOUBLESIDE },
      scene,
    );
    hull.createNormals(true);
    hull.material = yachtHullMat;
    hull.parent = boat;

    const cabin = MeshBuilder.CreateSphere(
      `yCab_${yi}`,
      { diameterX: 2.0, diameterY: 1.15, diameterZ: 3.4, segments: 12 },
      scene,
    );
    cabin.position.set(0, 1.05, -0.45);
    cabin.material = yachtGlassMat;
    cabin.parent = boat;

    const radarPath: Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI;
      radarPath.push(new Vector3(Math.cos(a) * 1.15, 0.9 + Math.sin(a) * 1.15, -1.25 - Math.sin(a) * 0.25));
    }
    const radarArch = MeshBuilder.CreateTube(
      `yArch_${yi}`,
      { path: radarPath, radius: 0.085, tessellation: 10 },
      scene,
    );
    radarArch.material = yachtBlueMat;
    radarArch.parent = boat;

    yachts.push({ node: boat, baseY: -0.15, phase });
  });

  // 10. Real-World Curved Coconut Palms (Fibrous Bark Tube + Coconuts + 8 Arched Glossy Fronds using ThinInstances!)
  const palmCoords: Array<[number, number]> = [];
  for (let z = -64; z <= 64; z += 16) {
    palmCoords.push([67.5, z]);
    palmCoords.push([48.5, z]);
    if (Math.abs(z) > 10) {
      palmCoords.push([9.5, z]);
      palmCoords.push([-9.5, z]);
    }
  }
  for (let x = -50; x <= 50; x += 20) {
    palmCoords.push([x, 67.5]);
    palmCoords.push([x, -67.5]);
  }

  // Sweeping curved coconut palm trunk with natural organic taper
  const trunkPts: Vector3[] = [];
  const trunkSegs = 12;
  for (let i = 0; i <= trunkSegs; i++) {
    const t = i / trunkSegs;
    trunkPts.push(new Vector3(Math.pow(t, 1.55) * 1.45, t * 8.5, Math.pow(t, 1.4) * 0.35));
  }
  const trunkMaster = MeshBuilder.CreateTube(
    'palmTrunkMaster',
    {
      path: trunkPts,
      radiusFunction: (i) => {
        const t = i / trunkSegs;
        return 0.33 * (1 - t * 0.56);
      },
      tessellation: 9,
      sideOrientation: Mesh.DOUBLESIDE,
    },
    scene,
  );
  const trunkMat = new PBRMaterial('palmBarkMat', scene);
  trunkMat.albedoTexture = textures.palmBark;
  trunkMat.metallic = 0.02;
  trunkMat.roughness = 0.88;
  trunkMaster.material = trunkMat;

  const cocoMaster = MeshBuilder.CreateSphere('cocoMaster', { diameter: 0.36, segments: 8 }, scene);
  const cocoMat = new PBRMaterial('cocoMat', scene);
  cocoMat.albedoColor = new Color3(0.36, 0.22, 0.12);
  cocoMat.roughness = 0.72;
  cocoMaster.material = cocoMat;

  // Sculpted arched palm frond blade with central spine V-fold (3-point curved cross section!)
  const frondRows: Vector3[][] = [];
  const fSegs = 8;
  for (let i = 0; i <= fSegs; i++) {
    const t = i / fSegs;
    const z = t * 3.6;
    const width = Math.sin(Math.pow(t, 0.75) * Math.PI) * 0.52;
    const spineY = -0.14 * z * z + 0.42 * z;
    const edgeDroop = spineY - width * 0.34;
    frondRows.push([
      new Vector3(-width, edgeDroop, z),
      new Vector3(0, spineY, z),
      new Vector3(width, edgeDroop, z),
    ]);
  }
  const frondMaster = MeshBuilder.CreateRibbon(
    'palmFrondMaster',
    { pathArray: frondRows, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  frondMaster.createNormals(true);
  const frondMat = new PBRMaterial('palmFrondMat', scene);
  frondMat.albedoColor = new Color3(0.18, 0.56, 0.28);
  frondMat.metallic = 0.04;
  frondMat.roughness = 0.44;
  frondMat.clearCoat.isEnabled = true;
  frondMat.clearCoat.intensity = 0.25;
  frondMaster.material = frondMat;

  const trunkTopLocal = trunkPts[trunkPts.length - 1];
  const frondsPerTree = 8;
  const trunkMatrices = new Float32Array(palmCoords.length * 16);
  const cocoMatrices = new Float32Array(palmCoords.length * 3 * 16);
  const frondMatrices = new Float32Array(palmCoords.length * frondsPerTree * 16);

  const tmpMat = new Matrix();
  const tmpScale = new Vector3();
  const tmpPos = new Vector3();
  const tmpQuat = new Quaternion();

  let cocoIdx = 0;
  let frondIdx = 0;

  palmCoords.forEach(([px, pz], idx) => {
    const s = 0.88 + ((idx * 17) % 28) * 0.01;
    const yaw = (idx * 1.61) % (Math.PI * 2);
    Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, tmpQuat);
    tmpScale.set(s, s, s);
    tmpPos.set(px, 0, pz);
    Matrix.ComposeToRef(tmpScale, tmpQuat, tmpPos, tmpMat);
    tmpMat.copyToArray(trunkMatrices, idx * 16);

    // Exact world-space crown anchor at tip of curved palm trunk
    const topRot = Vector3.TransformCoordinates(trunkTopLocal.scale(s), Matrix.RotationY(yaw));
    const topX = px + topRot.x;
    const topY = topRot.y;
    const topZ = pz + topRot.z;

    for (let c = 0; c < 3; c++) {
      const ca = yaw + (c / 3) * Math.PI * 2;
      tmpPos.set(topX + Math.cos(ca) * 0.22 * s, topY - 0.16 * s, topZ + Math.sin(ca) * 0.22 * s);
      Matrix.ComposeToRef(tmpScale, tmpQuat, tmpPos, tmpMat);
      tmpMat.copyToArray(cocoMatrices, cocoIdx * 16);
      cocoIdx += 1;
    }

    for (let f = 0; f < frondsPerTree; f++) {
      const angle = yaw + (f / frondsPerTree) * Math.PI * 2 + (idx % 2) * 0.2;
      const pitch = 0.12 + (f % 2) * 0.22;
      Quaternion.RotationYawPitchRollToRef(angle, pitch, 0, tmpQuat);
      tmpPos.set(topX, topY, topZ);
      Matrix.ComposeToRef(tmpScale, tmpQuat, tmpPos, tmpMat);
      tmpMat.copyToArray(frondMatrices, frondIdx * 16);
      frondIdx += 1;
    }
  });

  trunkMaster.thinInstanceSetBuffer('matrix', trunkMatrices, 16, true);
  cocoMaster.thinInstanceSetBuffer('matrix', cocoMatrices, 16, true);
  frondMaster.thinInstanceSetBuffer('matrix', frondMatrices, 16, true);

  // 11. Mission Starter Beacons + Active Checkpoint Beacon
  const starterMat = new StandardMaterial('starterBeaconMat', scene);
  starterMat.emissiveColor = new Color3(1.0, 0.76, 0.08);
  starterMat.alpha = 0.34;
  starterMat.disableLighting = true;
  starterMat.backFaceCulling = false;

  const starterBeacons: Mesh[] = [];
  for (const ms of MISSION_STARTERS) {
    const beam = MeshBuilder.CreateCylinder(
      `ms_${ms.id}`,
      { diameter: 2.2, height: 18, tessellation: 18 },
      scene,
    );
    beam.position.set(ms.x, 9, ms.z);
    beam.material = starterMat;
    starterBeacons.push(beam);
  }

  const activeMat = new StandardMaterial('activeBeaconMat', scene);
  activeMat.emissiveColor = new Color3(1.0, 0.34, 0.44);
  activeMat.alpha = 0.4;
  activeMat.disableLighting = true;
  activeMat.backFaceCulling = false;

  const activeBeaconMesh = MeshBuilder.CreateCylinder(
    'activeBeacon',
    { diameter: 5.2, height: 28, tessellation: 20 },
    scene,
  );
  activeBeaconMesh.material = activeMat;
  activeBeaconMesh.isVisible = false;

  const ringMat = new StandardMaterial('activeRingMat', scene);
  ringMat.emissiveColor = new Color3(1.0, 0.84, 0.38);
  ringMat.disableLighting = true;

  const activeBeaconRing = MeshBuilder.CreateTorus(
    'activeRing',
    { diameter: 6.8, thickness: 0.55, tessellation: 28 },
    scene,
  );
  activeBeaconRing.scaling.y = 0.15;
  activeBeaconRing.material = ringMat;
  activeBeaconRing.isVisible = false;

  return {
    waterMesh,
    yachts,
    starterBeacons,
    activeBeaconMesh,
    activeBeaconRing,
  };
}
