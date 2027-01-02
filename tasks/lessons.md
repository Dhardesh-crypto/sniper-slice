# Lessons

## Verify model orientation on geometry, not by eye (2026-10-24)
**What happened:** the generated rifle ended up held backwards (butt forward). I first measured the
muzzle end correctly from the mesh, then flipped it after misreading a screenshot taken from an odd angle,
and confirmed the flip only with my own muzzle marker, which was built on the same wrong assumption.
**Pattern:** when a 3D asset looks wrong, measure a physical property of the mesh itself (e.g. the barrel
end is thin, the stock thick) in the frame you care about, and check every pose that uses it. Never
"verify" with a reference point derived from the assumption being tested.

## Bone axes on generated rigs are unknown (2026-10-24)
**What happened:** rotating Meshy bones about their local X (spine bend, forearm twist) twisted the arm
and torso the wrong way after a shot.
**Pattern:** don't apply local-axis bone rotations on a rig whose axes you haven't inspected. Prefer
world-space solutions (IK to targets, world-space deltas) that don't depend on bone axis conventions.

## Check stance poses against the world's cover heights (2026-10-24)
**What happened:** the crouch used the generated crouch-walk clip as-is; its head stayed at 1.34 m, so
crouching couldn't hide you behind a 1.0 m railing, which is the point of crouching in a stealth game.
**Pattern:** for every stance, measure the posed head/chest heights and compare them with the cover the
level offers (railings, sandbags, walls). The eye height, the camera and the guards' sight points must all
come from the same numbers.

## A cover multiplier is not cover (2026-10-24)
**What happened:** tall grass only multiplied the detection rate down (×0.12 crouched), so any guard with a
line of sight still "saw" you a little. Every system that asked "does he see you?" took any non-zero rate
as yes: alerted guards got your exact position, went into combat and shot you while you were concealed.
**Pattern:** separate "noticing something" from "has spotted you". Decide what hiding guarantees (here:
invisible beyond a short range, unspottable unless a clear look or point blank) and make every consumer
(AI targeting, firing, last-seen position, alarm) use the spotted flag, not the raw rate.

## Line of sight isn't visibility (2026-10-25)
- A guard on the ground "saw" a body lying on an 8 m tower platform through the railing gaps, so a
  silent De Lisle kill alerted the yard. A raycast that reaches something doesn't mean a person
  could notice it: something lying flat on a raised floor is hidden from below.
- **Rule:** when adding a perception check, ask what a person at that height and angle would really
  see, not only whether a ray gets through.

## Adding a field to saved data (2026-10-25)
- I added `mission: 'vineyard'` to the save snapshot, but `mission` already held the objectives, so
  every new save lost them and loading crashed half-way: a black screen.
- **Rule:** before adding a key to a saved object, check the existing keys; and keep startup code
  that applies saved data inside try/catch so a bad save can never stop the game from starting.

## A generated model is solid where its picture shows openings (2026-10-25)
- The image-to-3D watchtower and hunting stand looked right, but their cabins are closed shells (the
  openings are only painted) and their decks sit higher than ours, so guards on the platforms vanished.
  Raycasts didn't catch it (models aren't ray targets) and a close, low screenshot looked like normal
  railing cover.
- **Rule:** when a generated model goes where someone stands, render the same view with the model on and
  off. If anyone disappears, keep only the part below them (cut the geometry) and build the rest plainly.

## A slope rule applies to every slope (2026-10-25)
- The cliff rule (no walking up ground steeper than maxSlope, and steep cells blocked for the guards) also caught the
  trenches I cut on the same map: their sides were steeper than the cliffs' limit, so the nav grid turned every trench
  into a wall (two guards stood still) and a player in a trench could never have climbed out.
- **Rule:** when a map gets a slope rule, check every other bit of ground shaped on that map (trenches, ramps,
  craters) against it, and limit a nav block to where it's meant to apply.

## Generated models are far denser than they look (2026-10-25)
Tripo models come out at 10–38k triangles each, and every one is drawn three times (scene, ambient
occlusion, shadows). Simplify them on import (gltf-transform weld + simplify --ratio 0.25 --error 0.005,
which keeps their look) and measure the frame (GPU-timed post.draw at a real screen size, compared with the
previous commit) after any graphics pass, before calling it done.

## A marker for a slow round must be honest about depth (2026-10-25)
The scope's impact marker showed where the shot lands, projected on screen. With the De Lisle (260 m/s)
the round falls steeply at 300 m, so a shot clearing a head by 0.25–1.5 m lands metres behind it at a spot
that looks as if it sits on the head: about half the "marker on the head" aims missed. The marker now
moves to where the bullet passes at the distance of whatever shows under it, and it flies the bullet's own
step (a 1/120 s step drifted a few cm by 300 m, enough to clip a parapet the real round cleared). Test a
marker against the real shot from many aims (marker on target ⇒ hit), not one lucky aim on a range.

## Image-to-3D can't make leafy trees (2026-10-26)
Tripo turned an olive into bare branches, an oak into pale flakes and a bush into shards; only columnar
or solid crowns (cypress, umbrella pine) came out usable. Don't spend credits on broadleaf trees or
shrubs: keep the drawn leaf-card ones. Check every model on a contact sheet / in the prop viewer before
placing it, and note the viewer's light runs bright (judge colour in the game).

