import {
  DynamicTexture,
  EquiRectangularCubeTexture,
  type Scene,
  Texture,
} from '@babylonjs/core';

import sunsetSkyUrl from '../assets/images/sunset_sky_panorama_1796390341018.jpg';
import asphaltUrl from '../assets/images/real_asphalt_texture_1796390353637.jpg';
import artDecoFacadeUrl from '../assets/images/real_art_deco_facade_1796390345509.jpg';
import glassSkyscraperUrl from '../assets/images/real_glass_skyscraper_1796390342397.jpg';
import beachSandUrl from '../assets/images/real_beach_sand_1796390344975.jpg';
import travertinePavingUrl from '../assets/images/real_travertine_paving_1796390346045.jpg';

export const ASSET_URLS = {
  sunsetSky: sunsetSkyUrl,
  asphalt: asphaltUrl,
  artDecoFacade: artDecoFacadeUrl,
  glassSkyscraper: glassSkyscraperUrl,
  beachSand: beachSandUrl,
  travertinePaving: travertinePavingUrl,
} as const;

export interface BabylonTextureSet {
  envTexture: EquiRectangularCubeTexture;
  skyPanorama: Texture;
  roadAlbedo: DynamicTexture;
  roadBump: DynamicTexture;
  asphaltJunction: Texture;
  artDecoFacade: Texture;
  artDecoBump: DynamicTexture;
  glassSkyscraper: Texture;
  beachSand: Texture;
  travertinePaving: Texture;
  waterNormal: DynamicTexture;
  carbonFiber: DynamicTexture;
  licensePlate: DynamicTexture;
  rampChevron: DynamicTexture;
  contactShadow: DynamicTexture;
  palmBark: DynamicTexture;
  dispose: () => void;
}

