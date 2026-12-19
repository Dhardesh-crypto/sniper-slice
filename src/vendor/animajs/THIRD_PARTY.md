# Credits and redistribution

The [MIT license](LICENSE) covers animaJS code, documentation and original geometry. The 200 original models consist of 12 butterflies, nine lowland insects and 179 animals in the [wildlife packs](assets/animals.json). Each original GLB contains the full license in `asset.extras.license`. All gallery images and animations are renders of the models in this repository.

## Optional sculpted animals

The twelve alternatives in [extras/sculpts](https://github.com/maxliebscher/animaJS/tree/main/extras/sculpts) start with AI-generated meshes and colour textures from [Tripo Studio](https://www.tripo3d.ai/). The animaJS versions include reduced and reposed surfaces, new skinning weights, fitted joint locations, transferred colour and an independent low-resolution mesh. They use the same motion code as the corresponding base animals. The project applies the MIT license to these files to the extent of the rights held by the authors. See [Tripo Terms of Service, section 5.2](https://www.tripo3d.ai/terms) for the origin of the generated material. The original Studio exports are excluded.

## Insect World

63 models adapt geometry by [xr843](https://github.com/xr843/insect-world/tree/f140a541239c16ac70fe774d077d4d1d8083a9dd), © 2026 xr843, under the [MIT license](assets/credits/InsectWorld.txt). The revision is `f140a541239c16ac70fe774d077d4d1d8083a9dd`. Keep the complete notice with copies or derivatives, including GLBs distributed separately. It is embedded in the near and far GLBs and included in both lab builds.

The [core manifest](assets/insects.json) records eight adaptations with their source and output checksums. The [extended manifest](assets/extended.json) covers the other 55 adaptations in `meadow`, `grass`, `pond`, `woodland`, `floor`, `garden`, `tropics` and `shelter`. The [builder list](tools/builders.json) pins the geometry source hashes. The catalogue uses no field-guide photographs, web interface or guide text.

## Three.js

[Three.js](https://github.com/mrdoob/three.js) is a peer dependency. The Pages and offline builds bundle Three.js and its GLTF loader. Both include the [complete Three.js notice](assets/credits/Three.txt).

## Motion references

[How the animals move](docs/MOTION.md) lists the data, authors, licenses and transformations behind the fitted horse, cattle, cat, mouse and other motion curves. Credit the cited datasets when redistributing these derived curves.

The articulated cat and fox use original procedural poses, joint weights, inverse kinematics and contact curves. The following references helped tune anatomy, timing and footfall order.

- [Mesh2Motion](https://mesh2motion.org/) provides a [fox and cat rig](https://github.com/Mesh2Motion/mesh2motion-assets/blob/main/rig-variations/fox-cat.blend) and [fox animation clips](https://github.com/Mesh2Motion/mesh2motion-app/tree/342da14956893dab0d2a4687588c2ce09f423e01/static/assets/fox/animations). The models, rigs and animations have a [CC0 dedication](https://github.com/Mesh2Motion/mesh2motion-app/blob/main/LICENSE-CC0.MD). We sampled ten clips for comparison, including the walk, trot, sneak, run and jump.
- [Katzensprung in Zeitlupe](https://commons.wikimedia.org/wiki/File:Katzensprung_in_Zeitlupe.webm) by MixiMix22, 2012, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Hand-marked landmarks in 21 frames of the side view informed the timing of the push, reach, tail rotation and landing. The study is two-dimensional. This repository distributes neither footage nor tracking data.
- Eadweard Muybridge, [Animal locomotion, plate 716](https://commons.wikimedia.org/wiki/File:Animal_locomotion._Plate_716_(Boston_Public_Library).jpg), Boston Public Library, public domain. The walk cycle also draws on measured [overground cat locomotion](https://pmc.ncbi.nlm.nih.gov/articles/PMC4137248/) and [crouched gait](https://pubmed.ncbi.nlm.nih.gov/8899606/).

No third-party rig, animation track, footage or photograph is embedded in the animal packs. The references above retain their own terms.
