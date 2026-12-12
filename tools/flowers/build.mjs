// Wildflowers for the Tuscan fields: TreeGen Studio's Common Poppy and Crown Anemone
// (github.com/SamG-Coder/ProcThreeTree v1.7.1, MIT), exported there as GLB (Mesh detail: Game,
// 256 px maps) into models-src/treegen/. Each is one 6-triangle mesh of crossed cut-out cards.
// This joins them into public/models/ground_flowers.glb, one mesh per kind named as ground.js
// knows it ('poppy', 'anemone'), with the maps as WebP; then run `npm run compress ground_flowers.glb`.
//   node tools/flowers/build.mjs
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { mergeDocuments, prune, dedup, textureCompress, unpartition } from '@gltf-transform/functions';
import sharp from 'sharp';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const SRC = { poppy: 'models-src/treegen/common_poppy.glb', anemone: 'models-src/treegen/crown_anemone.glb' };
const out = new Document(), scene = out.createScene('flowers');
for (const [kind, file] of Object.entries(SRC)) {
  const doc = await io.read(file);
  const map = mergeDocuments(out, doc);
  for (const s of doc.getRoot().listScenes()) {
    const merged = map.get(s);
    // Flatten: the flower's mesh node straight under our scene, named for its kind.
    merged.traverse((n) => { if (n.getMesh()) { n.setName(kind); n.getMesh().setName(kind); n.getMesh().listPrimitives()[0].getMaterial().setName(kind); scene.addChild(n.detach?.() ?? n); } });
    merged.dispose();
  }
}
await out.transform(unpartition(), dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 90 }));
await io.write('public/models/ground_flowers.glb', out);
console.log('ground_flowers.glb:', out.getRoot().listMeshes().map((m) => m.getName()).join(', '));
