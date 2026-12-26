'use strict';

/* Colour of light through each mask, linear. The hues match PALETTE_RGB; blue is
 * lifted a little because the eye is so weak there. */
const LIGHT_RGB = [
  [0.000, 0.000, 0.000],
  [0.050, 0.150, 1.300],   // blue
  [0.020, 0.640, 0.130],   // green
  [0.030, 0.600, 0.820],   // cyan
  [1.050, 0.028, 0.045],   // red
  [0.620, 0.055, 0.950],   // magenta
  [1.150, 0.540, 0.030],   // gold
  [1.000, 0.930, 0.800],   // white
];

const lightColor = m => new THREE.Color(...(LIGHT_RGB[m] || LIGHT_RGB[7]));

const SHADER_PRECISION = 'precision highp float;\nprecision highp int;\nprecision highp sampler2D;\n';

function litShader(fragmentShader, shared, own = {}, extra = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: WORLD_VS,
    fragmentShader: SHADER_PRECISION + fragmentShader,
    uniforms: { ...shared, ...own },
    ...extra,
  });
}

/* Surface material with the few properties the figure animates exposed the way
 * MeshStandardMaterial has them. Colours are given in sRGB hex. */
function surface(shared, kind, hex, rough, opts = {}) {
  const color = hex instanceof THREE.Color ? hex.clone() : new THREE.Color(hex).convertSRGBToLinear();
  const mat = litShader(SURFACE_FS, shared, {
    uKind: { value: kind },
    uColor: { value: color },
    uRough: { value: rough },
    uMetal: { value: opts.metal || 0 },
    uEmissive: { value: (opts.emissive || new THREE.Color(0, 0, 0)).clone() },
    uEmissiveIntensity: { value: opts.emissiveIntensity || 0 },
    uAlpha: { value: 1 },
    uFacets: { value: opts.facets ? 1 : 0 },
  }, { side: opts.doubleSided ? THREE.DoubleSide : THREE.FrontSide });
  mat.color = mat.uniforms.uColor.value;
  mat.emissive = mat.uniforms.uEmissive.value;
  Object.defineProperty(mat, 'emissiveIntensity', {
    get() { return this.uniforms.uEmissiveIntensity.value; },
    set(v) { this.uniforms.uEmissiveIntensity.value = v; },
  });
  return mat;
}

const flameMaterial = () => new THREE.ShaderMaterial({
  vertexShader: FLAME_VS, fragmentShader: FLAME_FS,
  uniforms: { uTime: { value: 0 }, uStill: { value: 0 } },
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
});

const glowMaterial = (r, g, b, core = 2) => new THREE.ShaderMaterial({
  vertexShader: WORLD_VS, fragmentShader: SHADER_PRECISION + GLOW_FS,
  uniforms: { uColor: { value: new THREE.Color(r, g, b) }, uCore: { value: core } },
});

function makeArchitectureMaterials(shared) {
  const S = SURFACE;
  return {
    ashlar: surface(shared, S.ASHLAR, 0xb3a48f, 0.86),
    dressed: surface(shared, S.DRESSED, 0xc4b69f, 0.74),
    paving: surface(shared, S.PAVING, 0x8a8078, 0.5),
    plinth: surface(shared, S.DRESSED, 0x6f6a66, 0.42),
    vault: surface(shared, S.VAULT, 0x24407c, 0.82, { doubleSided: true }),
    gold: surface(shared, S.METAL, 0xd9a441, 0.34, { metal: 1 }),
    brass: surface(shared, S.METAL, 0xb98f48, 0.30, { metal: 1 }),
    iron: surface(shared, S.METAL, 0x4a4846, 0.46, { metal: 0.75 }),
    oak: surface(shared, S.WOOD, 0x6b4328, 0.46),
    pew: surface(shared, S.WOOD, 0x6b4328, 0.86),
    pine: surface(shared, S.WOOD, 0xa98256, 0.72),
    tapestry: surface(shared, S.TAPESTRY, 0x5c1420, 0.92),
    cushion: surface(shared, S.PLAIN, 0x4d121c, 0.95),
    brick: surface(shared, S.BRICK, 0x96583f, 0.88),
    cutStone: surface(shared, S.BRICK, 0xa99b86, 0.84),
    wax: surface(shared, S.WAX, 0xe9dcc0, 0.5),
    wick: surface(shared, S.PLAIN, 0x14100c, 0.9),
    flame: flameMaterial(),
  };
}
