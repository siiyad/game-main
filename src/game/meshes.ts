import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  type Scene,
  type ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { BabylonTextureSet } from './textures';
import type { DynamicPropKind, VehicleKind } from './types';

export interface VehicleRig {
  root: TransformNode;
  bodyGroup: TransformNode;
  paintMaterial: PBRMaterial;
  frontWheelPivots: TransformNode[];
  wheelSuspensionPivots: TransformNode[]; // [FL, FR, RL, RR]
  wheelBaseY: number;
  wheels: TransformNode[];
  nitroFlames: Mesh[];
  sirenRed?: PBRMaterial;
  sirenBlue?: PBRMaterial;
  telegraphMat?: PBRMaterial;
  dispose: () => void;
}

export interface CharacterRig {
  root: TransformNode;
  body: TransformNode;
  torsoGroup: TransformNode;
  leftArm: TransformNode;
  leftForearm: TransformNode;
  rightArm: TransformNode;
  rightForearm: TransformNode;
  leftLeg: TransformNode;
  leftCalf: TransformNode;
  rightLeg: TransformNode;
  rightCalf: TransformNode;
  torsoMat: PBRMaterial;
  dispose: () => void;
}

export function hexToColor3(hex: number): Color3 {
  return Color3.FromInts((hex >> 16) & 255, (hex >> 8) & 255, hex & 255);
}

interface BodyStation {
  z: number;
  halfW: number; // max body width at beltline/fender
  lowerW: number; // tucked sill width
  topW: number; // crown/roof width
  bottomY: number;
  beltY: number;
  topY: number;
  shoulderBulge: number; // extra curvature at shoulder/fender
}

/**
 * Generates a Blender-style compound-curvature 3D lofted automotive shell
 * using smooth multi-station cross-section curves (MeshBuilder.CreateRibbon).
 * Every fender flare, hood dome, door waist pinch, and tumblehome roof flows in 3D!
 */
function buildLoftedCarShell(
  name: string,
  kind: VehicleKind,
  scene: Scene,
): Mesh {
  let stations: BodyStation[];

  if (kind === 'supercar') {
    // Low-slung exotic Miami GT convertible with wide flared haunches & pinched waist
    stations = [
      { z: 2.34, halfW: 0.72, lowerW: 0.68, topW: 0.56, bottomY: 0.24, beltY: 0.34, topY: 0.42, shoulderBulge: 0.04 },
      { z: 2.18, halfW: 0.94, lowerW: 0.84, topW: 0.76, bottomY: 0.22, beltY: 0.46, topY: 0.56, shoulderBulge: 0.08 },
      { z: 1.75, halfW: 1.04, lowerW: 0.9, topW: 0.84, bottomY: 0.22, beltY: 0.66, topY: 0.72, shoulderBulge: 0.1 },
      { z: 1.32, halfW: 1.07, lowerW: 0.92, topW: 0.86, bottomY: 0.23, beltY: 0.75, topY: 0.78, shoulderBulge: 0.11 }, // front fender crest
      { z: 0.85, halfW: 1.0, lowerW: 0.88, topW: 0.84, bottomY: 0.23, beltY: 0.76, topY: 0.8, shoulderBulge: 0.07 },
      { z: 0.35, halfW: 0.96, lowerW: 0.86, topW: 0.84, bottomY: 0.23, beltY: 0.77, topY: 0.79, shoulderBulge: 0.06 }, // waist pinch
      { z: -0.35, halfW: 0.99, lowerW: 0.88, topW: 0.86, bottomY: 0.23, beltY: 0.79, topY: 0.81, shoulderBulge: 0.07 },
      { z: -0.95, halfW: 1.08, lowerW: 0.94, topW: 0.88, bottomY: 0.24, beltY: 0.85, topY: 0.88, shoulderBulge: 0.12 }, // muscular rear haunch
      { z: -1.48, halfW: 1.09, lowerW: 0.95, topW: 0.88, bottomY: 0.25, beltY: 0.87, topY: 0.9, shoulderBulge: 0.11 },
      { z: -1.96, halfW: 1.01, lowerW: 0.88, topW: 0.82, bottomY: 0.28, beltY: 0.82, topY: 0.86, shoulderBulge: 0.07 },
      { z: -2.24, halfW: 0.86, lowerW: 0.78, topW: 0.72, bottomY: 0.34, beltY: 0.68, topY: 0.76, shoulderBulge: 0.04 },
      { z: -2.28, halfW: 0.66, lowerW: 0.64, topW: 0.56, bottomY: 0.36, beltY: 0.54, topY: 0.62, shoulderBulge: 0.02 },
    ];
  } else if (kind === 'enforcer') {
    // Heavy sculpted armored tactical SUV with chamfered nose & tall sloped cab
    stations = [
      { z: 2.42, halfW: 0.94, lowerW: 0.86, topW: 0.76, bottomY: 0.44, beltY: 0.72, topY: 0.94, shoulderBulge: 0.04 },
      { z: 2.18, halfW: 1.12, lowerW: 1.0, topW: 0.96, bottomY: 0.42, beltY: 1.06, topY: 1.16, shoulderBulge: 0.07 },
      { z: 1.32, halfW: 1.15, lowerW: 1.02, topW: 0.98, bottomY: 0.42, beltY: 1.14, topY: 1.22, shoulderBulge: 0.08 },
      { z: 0.95, halfW: 1.13, lowerW: 1.02, topW: 0.96, bottomY: 0.42, beltY: 1.18, topY: 1.26, shoulderBulge: 0.06 },
      { z: 0.52, halfW: 1.13, lowerW: 1.02, topW: 0.86, bottomY: 0.42, beltY: 1.2, topY: 1.88, shoulderBulge: 0.06 }, // A-pillar top
      { z: -0.6, halfW: 1.14, lowerW: 1.03, topW: 0.88, bottomY: 0.42, beltY: 1.22, topY: 1.9, shoulderBulge: 0.06 },
      { z: -1.78, halfW: 1.14, lowerW: 1.03, topW: 0.86, bottomY: 0.43, beltY: 1.22, topY: 1.86, shoulderBulge: 0.06 },
      { z: -2.2, halfW: 1.08, lowerW: 0.98, topW: 0.82, bottomY: 0.46, beltY: 1.14, topY: 1.48, shoulderBulge: 0.04 },
      { z: -2.34, halfW: 0.88, lowerW: 0.82, topW: 0.72, bottomY: 0.48, beltY: 0.9, topY: 1.08, shoulderBulge: 0.02 },
    ];
  } else if (kind === 'muscle') {
    // Classic widebody fastback muscle coupe with long sculpted hood & sweeping roofline
    stations = [
      { z: 2.34, halfW: 0.84, lowerW: 0.78, topW: 0.7, bottomY: 0.3, beltY: 0.56, topY: 0.72, shoulderBulge: 0.05 },
      { z: 2.1, halfW: 1.02, lowerW: 0.9, topW: 0.88, bottomY: 0.28, beltY: 0.78, topY: 0.86, shoulderBulge: 0.08 },
      { z: 1.38, halfW: 1.05, lowerW: 0.92, topW: 0.9, bottomY: 0.28, beltY: 0.84, topY: 0.92, shoulderBulge: 0.09 },
      { z: 0.75, halfW: 1.01, lowerW: 0.9, topW: 0.88, bottomY: 0.28, beltY: 0.86, topY: 0.94, shoulderBulge: 0.06 },
      { z: 0.18, halfW: 1.01, lowerW: 0.9, topW: 0.72, bottomY: 0.28, beltY: 0.88, topY: 1.4, shoulderBulge: 0.06 }, // raked windshield crest
      { z: -0.68, halfW: 1.04, lowerW: 0.92, topW: 0.7, bottomY: 0.29, beltY: 0.9, topY: 1.39, shoulderBulge: 0.08 },
      { z: -1.45, halfW: 1.07, lowerW: 0.94, topW: 0.76, bottomY: 0.3, beltY: 0.92, topY: 1.12, shoulderBulge: 0.1 }, // fastback slope
      { z: -2.05, halfW: 1.0, lowerW: 0.88, topW: 0.82, bottomY: 0.32, beltY: 0.86, topY: 0.94, shoulderBulge: 0.06 },
      { z: -2.26, halfW: 0.82, lowerW: 0.76, topW: 0.68, bottomY: 0.36, beltY: 0.66, topY: 0.76, shoulderBulge: 0.03 },
    ];
  } else {
    // Sleek modern grand tourer / VCPD Interceptor / luxury coastal sedan
    stations = [
      { z: 2.28, halfW: 0.78, lowerW: 0.72, topW: 0.64, bottomY: 0.28, beltY: 0.48, topY: 0.6, shoulderBulge: 0.05 },
      { z: 2.02, halfW: 0.98, lowerW: 0.86, topW: 0.82, bottomY: 0.27, beltY: 0.7, topY: 0.8, shoulderBulge: 0.08 },
      { z: 1.3, halfW: 1.02, lowerW: 0.9, topW: 0.86, bottomY: 0.27, beltY: 0.8, topY: 0.88, shoulderBulge: 0.09 },
      { z: 0.78, halfW: 0.99, lowerW: 0.88, topW: 0.84, bottomY: 0.27, beltY: 0.84, topY: 0.91, shoulderBulge: 0.06 },
      { z: 0.24, halfW: 0.99, lowerW: 0.88, topW: 0.7, bottomY: 0.27, beltY: 0.86, topY: 1.4, shoulderBulge: 0.06 },
      { z: -0.78, halfW: 1.0, lowerW: 0.89, topW: 0.68, bottomY: 0.28, beltY: 0.88, topY: 1.38, shoulderBulge: 0.07 },
      { z: -1.48, halfW: 1.02, lowerW: 0.9, topW: 0.8, bottomY: 0.29, beltY: 0.9, topY: 0.98, shoulderBulge: 0.08 },
      { z: -2.02, halfW: 0.95, lowerW: 0.84, topW: 0.78, bottomY: 0.31, beltY: 0.84, topY: 0.9, shoulderBulge: 0.05 },
      { z: -2.22, halfW: 0.76, lowerW: 0.7, topW: 0.62, bottomY: 0.35, beltY: 0.62, topY: 0.72, shoulderBulge: 0.03 },
    ];
  }

  // Convert each station into a smooth 15-point closed lateral ring (left sill -> top crown -> right sill -> floor)
  const pathArray: Vector3[][] = stations.map((st) => {
    const midY = (st.bottomY + st.beltY) * 0.52;
    const crownMidY = st.topY + (st.topY - st.beltY > 0.25 ? 0.04 : 0.025);
    const upperShoulderY = st.beltY + (st.topY - st.beltY) * 0.38;
    const upperShoulderW = st.halfW * 0.65 + st.topW * 0.35;

    return [
      new Vector3(0, st.bottomY, st.z),
      new Vector3(-st.lowerW, st.bottomY + 0.02, st.z),
      new Vector3(-(st.halfW + st.shoulderBulge * 0.4), midY, st.z),
      new Vector3(-(st.halfW + st.shoulderBulge), st.beltY, st.z),
      new Vector3(-upperShoulderW, upperShoulderY, st.z),
      new Vector3(-st.topW, st.topY - 0.03, st.z),
      new Vector3(-st.topW * 0.45, crownMidY, st.z),
      new Vector3(0, crownMidY + 0.012, st.z),
      new Vector3(st.topW * 0.45, crownMidY, st.z),
      new Vector3(st.topW, st.topY - 0.03, st.z),
      new Vector3(upperShoulderW, upperShoulderY, st.z),
      new Vector3(st.halfW + st.shoulderBulge, st.beltY, st.z),
      new Vector3(st.halfW + st.shoulderBulge * 0.4, midY, st.z),
      new Vector3(st.lowerW, st.bottomY + 0.02, st.z),
      new Vector3(0, st.bottomY, st.z),
    ];
  });

  const mesh = MeshBuilder.CreateRibbon(
    name,
    {
      pathArray,
      closeArray: false,
      closePath: true,
      sideOrientation: Mesh.DOUBLESIDE,
    },
    scene,
  );
  mesh.createNormals(true);
  return mesh;
}

