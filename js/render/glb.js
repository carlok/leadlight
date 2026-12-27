'use strict';

/* A reader for binary glTF, just large enough for the figures of this game:
 * float and integer accessors, embedded pictures, one skin, any number of clips.
 * Takes the file as base64 text or as an ArrayBuffer. */

const GLB_TYPES = {
  5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array,
};
const GLB_SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function readGlb(file) {
  const text = typeof file === 'string' ? atob(file) : '', bytes = text ? new Uint8Array(text.length) : new Uint8Array(file);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  const head = new DataView(bytes.buffer);
  if (head.getUint32(0, true) !== 0x46546c67) throw new Error('Not a GLB file');
  const jsonLength = head.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  const start = 20 + jsonLength + 8;

  /* Accessor i as a tightly packed typed array */
  const read = (a, Type, n) => {
    const view = json.bufferViews[a.bufferView], step = n * Type.BYTES_PER_ELEMENT, stride = view.byteStride || step;
    const from = start + (view.byteOffset || 0) + (a.byteOffset || 0), out = new Uint8Array(a.count * step);
    for (let k = 0; k < a.count; k++) out.set(bytes.subarray(from + k * stride, from + k * stride + step), k * step);
    return new Type(out.buffer);
  };
  const accessor = i => {
    const a = json.accessors[i], Type = GLB_TYPES[a.componentType], n = GLB_SIZES[a.type], s = a.sparse;
    const array = a.bufferView === undefined ? new Type(a.count * n) : read(a, Type, n);
    if (s) {                                      // only the values that differ are stored, with their places
      const at = read({ ...s.indices, count: s.count }, GLB_TYPES[s.indices.componentType], 1), values = read({ ...s.values, count: s.count }, Type, n);
      at.forEach((place, k) => { for (let c = 0; c < n; c++) array[place * n + c] = values[k * n + c]; });
    }
    return { array, size: n, count: a.count, normalized: Boolean(a.normalized) };
  };

  /* A picture, given to WebGL as soon as the browser has decoded it */
  let coming = 0;
  const texture = i => {
    coming++;
    const t = json.textures[i], picture = json.images[t.source], view = json.bufferViews[picture.bufferView];
    const from = start + (view.byteOffset || 0), part = bytes.subarray(from, from + view.byteLength);
    let raw = '';
    for (let k = 0; k < part.length; k += 8192) raw += String.fromCharCode.apply(null, part.subarray(k, k + 8192));
    const tex = new THREE.Texture(new Image());
    tex.flipY = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.image.onload = () => { tex.needsUpdate = true; coming--; };
    tex.image.src = `data:${picture.mimeType};base64,${btoa(raw)}`;
    return tex;
  };

  /* Numbers packed into whole ones to save space get their size back. Directions stay packed. */
  const numbers = i => {
    const a = accessor(i), packed = json.accessors[i].extras;
    if (packed && packed.low) return Float32Array.from(a.array, (v, k) => packed.low[k % a.size] + v / 65535 * packed.span[k % a.size]);
    return a.normalized && a.array instanceof Int16Array ? Float32Array.from(a.array, v => v / 32767) : a.array;
  };
  const attribute = i => new THREE.BufferAttribute(numbers(i), GLB_SIZES[json.accessors[i].type], Boolean(json.accessors[i].normalized));
  return { json, accessor, numbers, texture, attribute, painted: () => coming === 0 };
}

/* Bones, by index and by name, standing as the file left them */
function glbBones(glb) {
  const nodes = glb.json.nodes.map(n => {
    const b = new THREE.Bone();
    b.name = n.name;
    if (n.translation) b.position.fromArray(n.translation);
    if (n.rotation) b.quaternion.fromArray(n.rotation);
    if (n.scale) b.scale.fromArray(n.scale);
    return b;
  });
  glb.json.nodes.forEach((n, i) => (n.children || []).forEach(c => nodes[i].add(nodes[c])));
  const skin = glb.json.skins[0], inverse = glb.accessor(skin.inverseBindMatrices).array;
  const skeleton = new THREE.Skeleton(skin.joints.map(j => nodes[j]), skin.joints.map((_, i) => new THREE.Matrix4().fromArray(inverse, i * 16)));
  return { root: nodes[glb.json.scenes[0].nodes[0]], skeleton, byName: Object.fromEntries(nodes.map(b => [b.name, b])) };
}

function glbClips(glb) {
  const kinds = { rotation: [THREE.QuaternionKeyframeTrack, 'quaternion'], translation: [THREE.VectorKeyframeTrack, 'position'], scale: [THREE.VectorKeyframeTrack, 'scale'] };
  return Object.fromEntries(glb.json.animations.map(a => [a.name, new THREE.AnimationClip(a.name, -1, a.channels.map(c => {
    const s = a.samplers[c.sampler], [Track, path] = kinds[c.target.path];
    return new Track(`${glb.json.nodes[c.target.node].name}.${path}`, glb.numbers(s.input), glb.numbers(s.output));
  }))]));
}
