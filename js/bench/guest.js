'use strict';

/* A figure from outside the game, taken as she is: any number of meshes and materials, with or
 * without bones, any scale, common names for bones and clips. She moves the way the Queen does,
 * with whatever of it her skeleton allows. Used by the bench (bench.js), never by the game. */

const GUEST_KINDS = { skin: 'Skin', eye: 'Eyes', hair: 'Hair', gown: 'Gown', metal: 'Gold and jewels', plain: 'Other cloth', whole: 'All in one', hide: 'Not shown' };

const GUEST_WORDS = [
  ['hide', /cornea|tear|occlusion|eyewet|highlight|outline/], ['fringe', /lash|brow/], ['eye', /eye|iris|sclera|pupil/], ['hair', /hair|strand|scalp|braid|bun\b/],
  ['metal', /crown|gold|metal|jewel|trim|belt|buckle|brooch|props?\b|necklace|earring/], ['gown', /dress|gown|cloth|velvet|damask|skirt|sleeve|robe|outfit|bodice|cape|cloak|fabric|costume|top|bottom/],
  ['plain', /shoe|boot|foot|linen|veil|chemise|shirt|stocking/], ['skin', /skin|body|face|head|hand|arm|leg|teeth|mouth|tongue|nail|lip/],
];
const guestWord = name => (GUEST_WORDS.find(([, re]) => re.test(name.toLowerCase())) || [null])[0];

/* Names in use for the same bone: this game's, Mixamo, Unreal, VRM, Character Creator, Blender */
const GUEST_BONES = [
  ['hips', /^(hips?|pelvis)$/], ['spine', /^(spine|spine0?1|waist)$/], ['chest', /^(chest|upperchest|spine0?2|spine0?3)$/], ['neck', /^neck(0?1|twist0?1)?$/], ['head', /^head$/],
  ['eye', /^(eye|eyeball)$/], ['upperArm', /^(upperarm|arm)$/], ['lowerArm', /^(lowerarm|forearm)$/], ['upperLeg', /^(upperleg|upleg|thigh)$/], ['lowerLeg', /^(lowerleg|leg|shin|calf)$/], ['foot', /^foot$/],
];
const PAIRED = ['eye', 'upperArm', 'lowerArm', 'upperLeg', 'lowerLeg', 'foot'];

function guestBone(name) {
  if (/^(skirt_[FBLR]{1,2}[12]|sleeve_[LR]1|braid_[LR]2)$/.test(name)) return name;
  const parts = name.replace(/^(mixamorig\d*|cc_base|j_bip_c|j_bip|j_adj|def|bip0?01|valvebiped)[:_\-\s.]*/i, '')
    .replace(/(left|right)/i, '_$1_').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const side = parts.some(p => p === 'l' || p === 'left') ? 'L' : parts.some(p => p === 'r' || p === 'right') ? 'R' : '';
  const core = parts.filter(p => !['l', 'r', 'left', 'right', 'c'].includes(p)).join('');
  const hit = GUEST_BONES.find(([, re]) => re.test(core));
  return hit && PAIRED.includes(hit[0]) === Boolean(side) ? hit[0] + (side && `_${side}`) : null;
}

/* What would stop this reader, said so that it can be put right in the program that made the file */
function guestTrouble(json) {
  const used = json.extensionsRequired || [], has = re => used.find(e => re.test(e));
  if (has(/draco/i)) return 'Its shapes are packed with Draco. Export again with compression off.';
  if (has(/meshopt/i)) return 'Its shapes are packed with Meshopt. Export again with compression off.';
  if (has(/basisu/i)) return 'Its pictures are KTX2. Export again with PNG, JPEG or WebP pictures.';
  if (!(json.meshes || []).length) return 'There is no shape in this file.';
  if ((json.images || []).some(i => i.bufferView === undefined)) return 'Its pictures are in other files. Export one GLB with everything inside.';
  return '';
}

class GuestStatue3D extends QueenStatue3D {
  /* A class for this file, because the parent builds her before anything can be set on her */
  static of(glb, fit) { return class extends GuestStatue3D { get glb() { return glb; } get fit() { return fit; } }; }

