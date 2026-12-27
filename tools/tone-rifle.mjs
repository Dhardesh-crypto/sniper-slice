// The Springfield's texture, from toy to service rifle: orange-red wood and sling to dark oiled
// walnut and leather, blue metal to worn gunmetal, both duller. From models-src/rifle.glb:
//   node tools/tone-rifle.mjs && node tools/prepare-models.mjs rifle_toned.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read('models-src/rifle.glb');
const edit = async (tex, f) => {
  const { data, info } = await sharp(tex.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) { const o = f(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255); for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, Math.min(255, o[c] * 255)); }
  tex.setImage(await sharp(data, { raw: info }).png().toBuffer()).setMimeType('image/png');
};
for (const m of doc.getRoot().listMaterials()) {
  await edit(m.getBaseColorTexture(), (r, g, b) => {
    const l = 0.4 * r + 0.4 * g + 0.2 * b, warm = Math.max(0, Math.min(1, ((r - b) / (Math.max(r, g, b) + 1e-3) - 0.12) / 0.2));
    const wood = [l * 0.98, l * 0.62, l * 0.38], steel = [l * 0.46, l * 0.45, l * 0.44];
    return wood.map((w, c) => w * warm + steel[c] * (1 - warm));
  });
  const mr = m.getMetallicRoughnessTexture();
  if (mr) await edit(mr, (r, g, b) => [r, Math.min(1, 0.5 + g * 0.45), b * 0.8]);
  m.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
}
await io.write('models-src/rifle_toned.glb', doc);