/**
 * Builds a real-world deep-dish automotive wheel assembly:
 * - Sculpted Lathe rubber tire with curved sidewalls & tread crown
 * - Brushed forged alloy rim barrel
 * - Ventilated steel brake disc rotor + crimson Brembo brake caliper
 * - 5-spoke split alloy star + lug hub cap
 */
function buildRealWorldWheel(
  name: string,
  radius: number,
  width: number,
  tireMat: PBRMaterial,
  alloyMat: PBRMaterial,
  rotorMat: PBRMaterial,
  caliperMat: PBRMaterial,
  scene: Scene,
): TransformNode {
  const wheelNode = new TransformNode(name, scene);
  const hw = width * 0.5;
  const rimR = radius * 0.65;

  // Lathe revolves around Y axis -> rotate Z by PI/2 so axle runs along X!
  const tireProfile = [
    new Vector3(rimR * 0.96, -hw * 0.86, 0),
    new Vector3(radius * 0.88, -hw, 0),
    new Vector3(radius * 0.985, -hw * 0.86, 0),
    new Vector3(radius, -hw * 0.55, 0),
    new Vector3(radius, hw * 0.55, 0),
    new Vector3(radius * 0.985, hw * 0.86, 0),
    new Vector3(radius * 0.88, hw, 0),
    new Vector3(rimR * 0.96, hw * 0.86, 0),
    new Vector3(rimR * 0.92, 0, 0),
  ];
  const tire = MeshBuilder.CreateLathe(
    `${name}_tire`,
    { shape: tireProfile, tessellation: 24, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  tire.rotation.z = Math.PI / 2;
  tire.material = tireMat;
  tire.parent = wheelNode;

  // Deep-dish forged alloy barrel
  const rimBarrel = MeshBuilder.CreateCylinder(
    `${name}_rim`,
    { diameter: rimR * 2.02, height: width * 0.86, tessellation: 20 },
    scene,
  );
  rimBarrel.rotation.z = Math.PI / 2;
  rimBarrel.material = alloyMat;
  rimBarrel.parent = wheelNode;

  // Ventilated brake rotor disc inside the rim
  const rotor = MeshBuilder.CreateCylinder(
    `${name}_rotor`,
    { diameter: rimR * 1.48, height: width * 0.25, tessellation: 18 },
    scene,
  );
  rotor.rotation.z = Math.PI / 2;
  rotor.material = rotorMat;
  rotor.parent = wheelNode;

  // Crimson performance brake caliper mounted inside rim
  const caliper = MeshBuilder.CreateBox(
    `${name}_caliper`,
    { width: width * 0.42, height: rimR * 0.58, depth: rimR * 0.34 },
    scene,
  );
  caliper.position.set(0, rimR * 0.38, -rimR * 0.42);
  caliper.material = caliperMat;
  caliper.parent = wheelNode;

  // 5-Spoke Sculpted Forged Alloy Star
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spoke = MeshBuilder.CreateBox(
      `${name}_sp_${i}`,
      { width: width * 0.92, height: rimR * 0.92, depth: radius * 0.095 },
      scene,
    );
    spoke.rotation.x = a;
    spoke.position.set(0, Math.cos(a) * rimR * 0.46, Math.sin(a) * rimR * 0.46);
    spoke.material = alloyMat;
    spoke.parent = wheelNode;
  }

  // Center lug cap
  const hub = MeshBuilder.CreateCylinder(
    `${name}_hub`,
    { diameter: radius * 0.32, height: width * 0.98, tessellation: 12 },
    scene,
  );
  hub.rotation.z = Math.PI / 2;
  hub.material = caliperMat;
  hub.parent = wheelNode;

  return wheelNode;
}

export function buildVehicleRig(
  id: string,
  kind: VehicleKind,
  colorHex: number,
  accentHex: number,
  textures: BabylonTextureSet,
  scene: Scene,
  shadowGen: ShadowGenerator | null,
): VehicleRig {
  const root = new TransformNode(`veh_${id}`, scene);
  const bodyGroup = new TransformNode(`vehBody_${id}`, scene);
  bodyGroup.parent = root;

  const isEnforcer = kind === 'enforcer';
  const isSupercar = kind === 'supercar';
  const isPolice = kind === 'patrol' || kind === 'interceptor' || kind === 'enforcer';

  // Automotive metallic clearcoat PBR paint (reflects golden sunset HDRI!)
  const paintMaterial = new PBRMaterial(`paint_${id}`, scene);
  paintMaterial.albedoColor = hexToColor3(colorHex);
  paintMaterial.metallic = isEnforcer ? 0.32 : 0.72;
  paintMaterial.roughness = isEnforcer ? 0.48 : 0.2;
  paintMaterial.clearCoat.isEnabled = !isEnforcer;
  paintMaterial.clearCoat.intensity = 1.0;
  paintMaterial.clearCoat.roughness = 0.06;

  const accentMat = new PBRMaterial(`accent_${id}`, scene);
  accentMat.albedoColor = hexToColor3(accentHex);
  accentMat.metallic = 0.42;
  accentMat.roughness = 0.28;

  const carbonMat = new PBRMaterial(`carbon_${id}`, scene);
  carbonMat.albedoTexture = textures.carbonFiber;
  carbonMat.metallic = 0.35;
  carbonMat.roughness = 0.34;
  carbonMat.clearCoat.isEnabled = true;
  carbonMat.clearCoat.intensity = 0.65;

  const chromeMat = new PBRMaterial(`chrome_${id}`, scene);
  chromeMat.albedoColor = new Color3(0.92, 0.94, 0.97);
  chromeMat.metallic = 0.96;
  chromeMat.roughness = 0.1;

  const darkMetalMat = new PBRMaterial(`darkMetal_${id}`, scene);
  darkMetalMat.albedoColor = new Color3(0.08, 0.09, 0.12);
  darkMetalMat.metallic = 0.4;
  darkMetalMat.roughness = 0.55;

  const glassMat = new PBRMaterial(`glass_${id}`, scene);
  glassMat.albedoColor = new Color3(0.06, 0.11, 0.19);
  glassMat.metallic = 0.92;
  glassMat.roughness = 0.06;
  glassMat.alpha = isSupercar ? 0.68 : 0.95;

  const headlightMat = new PBRMaterial(`hl_${id}`, scene);
  headlightMat.albedoColor = new Color3(1, 0.98, 0.9);
  headlightMat.emissiveColor = new Color3(1.0, 0.9, 0.68);
  headlightMat.emissiveIntensity = 1.8;
  headlightMat.roughness = 0.1;

  const taillightMat = new PBRMaterial(`tl_${id}`, scene);
  taillightMat.albedoColor = new Color3(0.95, 0.12, 0.2);
  taillightMat.emissiveColor = new Color3(1.0, 0.1, 0.18);
  taillightMat.emissiveIntensity = 2.0;
  taillightMat.roughness = 0.15;

  const addShadow = (m: Mesh) => {
    if (shadowGen) {
      shadowGen.addShadowCaster(m, false);
    }
    m.receiveShadows = true;
  };

  // 1. Compound-Curvature Lofted 3D Automotive Body Shell
  const shell = buildLoftedCarShell(`shell_${id}`, kind, scene);
  shell.material = paintMaterial;
  shell.parent = bodyGroup;
  addShadow(shell);

  const bodyW = isEnforcer ? 2.24 : isSupercar ? 2.12 : 2.02;
  const frontZ = isEnforcer ? 2.42 : isSupercar ? 2.32 : kind === 'muscle' ? 2.34 : 2.28;
  const rearZ = isEnforcer ? -2.33 : isSupercar ? -2.26 : kind === 'muscle' ? -2.25 : -2.21;

  // 2. Aerodynamic Carbon Front Splitter, Side Skirts & Rear Finned Diffuser
  const frontSplitter = MeshBuilder.CreateBox(
    `split_${id}`,
    { width: bodyW * 0.82, height: 0.07, depth: 0.32 },
    scene,
  );
  frontSplitter.position.set(0, isEnforcer ? 0.44 : 0.22, frontZ - 0.04);
  frontSplitter.material = carbonMat;
  frontSplitter.parent = bodyGroup;

  // Front recessed radiator intake grille
  const grille = MeshBuilder.CreateBox(
    `grille_${id}`,
    { width: bodyW * 0.56, height: isEnforcer ? 0.34 : 0.2, depth: 0.14 },
    scene,
  );
  grille.position.set(0, isEnforcer ? 0.78 : 0.42, frontZ - 0.02);
  grille.material = darkMetalMat;
  grille.parent = bodyGroup;

  // Side aerodynamic rocker skirts
  for (const sx of [-bodyW * 0.46, bodyW * 0.46]) {
    const skirt = MeshBuilder.CreateBox(
      `skirt_${id}_${sx}`,
      { width: 0.09, height: 0.08, depth: 2.15 },
      scene,
    );
    skirt.position.set(sx, isEnforcer ? 0.42 : 0.24, 0);
    skirt.material = carbonMat;
    skirt.parent = bodyGroup;
  }

  // Rear carbon diffuser with 4 vertical aero fins
  const diffuser = MeshBuilder.CreateBox(
    `diff_${id}`,
    { width: bodyW * 0.76, height: 0.18, depth: 0.24 },
    scene,
  );
  diffuser.position.set(0, isEnforcer ? 0.46 : 0.32, rearZ + 0.03);
  diffuser.material = carbonMat;
  diffuser.parent = bodyGroup;

  for (const fx of [-0.42, -0.16, 0.16, 0.42]) {
    const fin = MeshBuilder.CreateBox(
      `fin_${id}_${fx}`,
      { width: 0.03, height: 0.16, depth: 0.28 },
      scene,
    );
    fin.position.set(fx, isEnforcer ? 0.45 : 0.31, rearZ - 0.01);
    fin.material = darkMetalMat;
    fin.parent = bodyGroup;
  }

  // 3. Real-World Rear License Plate (`SOLARA COAST · VCE 06`)
  const plateMat = new StandardMaterial(`plateMat_${id}`, scene);
  plateMat.diffuseTexture = textures.licensePlate;
  plateMat.specularColor = new Color3(0.25, 0.25, 0.25);
  const plate = MeshBuilder.CreateBox(
    `plate_${id}`,
    { width: 0.46, height: 0.21, depth: 0.03 },
    scene,
  );
  plate.position.set(0, isEnforcer ? 0.78 : 0.51, rearZ - 0.06);
  plate.material = plateMat;
  plate.parent = bodyGroup;

  // 4. Sculpted Oval Projector Headlights, Full-Width LED Taillight Bar & Quad/Dual Chrome Exhausts
  for (const sx of [-bodyW * 0.32, bodyW * 0.32]) {
    // Headlight lens housing
    const hlHousing = MeshBuilder.CreateSphere(
      `hl_${id}_${sx}`,
      { diameterX: 0.46, diameterY: 0.18, diameterZ: 0.24, segments: 10 },
      scene,
    );
    hlHousing.position.set(sx, isEnforcer ? 0.92 : 0.56, frontZ - 0.1);
    hlHousing.material = headlightMat;
    hlHousing.parent = bodyGroup;

    // Chrome exhaust tips (twin dual-bore on supercar/muscle!)
    const offsets = isSupercar ? [-0.09, 0.09] : [0];
    for (const ox of offsets) {
      const pipe = MeshBuilder.CreateCylinder(
        `exh_${id}_${sx}_${ox}`,
        { diameter: 0.11, height: 0.32, tessellation: 12 },
        scene,
      );
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(sx * 0.72 + ox, isEnforcer ? 0.44 : 0.33, rearZ - 0.05);
      pipe.material = chromeMat;
      pipe.parent = bodyGroup;

      const bore = MeshBuilder.CreateCylinder(
        `bore_${id}_${sx}_${ox}`,
        { diameter: 0.08, height: 0.34, tessellation: 10 },
        scene,
      );
      bore.rotation.x = Math.PI / 2;
      bore.position.set(sx * 0.72 + ox, isEnforcer ? 0.44 : 0.33, rearZ - 0.055);
      bore.material = darkMetalMat;
      bore.parent = bodyGroup;
    }
  }

  // Sculpted Ruby LED Rear Taillight Bar + Dark Smoked Fascia Housing
  const tailPanel = MeshBuilder.CreateBox(
    `tailPanel_${id}`,
    { width: bodyW * 0.78, height: 0.18, depth: 0.1 },
    scene,
  );
  tailPanel.position.set(0, isEnforcer ? 0.96 : 0.67, rearZ + 0.02);
  tailPanel.material = darkMetalMat;
  tailPanel.parent = bodyGroup;

  const tailLed = MeshBuilder.CreateCapsule(
    `tailLed_${id}`,
    { radius: 0.048, height: bodyW * 0.72, tessellation: 12 },
    scene,
  );
  tailLed.rotation.z = Math.PI / 2;
  tailLed.position.set(0, isEnforcer ? 0.96 : 0.68, rearZ - 0.03);
  tailLed.material = taillightMat;
  tailLed.parent = bodyGroup;

  // 5. Sculpted Side Wing Mirrors on Stalks
  for (const sx of [-1, 1]) {
    const stalk = MeshBuilder.CreateCylinder(
      `mStalk_${id}_${sx}`,
      { diameter: 0.045, height: 0.2, tessellation: 8 },
      scene,
    );
    stalk.rotation.z = sx * -0.9;
    stalk.position.set(sx * (bodyW * 0.48), isEnforcer ? 1.24 : 0.88, 0.54);
    stalk.material = darkMetalMat;
    stalk.parent = bodyGroup;

    const mirrorCap = MeshBuilder.CreateSphere(
      `mCap_${id}_${sx}`,
      { diameterX: 0.24, diameterY: 0.12, diameterZ: 0.16, segments: 10 },
      scene,
    );
    mirrorCap.position.set(sx * (bodyW * 0.56), isEnforcer ? 1.3 : 0.94, 0.52);
    mirrorCap.material = paintMaterial;
    mirrorCap.parent = bodyGroup;
  }

  // 6. Cabin Detailing: Convertible Open Cockpit vs Closed Glass Greenhouse
  if (isSupercar) {
    const leatherMat = new PBRMaterial(`leather_${id}`, scene);
    leatherMat.albedoColor = new Color3(0.24, 0.1, 0.12);
    leatherMat.metallic = 0.05;
    leatherMat.roughness = 0.68;

    const dashMat = new PBRMaterial(`dash_${id}`, scene);
    dashMat.albedoColor = new Color3(0.09, 0.1, 0.13);
    dashMat.metallic = 0.1;
    dashMat.roughness = 0.62;

    // Dark recessed convertible cockpit interior tub
    const tub = MeshBuilder.CreateBox(
      `tub_${id}`,
      { width: 1.54, height: 0.12, depth: 1.48 },
      scene,
    );
    tub.position.set(0, 0.76, -0.14);
    tub.material = dashMat;
    tub.parent = bodyGroup;

    // Sculpted dashboard & center console tunnel
    const dash = MeshBuilder.CreateBox(
      `dash_${id}`,
      { width: 1.52, height: 0.24, depth: 0.46 },
      scene,
    );
    dash.position.set(0, 0.88, 0.48);
    dash.material = dashMat;
    dash.parent = bodyGroup;

    const consoleTunnel = MeshBuilder.CreateBox(
      `console_${id}`,
      { width: 0.22, height: 0.22, depth: 1.25 },
      scene,
    );
    consoleTunnel.position.set(0, 0.84, -0.1);
    consoleTunnel.material = carbonMat;
    consoleTunnel.parent = bodyGroup;

    // Glowing digital instrument cluster behind driver steering wheel
    const gaugeMat = new PBRMaterial(`gauge_${id}`, scene);
    gaugeMat.albedoColor = new Color3(0.1, 0.85, 1.0);
    gaugeMat.emissiveColor = new Color3(0.15, 0.9, 1.0);
    gaugeMat.emissiveIntensity = 1.4;
    const gauges = MeshBuilder.CreateBox(
      `gauges_${id}`,
      { width: 0.34, height: 0.1, depth: 0.04 },
      scene,
    );
    gauges.position.set(0.38, 0.97, 0.3);
    gauges.material = gaugeMat;
    gauges.parent = bodyGroup;

    // 3-Spoke Leather Steering Wheel
    const wheelRing = MeshBuilder.CreateTorus(
      `sWheel_${id}`,
      { diameter: 0.34, thickness: 0.042, tessellation: 18 },
      scene,
    );
    wheelRing.position.set(0.38, 0.98, 0.18);
    wheelRing.rotation.x = 1.1;
    wheelRing.material = dashMat;
    wheelRing.parent = bodyGroup;

    // Twin Bolstered Racing Bucket Seats + Chrome Roll Hoops
    for (const sx of [-0.4, 0.4]) {
      const seatBack = MeshBuilder.CreateCapsule(
        `seat_${id}_${sx}`,
        { radius: 0.18, height: 0.58, tessellation: 10 },
        scene,
      );
      seatBack.position.set(sx, 1.02, -0.46);
      seatBack.rotation.x = -0.22;
      seatBack.scaling.set(1.22, 1, 0.56);
      seatBack.material = leatherMat;
      seatBack.parent = bodyGroup;

      const headrest = MeshBuilder.CreateSphere(
        `hrest_${id}_${sx}`,
        { diameterX: 0.25, diameterY: 0.24, diameterZ: 0.17, segments: 10 },
        scene,
      );
      headrest.position.set(sx, 1.32, -0.56);
      headrest.material = leatherMat;
      headrest.parent = bodyGroup;

      // Polished aluminum U-arch roll-over hoop rising cleanly behind each headrest
      const hoopPath: Vector3[] = [];
      for (let hi = 0; hi <= 10; hi++) {
        const ha = (hi / 10) * Math.PI;
        hoopPath.push(
          new Vector3(sx + Math.cos(ha) * 0.18, 0.84 + Math.sin(ha) * 0.34, -0.78),
        );
      }
      const hoop = MeshBuilder.CreateTube(
        `hoop_${id}_${sx}`,
        { path: hoopPath, radius: 0.028, tessellation: 10 },
        scene,
      );
      hoop.material = chromeMat;
      hoop.parent = bodyGroup;
    }

    // Compound-Curved Tinted Convertible Windshield + Brushed A-Pillars
    const wsRows: Vector3[][] = [];
    for (let r = 0; r <= 4; r++) {
      const t = r / 4;
      const y = 0.8 + t * 0.44;
      const z = 0.72 - t * 0.44;
      const halfW = 0.86 - t * 0.14;
      const row: Vector3[] = [];
      for (let c = 0; c <= 8; c++) {
        const u = (c / 8) * 2 - 1; // -1..1
        const x = u * halfW;
        const curveZ = z - u * u * 0.14;
        row.push(new Vector3(x, y, curveZ));
      }
      wsRows.push(row);
    }
    const windshield = MeshBuilder.CreateRibbon(
      `ws_${id}`,
      { pathArray: wsRows, sideOrientation: Mesh.DOUBLESIDE },
      scene,
    );
    windshield.material = glassMat;
    windshield.parent = bodyGroup;

    // Solid Sculpted Carbon Fiber Aerodynamic Rear GT Wing + Endplates
    const gtWing = MeshBuilder.CreateBox(
      `wing_${id}`,
      { width: 1.94, height: 0.055, depth: 0.34 },
      scene,
    );
    gtWing.position.set(0, 1.18, -1.96);
    gtWing.rotation.x = 0.1;
    gtWing.material = carbonMat;
    gtWing.parent = bodyGroup;

    // Wing endplates & pylons
    for (const sx of [-0.97, 0.97]) {
      const ep = MeshBuilder.CreateBox(
        `ep_${id}_${sx}`,
        { width: 0.035, height: 0.2, depth: 0.38 },
        scene,
      );
      ep.position.set(sx, 1.16, -1.96);
      ep.material = carbonMat;
      ep.parent = bodyGroup;
    }
    for (const sx of [-0.52, 0.52]) {
      const pylon = MeshBuilder.CreateBox(
        `pylon_${id}_${sx}`,
        { width: 0.045, height: 0.34, depth: 0.16 },
        scene,
      );
      pylon.position.set(sx, 1.0, -1.94);
      pylon.rotation.x = 0.24;
      pylon.material = darkMetalMat;
      pylon.parent = bodyGroup;
    }
  } else {
    // Closed Coupe / Sedan / Police / Enforcer: Sleek tinted wrap-around glass canopy
    const glassZ = isEnforcer ? -0.45 : -0.35;
    const glassY = isEnforcer ? 1.54 : 1.16;
    const glassL = isEnforcer ? 2.85 : kind === 'muscle' ? 2.15 : 2.1;
    const glassH = isEnforcer ? 0.56 : 0.42;
    const glassW = isEnforcer ? 1.98 : 1.66;

    const glassCanopy = MeshBuilder.CreateSphere(
      `gCan_${id}`,
      { diameterX: glassW, diameterY: glassH * 1.45, diameterZ: glassL, segments: 12 },
      scene,
    );
    glassCanopy.position.set(0, glassY - 0.02, glassZ);
    glassCanopy.material = glassMat;
    glassCanopy.parent = bodyGroup;

    if (kind === 'muscle') {
      // Sculpted V8 hood power-bulge scoop
      const scoop = MeshBuilder.CreateCapsule(
        `scoop_${id}`,
        { radius: 0.16, height: 0.92, tessellation: 10 },
        scene,
      );
      scoop.rotation.x = Math.PI / 2;
      scoop.scaling.set(1.75, 0.45, 1);
      scoop.position.set(0, 0.96, 1.18);
      scoop.material = carbonMat;
      scoop.parent = bodyGroup;
    }

    if (isPolice && !isEnforcer) {
      // Contrasting crisp VCPD white doors stripe
      const doorWrap = MeshBuilder.CreateBox(
        `vcpdDoor_${id}`,
        { width: bodyW + 0.04, height: 0.44, depth: 1.46 },
        scene,
      );
      doorWrap.position.set(0, 0.64, -0.22);
      doorWrap.material = accentMat;
      doorWrap.parent = bodyGroup;
    }
  }

  // 7. Enforcer Heavy Tubular Steel Push-Bar & Amber Warning Telegraph
  let telegraphMat: PBRMaterial | undefined;
  if (isEnforcer) {
    const barPts = [
      new Vector3(-0.92, 0.48, 2.52),
      new Vector3(-0.84, 1.08, 2.58),
      new Vector3(0.84, 1.08, 2.58),
      new Vector3(0.92, 0.48, 2.52),
    ];
    const bullbar = MeshBuilder.CreateTube(
      `bull_${id}`,
      { path: barPts, radius: 0.068, tessellation: 10 },
      scene,
    );
    bullbar.material = darkMetalMat;
    bullbar.parent = bodyGroup;

    telegraphMat = new PBRMaterial(`tele_${id}`, scene);
    telegraphMat.albedoColor = new Color3(1.0, 0.65, 0.05);
    telegraphMat.emissiveColor = new Color3(1.0, 0.45, 0.0);
    telegraphMat.emissiveIntensity = 0.35;
    const teleBar = MeshBuilder.CreateCapsule(
      `teleBar_${id}`,
      { radius: 0.06, height: 1.25, tessellation: 8 },
      scene,
    );
    teleBar.rotation.z = Math.PI / 2;
    teleBar.position.set(0, 1.15, 2.56);
    teleBar.material = telegraphMat;
    teleBar.parent = bodyGroup;
  }

  // 8. Streamlined Police Roof LED Lightbar
  let sirenRed: PBRMaterial | undefined;
  let sirenBlue: PBRMaterial | undefined;
  if (isPolice) {
    const barY = isEnforcer ? 1.98 : 1.48;
    const barZ = isEnforcer ? 0.08 : -0.22;

    sirenRed = new PBRMaterial(`sRed_${id}`, scene);
    sirenRed.albedoColor = new Color3(1, 0.16, 0.26);
    sirenRed.emissiveColor = new Color3(1, 0.1, 0.22);
    sirenRed.emissiveIntensity = 2.4;

    sirenBlue = new PBRMaterial(`sBlue_${id}`, scene);
    sirenBlue.albedoColor = new Color3(0.2, 0.72, 1.0);
    sirenBlue.emissiveColor = new Color3(0.08, 0.65, 1.0);
    sirenBlue.emissiveIntensity = 2.4;

    const redPod = MeshBuilder.CreateCapsule(
      `redPod_${id}`,
      { radius: 0.075, height: 0.48, tessellation: 10 },
      scene,
    );
    redPod.rotation.z = Math.PI / 2;
    redPod.position.set(-0.3, barY, barZ);
    redPod.material = sirenRed;
    redPod.parent = bodyGroup;

    const bluePod = MeshBuilder.CreateCapsule(
      `bluePod_${id}`,
      { radius: 0.075, height: 0.48, tessellation: 10 },
      scene,
    );
    bluePod.rotation.z = Math.PI / 2;
    bluePod.position.set(0.3, barY, barZ);
    bluePod.material = sirenBlue;
    bluePod.parent = bodyGroup;
  }

  // 9. Twin Nitro Exhaust Plasma Cones
  const nitroFlames: Mesh[] = [];
  const flameMat = new StandardMaterial(`flameMat_${id}`, scene);
  flameMat.emissiveColor = new Color3(0.22, 0.95, 1.0);
  flameMat.diffuseColor = new Color3(0.4, 0.98, 1.0);
  flameMat.alpha = 0.85;
  flameMat.disableLighting = true;

  for (const sx of [-bodyW * 0.22, bodyW * 0.22]) {
    const flame = MeshBuilder.CreateCylinder(
      `flame_${id}_${sx}`,
      { diameterTop: 0.02, diameterBottom: 0.24, height: 0.95, tessellation: 10 },
      scene,
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(sx, isEnforcer ? 0.44 : 0.33, rearZ - 0.56);
    flame.material = flameMat;
    flame.isVisible = false;
    flame.parent = bodyGroup;
    nitroFlames.push(flame);
  }

  // 10. Four Real-World Deep-Dish Forged Alloy Wheels on Independent 4-Corner Suspension Pivots
  const tireMat = new PBRMaterial(`tire_${id}`, scene);
  tireMat.albedoColor = new Color3(0.08, 0.085, 0.1);
  tireMat.metallic = 0.04;
  tireMat.roughness = 0.86;

  const rotorMat = new PBRMaterial(`rotor_${id}`, scene);
  rotorMat.albedoColor = new Color3(0.68, 0.7, 0.74);
  rotorMat.metallic = 0.85;
  rotorMat.roughness = 0.34;

  const caliperMat = new PBRMaterial(`caliper_${id}`, scene);
  caliperMat.albedoColor = new Color3(0.9, 0.14, 0.18);
  caliperMat.metallic = 0.55;
  caliperMat.roughness = 0.25;

  const wheelR = isEnforcer ? 0.49 : 0.38;
  const wheelW = isEnforcer ? 0.35 : 0.3;
  const wheelZFront = isEnforcer ? 1.48 : 1.38;
  const wheelZRear = isEnforcer ? -1.46 : -1.38;
  const wheelX = bodyW * 0.47;

  const frontWheelPivots: TransformNode[] = [];
  const wheelSuspensionPivots: TransformNode[] = [];
  const wheels: TransformNode[] = [];

  const coords: Array<[number, number, boolean, string]> = [
    [-wheelX, wheelZFront, true, 'FL'],
    [wheelX, wheelZFront, true, 'FR'],
    [-wheelX, wheelZRear, false, 'RL'],
    [wheelX, wheelZRear, false, 'RR'],
  ];

  for (const [wx, wz, isFront, tag] of coords) {
    const suspPivot = new TransformNode(`susp_${id}_${tag}`, scene);
    suspPivot.position.set(wx, wheelR, wz);
    suspPivot.parent = root;

    const steerPivot = new TransformNode(`steer_${id}_${tag}`, scene);
    steerPivot.parent = suspPivot;

    const spinNode = buildRealWorldWheel(
      `wheel_${id}_${tag}`,
      wheelR,
      wheelW,
      tireMat,
      chromeMat,
      rotorMat,
      caliperMat,
      scene,
    );
    spinNode.parent = steerPivot;

    wheelSuspensionPivots.push(suspPivot);
    wheels.push(spinNode);
    if (isFront) frontWheelPivots.push(steerPivot);
  }

  // 11. Soft Grounded Contact Shadow Disc
  const shadowMat = new StandardMaterial(`cShadow_${id}`, scene);
  shadowMat.diffuseTexture = textures.contactShadow;
  shadowMat.opacityTexture = textures.contactShadow;
  shadowMat.specularColor = Color3.Black();
  shadowMat.emissiveColor = Color3.Black();
  shadowMat.disableLighting = true;
  shadowMat.alpha = 0.62;

  const shadowDisc = MeshBuilder.CreateGround(
    `shadowDisc_${id}`,
    { width: bodyW * 1.48, height: 5.5 },
    scene,
  );
  shadowDisc.position.y = 0.03;
  shadowDisc.material = shadowMat;
  shadowDisc.parent = root;

  return {
    root,
    bodyGroup,
    paintMaterial,
    frontWheelPivots,
    wheelSuspensionPivots,
    wheelBaseY: wheelR,
    wheels,
    nitroFlames,
    sirenRed,
    sirenBlue,
    telegraphMat,
    dispose: () => {
      root.dispose(false, true);
    },
  };
}

/**
 * Blender-grade sculpted anatomical protagonist with contoured Lathe head & cranial jaw,
 * tapered Miami linen camp-shirt torso, leather belt with brass buckle, gold-rimmed aviators,
 * 2-segment organic arms & legs, and layered low-top coastal sneakers.
 */
export function buildCharacterRig(
  textures: BabylonTextureSet,
  scene: Scene,
  shadowGen: ShadowGenerator | null,
): CharacterRig {
  const root = new TransformNode('player_root', scene);
  const body = new TransformNode('player_body', scene);
  body.parent = root;

  const torsoGroup = new TransformNode('player_torso_group', scene);
  torsoGroup.parent = body;

  const skinMat = new PBRMaterial('p_skin', scene);
  skinMat.albedoColor = new Color3(0.84, 0.6, 0.45);
  skinMat.metallic = 0.02;
  skinMat.roughness = 0.58;

  const torsoMat = new PBRMaterial('p_shirt', scene);
  torsoMat.albedoColor = new Color3(0.16, 0.72, 0.68);
  torsoMat.metallic = 0.04;
  torsoMat.roughness = 0.74;

  const teeMat = new PBRMaterial('p_tee', scene);
  teeMat.albedoColor = new Color3(0.96, 0.95, 0.92);
  teeMat.metallic = 0.02;
  teeMat.roughness = 0.78;

  const pantsMat = new PBRMaterial('p_pants', scene);
  pantsMat.albedoColor = new Color3(0.12, 0.16, 0.24);
  pantsMat.metallic = 0.03;
  pantsMat.roughness = 0.82;

  const leatherMat = new PBRMaterial('p_belt', scene);
  leatherMat.albedoColor = new Color3(0.16, 0.11, 0.08);
  leatherMat.metallic = 0.1;
  leatherMat.roughness = 0.48;

  const hairMat = new PBRMaterial('p_hair', scene);
  hairMat.albedoColor = new Color3(0.12, 0.08, 0.06);
  hairMat.metallic = 0.05;
  hairMat.roughness = 0.64;

  const shadesMat = new PBRMaterial('p_shades', scene);
  shadesMat.albedoColor = new Color3(0.05, 0.07, 0.12);
  shadesMat.metallic = 0.92;
  shadesMat.roughness = 0.06;

  const addShadow = (m: Mesh) => {
    if (shadowGen) shadowGen.addShadowCaster(m, false);
  };

  // Sculpted Lathe tapered athletic torso + camp shirt hem
  const torsoPts = [
    new Vector3(0.0, 0.0, 0),
    new Vector3(0.16, 0.0, 0),
    new Vector3(0.185, 0.08, 0),
    new Vector3(0.165, 0.25, 0),
    new Vector3(0.215, 0.5, 0),
    new Vector3(0.225, 0.62, 0),
    new Vector3(0.12, 0.69, 0),
    new Vector3(0.0, 0.69, 0),
  ];
  const torsoMesh = MeshBuilder.CreateLathe(
    'p_torso',
    { shape: torsoPts, tessellation: 18, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  torsoMesh.scaling.set(1.12, 1.0, 0.74);
  torsoMesh.position.y = 0.88;
  torsoMesh.material = torsoMat;
  torsoMesh.parent = torsoGroup;
  addShadow(torsoMesh);

  // Open white linen tee front V-panel & leather belt
  const teeFront = MeshBuilder.CreateCapsule(
    'p_teeFront',
    { radius: 0.08, height: 0.52, tessellation: 10 },
    scene,
  );
  teeFront.position.set(0, 1.2, 0.1);
  teeFront.scaling.set(1.0, 1.0, 0.58);
  teeFront.material = teeMat;
  teeFront.parent = torsoGroup;

  const belt = MeshBuilder.CreateTorus(
    'p_beltMesh',
    { diameter: 0.35, thickness: 0.055, tessellation: 18 },
    scene,
  );
  belt.scaling.set(1.06, 0.76, 1);
  belt.position.y = 0.9;
  belt.material = leatherMat;
  belt.parent = torsoGroup;

  // Smooth pelvis/hips bridge
  const pelvis = MeshBuilder.CreateSphere(
    'p_pelvis',
    { diameterX: 0.39, diameterY: 0.26, diameterZ: 0.28, segments: 12 },
    scene,
  );
  pelvis.position.y = 0.84;
  pelvis.material = pantsMat;
  pelvis.parent = torsoGroup;

  // Neck + Sculpted Realistic Head (Lathe cranial + tapered jaw profile!)
  const neck = MeshBuilder.CreateCylinder(
    'p_neck',
    { diameterTop: 0.12, diameterBottom: 0.145, height: 0.14, tessellation: 12 },
    scene,
  );
  neck.position.y = 1.6;
  neck.material = skinMat;
  neck.parent = torsoGroup;

  const headPts = [
    new Vector3(0.0, 0.0, 0),
    new Vector3(0.068, 0.015, 0), // chin
    new Vector3(0.115, 0.075, 0), // jawline
    new Vector3(0.135, 0.155, 0), // cheekbones
    new Vector3(0.138, 0.23, 0), // forehead
    new Vector3(0.105, 0.295, 0), // crown
    new Vector3(0.0, 0.315, 0),
  ];
  const head = MeshBuilder.CreateLathe(
    'p_head',
    { shape: headPts, tessellation: 18, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  head.scaling.set(0.95, 1.02, 1.04);
  head.position.y = 1.63;
  head.material = skinMat;
  head.parent = torsoGroup;
  addShadow(head);

  // Layered swept hairstyle
  const hair = MeshBuilder.CreateSphere(
    'p_hairMesh',
    { diameterX: 0.29, diameterY: 0.23, diameterZ: 0.32, segments: 14 },
    scene,
  );
  hair.position.set(0, 1.86, -0.025);
  hair.material = hairMat;
  hair.parent = torsoGroup;

  // Reflective Aviator Sunglasses
  for (const sx of [-0.055, 0.055]) {
    const lens = MeshBuilder.CreateSphere(
      `p_lens_${sx}`,
      { diameterX: 0.088, diameterY: 0.062, diameterZ: 0.032, segments: 10 },
      scene,
    );
    lens.position.set(sx, 1.79, 0.132);
    lens.material = shadesMat;
    lens.parent = torsoGroup;
  }

  // Articulated 2-Segment Organic Arms (blended cleanly into shoulder slope)
  const makeArm = (xPos: number, side: string) => {
    const shoulder = new TransformNode(`p_sh_${side}`, scene);
    shoulder.position.set(xPos, 1.46, 0);
    shoulder.parent = torsoGroup;

    const deltoid = MeshBuilder.CreateSphere(`p_delt_${side}`, { diameter: 0.135, segments: 10 }, scene);
    deltoid.material = torsoMat;
    deltoid.parent = shoulder;

    const upperArm = MeshBuilder.CreateCapsule(
      `p_uArm_${side}`,
      { radius: 0.06, height: 0.34, tessellation: 10 },
      scene,
    );
    upperArm.position.y = -0.15;
    upperArm.material = torsoMat;
    upperArm.parent = shoulder;
    addShadow(upperArm);

    const elbow = new TransformNode(`p_elb_${side}`, scene);
    elbow.position.y = -0.31;
    elbow.parent = shoulder;

    const forearm = MeshBuilder.CreateCapsule(
      `p_fArm_${side}`,
      { radius: 0.05, height: 0.3, tessellation: 10 },
      scene,
    );
    forearm.position.y = -0.14;
    forearm.material = skinMat;
    forearm.parent = elbow;
    addShadow(forearm);

    const hand = MeshBuilder.CreateSphere(
      `p_hand_${side}`,
      { diameterX: 0.085, diameterY: 0.11, diameterZ: 0.065, segments: 10 },
      scene,
    );
    hand.position.y = -0.29;
    hand.material = skinMat;
    hand.parent = elbow;

    return { shoulder, elbow };
  };

  const leftA = makeArm(-0.24, 'L');
  const rightA = makeArm(0.24, 'R');

  // Articulated 2-Segment Tailored Legs + Layered Low-Top Sneakers
  const makeLeg = (xPos: number, side: string) => {
    const hip = new TransformNode(`p_hip_${side}`, scene);
    hip.position.set(xPos, 0.84, 0);
    hip.parent = body;

    const thigh = MeshBuilder.CreateCapsule(
      `p_thigh_${side}`,
      { radius: 0.085, height: 0.44, tessellation: 10 },
      scene,
    );
    thigh.position.y = -0.2;
    thigh.material = pantsMat;
    thigh.parent = hip;
    addShadow(thigh);

    const knee = new TransformNode(`p_knee_${side}`, scene);
    knee.position.y = -0.4;
    knee.parent = hip;

    const calf = MeshBuilder.CreateCapsule(
      `p_calf_${side}`,
      { radius: 0.068, height: 0.42, tessellation: 10 },
      scene,
    );
    calf.position.y = -0.19;
    calf.material = pantsMat;
    calf.parent = knee;
    addShadow(calf);

    const sneaker = MeshBuilder.CreateCapsule(
      `p_shoe_${side}`,
      { radius: 0.066, height: 0.25, tessellation: 10 },
      scene,
    );
    sneaker.rotation.x = Math.PI / 2;
    sneaker.scaling.set(1.08, 1.0, 0.78);
    sneaker.position.set(0, -0.39, 0.055);
    sneaker.material = teeMat;
    sneaker.parent = knee;

    return { hip, knee };
  };

  const leftL = makeLeg(-0.115, 'L');
  const rightL = makeLeg(0.115, 'R');

  // Soft Grounded Contact Shadow
  const shadowMat = new StandardMaterial('p_shadowMat', scene);
  shadowMat.diffuseTexture = textures.contactShadow;
  shadowMat.opacityTexture = textures.contactShadow;
  shadowMat.disableLighting = true;
  shadowMat.alpha = 0.52;

  const shadowDisc = MeshBuilder.CreateGround('p_shadow', { width: 1.15, height: 1.15 }, scene);
  shadowDisc.position.y = 0.025;
  shadowDisc.material = shadowMat;
  shadowDisc.parent = root;

  return {
    root,
    body,
    torsoGroup,
    leftArm: leftA.shoulder,
    leftForearm: leftA.elbow,
    rightArm: rightA.shoulder,
    rightForearm: rightA.elbow,
    leftLeg: leftL.hip,
    leftCalf: leftL.knee,
    rightLeg: rightL.hip,
    rightCalf: rightL.knee,
    torsoMat,
    dispose: () => {
      root.dispose(false, true);
    },
  };
}

/**
 * Builds real-world sculpted PBR 3D dynamic street props (cast-iron fluted hydrants,
 * weighted reflective traffic cones, ribbed resort beach umbrellas, cast-iron gooseneck
 * streetlamps, and oak stave harbor barrels).
 */
export function buildDynamicPropMesh(
  id: string,
  kind: DynamicPropKind,
  colorHex: number,
  scene: Scene,
  shadowGen: ShadowGenerator | null,
): TransformNode {
  const group = new TransformNode(`prop_${id}`, scene);
  const addShadow = (m: Mesh) => {
    if (shadowGen) shadowGen.addShadowCaster(m, false);
    m.receiveShadows = true;
  };

  if (kind === 'hydrant') {
    const ironRed = new PBRMaterial(`hydRed_${id}`, scene);
    ironRed.albedoColor = hexToColor3(colorHex);
    ironRed.metallic = 0.55;
    ironRed.roughness = 0.36;
    ironRed.clearCoat.isEnabled = true;
    ironRed.clearCoat.intensity = 0.4;

    const brassMat = new PBRMaterial(`hydBrass_${id}`, scene);
    brassMat.albedoColor = new Color3(0.84, 0.86, 0.89);
    brassMat.metallic = 0.88;
    brassMat.roughness = 0.24;

    const profile = [
      new Vector3(0.0, 0.0, 0),
      new Vector3(0.25, 0.0, 0),
      new Vector3(0.25, 0.09, 0),
      new Vector3(0.19, 0.13, 0),
      new Vector3(0.18, 0.72, 0),
      new Vector3(0.24, 0.78, 0),
      new Vector3(0.2, 0.89, 0),
      new Vector3(0.12, 1.0, 0),
      new Vector3(0.065, 1.09, 0),
      new Vector3(0.0, 1.09, 0),
    ];
    const body = MeshBuilder.CreateLathe(
      `hydBody_${id}`,
      { shape: profile, tessellation: 16, sideOrientation: Mesh.DOUBLESIDE },
      scene,
    );
    body.material = ironRed;
    body.parent = group;
    addShadow(body);

    const nozzle = MeshBuilder.CreateCylinder(
      `hydNoz_${id}`,
      { diameter: 0.15, height: 0.54, tessellation: 10 },
      scene,
    );
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.y = 0.56;
    nozzle.material = brassMat;
    nozzle.parent = group;

    const frontNozzle = MeshBuilder.CreateCylinder(
      `hydFNoz_${id}`,
      { diameter: 0.19, height: 0.28, tessellation: 10 },
      scene,
    );
    frontNozzle.rotation.x = Math.PI / 2;
    frontNozzle.position.set(0, 0.54, 0.16);
    frontNozzle.material = brassMat;
    frontNozzle.parent = group;

    return group;
  }

  if (kind === 'cone') {
    const orangeMat = new PBRMaterial(`coneOrg_${id}`, scene);
    orangeMat.albedoColor = hexToColor3(colorHex);
    orangeMat.metallic = 0.05;
    orangeMat.roughness = 0.42;

    const reflectMat = new PBRMaterial(`coneRef_${id}`, scene);
    reflectMat.albedoColor = new Color3(0.96, 0.98, 1.0);
    reflectMat.emissiveColor = new Color3(0.35, 0.38, 0.42);
    reflectMat.roughness = 0.2;

    const rubberMat = new PBRMaterial(`coneRub_${id}`, scene);
    rubberMat.albedoColor = new Color3(0.1, 0.11, 0.13);
    rubberMat.roughness = 0.88;

    const base = MeshBuilder.CreateCylinder(
      `cBase_${id}`,
      { diameterTop: 0.62, diameterBottom: 0.68, height: 0.07, tessellation: 8 },
      scene,
    );
    base.position.y = 0.035;
    base.material = rubberMat;
    base.parent = group;

    const cone = MeshBuilder.CreateCylinder(
      `cBody_${id}`,
      { diameterTop: 0.08, diameterBottom: 0.44, height: 0.78, tessellation: 14 },
      scene,
    );
    cone.position.y = 0.44;
    cone.material = orangeMat;
    cone.parent = group;
    addShadow(cone);

    const band = MeshBuilder.CreateCylinder(
      `cBand_${id}`,
      { diameterTop: 0.19, diameterBottom: 0.27, height: 0.16, tessellation: 14 },
      scene,
    );
    band.position.y = 0.54;
    band.material = reflectMat;
    band.parent = group;

    return group;
  }

  if (kind === 'umbrella') {
    const poleMat = new PBRMaterial(`umbPole_${id}`, scene);
    poleMat.albedoColor = new Color3(0.84, 0.86, 0.9);
    poleMat.metallic = 0.8;
    poleMat.roughness = 0.24;

    const canopyMat = new PBRMaterial(`umbCan_${id}`, scene);
    canopyMat.albedoColor = hexToColor3(colorHex);
    canopyMat.metallic = 0.02;
    canopyMat.roughness = 0.76;
    canopyMat.backFaceCulling = false;

    const pole = MeshBuilder.CreateCylinder(
      `uPole_${id}`,
      { diameter: 0.075, height: 2.38, tessellation: 10 },
      scene,
    );
    pole.position.y = 1.19;
    pole.material = poleMat;
    pole.parent = group;
    addShadow(pole);

    // Curved resort umbrella dome (Lathe canopy with gentle arch!)
    const domePts = [
      new Vector3(0.0, 2.52, 0),
      new Vector3(0.42, 2.46, 0),
      new Vector3(0.95, 2.32, 0),
      new Vector3(1.42, 2.08, 0),
      new Vector3(1.52, 1.94, 0),
    ];
    const canopy = MeshBuilder.CreateLathe(
      `uCan_${id}`,
      { shape: domePts, tessellation: 12, sideOrientation: Mesh.DOUBLESIDE },
      scene,
    );
    canopy.material = canopyMat;
    canopy.parent = group;
    addShadow(canopy);

    return group;
  }

  if (kind === 'lamp') {
    const ironMat = new PBRMaterial(`lampIron_${id}`, scene);
    ironMat.albedoColor = new Color3(0.14, 0.18, 0.24);
    ironMat.metallic = 0.78;
    ironMat.roughness = 0.34;

    const bulbMat = new PBRMaterial(`lampBulb_${id}`, scene);
    bulbMat.albedoColor = new Color3(1.0, 0.93, 0.72);
    bulbMat.emissiveColor = new Color3(1.0, 0.85, 0.52);
    bulbMat.emissiveIntensity = 1.8;

    const basePts = [
      new Vector3(0.0, 0.0, 0),
      new Vector3(0.28, 0.0, 0),
      new Vector3(0.25, 0.24, 0),
      new Vector3(0.15, 0.72, 0),
      new Vector3(0.095, 1.12, 0),
    ];
    const baseMesh = MeshBuilder.CreateLathe(
      `lBase_${id}`,
      { shape: basePts, tessellation: 12, sideOrientation: Mesh.DOUBLESIDE },
      scene,
    );
    baseMesh.material = ironMat;
    baseMesh.parent = group;

    const neckPath = [
      new Vector3(0, 0.92, 0),
      new Vector3(0, 4.15, 0),
      new Vector3(0.18, 4.88, 0),
      new Vector3(0.55, 5.22, 0),
      new Vector3(1.02, 5.22, 0),
      new Vector3(1.26, 4.94, 0),
    ];
    const neck = MeshBuilder.CreateTube(
      `lNeck_${id}`,
      { path: neckPath, radius: 0.072, tessellation: 10 },
      scene,
    );
    neck.material = ironMat;
    neck.parent = group;
    addShadow(neck);

    const shade = MeshBuilder.CreateCylinder(
      `lShade_${id}`,
      { diameterTop: 0.16, diameterBottom: 0.62, height: 0.2, tessellation: 14 },
      scene,
    );
    shade.position.set(1.26, 4.9, 0);
    shade.material = ironMat;
    shade.parent = group;

    const globe = MeshBuilder.CreateSphere(`lGlobe_${id}`, { diameter: 0.4, segments: 12 }, scene);
    globe.position.set(1.26, 4.74, 0);
    globe.material = bulbMat;
    globe.parent = group;

    return group;
  }

  // Real-world curved oak harbor barrel with iron hoops
  const oakMat = new PBRMaterial(`oak_${id}`, scene);
  oakMat.albedoColor = hexToColor3(colorHex);
  oakMat.metallic = 0.04;
  oakMat.roughness = 0.78;

  const hoopMat = new PBRMaterial(`hoop_${id}`, scene);
  hoopMat.albedoColor = new Color3(0.16, 0.18, 0.22);
  hoopMat.metallic = 0.82;
  hoopMat.roughness = 0.36;

  const barrelPts = [
    new Vector3(0.0, 0.0, 0),
    new Vector3(0.4, 0.0, 0),
    new Vector3(0.5, 0.36, 0),
    new Vector3(0.52, 0.6, 0),
    new Vector3(0.5, 0.84, 0),
    new Vector3(0.4, 1.18, 0),
    new Vector3(0.0, 1.18, 0),
  ];
  const barrel = MeshBuilder.CreateLathe(
    `barrel_${id}`,
    { shape: barrelPts, tessellation: 16, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  barrel.material = oakMat;
  barrel.parent = group;
  addShadow(barrel);

  for (const hy of [0.24, 0.94]) {
    const hoop = MeshBuilder.CreateTorus(
      `bHoop_${id}_${hy}`,
      { diameter: 0.96, thickness: 0.052, tessellation: 18 },
      scene,
    );
    hoop.position.y = hy;
    hoop.material = hoopMat;
    hoop.parent = group;
  }

  return group;
}
