'use strict';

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

/* What a person importing her wants to know: [good | note | bad, words] */
function guestReport(her, bytes) {
  const out = [], say = (level, words) => out.push([level, words]), mb = bytes / 1e6, triangles = Math.round(her.parts.reduce((n, p) => n + p.triangles, 0));
  const list = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
  say(mb > 8 ? 'bad' : mb > 4 ? 'note' : 'good', `File of ${mb.toFixed(1)} MB${mb > 4 ? '. Aim for 4 MB or less, or phones will wait for her' : ''}.`);
  say(triangles > 120000 ? 'bad' : triangles > 60000 ? 'note' : 'good', `${triangles.toLocaleString('en')} triangles${triangles > 60000 ? '. Aim for 60,000 or fewer' : ''}.`);
  const sizes = [...her.pictures.values()].map(t => Math.max(t.image.width || 0, t.image.height || 0)), largest = Math.max(0, ...sizes);
  say(!sizes.length || largest > 2048 ? 'note' : 'good', sizes.length ? `${sizes.length} pictures, the largest ${largest} pixels${largest > 2048 ? '. 2048 is enough' : ''}.` : 'No pictures: she has plain colours only.');
  const gown = her.parts.some(p => p.used && p.kind === 'gown'), whole = her.parts.some(p => p.used && p.kind === 'whole');
  say(gown ? 'good' : 'note', gown ? 'Her gown has its own material, so it can take the colour of the glass cleanly.' : whole ? 'Everything is one material. The gown is told apart by its hue; a material of its own would be cleaner.' : 'No material is marked as gown. Choose which one it is below.');
  if (!her.joints) return [...out, ['bad', 'No skeleton: she glides like a statue. She needs bones and a walk.']];
  const words = { hips: 'hips', spine: 'spine', neck: 'neck', head: 'head', upperArm_L: 'arms', upperLeg_L: 'legs', foot_L: 'feet' }, lacks = Object.keys(words).filter(b => !her.known.includes(b)).map(b => words[b]);
  say(lacks.length ? 'bad' : 'good', lacks.length ? `${her.joints} bones, but none known as ${list(lacks)}.` : `${her.joints} bones, all the main ones known.`);
  for (const [k, words, without] of [['Walk', 'Walk clip', 'No walk clip: her legs and arms are swung by hand.'], ['Idle', 'Standing clip', 'No standing clip: her arms are lowered by hand.'], ['Curtsy', 'Curtsy clip', 'No curtsy clip: she will not bow on the title screen.']])
    say(her.clipsFound[k] ? 'good' : k === 'Curtsy' ? 'note' : 'bad', her.clipsFound[k] ? `${words}: “${her.clipsFound[k]}”${k === 'Walk' && her.stride.count > 1 ? `, ${her.stride.count} strides long` : ''}.` : without);
  say(her.known.includes('eye_L') ? 'good' : 'note', her.known.includes('eye_L') ? 'Her eyes can turn.' : 'No eye bones: she turns her head but her eyes stay fixed.');
  say(her.lids.length ? 'good' : 'note', her.lids.length ? 'She can blink.' : 'No blink shape: her eyes never shut.');
  const trails = ['skirt', 'sleeve', 'braid'].filter(k => her.known.some(b => b.startsWith(k)));
  say(trails.length ? 'good' : 'note', trails.length ? `Bones that trail behind her: ${list(trails)}.` : 'No bones for skirt, sleeves or braids: they move only as the clips move them.');
  return out;
}