  makeMaterials(shared) {
    CrystalStatue3D.prototype.makeMaterials.call(this, shared);
    const { glb, fit } = this, { json } = glb, white = solidTexture(255), pictures = new Map();
    const picture = t => {
      if (!t) return white;
      if (!pictures.has(t.index)) {
        const d = json.textures[t.index];
        if (d.source === undefined) d.source = d.extensions.EXT_texture_webp.source;
        pictures.set(t.index, glb.texture(t.index));
      }
      return pictures.get(t.index);
    };
    this.pictures = pictures;
    const used = new Set(json.meshes.flatMap(m => m.primitives.map(p => p.material || 0)));
    this.parts = (json.materials || [{}]).map((d, i) => {
      const p = d.pbrMetallicRoughness || {}, mode = d.alphaMode || 'OPAQUE', name = d.name || `Material ${i + 1}`, relief = d.normalTexture;
      const mesh = json.meshes.find(m => m.primitives.some(q => (q.material || 0) === i)), word = guestWord(name) || guestWord((mesh && mesh.name) || '');
      const kind = fit.kinds[i] = fit.kinds[i] || (used.size === 1 ? 'whole' : word === 'fringe' ? 'plain' : word || 'plain');
      const or = (v, usual) => (v === undefined ? usual : v);
      return {
        name, kind, used: used.has(i), fringe: word === 'fringe', cut: mode !== 'OPAQUE', triangles: 0, spots: [], made: {},
        shift: p.baseColorTexture && p.baseColorTexture.extensions && p.baseColorTexture.extensions.KHR_texture_transform,
        uniforms: {
          uKind: { value: GUEST[{ skin: 'SKIN', eye: 'EYE', hair: 'HAIR', gown: 'GOWN', metal: 'METAL', whole: 'WHOLE' }[kind] || 'PLAIN'] },
          uColor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color(0, 0, 0) }, uDanger: { value: new THREE.Color(0, 0, 0) },
          uBase: { value: new THREE.Vector4(...or(p.baseColorFactor, [1, 1, 1, 1])) },
          uPbr: { value: new THREE.Vector2(or(p.roughnessFactor, 1), or(p.metallicFactor, 1)) },
          uHas: { value: new THREE.Vector3(relief ? 1 : 0, relief ? or(relief.scale, 1) : 1, p.metallicRoughnessTexture ? 1 : 0) },
          uCut: { value: mode === 'OPAQUE' ? -1 : mode === 'MASK' ? or(d.alphaCutoff, 0.5) : 0.35 },
          uCloth: { value: new THREE.Color(1, 1, 1) }, uHue: { value: new THREE.Vector2(1, 2) },
          tColor: { value: picture(p.baseColorTexture) }, tRelief: { value: picture(relief) }, tOrm: { value: picture(p.metallicRoughnessTexture) },
        },
      };
    });
    // One material can lie on a boned and on a stiff mesh: two shaders, the same settings
    this.dress = (part, skinning, morphTargets) => {
      const key = `${skinning}${morphTargets}`;
      if (!part.made[key]) {
        part.made[key] = litShader(GUEST_FS, shared, part.uniforms, { vertexShader: GUEST_VS, side: THREE.DoubleSide, skinning, morphTargets, alphaToCoverage: part.cut });     // fine hair: how much of a pixel it covers
        part.made[key].userData.part = part;
      }
      return part.made[key];
    };
    this.cloth = this.living = this.parts;
    this.skinPart = { uniforms: { uBlink: { value: 0 } } };      // the Queen's movements leave here how far her eyes are shut
    this.lashes = [];
  }

  buildBody() {
    const { glb, fit } = this, { json } = glb, named = {};
    json.nodes.forEach((n, i) => { if (n.title === undefined) n.title = n.name || ''; n.name = `n${i}`; });     // names may repeat, or hold signs Three.js reads as paths
    const nodes = json.nodes.map(n => {
      const b = new THREE.Bone();
      b.name = n.name;
      if (n.matrix) new THREE.Matrix4().fromArray(n.matrix).decompose(b.position, b.quaternion, b.scale);
      if (n.translation) b.position.fromArray(n.translation);
      if (n.rotation) b.quaternion.fromArray(n.rotation);
      if (n.scale) b.scale.fromArray(n.scale);
      return b;
    });
    json.nodes.forEach((n, i) => (n.children || []).forEach(c => nodes[i].add(nodes[c])));
    const joints = new Set((json.skins || []).flatMap(s => s.joints));
    for (const i of joints) { const b = guestBone(json.nodes[i].title); if (b && !named[b]) named[b] = nodes[i]; }
    this.joints = joints.size;
    this.known = Object.keys(named);

    const root = new THREE.Group();
    json.scenes[json.scene || 0].nodes.forEach(i => root.add(nodes[i]));
    this.body = new THREE.Group();
    this.body.rotation.y = fit.turn * Math.PI / 180;
    this.body.add(root);
    this.bodyGroup.add(this.body);
    this.bodyGroup.updateMatrixWorld(true);
    this.lids = [];
    this.meshes = json.nodes.flatMap((n, i) => (n.mesh === undefined ? [] : json.meshes[n.mesh].primitives.map(p => this.piece(p, n, nodes, nodes[i])).filter(Boolean)));
    if (!this.meshes.length) throw new Error('Nothing in this file can be drawn');
    this.skins = this.meshes.filter(m => m.isSkinnedMesh || m.material.userData.part.cut);     // what the passes with one material must not draw as it stands

    // How the parent of each bone stands in the hall, to turn the bone about the hall's own axes
    for (const b of Object.values(named)) {
      const q = new THREE.Quaternion(), s = new THREE.Vector3();
      b.parent.matrixWorld.decompose(new THREE.Vector3(), q, s);
      b.userData = { out: q.clone(), in: q.clone().invert(), scale: s.y || 1 };
    }
    const clips = this.readClips();
    this.byHand = { arms: !clips.Idle, legs: !clips.Walk };
    if (this.byHand.arms) this.lowerArms(named);
    if (!named.hips) { named.hips = new THREE.Bone(); named.hips.userData = { out: new THREE.Quaternion(), in: new THREE.Quaternion(), scale: 1 }; }
    this.metre = 1;
    this.bones = named;
    this.rig(root, named, Object.fromEntries(['Idle', 'Walk', 'Curtsy'].map(k => [k, clips[k] || new THREE.AnimationClip(k, 1, [])])));
    for (const n of ['lowerLeg_L', 'lowerLeg_R']) if (named[n]) this.moved.push({ bone: named[n], clean: named[n].quaternion.clone() });
    if (clips.Walk) this.stride = this.readStride(named);

    // Her size, from the way she stands
    this.headYaw = this.headPitch = 0;
    this.pose({ walk: 0, time: 0, still: true, dt: 0 });
    const box = this.measure();
    this.tall = box.max.y - box.min.y;
    this.eyes = (fit.eyes || (fit.eyes = this.guessEyes(named, box))) * this.tall;
    this.metre = this.eyes / QUEEN_EYES;
    root.position.y = -box.min.y;
    this.body.scale.setScalar(EYE_HEIGHT / this.eyes);
  }

  buildHead() {}

  /* One piece of her: a mesh with one material */
  piece(p, node, nodes, at) {
    const { glb } = this, { json } = glb, a = p.attributes, part = this.parts[p.material || 0];
    if ((p.mode !== undefined && p.mode !== 4) || part.kind === 'hide') return null;
    const g = new THREE.BufferGeometry(), count = json.accessors[a.POSITION].count;
    const index = p.indices === undefined ? Uint32Array.from({ length: count }, (_, i) => i) : glb.accessor(p.indices).array;
    g.setIndex(new THREE.BufferAttribute(index instanceof Uint8Array ? Uint16Array.from(index) : index, 1));
    g.setAttribute('position', glb.attribute(a.POSITION));
    if (a.NORMAL === undefined) g.computeVertexNormals(); else g.setAttribute('normal', glb.attribute(a.NORMAL));
    g.setAttribute('uv', new THREE.BufferAttribute(this.readUv(a.TEXCOORD_0, count, part.shift), 2));
    g.setAttribute('aShade', a.COLOR_0 === undefined ? new THREE.BufferAttribute(new Uint8Array(count * 3).fill(255), 3, true) : glb.attribute(a.COLOR_0));
    part.triangles += index.length / 3;

    const lids = this.lidShapes(p, json.meshes[node.mesh]);
    if (lids.length) { g.morphAttributes.position = lids.map(i => glb.attribute(i)); g.morphTargetsRelative = true; }
    const boned = node.skin !== undefined && a.JOINTS_0 !== undefined, material = this.dress(part, boned, lids.length > 0);
    let m;
    if (boned) {
      const skin = json.skins[node.skin], inverse = skin.inverseBindMatrices === undefined ? null : glb.accessor(skin.inverseBindMatrices).array;
      g.setAttribute('skinIndex', glb.attribute(a.JOINTS_0));
      g.setAttribute('skinWeight', glb.attribute(a.WEIGHTS_0));
      m = new THREE.SkinnedMesh(g, material);
      this.body.add(m);
      m.bind(new THREE.Skeleton(skin.joints.map(j => nodes[j]), skin.joints.map((_, i) => (inverse ? new THREE.Matrix4().fromArray(inverse, i * 16) : new THREE.Matrix4()))), new THREE.Matrix4());
      if (!part.cut) m.layers.enable(LAYER_BONES);
    } else at.add(m = new THREE.Mesh(g, material));
    if (lids.length) this.lids.push(m);
    return m;
  }

  /* Where the pictures lie on her, with the file's own shift and scale worked in */
  readUv(i, count, shift) {
    const out = new Float32Array(count * 2);
    if (i === undefined) return out;
    const { array } = this.glb.accessor(i), k = array instanceof Uint8Array ? 1 / 255 : array instanceof Uint16Array ? 1 / 65535 : 1;
    const { offset = [0, 0], scale = [1, 1], rotation = 0 } = shift || {}, c = Math.cos(rotation), s = Math.sin(rotation);
    for (let n = 0; n < count; n++) {
      const u = array[n * 2] * k * scale[0], v = array[n * 2 + 1] * k * scale[1];
      out[n * 2] = c * u + s * v + offset[0]; out[n * 2 + 1] = c * v - s * u + offset[1];
    }
    return out;
  }

  /* The shapes that shut her eyes: one for both, or one for each */
  lidShapes(p, mesh) {
    const names = (mesh.extras && mesh.extras.targetNames) || [], all = names.map((n, i) => [n, i]).filter(([n]) => /blink|eyes?_?clos/i.test(n));
    const both = all.filter(([n]) => /(blink|clos\w*)$/i.test(n) && !/(left|right)$/i.test(n)), pick = both.length ? both.slice(0, 1) : all.filter(([n]) => /(left|right|[_.]l|[_.]r)$/i.test(n)).slice(0, 2);
    return pick.map(([, i]) => p.targets && p.targets[i] && p.targets[i].POSITION).filter(i => i !== undefined);
  }

  /* Clips by what their names say. The way she covers is taken out: the game moves her itself. */
  readClips() {
    const { glb } = this, { json } = glb, out = {};
    const kinds = { rotation: [THREE.QuaternionKeyframeTrack, 'quaternion', 4], translation: [THREE.VectorKeyframeTrack, 'position', 3], scale: [THREE.VectorKeyframeTrack, 'scale', 3] };
    this.clipNames = (json.animations || []).map((a, i) => a.name || `Clip ${i + 1}`);
    for (const [want, re] of [['Walk', /walk|strut|stroll/i], ['Curtsy', /curts|\bbow|greet/i], ['Idle', /idle|stand|breath|rest/i]]) {
      const i = this.clipNames.findIndex(n => re.test(n));
      if (i < 0) continue;
      const a = json.animations[i], channels = a.channels.filter(c => kinds[c.target.path] && c.target.node !== undefined);
      const from = Math.min(...channels.map(c => glb.numbers(a.samplers[c.sampler].input)[0]));
      const tracks = channels.map(c => {
        const s = a.samplers[c.sampler], [Track, path, n] = kinds[c.target.path], times = Float32Array.from(glb.numbers(s.input), t => t - from);
        let values = Float32Array.from(glb.numbers(s.output));
        if (s.interpolation === 'CUBICSPLINE') values = values.filter((_, k) => Math.floor(k / n) % 3 === 1);        // the points without their tangents
        const last = times.length - 1;
        if (want === 'Walk' && path === 'position' && last > 0) {
          const drift = [0, 1, 2].map(k => values[last * 3 + k] - values[k]);
          for (let t = 0; t <= last; t++) for (let k = 0; k < 3; k++) values[t * 3 + k] -= drift[k] * times[t] / times[last];
        }
        return new Track(`${json.nodes[c.target.node].name}.${path}`, times, values);
      });
      out[want] = new THREE.AnimationClip(want, -1, tracks);
      out[want].title = this.clipNames[i];
    }
    this.clipsFound = Object.fromEntries(Object.entries(out).map(([k, c]) => [k, c.title]));
    return out;
  }

  /* A model without a standing clip holds its arms out: let them hang */
  lowerArms(named) {
    for (const side of ['L', 'R']) {
      const arm = named[`upperArm_${side}`], elbow = named[`lowerArm_${side}`];
      if (!arm || !elbow) continue;
      const a = arm.getWorldPosition(new THREE.Vector3()), dir = elbow.getWorldPosition(new THREE.Vector3()).sub(a).normalize();
      const down = new THREE.Vector3(Math.sign(a.x) * 0.26, -1, 0.05).normalize();
      if (dir.angleTo(down) < 0.3) continue;
      const { out, in: back } = arm.userData;
      arm.quaternion.premultiply(out).premultiply(new THREE.Quaternion().setFromUnitVectors(dir, down)).premultiply(back);
    }
    this.bodyGroup.updateMatrixWorld(true);
  }

  /* How many strides the walk clip holds, and where in it the left foot is furthest forward */
  readStride(named) {
    const [l, r] = named.foot_L && named.foot_R ? [named.foot_L, named.foot_R] : [named.lowerLeg_L, named.lowerLeg_R], { Idle, Walk } = this.clips, N = 48, apart = [];
    if (!l || !r) return this.stride;
    const show = walk => { Walk.setEffectiveWeight(walk); Idle.setEffectiveWeight(1 - walk); this.mixer.update(0); this.bodyGroup.updateMatrixWorld(true); };
    for (let i = 0; i < N; i++) {
      Walk.time = i / N * Walk.getClip().duration;
      show(1);
      apart.push(l.getWorldPosition(new THREE.Vector3()).z - r.getWorldPosition(new THREE.Vector3()).z);
    }
    show(0);
    for (const m of this.moved) m.clean.copy(m.bone.quaternion);
    this.hipsAt.copy(this.bones.hips.position);
    let best = { size: 0 };
    for (let h = 1; h <= 4; h++) {
      const c = apart.reduce((s, d, i) => s + d * Math.cos(2 * Math.PI * h * i / N), 0), s = apart.reduce((t, d, i) => t + d * Math.sin(2 * Math.PI * h * i / N), 0);
      if (Math.hypot(c, s) > best.size) best = { size: Math.hypot(c, s), count: h, from: (Math.atan2(s, c) / (2 * Math.PI * h) + 1) % 1 };
    }
    this.step = best.size * 2 / N;                 // how far each foot goes before and behind the other
    return best.size > 0 ? { count: best.count, from: best.from } : this.stride;
  }

  /* Her outline as she stands, and where on the pictures each height of her is */
  measure() {
    this.bodyGroup.updateMatrixWorld(true);
    const box = new THREE.Box3(), v = new THREE.Vector3(), at = new THREE.Vector3(), m4 = new THREE.Matrix4();
    for (const m of this.meshes) {
      const { position: P, uv, skinIndex: J, skinWeight: W } = m.geometry.attributes, { spots } = m.material.userData.part, every = Math.max(1, Math.floor(P.count / 3000));
      for (let i = 0; i < P.count; i += every) {
        v.fromBufferAttribute(P, i);
        if (!m.isSkinnedMesh) at.copy(v).applyMatrix4(m.matrixWorld);
        else {
          at.set(0, 0, 0);
          let sum = 0;
          for (let k = 0; k < 4; k++) {
            const w = W.array[i * 4 + k], j = J.array[i * 4 + k];
            if (!w) continue;
            at.addScaledVector(v.clone().applyMatrix4(m4.multiplyMatrices(m.skeleton.bones[j].matrixWorld, m.skeleton.boneInverses[j])), w);
            sum += w;
          }
          at.divideScalar(sum || 1);
        }
        box.expandByPoint(at);
        spots.push([at.y, uv.getX(i), uv.getY(i)]);
      }
    }
    for (const p of this.parts) for (const s of p.spots) s[0] = (s[0] - box.min.y) / (box.max.y - box.min.y);
    return box;
  }

  /* Height of her eyes as a share of her whole height */
  guessEyes(named, box) {
    const y = b => (b.getWorldPosition(new THREE.Vector3()).y - box.min.y) / (box.max.y - box.min.y);
    const e = named.eye_L || named.eye_R, share = e ? y(e) : named.head ? y(named.head) + 0.43 * (1 - y(named.head)) : 0.93;
    this.eyesFrom = e ? 'her eye bones' : named.head ? 'her head bone' : 'her height';
    return clamp(share, 0.7, 0.99);
  }

  /* The usual colour of her gown, read where a gown must be: between shin and thigh */
  readGown() {
    if (this.gownRead) return;
    this.gownRead = true;
    for (const p of this.parts) {
      if (p.kind !== 'gown' && p.kind !== 'whole') continue;
      const { uCloth, uHue, tColor } = p.uniforms, image = tColor.value.image, wide = p.kind === 'gown' ? [0.30, 0.45] : [0.10, 0.17];
      uHue.value.set(wide[0] * this.fit.hue, wide[1] * this.fit.hue);
      if (!image || !image.width || image.data) continue;                      // plain colour, no picture
      const canvas = document.createElement('canvas'), w = canvas.width = Math.min(512, image.width), h = canvas.height = Math.min(512, image.height), draw = canvas.getContext('2d');
      draw.drawImage(image, 0, 0, w, h);
      const { data } = draw.getImageData(0, 0, w, h), low = p.spots.filter(s => s[0] > 0.10 && s[0] < 0.45), from = low.length > 30 ? low : p.spots;
      const wrap = (x, n) => Math.min(n - 1, Math.floor((x - Math.floor(x)) * n)), middle = c => {
        const all = from.map(([, u, v]) => data[(wrap(v, h) * w + wrap(u, w)) * 4 + c]).sort((a, b) => a - b);
        return (all[all.length >> 1] || 0) / 255;
      };
      uCloth.value.setRGB(middle(0), middle(1), middle(2));
    }
  }

  get painted() {
    if (!this.glb.painted()) return false;
    this.readGown();
    return true;
  }

  flatten(m) {
    const { part } = m.userData;
    if (!part) return super.flatten(m);
    const { uBase, tColor, uKind, uCut, uCloth, uHue } = part.uniforms, tone = uBase.value.toArray().slice(0, 3).map(v => Math.pow(v, 1 / 2.2));
    const pane = part.fringe ? PANE.SKIN : { skin: PANE.SKIN, eye: PANE.SKIN, whole: PANE.SKIN, hair: PANE.HAIR, gown: PANE.CLOTH, metal: PANE.GOLD }[part.kind] || PANE.LINEN;
    const flat = flatPane(pane, tone, { paint: GUEST_PAINT, map: tColor.value, skinning: m.skinning });
    Object.assign(flat.uniforms, { uKind, uCut, uCloth, uHue });
    return flat;
  }

  shift(bone, x, y, z) {
    const f = bone.userData;
    bone.position.add(new THREE.Vector3(x, y, z).multiplyScalar(this.metre / f.scale).applyQuaternion(f.in));
  }
  twist(bone, x, y, z) {
    if (bone) bone.quaternion.premultiply(bone.userData.out).premultiply(this.turn.setFromEuler(this.euler.set(x, y, z))).premultiply(bone.userData.in);
  }
  sway(a, go, free, rest) { super.sway(a, go, free * this.fit.sway, rest); }

  pose(o) {
    super.pose(o);
    for (const m of this.lids) m.morphTargetInfluences.fill(this.skinPart.uniforms.uBlink.value);
    if (o.still || !this.byHand.legs || o.phase === undefined || o.phase === null) return;
    // No walk clip: legs and arms swing by hand, enough to judge her by
    const B = this.bones, a = o.phase / WALK_STEP * Math.PI * 2, ahead = Math.cos(a) * o.walk, lift = Math.sin(a) * o.walk;
    this.twist(B.upperLeg_L, -0.40 * ahead, 0, 0); this.twist(B.upperLeg_R, 0.40 * ahead, 0, 0);
    this.twist(B.lowerLeg_L, 0.75 * Math.max(0, -lift), 0, 0); this.twist(B.lowerLeg_R, 0.75 * Math.max(0, lift), 0, 0);
    this.twist(B.upperArm_L, 0.26 * ahead, 0, 0); this.twist(B.upperArm_R, -0.26 * ahead, 0, 0);
  }

  /* What a person importing her wants to know: [good | note | bad, words] */
  report(bytes) {
    const out = [], say = (level, words) => out.push([level, words]), mb = bytes / 1e6, triangles = Math.round(this.parts.reduce((n, p) => n + p.triangles, 0));
    const list = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
    say(mb > 8 ? 'bad' : mb > 4 ? 'note' : 'good', `File of ${mb.toFixed(1)} MB${mb > 4 ? '. Aim for 4 MB or less, or phones will wait for her' : ''}.`);
    say(triangles > 120000 ? 'bad' : triangles > 60000 ? 'note' : 'good', `${triangles.toLocaleString('en')} triangles${triangles > 60000 ? '. Aim for 60,000 or fewer' : ''}.`);
    const sizes = [...this.pictures.values()].map(t => Math.max(t.image.width || 0, t.image.height || 0)), largest = Math.max(0, ...sizes);
    say(!sizes.length || largest > 2048 ? 'note' : 'good', sizes.length ? `${sizes.length} pictures, the largest ${largest} pixels${largest > 2048 ? '. 2048 is enough' : ''}.` : 'No pictures: she has plain colours only.');
    const gown = this.parts.some(p => p.used && p.kind === 'gown'), whole = this.parts.some(p => p.used && p.kind === 'whole');
    say(gown ? 'good' : 'note', gown ? 'Her gown has its own material, so it can take the colour of the glass cleanly.' : whole ? 'Everything is one material. The gown is told apart by its hue; a material of its own would be cleaner.' : 'No material is marked as gown. Choose which one it is below.');
    if (!this.joints) return [...out, ['bad', 'No skeleton: she glides like a statue. She needs bones and a walk.']];
    const words = { hips: 'hips', spine: 'spine', neck: 'neck', head: 'head', upperArm_L: 'arms', upperLeg_L: 'legs', foot_L: 'feet' }, lacks = Object.keys(words).filter(b => !this.known.includes(b)).map(b => words[b]);
    say(lacks.length ? 'bad' : 'good', lacks.length ? `${this.joints} bones, but none known as ${list(lacks)}.` : `${this.joints} bones, all the main ones known.`);
    for (const [k, words, without] of [['Walk', 'Walk clip', 'No walk clip: her legs and arms are swung by hand.'], ['Idle', 'Standing clip', 'No standing clip: her arms are lowered by hand.'], ['Curtsy', 'Curtsy clip', 'No curtsy clip: she will not bow on the title screen.']])
      say(this.clipsFound[k] ? 'good' : k === 'Curtsy' ? 'note' : 'bad', this.clipsFound[k] ? `${words}: “${this.clipsFound[k]}”${k === 'Walk' && this.stride.count > 1 ? `, ${this.stride.count} strides long` : ''}.` : without);
    say(this.known.includes('eye_L') ? 'good' : 'note', this.known.includes('eye_L') ? 'Her eyes can turn.' : 'No eye bones: she turns her head but her eyes stay fixed.');
    say(this.lids.length ? 'good' : 'note', this.lids.length ? 'She can blink.' : 'No blink shape: her eyes never shut.');
    const trails = ['skirt', 'sleeve', 'braid'].filter(k => this.known.some(b => b.startsWith(k)));
    say(trails.length ? 'good' : 'note', trails.length ? `Bones that trail behind her: ${list(trails)}.` : 'No bones for skirt, sleeves or braids: they move only as the clips move them.');
    return out;
  }
}