## Never test a float timer for exactly zero (2026-10-26)
`timer -= dt` lands a hair below 0 (−1.7e-16), so `!timer` stays false forever: X (ammo) died after the
first weapon switch. Clamp countdowns with Math.max(0, …) and compare with `<= 0`.

## A model that stands in for blocks must block what it shows (2026-10-26)
The crane model covered far more than its hidden collision blocks (portal, deck, cab), and only those
blocks stopped sight and bullets: guards saw and shot through the cab. Open structures need their own
meshes as raycast targets (with a BVH, three-mesh-bvh: 1.3 ms → 0.1 ms per ray), and enemy shots are
traced along the aim line so nothing they shouldn't reach through gets hit.
Same on the ship: its bridge block sat 9 m off the model's bridge, and a deck watch stood inside it,
seeing out (rays from inside a box miss its faces) while every bullet stopped on the block. Check that
no spawn point lies inside a hidden block, and prefer the model's meshes (BVH) over guessed blocks.

## Count draw calls before adding detailed props (2026-10-27)
The rebuilt pickups (7–15 merged meshes each, ~37 of them) doubled the harbour's draw calls
(656 → 1404): every mesh is drawn three times a frame (picture, shadow, AO pass), and the game
went sluggish. Anything placed many times over gets instanced per (kind, material); measure
`renderer.info.render.calls` (autoReset off) with the new things shown and hidden before shipping.

## Draw-call counts flip between frames (2026-10-27)
Shadows are redrawn every other frame, so one frame's `renderer.info.render.calls` is either the
shadow frame or not: a before/after taken on different parities looked like the harbour had doubled.
Count two frames and halve (tools/bench.js), and compare against the old commit served from a
worktree, not against numbers noted earlier. Fire page-reloading benchmarks one per message: sent
together they ran in each other's pages and filed results under the wrong mission.

- Long unattended GPU batches (StableGen skins): hold the Mac awake (`caffeinate -i -w <batch pid>`); idle sleep
  stretched 10-minute buildings to 8 hours overnight (2026-11-01).

## Ruins: nothing may hang in the air (2026-11-04)
- Taking a house out of a row uncovers the neighbour's side wall, and `Builder.windows`/the kit dress those too (frames, sills, cornice, up to 0.65 m out). They were buried; in a ruin they float. Scan the footprint for leftover meshes (world-space vertices, merged decor included), don't trust the view. A ruin itself takes no dressing: its windows and doors are holes.

## Testing renders from the console (2026-11-05)

**What happened:** buildings vanished from test shots, with GL_INVALID_OPERATION on sampler types. It looked like a game bug; it was `renderer.setSize()` in my screenshot helper. With the pane hidden the page's own image also lagged a shot behind.
**Pattern:** render at the game's own size and POST `toDataURL` to a local receiver; don't resize the renderer for a test shot, and don't trust a screenshot of a hidden pane. `import('/src/…')` in the console can load a second copy of a module with its own state, so read state through `window.game`.

## Tests that say "fine" while the thing is broken (2026-11-05)
Dragging the wounded: `world.raycastSegment` also hits soldiers' hit zones, so a ray from a man's feet hit his own
leg and every drag was called off as "a wall in the way". For walls use `world.boxAlong`. `nav` paths end up to
a cell short, so "arrived" can be 2 m off: close the last steps by eye. A sight line to a man on the ground needs
to aim above him, or it hits the ground beside him. A collision count read zero while a frame showed the man on the
far side of a wall: look at the picture as well as the number, and prove the feature fires, not just that nothing broke.

## A colour problem can live after the lighting (2026-11-06)
The blue on Vineyard looked like light or haze and was the bloom. Turn each stage off in a frozen frame before reading its code: a tint that stays on a man 2 m from the camera with the sky fill off isn't fog. "Normal" missions may only be facing the other way: compare the same view of the sun. And check a comparison can fail: old and new bloom "matched" on an explosion because bloom had no effect on that frame at all.

## A one-way slope is a trap, and a flood fill can miss it (2026-11-06)
`maxSlope` only stops you going up, so any bank steeper than it can be walked down and not back. A flood fill on 8 directions passed the old bank anyway, because a shallow diagonal along it stays under the limit: nobody plays like that. Walk it for real, both ways, and run a new check against the broken version before trusting it.
Box3.setFromObject counts children: a block with a model hung on it no longer matches its stored box, so "find it and remove it" quietly removes nothing, and its centre is the model's. And pieces sharing a model's vertices through an index each report the whole model's bounds: a mission whose two targets were 22 m apart had one centre.

## A calm read cannot be filtered into a shout (2026-11-06)
Direct the performance at generation (Eleven v3 `[shouting]`); filtering or levelling a calm read can't do it. Capitals in Eleven v3 can lose an umlaut ("SANITÄTER" came out "Sanitator"): write such words in normal case, and check each take with speech-to-text.

