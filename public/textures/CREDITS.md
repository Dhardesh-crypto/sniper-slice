# Texture credits

- `forestGround.jpg`: *Forest Ground 04* by Poly Haven (polyhaven.com),
  CC0. Resized to 1024 px.
- The rock on the stones and boulders in `models/ground_detail.glb`: *Rock Boulder Dry* by Poly
  Haven (polyhaven.com), CC0. Resized to 1024 px.
- `crater.jpg`, `crater_n.jpg`: *Dry Ground Rocks* by Poly Haven (polyhaven.com), CC0. Colour 1024 px,
  normal map 512 px.
- `rubble.jpg`, `rubble_n.jpg`: *Concrete Debris* by Poly Haven (polyhaven.com), CC0. Colour 1024 px, normal
  map 512 px.
- `styles/tuscany/stone.jpg`: *Old Stone Wall* by Poly Haven (polyhaven.com), CC0. 1024 px.

The other photographs here were generated with Higgsfield for this game; the vegetation textures
in `models/tree_*.glb` and `models/ground_detail.glb` were rendered in Blender (tools/blender), and so
were the far-country panoramas `horizon_*.webp` (tools/blender/horizon.py: procedural, no outside data).

The silver fir and the beech (`models/tree_fir_ez.glb`, `models/tree_beech_ez.glb`) were grown with
ez-tree by Daniel Greenheck (github.com/dgreenheck/ez-tree, MIT; used only by the tool in
`tools/eztree`, not shipped) and wear CC0 photographs, cut and composed there:
- the fir's needle sprays: *LeafSet019* by ambientCG (ambientcg.com), CC0;
- the beech's leaves: *LeafSet009* by ambientCG (ambientcg.com), CC0;
- the fir's bark: *Bark Brown 02* by Poly Haven (polyhaven.com), CC0 (colour and normal map, 512 px);
- the beech's bark: *Chinese Hackberry Bark* by Poly Haven (polyhaven.com), CC0 (colour greyed, and normal map, 512 px).

The ivy on Black Pine's ruined house (`models/ivy_ruin.glb`) was grown with tree.js by Casmo
(github.com/Casmo/tree.js, MIT; used only by the tool in `tools/ivy`, not shipped). Its leaf was drawn in code there.

The poppies and crown anemones in the Tuscan fields (`models/ground_flowers.glb`) were grown, textures
included, with ProcThreeTree / TreeGen by SamG-Coder and contributors (github.com/SamG-Coder/ProcThreeTree,
MIT, © 2026; used only to make the source files that `tools/flowers/build.mjs` merges, not shipped).

The ripples on rivers, lakes and the marsh are made in code at load (`src/world/water.js`): no file.