function makeRoadCompositeTextures(
  scene: Scene,
  asphaltUrl: string,
): { albedo: DynamicTexture; bump: DynamicTexture } {
  const size = 512;
  const albedo = new DynamicTexture('roadAlbedo', { width: size, height: size }, scene, true);
  albedo.wrapU = Texture.WRAP_ADDRESSMODE;
  albedo.wrapV = Texture.WRAP_ADDRESSMODE;
  albedo.anisotropicFilteringLevel = 8;

  const bump = new DynamicTexture('roadBump', { width: 256, height: 256 }, scene, true);
  bump.wrapU = Texture.WRAP_ADDRESSMODE;
  bump.wrapV = Texture.WRAP_ADDRESSMODE;

  const drawMarkings = (ctx: CanvasRenderingContext2D) => {
    // Subtle dark tire wear grooves along the two driving lanes
    const drawWear = (cx: number) => {
      const grad = ctx.createLinearGradient(cx - 40, 0, cx + 40, 0);
      grad.addColorStop(0, 'rgba(8,10,14,0)');
      grad.addColorStop(0.5, 'rgba(8,10,14,0.28)');
      grad.addColorStop(1, 'rgba(8,10,14,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - 40, 0, 80, size);
    };
    drawWear(136);
    drawWear(376);

    // Concrete curb edges
    ctx.fillStyle = '#d4d0c8';
    ctx.fillRect(0, 0, 14, size);
    ctx.fillRect(size - 14, 0, 14, size);
    ctx.fillStyle = '#a39e93';
    ctx.fillRect(14, 0, 4, size);
    ctx.fillRect(size - 18, 0, 4, size);

    // Weathered crisp white shoulder lines
    ctx.fillStyle = 'rgba(244, 246, 248, 0.88)';
    ctx.fillRect(24, 0, 7, size);
    ctx.fillRect(size - 31, 0, 7, size);

    // Double yellow coastal avenue centerlines
    ctx.fillStyle = 'rgba(245, 192, 62, 0.92)';
    ctx.fillRect(size / 2 - 10, 0, 6, size);
    ctx.fillRect(size / 2 + 4, 0, 6, size);

    // Dashed inner lane dividers
    ctx.fillStyle = 'rgba(240, 242, 246, 0.8)';
    for (let y = 18; y < size; y += 96) {
      ctx.fillRect(size * 0.27, y, 5, 46);
      ctx.fillRect(size * 0.73 - 5, y, 5, 46);
    }
  };

  // Immediate realistic asphalt fallback while photographic JPEG decodes
  const ctx = albedo.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#2b2d34';
  ctx.fillRect(0, 0, size, size);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 6500; i++) {
    const shade = 34 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 4})`;
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }
  drawMarkings(ctx);
  albedo.update(true);

  // Build crisp mineral-grain normal map for asphalt micro-roughness
  const bCtx = bump.getContext() as CanvasRenderingContext2D;
  const bImg = bCtx.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) {
    const nx = (rand() - 0.5) * 0.65;
    const ny = (rand() - 0.5) * 0.65;
    bImg.data[i * 4 + 0] = Math.round((nx * 0.5 + 0.5) * 255);
    bImg.data[i * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
    bImg.data[i * 4 + 2] = 240;
    bImg.data[i * 4 + 3] = 255;
  }
  bCtx.putImageData(bImg, 0, 0);
  bump.update(true);

  // Composite real photographed asphalt texture underneath the painted boulevard markings once loaded
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const c = albedo.getContext() as CanvasRenderingContext2D;
    c.drawImage(img, 0, 0, size, size);
    // Subtle dark tint so road contrast remains legible beneath golden sunlight
    c.fillStyle = 'rgba(18, 20, 26, 0.22)';
    c.fillRect(0, 0, size, size);
    drawMarkings(c);
    albedo.update(true);
  };
  img.src = asphaltUrl;

  return { albedo, bump };
}

function makeWaterNormalTexture(scene: Scene): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture('waterNormal', { width: size, height: size }, scene, true);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.uScale = 24;
  tex.vScale = 24;

  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      // Layered harmonic ocean swell & wind ripples (perfectly tileable!)
      const h =
        Math.sin(u * 2 + v * 1) * 0.35 +
        Math.cos(u * 3 - v * 2) * 0.25 +
        Math.sin(u * 5 + v * 4) * 0.16 +
        Math.cos(u * 8 - v * 6) * 0.1 +
        Math.sin(u * 13 + v * 9) * 0.05;
      heights[y * size + x] = h;
    }
  }

  const strength = 2.1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = heights[y * size + ((x - 1 + size) % size)];
      const hR = heights[y * size + ((x + 1) % size)];
      const hU = heights[((y - 1 + size) % size) * size + x];
      const hD = heights[((y + 1) % size) * size + x];
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * size + x) * 4;
      img.data[idx + 0] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.update(true);
  return tex;
}

function makeArtDecoNormalTexture(scene: Scene): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture('artDecoNormal', { width: size, height: size }, scene, true);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  // Flat neutral normal base + recessed horizontal molding ledges & window frames
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, size, size);
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    ctx.fillStyle = 'rgb(128,185,245)';
    ctx.fillRect(0, y, size, 4);
    ctx.fillStyle = 'rgb(128,72,245)';
    ctx.fillRect(0, y + 6, size, 4);
    for (let col = 0; col < 6; col++) {
      const x = col * 42 + 8;
      ctx.fillStyle = 'rgb(90,128,240)';
      ctx.fillRect(x, y + 14, 3, 40);
      ctx.fillStyle = 'rgb(168,128,240)';
      ctx.fillRect(x + 24, y + 14, 3, 40);
    }
  }
  tex.update(true);
  return tex;
}

function makeCarbonFiberTexture(scene: Scene): DynamicTexture {
  const size = 64;
  const tex = new DynamicTexture('carbonFiber', { width: size, height: size }, scene, true);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.uScale = 8;
  tex.vScale = 8;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#151820';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = diag ? '#252a36' : '#1b1f29';
      ctx.fillRect(x, y, 7, 3);
      ctx.fillStyle = diag ? '#191d26' : '#2c3240';
      ctx.fillRect(x, y + 4, 7, 3);
    }
  }
  tex.update(true);
  return tex;
}

function makeLicensePlateTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('licensePlate', { width: 256, height: 128 }, scene, true);
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#fff7ed');
  grad.addColorStop(0.55, '#fde68a');
  grad.addColorStop(1, '#fb923c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = '#0f766e';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 116);

  ctx.fillStyle = '#0f766e';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SOLARA COAST', 128, 34);

  ctx.fillStyle = '#111827';
  ctx.font = '900 54px monospace';
  ctx.fillText('VCE 06', 128, 96);
  tex.update(true);
  return tex;
}

function makeRampChevronTexture(scene: Scene): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture('rampChevron', { width: size, height: size }, scene, true);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#232730';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 22;
  ctx.lineCap = 'square';
  for (let y = 26; y < size + 40; y += 72) {
    ctx.beginPath();
    ctx.moveTo(28, y + 28);
    ctx.lineTo(size / 2, y - 16);
    ctx.lineTo(size - 28, y + 28);
    ctx.stroke();
  }
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(0, 0, 14, size);
  ctx.fillRect(size - 14, 0, 14, size);
  tex.update(true);
  return tex;
}

function makeContactShadowTexture(scene: Scene): DynamicTexture {
  const size = 128;
  const tex = new DynamicTexture('contactShadow', { width: size, height: size }, scene, true);
  tex.hasAlpha = true;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(6, 8, 14, 0.82)');
  grad.addColorStop(0.58, 'rgba(6, 8, 14, 0.44)');
  grad.addColorStop(1, 'rgba(6, 8, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  tex.update(true);
  return tex;
}

function makePalmBarkTexture(scene: Scene): DynamicTexture {
  const size = 256;
  const tex = new DynamicTexture('palmBark', { width: size, height: size }, scene, true);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#7c5d45';
  ctx.fillRect(0, 0, size, size);
  // Real fibrous horizontal coconut-palm trunk rings
  for (let y = 0; y < size; y += 16) {
    ctx.fillStyle = '#5a402d';
    ctx.fillRect(0, y, size, 4);
    ctx.fillStyle = '#927259';
    ctx.fillRect(0, y + 4, size, 3);
  }
  tex.update(true);
  return tex;
}

export function createBabylonTextures(scene: Scene, isSoftwareGl: boolean): BabylonTextureSet {
  // Real-world golden-hour sunset IBL cubemap for PBR metallic clearcoat & glass reflections!
  const envTexture = new EquiRectangularCubeTexture(
    ASSET_URLS.sunsetSky,
    scene,
    isSoftwareGl ? 128 : 256,
    false,
    true,
  );
  scene.environmentTexture = envTexture;
  scene.environmentIntensity = 1.15;

  const skyPanorama = new Texture(ASSET_URLS.sunsetSky, scene, false, true);
  skyPanorama.wrapU = Texture.WRAP_ADDRESSMODE;
  skyPanorama.wrapV = Texture.CLAMP_ADDRESSMODE;
  // On Babylon CreateSphere, zenith (+Y) is v=0 and equator is v=0.5;
  // map v=0 -> 1.0 (blue zenith) and v=0.5 -> 0.16 (golden sunset horizon)
  skyPanorama.vScale = -1.68;
  skyPanorama.vOffset = 1.0;

  const { albedo: roadAlbedo, bump: roadBump } = makeRoadCompositeTextures(
    scene,
    ASSET_URLS.asphalt,
  );

  const asphaltJunction = new Texture(ASSET_URLS.asphalt, scene);
  asphaltJunction.wrapU = Texture.WRAP_ADDRESSMODE;
  asphaltJunction.wrapV = Texture.WRAP_ADDRESSMODE;
  asphaltJunction.uScale = 2;
  asphaltJunction.vScale = 2;
  asphaltJunction.anisotropicFilteringLevel = 8;

  const artDecoFacade = new Texture(ASSET_URLS.artDecoFacade, scene);
  artDecoFacade.wrapU = Texture.WRAP_ADDRESSMODE;
  artDecoFacade.wrapV = Texture.WRAP_ADDRESSMODE;
  artDecoFacade.anisotropicFilteringLevel = 8;

  const artDecoBump = makeArtDecoNormalTexture(scene);

  const glassSkyscraper = new Texture(ASSET_URLS.glassSkyscraper, scene);
  glassSkyscraper.wrapU = Texture.WRAP_ADDRESSMODE;
  glassSkyscraper.wrapV = Texture.WRAP_ADDRESSMODE;
  glassSkyscraper.anisotropicFilteringLevel = 8;

  const beachSand = new Texture(ASSET_URLS.beachSand, scene);
  beachSand.wrapU = Texture.WRAP_ADDRESSMODE;
  beachSand.wrapV = Texture.WRAP_ADDRESSMODE;
  beachSand.uScale = 5;
  beachSand.vScale = 28;
  beachSand.anisotropicFilteringLevel = 8;

  const travertinePaving = new Texture(ASSET_URLS.travertinePaving, scene);
  travertinePaving.wrapU = Texture.WRAP_ADDRESSMODE;
  travertinePaving.wrapV = Texture.WRAP_ADDRESSMODE;
  travertinePaving.uScale = 28;
  travertinePaving.vScale = 28;
  travertinePaving.anisotropicFilteringLevel = 8;

  const waterNormal = makeWaterNormalTexture(scene);
  const carbonFiber = makeCarbonFiberTexture(scene);
  const licensePlate = makeLicensePlateTexture(scene);
  const rampChevron = makeRampChevronTexture(scene);
  const contactShadow = makeContactShadowTexture(scene);
  const palmBark = makePalmBarkTexture(scene);

  return {
    envTexture,
    skyPanorama,
    roadAlbedo,
    roadBump,
    asphaltJunction,
    artDecoFacade,
    artDecoBump,
    glassSkyscraper,
    beachSand,
    travertinePaving,
    waterNormal,
    carbonFiber,
    licensePlate,
    rampChevron,
    contactShadow,
    palmBark,
    dispose: () => {
      envTexture.dispose();
      skyPanorama.dispose();
      roadAlbedo.dispose();
      roadBump.dispose();
      asphaltJunction.dispose();
      artDecoFacade.dispose();
      artDecoBump.dispose();
      glassSkyscraper.dispose();
      beachSand.dispose();
      travertinePaving.dispose();
      waterNormal.dispose();
      carbonFiber.dispose();
      licensePlate.dispose();
      rampChevron.dispose();
      contactShadow.dispose();
      palmBark.dispose();
    },
  };
}