## Don't call the game unplayed (2026-11-08)
I wrote "nobody has played it properly" because my own checks are scripted. The user plays every build by hand. Say "I haven't played it by hand" about my own testing, never about the user's.

## A material's envMapIntensity does nothing without its own envMap (2026-11-08)
three.js (r186) applies `material.envMapIntensity` only when `material.envMap` is set; with just `scene.environment`, every material gets `scene.environmentIntensity`. Months of per-loader values (0.15, 0.6) changed nothing. Set the env map on the material (materials.js does) or change scene.environmentIntensity, and measure the uniform, not the property.

## Measure a texture over the surface that uses it (2026-11-08)
A plain average of a model's texture counts the gutters between its UV islands: a building skin read albedo 0.009 that was really 0.25. Sample the maps at points on the triangles, weighted by area (materials.js `surfaceStats`, `tools/skins/uv-mask.mjs` offline).


## Rigging and animation checklist (2026-11-11, after @maxt3chno's 11 fixes)
Read before rigging a new character or changing a clip. Source: x.com/maxt3chno/status/2120263514761912346.
1. A bad mesh costs more in fixes than a new one: judge the mesh first, regenerate rather than patch.
2. Don't keep Tripo/Meshy weights: redo them (tripo_rig.py already does, with bone heat).
3. Anything that must open (a mouth, a flap, a holster) is generated open: a bone can close it, nothing can split a fused mesh.
4. Arms well away from the body in the reference picture (T-pose, or a wide A), so arm weights don't bleed onto the sides and thighs. Our rig asks for a 30° A-pose because the guard skeleton rests there; that is how the greatcoat came to be dragged by the arm. For coats, capes and packs ask for wider arms and pose the skeleton to match before weighting.
5. Check the skeleton is symmetric (left and right joints mirrored) before animating on it.
6. A part that must act on its own (jaw, ears, a dog's tail) gets its own bone.
7. A body that shakes after motion is fitted to it is noise: smooth the torso's total lean, and how it is split between hips and spine, separately.
8. Knees pop when IK takes a leg almost straight: use a soft limit near full extension, never a hard one (foot IK, crouch, crawl).
9. A big twist at the shoulder or forearm thins the arm: it needs twist bones (three, not one). Our 24-bone rig has none, so keep clips under about 60° of twist, or add twist bones before a pose that needs more.
10. After moving a clip to another body, check the contacts (feet on the ground, hands on the rifle, the ledge, the ladder): poses carry over, proportions don't.
11. Check from an angle the reference didn't have: a 3/4 view shows what front and side hide. Contact sheets get a 3/4 frame.

## Tools that write more than they're asked (2026-11-26)
- After any model tool, `git status public/models`: `prepare-models.mjs` used to recompress every uncompressed model, not just the ones named (20 region skins changed by a run on three guards). It passes its names on now; check anyway.
- Editing a file another session also has uncommitted edits in: in Python, `open(p, 'w').write(f(open(p).read()))` truncates the file before reading it (the `'w'` open happens first). Read into a variable, then write. Stage only your own lines (a blob built from HEAD plus your edits, `git update-index --cacheinfo`).

## Water and trees made real (2026-12-03)
- A render target with mipmaps or multisampling is resolved and re-mipped after every `renderer.render()` into it. Baking 64 views as 64 renders into one 2048² atlas cost 15 ms on the GPU and minutes in the smoke test's software renderer (vineyard timed out). Put all the views in one draw (instanced copies laid out on the atlas under one camera).
- Creating a render target in the middle of a frame (`initRenderTarget`) binds framebuffers behind three's back: read the binding you need first, and tell three (`renderer.state.bindFramebuffer`) after any raw `gl.bindFramebuffer`.
- ez-tree works in its own units (the trunk's length 60 ≈ the whole tree): set branch lengths and leaf sizes in those, then scale; metres put in directly gave a bare stick.
- A pixel copied from the frame already carries its mist: tinting it as water (absorption) tints the mist too (a cyan stream far off). Take the mist out first (the fog of black), tint the rest.
- Forest mist (density 0.008) hides 300 m completely: before/after pictures of distant trees need the mist thinned, said so in the file name (`-thin-`).

## Worn building edges (2026-12-31)
- Moving both faces of a corner back alike moves its line straight away from whoever faces it, so it still looks ruled. It has to wander sideways too.
- Points moved sideways at an edge fold over their neighbours unless the whole strip gives with them (lift in wear.js).
- A roof's bounding box is not a wall: used to hide what's behind it, it cut a black strip out of every gable end.
- A picture that changed where the change shouldn't reach is a bug until proven otherwise: the church's lost light was waved off as a leak put right. Switch each light off in turn, old and new, before explaining it.
- Forcing a mesh's drawRange for a test picture does nothing if its onAfterShadow puts it back: two identical pictures then "prove" there is no pop. Check that the two really differ.
- "It doesn't work" in a test picture may be the picture: the grass underfoot was pressed all along, the test walked through a bare gap. Force the effect everywhere first (fill the map), then look for it where it should be.
- Averaging directions cancels them: blades pushed left and right of a boot came out as not pushed at all. Keep how much apart from which way.

