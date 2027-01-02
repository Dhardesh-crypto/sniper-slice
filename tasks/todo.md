# Sniper Slice: a Sniper Elite 5-style vertical slice (three.js)

One mission on one small open map, playable in the browser. The goal is the *feel*: a scope
that breathes, a bullet that drops and drifts, an X-ray kill cam that rewards a good shot,
and guards who hear and hunt you.

## Stack
- three.js r186 + Vite (npm), plain JavaScript ES modules. `npm run dev` → play at localhost.
- All geometry built in code (low-poly, stylised Italian countryside, SE5's tone). No paid assets.
- Sound synthesised with WebAudio: gunshot, suppressed pistol, footsteps, wind, planes, siren.
- Skills: threejs-scene-setup, threejs-materials-lighting, fps-shooter, game-ai, camera-systems, game-feel.

## The mission
Map of about 500 × 500 m: hills, vineyards, tall grass, a road, and a walled farmhouse compound
with two watchtowers, a generator shed and an airfield edge where planes take off every ~90 s.
**Target:** a German officer who walks a routine between the villa, the terrace and the radio
truck. **Optional:** sabotage the radio truck. **Exit:** reach the extraction point at the river.
Fail when you're killed. Mission end screen shows shots, accuracy, longest shot, and detections.

## Phase 1: Foundation
- [x] Vite project, renderer, resize, Timer loop, fixed-step simulation (60 Hz) apart from rendering
- [x] Terrain from a heightmap (noise + hand-placed hills), sky, fog, sun with shadows
- [x] First-person controller: walk / sprint / crouch / prone, pointer lock, gravity on terrain
- [x] Settings: mouse sensitivity, FOV, invert Y
- **Check:** walk the map at 30 and 144 fps; movement speed and look feel identical

## Phase 2: Ballistics and scope (the heart of it)
- [x] Bullet as a simulated projectile: muzzle velocity ~800 m/s, gravity, air drag, wind drift, sub-stepped ray per tick so it never tunnels
- [x] Wind: direction + strength per mission, shown by grass/flag sway and a HUD indicator
- [x] Scope: two zoom levels (4× / 8×) via FOV, mil-dot reticle overlay, vignette, zeroing 100–500 m in 50 m steps
- [x] Sway driven by heart rate (sprinting raises it, resting lowers it), stance (prone steadiest)
- [x] Hold breath (Shift): sway drops, "empty lung" marker shows where the bullet will land; limited breath meter
- [x] Binoculars to tag enemies and read range
- [x] Rifle: bolt-action, 5-round magazine, recoil kick + scope settle; suppressed pistol for close work
- [x] Hit zones: head, torso, limbs; head = kill, torso by distance/organ
- **Check:** shots at 100 / 300 / 500 m land on the predicted point when zeroed correctly; a shooting-range debug toggle shows the bullet's path

## Feel pass (requested after Phase 2)
- [x] Third-person character like SE5: over-the-shoulder camera with collision while moving; the rifle scope and binoculars switch to first person; the pistol aims over the shoulder
- [x] Animated low-poly player (walk, sprint, crouch, prone crawl, holding rifle/pistol)
- [x] Third-person shots leave the muzzle toward the point under the crosshair
- [x] Less scope sway (~45% less)
- [x] Heavier recoil (bigger kick, roll, scope jolt) and a visible bolt cycle in the scope
- [x] Easier ballistics: faster, flatter bullet, wind effect scaled to 60%, empty-lung marker visible whenever scoped (setting: always / holding breath / off)
- [x] Punchier hits: meatier hit sounds, bigger dust and blood, stronger hit marker, harder fall, short slow-mo on kills
- **Check:** walk/crouch/prone in third person, camera never ends up inside walls or terrain, all range shots still verified

## Phase 3: X-ray kill cam
- [x] Trigger rules: headshot, long range (>150 m), or organ hit, with a cooldown so it doesn't play every kill
- [x] Bullet-follow camera: slow-motion (time scale ~0.05), camera chases the bullet with smoothing, slight orbit
- [x] X-ray reveal on impact: enemy body goes translucent, skeleton + organs (skull, ribs, heart, lungs, liver, spine) visible via a fresnel see-through shader
- [x] Damage shown on the X-ray: bone fractures, organ rupture marks, exit path
- [x] Skip with a click; setting for "always / sometimes / off"
- **Check:** kill cam plays smoothly at 60 fps and returns control cleanly with no camera jump

## Graphics pass (requested after Phase 3)
Goal: far smoother, less blocky visuals, with real animated characters.

Characters (Higgsfield → Meshy, ~144 credits of 220):
- [x] Concept art for each character in an A-pose, no weapon in hand (generate_image)
- [x] Player sniper (Allied) and German guard: textured, PBR, auto-rigged GLB (44 each)
- [x] Animation clips made once and shared across both rigs (8 each): idle, walk, rifle sprint, crouch walk, crawl (backward clip played in reverse), shot-and-fall forward, shot-and-fall backward
- [x] Officer: guard model with a peaked cap and lighter tunic tint (no extra credits), or a third model (+44)
- [x] Rifle: keep the procedural model, smoothed (or a generated one, +25), attached to the right-hand bone
- [x] Load with GLTFLoader + AnimationMixer, cross-fade clips by speed/stance, death clips replace the tilt fall; hit zones follow the skinned bones; the X-ray skeleton/organs attach to bones

Rendering (code only, no credits):
- [x] Post-processing: SMAA, ambient occlusion (GTAO), gentle bloom, colour grade and vignette
- [x] Cascaded shadow maps so shadows reach far without blur
- [x] Smooth-shaded, higher-detail trees; textured terrain, plaster, stone and roof tiles (procedural textures)
- [x] Denser grass close to the camera
- **Check:** before/after screenshots of the same views; ≥60 fps; X-ray kill cam still lines up with the new bodies

## Map and supplies (requested after the graphics pass)
- [x] Full-screen map (M): drawn from the terrain (colours, hill shading, 5 m / 25 m contours), road, buildings, trees, tall-grass cover, A–H × 1–8 grid; shows you, tagged enemies, bodies (filled = still to search), waypoint; pauses the game; click sets a waypoint, right-click clears, M closes, Esc goes to the menu
- [x] Waypoint marker in the world with distance; pinned to the minimap rim when off-screen
- [x] Rotating minimap (bottom-left, 110 m radius, N/E/S/W rim)
- [x] Search bodies (hold E, 1.1 s, crouching over the body): guards carry 3–7 rifle rounds and sometimes 2–5 pistol rounds; officers 6–10 pistol rounds and papers (intel for Phase 6). Reserves cap at 40 rifle / 32 pistol. Range dummies can't be searched; a body can only be searched once
- **Verified:** map opens with markers and grid reference ("You are in C6"); killed the west gate guard, walked to him, searched: +6 rifle rounds, stance restored, second search gives nothing

## Visual polish (requested after map and supplies)
- [x] Map edge: rolling, uneven hills with drier grass up the slopes and rock only on steep ground (no more brown walls)
- [x] Horizon: three rings of distant ridgelines (900 / 1500 / 2300 m), each hazier, so the valley sits in a wider landscape
- [x] Sky: the Sky shader's own drifting clouds (slowed after feedback: ~0.03 noise units/s), lower warmer late-afternoon sun (~24°)
- [x] Both hands on the rifle: two-bone IK pulls the left hand onto the fore-end (the farthest point the arm can reach), elbow bent down and out; carries: port (player), low ready (alert guards), prone (forward)
- [x] Guard poses: 'alert' (gate and tower guards: legs idle, rifle at low ready in both hands) and 'easy' (yard/barn guards and range dummies: full relaxed idle, rifle slung upright beside the right shoulder). Player with the pistol out slings the rifle the same way
- [x] Fixed: character culling sphere was in the wrong units (the mesh node is in centimetres), which hid bodies from some angles
- [x] Distant soldiers (>120 m) animate a third as often
- Frame cost now (background pane, 2×): high 17.8 / medium 14.7 / low 5 ms to draw, ~4 ms game logic
- Fixed after feedback ("holds the gun really weird after a shot"): the spine-bend and forearm-twist hacks (wrong bone axes on the Meshy rig) are gone. After a shot or while aiming in third person the rifle is shouldered: butt in the right shoulder pocket, barrel exactly along the line of sight, right hand on the grip and left hand on the fore-end by IK, with a small kick on recoil and while working the bolt. Reloading, sprinting and prone keep the carry poses
- Fixed after feedback ("butt sticking forward, barrel pointing backwards"): the rifle model's muzzle end had been flipped on a misread screenshot. Now set from the mesh itself (the barrel end is 2 cm thick, the stock 20 cm) and verified on geometry in every pose: idle/walk carry, shouldered after a shot (barrel on the line of sight), prone, alert guard, slung
- Not done: the left hand rests up to ~8–13 cm from the rifle when the arm can't reach further (the generated arms are short for a long rifle)

## Binocular zoom (requested)
- [x] Binoculars zoom like the scope: mouse wheel steps 4× (7.5°) ↔ 8× (3.5°) with the same smooth zoom; the mil scale redraws for each level; "4× / 8× BINOCULARS" shown at the bottom; the scope keeps its own zoom setting
- **Verified:** B opens at 4×, wheel in → 8× (FOV 3.50°), extra wheel stays at 8×, scope zoom untouched

## Phase 4: Stealth and sound masking
- [x] Player noise radius from stance and speed (prone ≈ silent, sprint loud)
- [x] Visibility from stance, distance, light, and cover (tall grass/bushes hide you when crouched/prone)
- [x] Gunshot noise: rifle ~400 m radius, suppressed pistol ~10 m
- [x] Sound masking: generator (constant, local), plane takeoffs (periodic), artillery barrage (timed). Shooting while masked shrinks the gunshot radius; a HUD icon shows when you are masked
- [x] Bodies: guards who find a body raise suspicion/alarm; carry and hide bodies in grass (searched bodies are still bodies)
- **Check:** a masked shot near the airfield doesn't alert the compound; an unmasked one does

## Phase 5: Enemy AI and alarms
- [x] Guard FSM: Patrol → Suspicious (investigate noise / glimpse) → Search (last known position, spread out) → Combat → back to Patrol with raised wariness
- [x] Vision cones with a detection meter per guard (fills faster when close / in the open), shown as on-screen arrows (Phase 4)
- [x] Hearing: react to player noise and gunshots; gunshot direction is estimated, not perfect, from far away (Phase 4)
- [x] A* on a grid over the map, cached paths, repath on a timer; ~~guards climb watchtower ladders~~ (tower guards hold their platforms instead)
- [x] Alarm: a guard in combat runs to the siren post; siren = whole compound alerted + 4 reinforcements arrive by truck. Disable the siren by cutting its wire
- [x] Combat: guards take cover, fire with reaction delay and distance-based inaccuracy
- **Check:** watch guards with a debug overlay (state + path + vision cone); no guard stuck >5 s

## Phase 6: Mission, HUD, feel
- [x] Objectives, target routine, radio sabotage, extraction trigger, end screen
- [x] HUD: ammo, breath, heart rate, stance, masking icon, detection arrows, compass with tags
- [x] Game feel: recoil, scope shake on shot, hit confirm sound, ~~ragdoll-style fall~~ (shot-and-fall clips), dust/blood puffs
- [x] Ambient audio: wind, birds, distant artillery; no bell-like sounds
- [x] Main menu, pause, restart
- **Check:** play the mission start to finish, both quietly and loudly, in the browser pane

## Out of scope for the first version
Multiple missions, upgrades and weapon workbench, traps/mines, climbing anywhere, story cutscenes, multiplayer.

## Review

### Phases 1–2 (done, 2026-10-24)
Run: `nvm use` (Node 22.19; Vite 8 won't run on the system Node 20.1), `npm install`, `npm run dev`, open the URL.
`npm test` runs the ballistics tests. `window.game.advance(seconds, fps)` steps the game synchronously for testing.

Verified:
- Ballistics (unit tests): with a 100 m zero the bullet drops 0.49 m at 300 m and 1.97 m at 500 m; 0.77 s flight to 500 m, arriving at 543 m/s; a 4 m/s crosswind drifts it 0.54 m at 500 m.
- In game, zeroed to each target's range and holding breath: torso hits at 100/200/300/500 m; the 400 m shot missed 40 cm downwind because of the ~3 m/s crosswind (as intended). The empty-lung marker predicted each impact within 0.4–3.4 cm.
- Prone breath-held headshot at 200 m; pistol hits torso 3/3 at 20 m; reload, weapon switch, sprint (heart rate 96 → 160 bpm), prone, wall collision.
- Binocular range readout and tagging (a cone plus a line-of-sight check: the officer is correctly not taggable while hidden behind the radio truck).
- Same movement at 30, 60 and 144 fps (fixed 60 Hz step; 144 fps within 5 cm).
- World render ~2 ms (425 draw calls, ~950k triangles) at 1024×768 @2×.

### Feel pass (done, 2026-10-24)
- Third person: an animated low-poly player (walk, sprint, crouch, prone crawl, rifle at port arms or slung, pistol in hand). The over-the-shoulder camera has a collision arm: with your back to the compound wall it pulls in to 0.6 m and stays outside the wall. The body hides when the camera is that close. The rifle scope and binoculars blend to the eye; the pistol aims over the shoulder.
- Third-person shots leave the muzzle toward the point under the crosshair (7 cm error at 100 m with spread off). Hip fire hit 5/6 at 100 m; the pistol over the shoulder hit 4/4 at 20 m.
- Sway is about half (≈3 mrad standing). Without holding breath, standing shots beyond 100 m miss by up to ~1 m; holding breath hit 5/5 (one an arm hit at 400 m). The landing marker now shows whenever scoped (setting: whenever scoped / holding breath / off) and was within 13 cm of every impact.
- Flatter bullet: 850 m/s and less drag, so it drops 1.52 m at 500 m with a 100 m zero; bullets feel 60% of the displayed wind.
- Recoil is ~1.7× bigger, with roll and shake. The bolt (1.4 s) visibly moves the scope.
- Meatier hit and impact sounds, bigger dust and blood (with exit spray), muzzle flash and smoke, a bigger hit marker that pops (red and longer for kills), bodies knocked back. Kills drop to ~0.25× speed for about half a second.

### Steady scope (2026-10-24)
- The scope no longer sways at rest (measured 0 mrad at 74 bpm), as in Sniper Elite. Sway only appears above ~100 bpm: 2.6 mrad right after a 4 s sprint (131 bpm), gone again within 9 s.
- Standing, not holding breath: torso kills at 100–400 m within 1–11 cm of the chest; at 500 m the wind pushed it 21 cm into the arm.

### Phase 3: X-ray kill cam (done, 2026-10-24)
- Each shot is pre-simulated at the trigger pull. A lethal, worthy shot is handed to the kill cam instead of the live bullet sim, and the hit is applied at the moment of impact.
- Choreography: ride the bullet (1.2–2.6 s by range), swing round to the side (0.6 s), X-ray (1.9 s) as the bullet passes through, then the fall at half speed (1.3 s). The world runs at 2–3% speed during the flight. The side is chosen for a clear view of the target.
- X-ray: the world is washed dark blue; the body turns into a fresnel ghost, with a skeleton (skull, jaw, spine, ribs, sternum, collarbones, shoulder blades, pelvis, limb bones) and organs (brain, heart, lungs, liver, stomach, kidneys, gut). Bones crack and organs rupture in the order the bullet reaches them, with fragments and sounds. Kit and the slung rifle hide.
- Afterwards the message names what was hit, e.g. "HEADSHOT · SKULL · BRAIN · 201 m", "HEART · LUNG · 301 m".
- Setting: sometimes (default: headshots, chest/pelvis or 150 m+ kills, at least 6 s apart, long or head shots always, others 50%) / every kill / off. In "sometimes" mode 5 of 12 ordinary 100 m chest kills got a cam. Click or Space skips; the skip click doesn't fire a round.
- Verified: 300 m chest (heart, lung, ribs), 200 m headshot, a pistol headshot at 14 m from third person, a 265 m compound guard (lungs, heart, ribs, spine), skip, return to the scope afterwards. X-ray frame ~2.9 ms.
- Anatomy is attached to the soldier's body group, so it follows the fall; when Phase 5 animates limbs, attach limb bones to their limb parts.

### Graphics pass (done, 2026-10-24)
Higgsfield: 168.5 credits used (220 → 52). Downloads live in models-src/ (ignored by git); `npm run models` prepares public/models/ (WebP 1024 textures; animation files stripped to skeleton + clip), 6 MB total.
- Characters: player sniper and German guard from concept art (gpt_image_2_5) → Meshy 7 image-to-3D, textured, PBR, auto-rigged (identical 24-bone skeletons). Clips (shared by both): idle, casual walk, rifle charge (sprint), cautious crouch walk, crawl (backward clip played reversed), shot-and-fall forward/backward. Rifle: Meshy 6 text-to-3D.
- Meshy's idle stands side-on; its hip, spine and neck twist is stripped in code so characters face where they look.
- Arms hold the rifle on a separate layer (a frozen frame of the sprint clip) over leg-only idle/walk/crouch; the rifle sits in the right hand at a fixed port-arms angle (the clips' left hand doesn't line up with a rifle).
- Hit zones are invisible capsules on the bones, so hits follow the animation: chest kills 100–500 m, headshots to 300 m (400/500 m missed in the wind, as before).
- X-ray: anatomy rides the bone frames; the ghost is the real skinned body. Verified at 200 m: ribs, heart, lungs.
- Guards die with shot-and-fall-forward/backward depending on the bullet's direction; officers are the guard model in a lighter tunic, no rifle.
- Rendering: post chain (4× MSAA HDR, GTAO, bloom above sky brightness, warm grade + vignette), procedural plaster/stone/roof-tile/wood/ground textures with normal maps at world scale, leaf-card tree crowns, dense shader-placed grass in an 80 m window around the player.
- Graphics setting: high / medium (default) / low. Frame cost in the (background) pane at 2× pixel ratio: 14.4 / 11.8 / 3.6 ms.
- Not done: the distant mountain walls still look flat; the player's left hand doesn't touch the rifle; guards don't hold rifles naturally while idle (same port-arms carry).

### Phase 4: Stealth and sound masking (done, 2026-10-24)
- Noise: footsteps by stance and speed (prone 1.2 m, crouch 3.5 m, walk 8 m, sprint 20 m, less when masked); rifle 400 m, pistol 10 m; bullet impacts 14 m; a falling body 9 m. Near shots alert, far shots make guards suspicious with a rough bearing.
- Masking: generator (local, always on), planes crossing the valley every 80–110 s (masked within ~500 m of the flight path), artillery barrages on the far hills every ~2 min (8 booms, each masking for ~1.7 s). A masked shot carries 12% as far (rifle 48 m). HUD: "SOUND MASKED · AIRCRAFT/ARTILLERY/GENERATOR", plus "AIRCRAFT APPROACHING / ARTILLERY INCOMING" a few seconds ahead.
- Sight: 120 m vision cone (55° full, 90° peripheral at 30%), towers see 30% further, alerted guards 30% further and faster; visibility from stance, movement and tall grass (crouched in grass ×0.12, prone ×0.05). Line of sight is raycast a few times a second per guard.
- Awareness: calm → suspicious ("?", at 45%) → alerted ("!"); guards turn toward the news and raise their rifles, calm down after 14 s of quiet (alerted holds 45 s). An alerted guard alerts others within 40 m (shouts don't cascade further; the siren comes in Phase 5).
- Bodies: guards within 45 m and 70° who can see an exposed body become alerted ("A BODY HAS BEEN FOUND"). F drags a body (slow walk, no shooting); dropped or killed in tall grass it's hidden. Map: hidden bodies grey.
- HUD: detection arcs around the crosshair pointing at each guard (white → yellow → red), ?/! over heads, "ENEMIES ALERTED / SUSPICIOUS" top-right, minimap rings for your footsteps (white) and your last shot (red).
- Verified: unmasked shot from the hill → all 7 compound guards suspicious; the same shot under artillery or a plane (48 m) → all calm. Standing in the open at 60 m → spotted in 2.0 s; prone in the open at 60 m → never; dragged a body 72 m into grass → hidden; a tower guard found an exposed body and alerted the two guards within 40 m only. Stealth costs <0.1 ms per frame.
- Known: some leaf cards on umbrella pines show as pale squares up close.

Notes for later phases:
- Tower guards stand dead centre and hide behind a corner post when seen from the start hill: offset them when they get patrol routes.
- Real mouse play (pointer lock) has not been tested by me; the browser pane runs hidden, so the tests drive input through `window.game`.

### Extra: dropped rifles and climbing (done, 2026-10-24)
- [x] A guard's rifle leaves his hands when he dies, tumbles and lies flat on whatever is below (ground, tower platform)
- [x] Gravity, step-up (0.55 m) and falling for the player; standing on boxes (wall tops, platforms, crates)
- [x] Space: climb onto ledges up to 2.7 m (the compound wall, crates, sandbags, the truck)
- [x] South-west tower: working ladder (W/S climb, Space let go, climb down from the top); railing opening
- [x] North-east tower: a 33-step open stair flight; villa terrace gets steps and a gap in the balustrade
- [x] Climbing and hard landings make noise; no aiming or shooting while climbing; dragged bodies stay on platforms
**Review:** scripted tests: all six rifles came to rest 4 cm above their floor, axis level (towers: on the
platform); ladder up in 4.75 s and back down; stairs up and down; wall climb then drop inside; railing
holds; prone can't climb. No climbing animation yet (walk stride on the ladder, arms free).

### Extra: arrow keys and a real crouch (done, 2026-10-24)
- [x] Arrow keys move like WASD; while aiming ↑/↓ zero the scope (Page Up/Down always)
- [x] Crouch pose lowered with world-space leg IK: head top 1.34 → 0.94 m (under the 1.0 m tower railing), feet planted
- [x] Aiming from a crouch rises to peek over cover (eye 0.85 → 1.2); guards check your head as well as your chest
- [x] No climbing onto railings, posts or roofs overhead
**Review:** behind the west railing of the ladder tower, a guard 45 m away sees a standing player, nothing of a
crouched one, and only the head while peeking to aim.

### Phase 5: Enemy AI and alarms (done, 2026-10-24)
- `src/ai/nav.js`: 1 m grid over 220 × 220 m around the compound from the collision boxes (0.45 m clearance), A* (octile, binary heap, no corner cutting), string-pulled paths; straight lines in the open outside the grid.
- `src/ai/guards.js`: modes post / investigate / search / combat / alarm / flee (officer). Yard and barn guards patrol; tower guards hold their platforms and fire from there. Stuck check (2 s without progress → repath, 3× → give up). F3 draws paths.
- Combat: cover behind boxes ≥ 0.9 m within 16 m that actually hide them from you; duck between shots, rise and shoulder the rifle 1 s before firing. First shot after 0.9–1.6 s (×1.5 beyond 100 m), then every 2.1–3.3 s. Hit chance 0.48·e^(−d/85), ×stance (crouch 0.75, prone 0.5), ×moving (0.75, sprint 0.5), ×0.45 if only your head shows, rising 15% per shot to ×1.6. 24–34 damage; health regenerates after 8 s without hits. Misses throw dust near you and crack past.
- Alarm: the nearest free guard (≤ 90 m) runs to the siren and sounds it after 1.5 s; every guard is alerted toward a rough guess of where you were; a truck with 4 reinforcements comes up the road 12 s later (first alarm only). The siren stops after 60 s without anyone seeing you; wariness +20% per alarm. Hold E at the post to cut the wire: the runner finds it dead and only shouts.
- Player: health bar, red edge when hit, KILLED IN ACTION screen, click to restart (reloads).
- Verified by script: patrols walk their loops; seen at the gate → combat in 4 s, alarm at 8 s, truck unloads 4 at ~36 s, no guard still >1 s while moving (70 s run, 11 guards); wire cut → no alarm, no truck, one "found the siren cut"; after hiding, alarm off at ~60 s and all 11 guards calm and home by 90 s; guards' rifles point along their aim (muzzle 1.4 m ahead of the head). Logic ~1.7 ms per step.
- Not done: guards don't climb ladders; reinforcements stay after the alarm (they get posts in the yard); no grenades or flanking.

### Phase 6: Mission, HUD and feel (done, 2026-10-24)
- Operation Vineyard (`src/mission/mission.js`): kill Oberst Krause, who walks a routine (terrace 25 s → down the steps → his radio at the truck 16 s → yard → generator shed 10 s → terrace). Optional: wreck the field radio (hold E behind the truck; then the alarm can't call the truck) and take his papers (search his body). Then green smoke marks the extraction on the start hill; reaching it ends the mission.
- End screen: time, objectives, kills/headshots, longest kill, accuracy, times spotted, bodies found, alarms, and a rating (GHOST never spotted and no alarm · SHADOW no alarm · SOLDIER one alarm · LOUD more).
- HUD: objectives panel (top-left, below the compass on windows under 1000 px), compass strip with N/E/S/W and markers (target gold, radio blue, extraction green, waypoint, tagged enemies red), on-screen objective diamonds with distance. The target shows as "TARGET AREA" until you tag him with the binoculars.
- Menu: mission briefing; once started it is the pause screen (Esc): the world and the audio stop, "Resume" and "Restart mission". Restart and Play again reload the page.
- Ambience: birdsong (short breathy whistles from band-passed noise, no tones), silenced for 35 s by a gunshot and by the siren.
- Verified by script: quiet run: radio wrecked unseen, Oberst killed at 140 m under a plane/artillery mask with all guards calm, papers taken, extraction reached → MISSION COMPLETE, rating GHOST (0 spotted, 0 alarms). Loud run: spotted at the gate → alarm → truck unloaded (radio intact), Oberst killed while fleeing, extraction → rating SOLDIER. Officer routine checked over 120 s (on and off the terrace). Game frozen behind the menu.
- Not verified: real mouse play with pointer lock (the browser pane runs hidden), so pausing with Esc is untested by hand.

### Extra: weak spots (done, 2026-10-24)
- `src/world/hotspots.js`: siren horn (1 hit: the alarm can't sound, a runner finds it dead), generator (1 hit: its sound cover stops; once things are quiet the nearest calm guard walks over, kneels 8 s and restarts it: a lure), truck engines (1 hit: smoking, the reinforcement truck stalls and they get out on foot; 2 hits: explosion, 6.5 m kill radius, hurts you within 12 m, black smoke and fire for over a minute, the wreck goes black). The radio truck's explosion takes the radio with it (objective done, no reinforcements).
- Explosions alert every guard within 100 m and make the rest suspicious (pointed at the blast, not at you).
- The shot that blows up an engine gets its own kill cam: the bullet ride, then a slow-motion pull-back from the fireball.
- Binoculars tag weak spots too: orange warning triangle with name and hits left, on screen and on the compass.
- Verified by script: siren shot from 60 m; generator shot from 8 m and repaired by the yard guard; radio truck: smoke, then explosion with the kill cam, a guard beside it killed, radio objective done; reinforcement truck: stalled on the road by one shot (troops out on foot), destroyed by the second; tagging the generator and a truck.

### Extra: objectives on the map (done, 2026-10-24)
- Full map (M): target (a dashed search circle until tagged, then a diamond on him), radio, papers (on his body once he's dead), extraction (with its 10 m circle), tagged weak spots; labels stack with leader lines so the compound doesn't turn into a pile of text. Legend extended and wraps on narrow windows.
- Minimap: the same markers; objectives beyond its edge are pinned to the rim in their colour (as the waypoint already was).

### Extra: trackpad-friendly controls (done, 2026-10-24)
- Space fires while aiming (it still climbs when you're not aiming); = / − zoom in and out, V switches 4× / 8× (scope and binoculars).
- Menu setting "Aim (right mouse)": Hold (default) or Click to toggle.
- Verified by script: Space without aiming doesn't fire, while aiming it does; zoom keys on scope and binoculars; toggle aim on, fire with Space, off; Space still climbs the compound wall.

### Extra: concealment indicator (done, 2026-10-24)
- Crouched or prone in tall grass (on the ground, not sprinting): "CONCEALED" with a grass icon above the stance, in green, and a faint green edge to the view (not in the scope, map or kill cam). Standing in tall grass: a dim "IN TALL GRASS · CROUCH TO HIDE".
- Verified by script in a grass patch by the start hill: standing → hint, crouch and prone → concealed with the edge, outside the grass → nothing.
- Concealed look: the body (and rifle) fades to ~45% opacity with a white outline (an inflated back-face copy of the skinned body, 2 cm); a depth-only copy drawn after the opaque scene stops the far side of the body showing through. Eases in and out over ~0.3 s; excluded from the AO pass while see-through. Verified in the grass by the start hill: translucent with the grass visible behind, outline drawn; standing restores the normal body. No measurable frame cost.

### Extra: knife takedowns (done, 2026-10-24)
- Higgsfield (Meshy rigging + library clips, 8 credits each, 16 total; ~36 left): Thrust_Slash on the player model (`anim_takedown_atk`), Strangled_and_Fall_Forward on the guard model (`anim_takedown_vic`). `npm run models` / `node tools/prepare-models.mjs <files>` now takes file names.
- `src/player/takedown.js`: F within 1.7 m of a guard who isn't alerted: from behind (within 70° of his back) always, from the side/front only if he's calm. You slide in 1.45 m behind him (the clip lunges ~0.8 m and its thrust reaches 1.6 m), beat of slow motion, strike at 0.7 s; his clip starts at 2.6 s and plays 1.8× (sag to the knees, fall face down by ~2.5 s). Control returns after the lunge (clip 0–1.25 s at 1.3×) and you're moved to where the lunge left you. Knife mesh in the right hand during it.
- Quiet: 3 m noise at the strike, 2 m for the body (a shot body is 9 m). The AI and stealth ignore a guard being taken down. Counted as a kill and a takedown on the end screen. F prefers a takedown over dragging a body.
- Verified by script: prompt shows behind a calm guard; the barn guard on patrol taken down from behind: nobody heard it (only a tower guard later found the body in the open); you end beside the body, behind and facing him during the move (alignment 0.99 / 1.00). In the open next to the second gate guard you get seen, as you should.

### Fix: concealment really hides you (2026-10-24)
- Concealed (crouched/prone in tall grass): guards can't see you beyond 7 m crouched / 4 m prone (×1.5 while you move). Inside that, a faint glimpse only makes a calm guard wary toward a rough guess (±4 m); he has *spotted* you only with a clear look (detection ≥ 0.3/s) or within 2.5 m. The AI targets, fires and records your position only when spotted. Outside cover nothing changed.
- Verified: alerted guard staring from 15 m (crouched) or 6 m (prone) or 5 m (crouched): never spotted, 0 hits in 20 s; at 2 m he finds you; standing in the grass at 15 m: spotted at once. Standing in the open 60 m from a gate guard: alerted in 2.0 s, as before.

### Extra: ambush takedowns from hiding (done, 2026-10-24)
- Concealed in tall grass (crouched or prone), any guard who hasn't spotted you can be taken down from any side, calm, wary or searching after an alarm, within 2.8 m (1.7 m otherwise). He's spun to face away as you grab him (over the 0.22 s step-in).
- Reaction window: a guard who stumbles onto you in hiding is startled for 1 s ("?", turns to look) before he has spotted you; then he's alerted and can fire. F during the window is an ambush.
- Verified by script: calm guard at 2.2 m: startled, prompt, takedown, no shots; same without F: startled until ~1 s, then spotted and alerted; alerted searching guard 2.4 m in front of you prone in the grass: takedown.

### Performance pass (done, 2026-10-24)
- Measured on a full-screen MacBook size (1512×945): GPU frame time High 26–43 ms, Medium 16–33 ms, Low 6–12 ms (this pane is noisy). Game logic ~3 ms. The cost is pixels (High renders 2× = ~6 Mpx with 4× MSAA), ambient occlusion (~16 ms at High) and bloom (~7 ms); the scene is 2.3 M visible triangles (grass 350k, terrain 320k, trees ~600k drawn for shadow, AO and image). Recent features add nothing steady.
- AO and bloom now run at half the render size (bloom blurs at a quarter): High 43 → 37 ms, Medium 33 → 28 ms in the same conditions; no visible change.
- Shadow map redrawn every other frame (~2 ms saved).
- Resolution scaler: the graphics setting is now a ceiling; while you play, average frame time over 1.5 s above 19 ms drops the render scale by 0.25 (down to 1×, 0.75× on Low), below 14 ms twice in a row raises it back. Paused behind the menu or map it holds; single hitches are ignored. F3 shows the current scale.

## Phase 7: Items, explosives, ammo and saving (done 2026-10-25)
Keys in use: WASD/arrows, Shift, C, Z, Space, B, R, 1, 2, M, E, F, T, V, = / −, F3, Esc, Page Up/Down.
New: **Q** (hold) item wheel · **G** use/throw/place the selected item · **H** heal · **X** switch rifle ammo · **K** detonate TNT.

1. **Inventory and item wheel**
   - [x] Inventory: bandages, medkits, grenades, bottles, mines, TNT, satchels, rifle ammo by type. Start loadout, more from searching bodies (and ammo crates).
   - [x] Hold Q: radial wheel, time slows (SE5); pick an item; G uses it. HUD shows the selected item and count.
2. **Healing**
   - [x] Health comes back on its own only up to the next quarter (25/50/75/100), not all the way.
   - [x] H: bandage (+35, 1.5 s, you can't shoot while bandaging) or a medkit (full, 3 s). Taking a hit interrupts.
3. **Throwables** (hold G to aim with a dotted arc, release to throw)
   - [x] Grenade: bounces, 4 s fuse, 5 m kill radius, loud; guards nearby dive or run.
   - [x] Bottle: shatters where it lands; guards hear it (25 m) and go to investigate, a distraction.
4. **Whistle** (a wheel item, unlimited)
   - [x] A noise around you (30 m) that brings the nearest guard to investigate: lure him into a trap or a takedown.
5. **Traps**
   - [x] Mine: placed at your feet; a guard (or a vehicle) stepping on it sets it off. Shown on the map.
   - [x] TNT: placed anywhere, detonated with K (remote) or by a shot; bigger blast.
   - [x] Guards can spot a mine or TNT in the open and become suspicious.
6. **Ammo types** (X cycles)
   - [x] Standard: as now.
   - [x] Subsonic (suppressed): heard at 40 m instead of 400 m, slower and drops more, less damage at range.
   - [x] Armour-piercing: goes through engine blocks and a tank's grille: one AP shot to an engine counts as two.
7. **Vehicles and satchels**
   - [x] A staff car (Kübelwagen) parked by the villa, with an engine weak spot.
   - [x] A Panzer IV parked in the yard: turret turns toward alerts and fires a shell at you if it spots you (lethal blast). Only a satchel on its engine deck or AP rounds into its grille can destroy it. Optional objective "Destroy the Panzer".
   - [x] Satchel: placed on a vehicle (or anywhere), 10 s fuse or K to detonate; wrecks any vehicle.
8. **Save and load**
   - [x] What's saved: player (position, stance, health, inventory, ammo), every soldier (alive or dead, position, pose, awareness, searched/hidden), weak spots and vehicles, traps placed, alarm, siren and radio state, mission objectives, stats and time, masking timers, waypoint.
   - [x] Manual saves in 3 slots from the pause menu, plus an autosave at each objective. No manual saving while guards are in combat with you (as SE5).
   - [x] Load from the pause menu or the main menu; restore rebuilds the world from the save (dead soldiers lie where they fell). Versioned JSON in localStorage, written atomically.
**Check:** script each item; full mission with a save mid-way, reload, finish; save/load round-trips compared field by field.

### Phase 7 review (2026-10-25)
- Panzer: Higgsfield `sam_3_3d` from a gpt_image_2_5 reference (1.25 credits; the textured Meshy route was 38, more than the balance). One mesh, 29k triangles; the turret and gun are cut out at load by where triangles sit (above the deck at y 0.08, inside the turret ring, or along the gun), so the turret traverses. Gun end measured from the geometry (+z end is 4 cm wide). Scale 7.5.
- Explosions are one module (`src/fx/explosions.js`): fireball, debris, kill radius (walls block it), hurt radius, noise (close guards alerted toward the blast), burning wrecks, chain reactions to engines and placed charges.
- Not done: guards don't notice placed mines/TNT; the whistle brings every guard within 28 m, not just the nearest; guards don't dive away from grenades; no throwing/placing animation.
- Also fixed: looking toward the sun washed the screen white (the bloom passed the sun's whole ~28,000 brightness); the bloom now takes only what's above 8, capped at 4.
- Verified by script: wheel pick by mouse direction; grenade arc landed 0.5 m from a guard and killed him; bottle and whistle lures (guards investigate); a patrolling guard walked onto a mine; TNT with K killed both gate guards; medkit/bandage, interrupted by a hit, regen only to the next quarter; ammo switching, subsonic heard at 40 m vs 400 m; AP one-shots the staff car; standard rounds ping off the Panzer, 2 AP hits or a satchel (10.5 s) destroy it (objective done); the Panzer turret laid on and fired every 9 s once you were spotted; save → load round trip identical (player, kit, traps, soldiers and their death poses, wrecks, tags, alarm, objectives, waypoint).

### Extra: vehicle models (done, 2026-10-25)
- Higgsfield SAM 3D from gpt_image_2_5 references (about 1.25 credits each, ~4 in total; the first plane prompt was blocked by the image filter and redone without "German"): Opel Blitz (radio truck + reinforcement truck), Kübelwagen (staff car, made 18% narrower: SAM widened it), trimotor transport (the masking plane).
- `src/world/vehicle-models.js` turns each to face +z, scales it to its real length, sits it on the ground. Fronts measured from the geometry (truck: the low bonnet end; car: the windscreen end; plane: the tall fin is the tail; engine noses found as the frontmost points on the centre line and 18% out on each wing).
- Invisible blocks fitted to each model do collision, bullets, nav and the engine weak spots; wrecks blacken the model. The reinforcement truck bounces, pitches and rolls on the road and throws up dust from the rear wheels; the plane's three propellers spin.
- Verified: sizes 2.4 × 2.8 × 6.0 m (truck), 1.6 × 1.6 × 3.6 m (car), 26.6 m span × 19.1 m (plane); flyover nose along the flight path; reinforcement truck drives, stalls on one hit, explodes on two; radio truck and staff car explode and blacken; radio objective still completes.

## Phase 8: Weapon upgrades, parts, loadout and workbenches (done 2026-10-25)
Upgrades change four things you can feel: **reach** (bullet speed, so less drop and wind; zoom), **stability**
(sway, breath, recoil), **noise** (how far a shot is heard) and **shot quality** (damage, accuracy).

1. **Parts** (per weapon; each slot has a stock part and two upgrades)
   - [x] Scope: Standard 4–8× · Marksman 4–10× (less sway) · Long-range 6–12× (steadiest, slower to raise)
   - [x] Barrel: Standard · Heavy (+12% bullet speed, less recoil, heavier) · Match (+20% speed, tighter spread, more damage at range)
   - [x] Muzzle: None · Suppressor (rifle heard at 120 m instead of 400, subsonic 15; −5% speed) · Muzzle brake (much less recoil, faster bolt; louder)
   - [x] Magazine: 5 rounds · 8 (extended) · 10 (large; slower reload)
   - [x] Stock: Standard · Cheek-rest (less sway, longer breath hold)
   - [x] Pistol: suppressor quality, magazine size, barrel (range)
2. **Collecting** (kept across missions: a profile saved in the browser, separate from mission saves)
   - [x] Parts are found in the mission: locked toolboxes around the compound (barn loft, generator shed, a watchtower, the villa terrace, behind the radio truck) and one on the Oberst. Each gives a part you don't have yet; hold E to open (a little noise).
   - [x] Picked-up parts are yours at once (even if you die), shown on the map and as "PART FOUND · MATCH BARREL".
3. **Loadout** (menu tab, before a mission starts): choose weapons and fit any collected parts; shows each weapon's stats as bars (reach, stability, noise, damage, magazine). During a mission it's read-only: find a workbench.
4. **Workbenches** in the mission (start hill and the barn): hold E to open the same screen with the game paused, to swap parts and weapons.
5. **Saving**: mission saves include the fitted loadout; the profile keeps collected parts.
**Check:** script each part's effect on the numbers (drop at 300 m, sway, noise radius, magazine), toolbox pickups persisting across a reload, loadout locked mid-mission, workbench swap.

### Phase 8 review (2026-10-25)
- Weapons: Springfield M1903, Lee-Enfield No.4, Welrod and Walther P38 at the start; Gewehr 43 (stairs tower), M1 Carbine (west wall crates), De Lisle (behind the barn) found in weapon crates. Noise on SE5's ratios (Kar98k 140 : G43 130 : M1 Carbine lower) on this game's 400 m scale: Springfield 400, G43 370, M1 Carbine 300, De Lisle 20 (built-in silencer; muzzle parts don't fit).
- Higgsfield models (SAM 3D, ~1.25 credits each, 5 weapons ≈ 6 credits): Lee-Enfield, Gewehr 43, M1 Carbine, De Lisle, P38. Muzzle ends measured from the geometry (the thin end), all scaled to real lengths. 16:9 image requests failed on the server; 1:1 worked.
- Parts (`buildWeapon` in defs.js): scope (zoom levels, sway), barrel (speed, recoil, spread, damage), muzzle (suppressor ×0.3 noise / brake ×0.55 recoil, louder), magazine (×1.6 / ×2), stock (sway, breath). Measured at 300 m with a 100 m zero: Springfield drops 39 cm, 24 cm with the match barrel; suppressor 400 → 120 m.
- Profile (`src/core/profile.js`, localStorage `sniper-slice.profile`): owned weapons, found parts, last loadout. Six toolboxes per mission (+ one part on the Oberst) give a random part you don't have; crates give the rare rifles. Kept even if you die or restart.
- Loadout tab (editable before the mission, read-only during) and two workbenches (start, behind the barn) that pause the game. Suppressor or brake visibly on the rifle; the P38 model in hand.
- Verified by script: part effects on the numbers above; toolbox + crate pickups saved to the profile and kept after a reload; workbench switch to the M1 Carbine + heavy barrel (600 → 672 m/s, 15-round mag, model swapped, game paused, profile updated); loadout tab locked once the mission starts; mission saves include the loadout and opened boxes; muzzle forward in the hands.
- Not done: scopes look the same on the model (only the zoom and steadiness change); guards still carry the Springfield; parts aren't per-weapon (any rifle part fits any rifle).

### Extra: supply caches (done, 2026-10-25)
- 16 caches (`src/world/pickups.js`): ammo boxes (rifle, pistol, subsonic, AP rounds), medical boxes (2 bandages, 40% a medkit), explosives crates (2 grenades + a mine, TNT or a satchel), bottle crates (3). Eight in and around the compound, eight in the countryside (road, start hill, fields). They show on your map once you've been within 35 m. If you can't carry any of it, the cache stays closed for later.
- Bodies carry a soldier's kit: rifle rounds, sometimes pistol or special rounds, 35% a grenade, 35% a bandage, 8% a medkit; the Oberst pistol rounds, papers, a part and 50% a medkit. Bottles, mines, TNT and satchels come only from caches. One shared `takeSupplies` applies the carry limits for bodies and caches.
- Saves keep which caches were opened and seen. Verified by script: each cache type's contents; a full kit leaves the cache closed; all 16 placed clear of walls with a walkable side.
- Explosives crates go off when shot (any gun) or caught in another blast, while still full: a satchel-sized blast (6 m kill radius, heavy) that sets off engines within 5.5 m, the Panzer included, plus mines, charges and other crates. Emptied crates are inert. Verified: the crate by the Panzer shot from 30 m killed a guard 3 m away and destroyed the tank (engine 4.6 m away); a grenade 2 m from a full crate set it off; an emptied crate didn't go off. Saves keep destroyed crates.
- Explosives crates can be tagged with the binoculars like the other weak spots: an orange marker "EXPLOSIVES CRATE · 1 hit" on the HUD, compass and map. The tag drops when the crate is blown or emptied. Saves match crates by title in order. Verified: tagged from 30 m, tag gone after the crate blew.
- Vehicle weak spots glow a faint red while you look through the scope or binoculars (truck and staff car engines, the Panzer grille), brighter when the crosshair is on them, so you know where a shot does damage. Only when nothing but the vehicle itself is in the way; gone once the vehicle is destroyed. Verified: truck through binoculars 0.16 → 0.32 under the crosshair, Panzer grille through the scope, staff car behind a wall stays dark, glow off when unscoped.
- The siren horn, the generator and full explosives crates glow the same way. A broken siren or generator (until repaired) and an emptied or blown crate stop glowing. Verified: siren 0.31 under the crosshair and dark once shot; generator 0.31; crate 0.16 off the crosshair.
- Binocular tagging works on anything partly in sight: with the crosshair over a soldier or object, it is tagged if any part shows (every hit zone of a soldier; the middle and corners of an object and its vehicle). Verified: a soldier with only his head over a wall (aiming at his hidden chest), a crate, the generator, the truck and the staff car with their middles hidden; a soldier fully hidden behind a building is not tagged.
- Belt grenades (`src/world/belt-grenades.js`): every other guard (3 of 6, not the Oberst) has a stick grenade at his left hip. Shooting it sets off a grenade blast (5 m) that kills him and anyone close; a blast within 2.5 m sets it off too. Taggable with the binoculars and glows when zoomed in. Searching the body gives you his grenade (bodies no longer give random grenades). Saves keep which are gone. Verified: one shot at 20 m killed the carrier, the guard 7.9 m away lived; a blast 1.5 m away set one off; searching took it (2 → 3 grenades, gone from the belt); save state restored on a fresh page.
- Item wheel icons (`src/ui/item-icons.js`): a drawn line icon per item (stick grenade, wine bottle, whistle, Teller mine, TNT bundle, satchel, bandage roll, medkit), amber when hovered.
- Loadout pictures (`src/ui/weapon-pictures.js`): each weapon rendered side-on from its own 3D model (with a fitted suppressor or brake in the large picture), shown in the weapon list and above the stats; weapons not found yet show as silhouettes. The Welrod got a better model (grip-magazine, trigger guard, bolt knob), used in the hands too.
- Luger P08 (Higgsfield model, `public/models/luger.glb`, muzzle at +x measured): the Oberst wears it in a brown holster at his right hip; searching his body gives it to you for good (profile). 8 rounds, 370 m/s, tighter hip spread than the P38, heard at 125 m; takes the pistol suppressor, barrel and magazine. Pistol models now share one loader (`PISTOLS` spec in characters.js). Verified: search gives it, it equips (8 rounds), points along the aim like the P38, loadout picture renders.
- Weapon sounds (`public/sounds`, 18 clips, 520 KB; ElevenLabs Sound Effects v2 on fal.ai, about $0.18 for 51 takes): a shot per weapon, suppressed shots for bolt rifles, semi-automatics and pistols, the bolt, and a reload per weapon type (stripper clip, G43, M1 Carbine, De Lisle, pistol magazine, Welrod), stretched a little to fit each reload time. Takes were picked from their waveforms (one clean report; reloads with separate steps); the M1 Carbine is the spare Springfield take pitched up 25% and shortened. Guards fire the Springfield sample, duller and later with distance. The synthesised sounds remain as the fallback. Verified: each weapon and suppressor maps to its sample; offline-rendered levels (rifles about -18 dB rms, pistols -21, suppressed -30 to -35); firing in game plays shot, bolt, reload.
- Settings → Testing: a test armoury switch (every weapon and part counts as yours, loadout editable during the mission; your real collection is untouched, and switching it off puts back what you do not own) and a sound check with a button per weapon sample at its game level. Verified: 8 of 8 weapons with 4 really owned; De Lisle + heavy barrel equipped, then back to the Springfield with the test part dropped when switched off; Luger and stripper-clip buttons play their samples.
- Pistol red dot: with a pistol out, the shot is simulated from the muzzle (drop and wind included, every third frame) and the crosshair dot turns red and larger when it would land on a guard where it kills: the head, or any part whose damage is at least his remaining health. Verified at 12 and 25 m: head red, chest and legs white, chest red on a wounded guard at 25 m.
- Animations (9 Meshy clips, 72 credits; root travel taken out in `inPlace`): ladder climb (paced to the climb, reversed going down), hauling up a ledge, throwing (the wind-up held while you aim G, the throw on release; a crouched throw when crouched), placing a mine/TNT/satchel, bandaging and medkits (kneeling, only when standing still), searching a body; guards reel from a non-lethal hit, look around when investigating or searching (legs and body, arms on the rifle), and kneel at work when repairing the generator. While any of these play the rifle is slung.
- The slung rifle now lies across the back (muzzle over the right shoulder, butt at the left hip, scope out), placed from the torso bones each frame, instead of hanging off the upper arm. Verified: each state picks its clip and returns to idle; wind-up, kneeling, ladder and sling checked on screen; a guard repaired the generator kneeling.
- More Germans (4 Meshy rigged models, 190 credits; all share the guard skeleton, so every clip plays on them): a soldier in a camouflage smock and netted helmet, a sergeant in a field cap, the Oberst now in a colonel's uniform (peaked cap, cross strap, holster), and a lieutenant. Three more guards: a sergeant walking the north-west yard, a lieutenant keeping near the Oberst, a camouflaged sentry on the south side; the barn guard and one tower guard wear the camouflage smock. Verified: all models load, 42/42 or 66/66 animation tracks bound on each, the three new guards walk their routes.
- Heavy slot (key 3; `src/weapons/rockets.js`, heavy entries in `defs.js`): M1897 Trench Gun (9 pellets in a 0.025 rad cone, pump), MG42 (hold the trigger, 20 rounds/s, 50-round belt), Panzerschreck (rocket, reload each shot), Panzerfaust (single-shot, short range, kills the Panzer in one), PIAT (quiet spring-fired bomb, high arc). Rockets fly an arc solved to land on the crosshair point, trail smoke, and a direct hit counts as AP hits on the vehicle (1 or 2; the Panzer needs 2). Ammo per weapon (HEAVY_AMMO start/max), saved. Five weapon crates (yard, north wall, south wall, road, start hill) that put the weapon straight in the slot with its first ammo, and six heavy-ammunition caches (ammo only for heavy weapons you have). Higgsfield models (sam_3_3d, measured +z muzzle), fal.ai sounds (shots and reloads). Verified: MG42 crate → equipped, burst of 8 in 0.5 s; trench gun killed 3 of 3 guards at 8 m; one Panzerschreck rocket blew up the radio truck, two the Panzer; one Panzerfaust killed the Panzer; one PIAT bomb blew up the staff car; a cache gave each owned heavy weapon its ammo; saves include heavy ammo.
- Heavy sounds redone (fal.ai, 4 takes each, field-recording prompts): trench gun, the launchers, and the MG42 now one real round cut from a recorded burst (played per round at the real 20/s) plus the burst's echo when you let go. Explosions are recorded blasts instead of synthesised noise: a grenade and a vehicle blast up close fading into a distant rumble with range, arriving at the speed of sound.
- Explosions look better: a white-hot flash (bloom) that briefly lights the surroundings (two reused point lights, kept at zero so nothing recompiles), a glowing fireball with rolling flames and sparks, black billows, debris, a dust ring racing along the ground, a lingering smoke column and a scorch mark that fades over a minute. Particles use a cloudy puff texture with random rotation; fire is additive. Verified on captured frames at 0.04, 0.3, 1.5 and 4.5 s.
- Shotgun redone: a new 12-gauge blast (best of 15 takes: hard transient, natural decay; low end boosted 7 dB at 85 Hz and compressed for weight) and the pump as its own sound, racked 0.3 s after each shot while rounds remain.
- Shotgun now a real recording from Pixabay (Pixabay Content License, see `public/sounds/CREDITS.md`): "Shotgun Firing (4)" (single shot, the deepest low end and a 1.1 s outdoor echo; chosen over Universfield's thinner cinematic blast and "Shotgun Firing (3)") and one rack cut from "Pump Action Shotgun Cycle".

## Phase 9: Campaign: eight missions, enterable buildings, safes and documents (planned 2026-10-25)
The game becomes a campaign of eight missions, each its own map in a different environment.
Built in steps, one commit per step, each playable when it lands.

Decisions (2026-10-25): missions unlock in order (the test armoury opens all); safes open with a found
combination or by slow, noisy cracking; new maps about 1 km across.
- Bodies on raised floors (tower platforms, upper storeys, roofs) are only noticed by guards at about the same height or above (more than 1.2 m above the eye and steeper than 1 in 12 is hidden). A silent kill on a tower no longer alerts the yard. Verified: both tower guards killed, nobody alerted in 20 s each.
- Guards call out in German instead of a noise burst (which stacked into a bang when a shout alerted several at once): "Alarm! Hier liegt einer!" for a body, "Da ist er!" when you're spotted, "Was war das?" for anything else; three voices each (ElevenLabs Multilingual v2 on fal.ai), from the guard's position (fainter, duller and later with distance, silent past 70 m), one at a time; the guards a shout reaches join in silently. Verified: a body found with 7 guards reacting played one line.
- The Panzer's crew sees like the guards: tall grass hides you crouched or prone, and its range shrinks with your visibility (standing ~300 m, crouched ~220 m, prone ~150 m; was 350 m whatever your stance, grass ignored). Verified with a guard forced to have you in sight: grass prone 220 m and crouched 100 m hidden, open prone 200 m hidden; standing 100–260 m and open prone 100 m seen.

### 9A. Engine (everything after builds on it)
- [x] Mission framework: each mission is a module (`src/missions/<id>.js`) with its terrain, sky and
      time of day, buildings, guards and routes, vehicles, pickups, objectives, spawn and extraction.
      `terrain.js`, `compound.js`, `guards.js`, `pickups.js` and `mission.js` stop assuming the vineyard.
- [x] Mission select in the menu (Mission tab; `src/missions/campaign.js`; only built missions are playable): the eight missions with a briefing each, progress kept in
      the profile; loading a mission rebuilds the world from its module.
- [x] A building kit for walk-in buildings (`src/world/buildings.js`, `kit.js`): rooms, doorways, doors you open with E, stairs between
      floors, windows to shoot through, roofs; guards path through doors and patrol inside (ground floor
      first, upper floors by stairs).
- [x] Safes (`src/world/interact.js`): hold E to crack (slow, noisy), or open at once with the combination found on the officer
      or in a document. Contents: documents, intel, rare parts, ammo.
- [x] Documents and intel: readable letters, orders and maps (some reveal a safe combination, a guard
      route or an optional target); a per-mission collection kept in the profile.
- [x] Objective engine (mission modules give objectives, target, extraction, markers and a tick): kill a target, destroy a thing, retrieve an item (from a safe or a body),
      sabotage, reach a place, plus the extraction; optional objectives.
- [x] The vineyard's villa walk-in (two floors, stairs, six doors, four documents, the Oberst's office safe with his orders; the Oberst walks into the hall on his rounds). Verified: front door, stairs up and down, the bedside note gives the combination, the safe opens in 1.4 s and completes the optional objective, the Oberst opens the door and spends ~18 s inside, saves keep doors/documents/safe.

### 9B. The missions (one step each)
1. [x] **Operation Vineyard** (Tuscan countryside): the existing mission, villa now walk-in.
2. [x] **Hill town** (`src/missions/town.js`, 1 km map): a walled town on a flattened hilltop, the road up to the west
       gate and gaps in the walls; piazza with fountain and siren; walk-in church; bell tower with a ladder inside to the
       belfry (railed hatch) and two spotters; walk-in town hall (guard room, radio room, the commander's office with
       the safe, records room); rows of terraced houses with alleys, two walk-in, flat roofs with ladders and a roof
       sentry; staff car and a truck (weak spots). Weiss walks town hall → piazza → church; four patrols. Seven
       documents in the town plus his papers. Verified: routines over 2 min, tower ladder up and down, town hall
       stairs, the memo gives the combination and the safe opens, a rooftop ladder, objectives through extraction,
       the profile marks the town done, a town save loads back into the town.
3. [x] **Harbour** (Operation Low Tide): fenced docks on a 1 km coast, quay with rails and cranes (one climbable,
   a sniper on another), warehouses (two walk-in), the harbourmaster's 2-floor office with the safe, a fuel depot
   of four tanks that set each other off, a mole with a flak gun, and the supply ship: a satchel on its engine-room
   skylight or two rockets sink it (it settles and rolls; deck guards go down with it). Water: no swimming, guards
   path round it, bullets splash, you climb out onto the quay. Extraction opens when the ship and depot are done.
   Verified by script: routes, ship by satchel and by rockets, depot chain, satchel on a tank's side, documents and
   safe placement, extraction, save/load with the ship sunk; vineyard and town still load and play.
4. [x] **Forest** (Operation Black Pine): 1 km of fir and beech forest (8,700 trees) in thick mist, a forest road
   to a logging camp (sawmill, log piles, crew hut, a fuel dump of drums that chain, a tanker, the siren) and on to
   Hauptmann Vogel's hunting lodge (2 floors, the safe upstairs, his Kübelwagen); a hay meadow; a firebreak; three
   hunting stands with counter-snipers. New in the engine: maps choose their trees, grass density, cover patches and
   fog (exponential mist hides the far hills); trees are split into chunks so off-screen and misted ones aren't
   drawn (21 → under 3 ms a frame); standing among trees makes you harder to see on a forest map.
   Verified by script: patrol routes, satchel on the drums, the three stands, Vogel, extraction, the stand ladder,
   save/load; vineyard, town and harbour still load and play.
5. [x] **Railway junction** (Operation Iron Road): the main line through a station (platform, 2-floor building with
   the stationmaster's safe), a signal box (ladder, lever upstairs), a water tower with a lookout, a yard of sidings
   with goods wagons, an engine shed, coal stage and goods shed, the town's edge, a branch line. The gun train keeps
   time: due at 5:00, stops at the water tower for 2:30, then leaves west (the mission fails if the gun gets away).
   The signal lever holds it (at the home signal if pulled early, else at the platform); a wrecked boiler stops it;
   the gun is armoured (satchel, AP, rockets) and the ammunition wagon in front of it sets it off. A moving train
   masks shots. Engine: hold-E levers, mission failure screen, map sound sources, module save/load hooks.
   Verified by script: on-time arrival and stop, departure and failure, lever before arrival (held at the signal
   past its departure), ammunition-wagon chain, satchel on the breech from the platform, boiler wreck while moving,
   save/load with the train moving, masking; the other four missions still load and patrol.
6. [x] **Bridge** (Operation Broken Span): a river gorge with cliffs you can't climb (map maxSlope; guards' nav
   avoids them too), banks under the cliffs, two gullies down, a footbridge downstream; a three-arch stone bridge on
   two piers (ladders up them), checkpoints at both ends, an MG nest and watchtower east, the engineers' camp west
   (hut with Hahn's safe, tents, the bridging truck, generator, siren). Piers are stone (heavyOnly hotspots: only a
   satchel or TNT at the foot); with both down the spans fall into the gorge with anyone and anything on them.
   The armoured column (2 Panzers, 3 lorries) arrives at 7:00; it stops at the rim if the bridge is down, falls in
   if it's on it, and the mission is lost if it gets across.
   Verified by script: cliffs block both sides, both gullies walkable, pier ladders, AP hits don't harm a pier,
   satchels on both piers and the collapse, the column crossing (failure), collapse under the column (4 fell, the
   last stopped at the rim), save/load mid-column and after the collapse, Hahn, the bridging truck, extraction;
   the other five missions still load and patrol.
7. [x] **Airfield** (Operation Night Owl): runway, taxiway and three earth pens, two hangars (open to the north),
   a two-floor control tower with a glass cab and the safe (the flight plans), a fuel park, the pilots' mess, a
   fenced radar rise, three flak pits, a watchtower, a perimeter fence cut in two places. Modelled from the start:
   Bf 110 and Ju 88 night fighters, the Würzburg radar, the hangars, fuel bowsers, searchlights (with the flak,
   drums, watchtower and generator models). Objectives: four planes, the radar, the plans (all three needed);
   Kessler and his papers optional. Engine run-ups on the apron mask shots near the hangars for 22 s every 95 s.
   Verified by script: patrols, run-up masking, planes and radar, the safe by its combination, extraction,
   save/load with two planes and the radar wrecked.
8. [x] **Coastal radar** (Operation Sea Wall): a headland 45 m above the sea; you land in the west cove and climb the
   gully or the iron ladder below the lighthouse (the cliffs can't be climbed: map maxSlope, cliff-only navBlocked).
   On top: the Freya and Würzburg radars, three casemated guns (armoured: AP rounds or a satchel at the magazine door),
   pillboxes, trenches you can drop into and climb out of, the command bunker (the codebooks, required), barracks,
   the lighthouse with a lookout on its gallery. The surf covers shots on the beach. Modelled from the start: Freya,
   casemate, lighthouse, Czech hedgehogs, Tobruk pits (with the Würzburg, flak, searchlight and generator models).
   Verified by script: the cliff stops you, the gully and the ladder get you up, patrols (after fixing trenches that
   walled the guards in), surf masking, normal rounds bounce off the guns and AP destroys them, both radars, the safe,
   extraction, save/load.
- New models where needed (Higgsfield): locomotive and wagons, boats and a ship, cranes, planes,
  furniture and safes; recorded sounds where needed.

### Check for each step
- [ ] Load the mission from the menu, walk its map, enter its buildings, open its safe, read its
      documents, complete every objective and extract; saves load back into the right mission.

## Graphics pass: modelled key elements (2026-10-25)
- [x] 23 props from Higgsfield (gpt_image_2_5 reference picture → Tripo H3.1 image-to-3D, detailed for the big
      ones), textures shrunk to 512–1024 px JPEG by `tools/shrink-glb.py` (about 25 MB for all 23, 0.4–1.9 MB each, down from about 9 MB each).
- [x] `src/world/props.js`: per-mission loading (`props` in each mission module; safe, siren and crates always),
      `propModel()` lays a prop along x and fits it into the space its collision blocks already take,
      `clipAbove()` cuts a prop off at a height, `dressSite()` dresses the shared siren and generator.
- [x] Railway: locomotive and tender, flak wagon, ammunition van, railway gun, coach (the train), red and grey
      goods wagons in the yard, the water tower. Harbour: the steamer, three portal cranes, the flak gun, the
      E-boat, the four fuel tanks. Forest: the hunting stands (model legs and ladder, our cabin), fuel drums, log
      piles, the saw bench. Vineyard: watchtowers (model legs, our platform), the generator. Town: the fountain,
      an MG nest at the gate. Everywhere: the safe (shut and open), the siren, crate stacks.
- [x] Gameplay unchanged: every model stands over the old blocks (collision, shots, weak spots, ladders); weak
      spots blacken their model when wrecked.
- [x] Bridge: one modelled three-arch stone bridge, split by `splitProp()` into the pieces that fall (the three
      spans in their groups, each pier's shaft on its crumbling block, the abutments fixed); the column led by a
      modelled Tiger with a halftrack in it (with the Panzer IV and trucks); the camp's tents and pontoon stacks,
      striped sentry boxes at the checkpoints, the MG nest, the east watchtower's legs, the generator.
      Verified: the bridge, the column, the camp; both piers blown with the Tiger on the deck (it and a truck fall,
      the rest stop); save/load after the collapse.

## Embellishment: textures, reused models, set dressing, light (2026-10-25)
- [x] Photo textures: plaster (two), stone, roof tiles, wood, dark wood and ground from Higgsfield pictures in
      `public/textures/`, swapped in by `usePhotoTextures()` with normal maps built from their brightness.
- [x] 13 new set-dressing models (sandbags, barbed wire, telegraph pole, signpost, barrels, cart, haystack, well,
      motorcycle, Pak 40, field kitchen, supplies, fishing boat), placed with the earlier models (tents, sentry
      boxes, MG nest, searchlight, drums, hedgehogs, Tobruk, bowser, halftrack, Tiger, trucks, cars) by
      `dressProps()` from a `dressing()` list in every mission. Each sits on a hidden block (wire stops
      the player, not bullets); a prop whose block would overlap the site is left out.
- [x] Light per mission (`light` in each map): late morning (vineyard), late afternoon (town), evening
      (harbour), misty morning (forest), overcast (railway), midday (bridge), dawn (airfield), dusk with haze (coast).
- [x] Verified: all eight missions load with no errors and no props left out; patrols still walk in all eight
      (the officers wait at their first post as before); looked at the vineyard, town, harbour, railway,
      airfield and coast. Forest and bridge were checked by script only.

## Performance fix: "the game is lagging" (2026-10-25)
- [x] Measured: on a 1512×945 Retina-sized view a frame took 21–26 ms at 2× and 11–13 ms at 1×. The
      embellishment added about 10% (200k triangles drawn three times: scene, ambient occlusion, shadows); the
      main cost was already there: 4× multisampling at 2× was about half the frame.
- [x] Every prop, vehicle and enemy soldier model simplified with meshoptimizer (gltf-transform weld +
      simplify, error 0.005): props and vehicles 1.0M → 0.36M triangles, soldiers 20k → 7–14k each (the
      player's own model kept). Checked side by side: the lattice models (cranes, radars, watchtower) and
      the soldiers look the same; the bridge still splits into its pieces.
- [x] Multisampling only at 1× pixel ratio (above that the pixels are fine enough): 2× now 5–8 ms a frame,
      and each step the resolution scaler takes down is cheaper than the last.
- [x] Every texture uploaded and every shader compiled while the mission loads, so nothing stalls the first
      time it comes into view.
- [x] All eight missions load with no errors.

## De Lisle misses at 300 m with the marker on the head (2026-10-25)
- [x] Cause: the marker showed the impact point; a slow round that clears a head lands well behind it at a
      point that looks as if it sits on the head (from four hill spots at 300 m, 12–22 of 27–41 head aims
      missed). Also the marker flew a coarser step than the bullet (a few cm apart at 300 m).
- [x] Fix (`updatePrediction`): the bullet's own step; when something nearer shows under the impact point,
      the marker moves to where the bullet passes at that distance; flight limit 2 s → 3.5 s (the De Lisle
      past 370 m). Also about 4× cheaper (2.7 ms instead of 9.9 per update).
- [x] Verified (frozen world, Oberst at the villa, four hill spots at 300 m, 369 aims each): marker on the
      head ⇒ head hit in every case with the De Lisle; Springfield likewise, except shots on the neck line
      that hit the torso (still a kill).

## Tank turrets that turn and fire (2026-10-26)
- [x] `src/world/turrets.js`: every tank's turret is crewed. Calm, it scans its sector slowly; alerted,
      faster and all round; when the crew sees you it lays the gun on you and fires an HE round from the
      barrel: muzzle flash and smoke, dust round the hull, the gun recoiling, a tracer flying to the impact.
- [x] Crews can't see through walls (line of sight from the turret), but the gun shoots through them:
      after losing you behind cover they fire at your last spot for 8 s; the round punches through the
      wall (dust and debris) and bursts behind it, wider than an aimed shot.
- [x] Turrets cut out of the Tiger model (bridge column, railway yard) and the column's Panzer IV, as the
      vineyard Panzer already was; the vineyard Panzer now uses the shared crew (saves keep its turret yaw).
- [x] Verified: calm scan in the vineyard and railway, the column's turrets turning while it drives, an
      aimed shot and a blind shot through the compound wall; all eight missions load and run.
- [x] Sounds: the tracks of a moving tank rattle ("Tank Track Ratteling", Pixabay; louder and brighter
      nearer, up to 350 m), a traversing turret whirs ("Tank Turret Rotate", Pixabay; up to 90 m). Both
      cut into seamless loops; silenced on death and the end screen.
- [x] Exhaust fumes (`src/world/exhaust.js`) from every vehicle with a crew and its engine running:
      the tanks, the bridge column's trucks and halftrack, the reinforcement truck. Thin idling,
      thicker driving; none from parked props or wrecks.
- [x] Ground marks (`src/world/groundmarks.js`): tread prints from tanks and the halftrack's tracks,
      tyre prints from trucks and the halftrack's front wheels, laid on the slope of the ground, not on
      the bridge deck; the newest 3,000 of each kind stay.
- [x] Truck sounds (Pixabay): a moving truck's engine is the steady middle of "A semi-truck drives by",
      looped (the column, the reinforcements; louder and brighter nearer); the reinforcement truck setting
      off revs and pulls away ("Truck start moving"). The airfield's engine run-up keeps its own
      synthesised engine.

## Realism pass with the new Higgsfield credits (done 2026-10-26; 709 credits spent, 336 left)
44 models: 45 reference pictures (gpt_image_2_5), 40 Tripo H3.1 models, 4 Meshy rigged characters. Every
model goes in through `tools/import-model.sh` (download, JPEG textures, weld + simplify at error 0.005).
- [x] F. Vineyard: the green hedge rows are now modelled vines on posts and wires (54 instances, two 9 m
      lengths per row). Modelled Italian cypresses and umbrella pines replace the drawn ones on every map
      (instanced in chunks, the trunk kept for bullets), boulders on the hills. The olive, oak and bush
      models failed (image-to-3D drops leafy crowns), so those stay the drawn leaf-card trees.
- [x] B. Wrecks: a destroyed truck, staff car, fuel bowser, halftrack, Tiger, Panzer or fighter is swapped
      for its burnt-out model (`swapForWreck` in hotspots.js; vehicles found by a kind/key tag on their
      model), the original meshes hidden in place so bullets still stop on them; the vineyard Panzer and
      the column vehicles that fall into the gorge too. Saves restore wrecks the same way.
- [x] E. Props: market stalls, café tables and a Fiat in the town; rowboats and cargo pallets in the
      harbour; felled trees and a horse cart in the forest; a water crane and a handcar at the railway; bomb
      trolleys, Kettenkrads, fuel trailers and a second (Würzburg) dish at the airfield; an assault boat
      and a pontoon section at the bridge camp; boulders and rowboats elsewhere.
- [x] D. Interiors: every desk, table, cabinet and bed is drawn by a model over its old blocks (desk or
      radio set; map table or dining set; locker or filing cabinet; bunk), mixed by position.
- [x] C. Animals (`src/world/animals.js`): cows and a horse (vineyard, town, railway), goats (coast), red
      deer (forest). They wander, graze head-down, and bolt from you walking up or from shots and blasts.
- [x] A. Uniforms: Luftwaffe ground crew at the airfield, Kriegsmarine sailors in the harbour, Pioniere at
      the bridge camp, and a tank commander in black standing in the hatch of every crewed tank (turns with
      the turret, gone when the tank is). The military policeman was refused by the image filter.
- [x] G. Weather (`src/world/weather.js`): rain in the forest (streaks, hiss, it masks a little noise, a
      grey sky), ground mist over the airfield at dawn, sea spray where the surf breaks on the coast.
- [x] Verified: all eight missions load and run with no errors; no dressing left out; frame at 1512×945
      8–11 ms (was 5–8; the 380 modelled cypresses and the vine rows, 3.4M triangles in view).

## X stopped switching ammunition (2026-10-26)
- [x] Cause: the weapon-switch timer counted down by subtraction and ended at −1.7e-16, not 0; X checked
      `!switchT`, so after the first weapon switch (pistol, heavy) X was ignored for the rest of the mission.
      Fixed: the timer clamps at 0 and X checks `switchT <= 0`. X with no other type now says
      "NO OTHER AMMUNITION" instead of doing nothing.
- [x] Verified: pistol and back, then X cycles standard → subsonic → armour-piercing → standard.

## Throw cancel, blocked-throw warning, bullets through bodies (2026-10-26)
- [x] Esc while aiming a grenade or bottle puts it away (the browser frees the mouse on Esc, so the game
      pauses; before, resuming threw it). Right-click cancels too, without pausing; G must be pressed afresh.
- [x] The throw arc and its ring turn red when the throw will strike something on the way (a wall, a
      tree, a vehicle, a man), white for a clean landing on ground, a floor or a roof.
- [x] Bullets go through bodies (`passThrough` in arsenal.js): a round still above ~230 m/s after the hit
      carries on at 55% of its speed (75% AP) and 80% damage, ignoring the man it went through, through at
      most two; slow rounds (pistol, subsonic, De Lisle) stop in the first body. A second kill by the same
      round shows DOUBLE KILL (three: TRIPLE KILL). Works after the kill cam too (it resolves its hit the
      same way).
- [x] Verified: Springfield head shot at 43 m killed the man in front (831 m/s) and the man 3 m behind
      (456 m/s), DOUBLE KILL shown; arc white over open ground, red at a wall 4 m off; Esc and right-click
      cancel with no grenade used.

## Throwable TNT, satchel fuses, shooting satchels (2026-10-26)
- [x] TNT is thrown like a grenade (same arc, red warning, Esc / right-click cancel); where it comes to
      rest it lies as a charge: K sets it off, and so does a shot.
- [x] Satchel fuse: L switches short (6 s) / long (20 s); shown in the item name and the wheel; K still
      blows it at once.
- [x] Shooting a satchel sets it off, also on a vehicle: a charge sits partly inside the engine's block,
      so a shot meeting the block first now goes to a charge within 0.8 m behind it (raycastSegment).
- [x] Verified: TNT thrown, landed, K detonated it; satchels placed with 6 s and 20 s; a shot set off one
      on the ground and one on the staff car (the car went up with it).

## Blender realism pass (2026-10-27): "improve all missions with the aid of Blender"
Blender 5.2 runs headless (`tools/blender/*.py`, `blender -b -P`); it renders textures and exports GLBs.
Rule from the crates: everything placed many times is instanced, and draw calls are counted per mission.
- [x] Textures rendered in Blender from modelled detail: fir needle sprays, beech and olive leaf
      sprays (albedo with alpha + normal), seamless bark
- [x] Trees built in Blender: silver fir and beech (Black Pine), olive (the other seven missions),
      each with a far version (crossed cards rendered from the tree itself)
- [x] Game: tree types from GLBs; near chunks draw the full tree, far chunks the cards
- [x] Ground detail made in Blender, instanced per chunk in every mission: stones, bushes,
      ferns and stumps and fallen branches in the forest
- [x] Check: screenshots per mission; draw calls, triangles and frame time before/after in all eight
- [x] Forest floor and rocks: Poly Haven photo-scans (CC0; public/textures/CREDITS.md)
- [x] Town: windows and shutters merged per material (3,559 → 1,121 draw calls, 15 → 5 ms)
- [x] Background music: MusicGen loops per mission + an alarm layer (non-commercial weights: CREDITS)

## Blender pass 2 (2026-10-27): "what else can Blender do? Go all out"
- [x] Architecture kit (tools/blender/architecture.py → arch_kit.glb): stone sills, lintels and jambs,
      louvred shutters (open, ajar, shut; paint per house), casements and glass, door jambs with a
      keystone, a cornice with rafter tails, ridge tiles, base course, quoins, chimneys, balconies,
      downpipes. Snapped on by src/world/arch.js; decoration only, merged per material (~220k
      triangles for the whole town). Gable roofs rebuilt: overhangs, soffit, barge boards, end walls
      in the house's own plaster.
- [x] Far country per mission (tools/blender/horizon.py, tools/horizons.sh): a real landscape out to
      20 km by region (fields, woods, cypress avenues, poplar rows, villages, sea, Alps), under the
      mission's sun, hazed into the game's own sky (sampled by tools/sky-strip.js → skies.json),
      as a 360° strip on a cylinder that follows the camera; the drawn ridgelines stay as fallback
- [x] Far versions of the Tripo cypress and umbrella pine (tools/blender/lods.py): 1,809 → 300 and
      2,030 → 450 triangles beyond 55 m
- [x] X-ray anatomy modelled (tools/blender/anatomy.py → anatomy.glb): skull, jaw and teeth, brain,
      vertebrae, rib pairs, sternum, clavicles, scapulae, pelvis, long bones, heart, lungs, liver,
      stomach, kidneys, intestines; same frames and hit radii as before

## Blender pass 3 (2026-10-27): "interiors more lively, houses not big boxes"
- [x] Facades (tools/blender/architecture.py, now sharing tools/blender/kitparts.py): string courses
      between storeys, panelled double doors, arched shop fronts with plank shutters, striped
      awnings and painted signs (BAR, TABACCHI, FORNO…), geranium window boxes, wall lanterns, street
      shrines, washing lines; each house its own plaster colour (plasterFor); roofs vary along a row:
      hipped (Builder.hip), ridges turned to the street, or along it. Recessed parts are brought
      forward on the painted (solid) houses.
- [x] Interiors (tools/blender/interior.py → interior_kit.glb + cotto tiles; src/world/interior.js):
      whitewashed ceilings on chestnut beams, skirting, a painted dado, casements opened inward with
      see-through panes, curtains; rooms found from the interior walls and furnished as homes
      (fireplace, credenza, shelves, pictures, clock, demijohn, sacks, wine on the table) or offices
      (map board, notices, coat rack with greatcoat and helmet, papers, telephone, typewriter),
      chairs, rugs and a hanging lamp; nothing over doors, stairs, stairwells or the mission's furniture
- [x] Town: the kit is ~300k triangles in 10 merged meshes

## Interiors pass 4 (2026-10-27): "keep the improvements coming"
- [x] New kit pieces (tools/blender/interior.py): farmhouse table, bench, stool, iron bedstead,
      wardrobe with a suitcase on top, washstand, cassone, ammunition boxes, jerrycans, field radio,
      a map spread on a table with a lamp
- [x] Rooms furnished in the middle, not only round the walls: a table with chairs (or a bench)
      where the mission put none: the family's, a billet's, or the occupiers' map table with a radio
      or telephone; bedrooms upstairs (one bed, two in a big room, a chest at the foot, wardrobe,
      washstand); stores of ammunition boxes and jerrycans in the offices; radios on desks; rugs
      upstairs too, kept off the stairwell.
- [x] Tables, beds and wardrobes are solid (collision boxes; climbable; bullets still pass): kept a
      metre clear of the stairs and off the guards' posts; dressInteriors returns its boxes so the
      missions that copied their builders' boxes (vineyard, forest, harbour, railway) get them too.
      tools/navcheck.js: no walkable ground cut off in town, vineyard, forest, harbour or railway, and
      guard-to-house paths fail only where they already did (A*'s 40k-node limit on long routes).

## Guards and walls (2026-10-27): "they stick their guns right through the walls"
- [x] A guard's rifle is checked against the walls every frame (world.boxAlong, from his body out
      to the muzzle): shouldered, he draws it in, then raises the muzzle, then holds it upright and
      steps back before he fires; carried, it comes up across him or goes on his back. 45 poses
      against the town hall's walls: all clear (were 36 through). ~0.2 ms a frame for a mission.
- [x] Guards walk with a 0.36 m radius (was 0.3), so shoulders and elbows stay out of the walls
- [x] A guard who's shot falls the way there's room (forward if the wall's behind him) and the
      bullet's shove doesn't push him into a wall

## Machine-gun nests you can man (2026-10-27): "not a real contribution to the game logic"
- [x] src/world/mgnest.js: every `mgNest` prop is armed when the world's built: the gun modelled
      into the prop is cut from its mesh (its grey texels, inside the ring or over the parapet) and
      a real MG42 goes on the front sandbags on its bipod; the sandbags are solid (you, guards and
      bullets stop at them; the gap at the back lets you in); two spare belts in boxes by the seat
- [x] E behind the gun mans it (Arsenal.mount: its own 250-round belt, steady on its bipod, R for
      a new belt); the view is held to ±66° and the gun follows it; the avatar stoops with both hands
      on it; E, a takedown or death leaves it. Your head and shoulders show over the bags.
- [x] Checked in town, vineyard, bridge, harbour, airfield and radar: manned, fired, rounds clear
      of the nest's own bags; in town the front bags stop you, the back lets you in, a chest-high
      shot stops in the bags, and the gun killed a guard at 8 m

## The three open ideas (2026-10-27)
- [x] Fog per mission: each mission's haze takes the hue of its own sky low on the horizon (from
      tools/blender/skies.json, halfway to grey, at the old brightness): warm at the sunset missions
      (airfield, harbour), neutral in the town, as before under the blue skies. The far-country
      panoramas re-rendered with the same haze colour (tools/horizons.sh), so ground and panorama meet.
- [x] Guards man the MG nests: once the alarm's up (or a fight's on) the nearest free alerted guard
      within 70 m runs to each empty nest (a lane through its back gap is kept open on the route map),
      lays the gun on you at a man's swing speed and fires bursts of 6-11 while you're in its arc and
      in sight (about 1 round in 7 lands on a standing man at 18 m). Kill him and another may come;
      nobody can take a nest you're on, and you can't take one a guard is on.
- [x] Route maps per floor: each upper floor has its own 0.5 m grid (walls, furniture, the stairwell;
      doorways kept open), joined to the ground by its flight; routes between floors go to the foot,
      up the flight, across. Guards stationed upstairs move about now (only towers hold). Guards fall
      at a pace instead of snapping down (they stride over the gap at the top of a flight). Checked in
      town: outside → the commander's office in 11.6 s and back; alerted to you upstairs, 5 came up.

## Side jobs (2026-10-27): "more variations, sub-missions"
- [x] src/mission/sidejobs.js: two optional side jobs drawn at random for every run, on top of each
      mission's own: a marked man (a rank, a name and a crime, last reported where he stands; tag him
      to follow him), a kill from 150/200/250 m, the target down before any alarm (or before any body
      is found), 2-3 knife takedowns, 3-5 headshots, or three intelligence papers left on tables in
      the buildings (eight letters, rosters and sketches to read). Failing one says so; the draw is
      seeded and saved, so a loaded game keeps its jobs. All seven turn up across 40 draws.

## Conditions per run (2026-10-27)
- [x] src/world/conditions.js: each run is as briefed (45%), overcast (20%), raining (15%) or in a
      morning mist (20%), drawn from the run's seed (src/core/run.js: kept in saves, shared with the
      side jobs; sessionStorage 'sniper-slice.seed' forces one for testing). Overcast and rain dim
      the sun behind full cloud and lift the sky's fill; rain and mist bring the haze in (to 760 and
      900 m), fade the far country, and cut how far a guard sees you (×0.75, ×0.7); rain falls and
      covers some of your noise. Maps with their own mist or rain keep it. The menu and the briefing
      say what today is like.

## What a fight leaves behind (2026-10-27)
- [x] src/fx/decals.js: bullet holes where your rounds strike walls, timber and the ground (a dark
      hole in chipped surface, tinted to what it struck; bigger scuffs in earth), scuffs where guards'
      rounds land round you, blood spattered on whatever was within 3 m behind a man you hit, and a
      pool spreading under each body for half a minute. Two instanced meshes, a ring of 320 holes and
      140 blood decals. None on hidden collision blocks or doors (they'd hang in the air).

## Wounds that tell (2026-10-27)
- [x] A guard who survives a hit carries it: a leg and he drops to one knee for a second, then limps
      at 45% pace (1.7 m/s running instead of 3.8); an arm and he takes 1.5 s to bring his rifle up
      again and shoots half as straight; the body or pelvis and he bleeds (damage/60 hp a second) and
      may fold forward and die half a minute later (26 s after a 70-point torso hit).

## Guard dogs (2026-10-27)
- [x] src/ai/dogs.js: one or two German shepherds a run (from the run's seed), each at a patrolling
      guard's heel. A dog smells you within ~12 m (up to ~19 m downwind, ×0.6 in rain), then tracks
      you nose down and barks (every bark a noise the guards within 45 m hear; its handler comes);
      within 1.3 m it bites (11 a second-ish). Kill its handler and it stays by the body barking;
      shoot it (a hidden block over its body) and it yelps and rolls onto its side.
- [x] The dog: a photo-real reference picture (Higgsfield gpt_image_2_5) → Tripo H3.1 image-to-3D
      (12 credits) → tools/import-model.sh, skinned and walked by animals.js like the farm animals
      (makeAnimal/poseAnimal let ai/dogs.js drive it). A first try built in Blender from blobs looked
      nothing like a dog and was dropped.
- [x] Barks: 11 recorded barks cut from three Pixabay recordings the user picked (a German shepherd
      among them), fainter, duller and later with distance; the synthesised bark is the fallback.
- [x] The MG42's round and echo (yours, the nests', the guards' on them) from the Pixabay recording the
      user picked: its last round (75 ms, levelled to the old one) and the echo after it.
- [x] Deployed main 3e31a66 to sniper-slice.netlify.app (verified live: dogs, side jobs, model and
      barks load, no console errors).

## Spent brass, and a floor in the nests (2026-10-27)
- [x] src/fx/casings.js: every rifle and machine-gun round throws its case (a ring of 260 instanced
      cases): flicked up and right from a rifle (when the bolt's worked on a bolt rifle), dropped out
      of the bottom of an MG42 and off the parapet to the gunner's feet; they tumble, bounce and lie
      where they land. Each rings on the ground as it first lands: 11 recorded drops (Pixabay: .30 cases
      and mixed sizes), within ~25 m, at most one every 70 ms in a burst (the user: game sound effects
      may be metallic; the no-bells rule is for video music).
- [x] The nests' floor (the model's trodden earth, 0.24 m up) is solid now: gunners, guards and cases
      stood sunk in it before.

## Shooting through cover (2026-10-27)
- [x] src/weapons/penetration.js: a round goes through what it can (m of the stuff at 800 m/s: timber,
      doors, shutters, crates 0.3; plaster 0.18; glass 0.1; roof tiles 0.05; canvas, vines freely;
      stone, sandbags, earth, steel stop it), scaled by its speed squared, doubled for AP; the
      thickness is measured by a ray back from beyond. It comes out slower and weaker by the share it
      used, leaves a hole on both sides, and goes through no more than three things. Guards' rifles
      and MGs reach you through a door or a plank wall too (less likely to hit). In town: a door 11 cm
      (rifle through at 89% speed, a pistol stops), a plaster partition 15 cm (41%; AP 76%), an outer
      plaster wall (AP only, 55%), stone (nothing); one rifle shot through a closed door killed a guard.

## Guards with a life of their own (2026-10-27)
- [x] Calm guards standing within 4.5 m of each other turn to each other and chat: two to four
      lines of German small talk (12 lines, three voices: ElevenLabs Multilingual v2 on fal.ai —
      a light, the cabbage soup, the relief, the Lieutenant asleep, the Americans in Florence…),
      no line twice in one talk, heard within 35 m; while they talk they see you 40% less well.
      A pair rests 40–100 s between talks. A guard alone at his post smokes now and then (12–22 s,
      a puff rising every few seconds; he watches 15% less). Checked: a pair placed together traded
      four lines facing each other; smoking starts on its cooldown.

## Fuel drums that go up (2026-10-27)
- [x] Every stack of fuel drums in the scenery is an explosive weak spot (Hotspots.armFuelDrums: the
      hidden block that stops bullets at the stack carries it): the first hit holes a drum and it
      smokes, the second blows it up (5.5 m, it burns), and stacks within 4 m go with it. Checked: the
      bridge camp's stack (smoking after one round, gone after two) and the airfield's three (one set
      off the other two and killed a guard standing 3.5 m off).

## A car patrol on the road (2026-10-27)
- [x] src/ai/patrol.js: in three runs of four, a Kübelwagen with a driver and a passenger drives the
      map's road between where the reinforcements stop and 230 m back out, at ~30 km/h, slowing into
      each end, waiting 6 s and turning round. Engine heard within 300 m (the truck loop, higher and
      lighter), dust off the back, tyre prints. The crew are ordinary guards (seen, shot, alarmed like
      the rest), sat low in their seats; when either is alarmed (or the alarm sounds) the car pulls up
      and both jump out and fight on foot. Its engine is a weak spot: one hit stalls it (they get out),
      two blow it up with anyone still in it. Checked in the vineyard: up the road, the stop, the turn,
      back; one crewman alarmed → the car stopped and both were out, searching.

## Dusk and searchlights (2026-10-27)
- [x] A fifth condition, dusk (17% of runs): the sun on the hills, an orange-to-blue sky, dimmer fill,
      the haze in to 1.3 km, guards seeing ×0.75. src/world/searchlights.js: the searchlight props (or
      the watchtowers, on maps without) carry lamps, at most four: a spotlight and a faint cone of
      light sweeping a slow arc out over the approaches. In a beam with nothing between for 0.6 s and
      it has you: the three nearest guards are alerted to you and the light follows you for 8 s. Each
      lamp is a weak spot: one shot puts it out. Checked at the airfield: two lamps sweeping; standing
      in a beam alerted three guards and the light locked on; one hit put it out.

## Everyone on a vehicle is a target (2026-10-27): "people sticking out of vehicles and tanks"
- [x] Tank commanders: a head and a chest block in the hatch (turrets.js armCommander): a shot or a
      blast kills him, he slumps inside, and the crew behind their periscopes see half as far. Kills
      count (Arsenal: an onShot target can report { killed, zone }).
- [x] The reinforcement truck carries its men: a driver in the cab and four on the benches in the
      back, real guards sat low (seen, shot, blown up where they sit); when it stops only the living
      get out ("NOBODY GOT OUT" if none). Its hidden blocks now stop at the bodywork.
- [x] The road patrol is a Kübelwagen or (two in five) a motorcycle and sidecar: a rider astride and a
      man in the sidecar; its engine the weak spot.
- [x] Blasts: men riding in vehicles aren't sheltered by them; riders that aren't guards (the
      commanders) are caught too (world.riders); a vehicle at the edge of a blast is damaged (its
      engine stalls and smokes; one already hit goes up), close in it explodes.
- [x] Checked: the Panzer's commander killed by a head shot (slumped, gone); the truck's five aboard
      seated (cab 0.85 m, benches 1.15 m), one shot, four got out; a blast 5.2 m from the staff car
      stalled it, one at 3 m blew it up; the motorcycle with its two men on the vineyard road.

## Leaning out of cover (2026-10-27): "use the C; near corners or low walls the proper movement is done"
- [x] Crouched (C) and aiming, standing still: over a low wall the eye rises to look over it (as
      before); at a corner, with something within 1.6 m in front of the lens, the eye leans 0.55 m to
      the side that's clear (right first) and sees at least 4 m on; the scope and the shot go with it.
      No key of its own. Checked at the town hall's corner: aiming at the wall leaned the eye and the
      camera 0.55 m right past its end; let go of aim and it comes back; nothing happens in the open.

## Dusk, towers, torches, the lean on the body (2026-10-27)
- [x] Dusk was too dark to see the trees and grass: the sky's fill light doubled and bluer, the
      ground bounce lighter (conditions.js). Checked on the vineyard at dusk (seed 6).
- [x] Guards carry torches at dusk (flashlights.js): a lamp on the chest, a faint cone, the three
      nearest light the ground for real; out when dead, on a gun, or riding. Officers and the range
      dummies have none.
- [x] A guard's beam finds you: in it you are made out about four times as fast, and tall grass
      doesn't hide you from him (stealth.js canSee). Checked: 1.17/s lit against 0.29 dark at 8 m.
- [x] Watchtowers (vineyard, bridge, airfield) and the forest's hunting stands: the generated legs
      were cut off short of the deck (and the stands' hovered); now one braced timber frame from
      the ground to the roof (buildings.js timberFrame). Rendered all four.
- [x] The corner lean shows on the body: the spine rolls to that side, the neck back level, undone
      each frame like the crouch. Checked from behind both ways; no drift over 5 s.

## Hits, wounds, near misses (2026-10-27)
- [x] Deaths follow the hit (soldier.js die): turned to fall along the round's path and by its
      leverage (a shoulder hit spins him), head shots drop him, leg hits pitch him over, steep shots
      fold him, a heavy body hit sometimes staggers him first. Blasts throw bodies in an arc by
      distance and size, tumbling, stopped by walls, skidding on landing.
- [x] Near misses on guards (arsenal.js nearMisses): a round within 1.6 m of his head and he
      flinches, ducks, holds his fire, and is alerted (supersonic) or suspicious (subsonic).
- [x] Wounded guards go down (≤40 hp from a body or leg hit): drop the rifle, crawl 3–7 m away
      from the shot, call for a medic (vo_medic_1–4, ElevenLabs); the nearest free comrade on the
      same level runs over and kneels by him 7 s, saving him; else he bleeds out in ~45 s. Saved.
- [x] Enemy near misses on you: recorded cracks, whizz, dirt and ricochet strikes (bullet_*.mp3);
      a flinch, the heart rate up, and sight closing in under steady fire (#suppress).
- [x] Dusk torches sweep about what a wary guard is looking for; a downed man's goes out.
- [x] The bridge engineers' hut on a levelled pad; a ground floor over falling ground gets a solid
      plinth (every mission measured: the hut was the only one).
- [x] Blood trails (decals.js): drops as a bleeding man walks, smears as a downed one crawls.
- [x] Birds (fx/birds.js): a shot or a blast puts them up out of the nearest trees; each tree once.
- [x] Vehicles really blow up (fx/wreckage.js): heaved and dropped askew, 10–24 charred panels and
      chunks (wheels off wheeled ones) flung out, some burning; a tank's turret blown off its ring
      (the charred hull kept, saved and restored); a second fuel fireball. Wrecks charred to a set
      colour (some models' colours run past white under the texture).
- [x] Guards at the edge of a blast (out to 2.5× its kill radius, in the open) shoved back, reeling,
      ducked and slow to fire.
- [x] Bench (tools/bench.js, vineyard, this Mac): about 7–8 ms a frame at the start and in the
      middle; three vehicles blown at once (48 pieces, 23 birds) added about 0.5 ms.

## Burn barrels, winter, flak and trenches (2026-10-28)
The user asked for: burn barrels; a mission to blow up AA guns through trenches with barbed wire and
manholes (both tunnel hatches and dugouts); the same in the airfield and coast missions, the coast
also with casemate guns over the beach; winter as a random season and a menu switch.
- [x] Burn barrels in every mission: by the guard posts, burning (flames, smoke, sparks), a
      flickering light at dusk and in winter, guards warming their hands; a shot sends sparks up.
- [x] Winter: a season drawn per run (and a menu switch: summer / winter / random): snow on the
      ground and roofs, bare deciduous trees, snow falling, breath clouding, cold light.
- [x] Kit, shared by the missions: trenches cut in the terrain with plank and sandbag revetments;
      barbed wire (concertina coils that block, cut a gap with E, noisy); dugouts in trench walls;
      tunnel hatches (E: down, a crawl, up at the paired hatch); flak guns as weak spots (AP or a
      charge); casemate gun bunkers with a big gun at the embrasure (a charge in the breech).
- [x] A ninth mission (fifth in the campaign, Operation Flak Line): a flak battery on a ridge behind a trench line with wire in front.
- [x] The airfield: its flak guns destructible (an objective), a trench line with wire.
- [x] The coast: its trenches wired, flak by the radar, two casemate guns over the beach.
- [x] Also asked for and done: objectives on the map (M), shown a moment when one changes; hold X
      for a weapon and ammunition wheel; reloads start themselves when dry, R in the gold mark for
      a quick one; wire cutters and a crowbar to find; a bayonet (its own slot, F face to face).
- [x] A story (missions/story.js): Kestrel and Major Ellis, each mission's take leading to the next,
      a dispatch card before each (read out), Ellis's report on the end screen (read out).

## Flak Line fix, glint, tracks in the snow (2026-10-28)
- [x] Flak Line froze when the alarm called reinforcements: the map has no road, so the truck and
      its men were put at NaN. Where there's no road they now come on foot from `reinforceFrom`.
- [x] Scope glint (stealth/glint.js): scoped with the sun ahead, a guard near your line of sight who
      faces you sees the flash from up to 340 m and through grass (about 2–3 s to notice at 60–150
      m); none under cloud, little in mist; "SUN ON THE LENS" in the scope. Enemy snipers, spotters
      and lookouts facing you with the sun behind you wink at the scope (seen on the bell spotters).
- [x] Boot prints in the snow (world/footprints.js): yours and every guard's, fresh ones dark, filling
      in over 7 minutes (sooner while snowing). A guard who comes on your fresh trail turns wary and
      follows it stretch by stretch (checked: 34 m along it in 30 s).

## The air war (2026-10-28)
The user asked for bigger, noticeable features; chose the air war with strikes, disguise and drivable vehicles.
- [x] Bomber streams (world/airwar.js): six to nine B-25s in vics every few minutes (every 1½–2 min on
      Flak Line), black flak bursts round them, the map's own 8.8 cm and 2 cm guns firing (fewer as you
      destroy them); hit bombers smoke, roll over, crew bale out under parachutes, crash in the hills.
      Their drone and the guns mask your shots. Models: P-47 and B-25 (Higgsfield → Tripo, 0.7 MB each).
- [x] Air strikes: binoculars + G marks a spot (two a mission); red smoke on it; two P-47s roar in
      over your head, strafe toward the mark, bomb it (lands within 1–3 m; checked 2 killed and a
      vehicle set off). Live 2 cm flak near the mark may shoot one down.
- [x] Sounds: the user's Pixabay picks (bomber pass, the fighters' low pass, the valley plane, the
      airfield's engine start, the 2 cm guns, the falling bomb) timed so each peaks at the nearest
      moment; ElevenLabs for the drone, strafing, flak bursts, the 88's report, the crash, radio.
- [x] Disguise (player/disguise.js): hold U over a body for his uniform (his own model's mesh bound
      to your skeleton: the guards and you share one). Acting the part, guards make you out at 12% of
      the usual rate (×2 close up, ×2 for officers, ×2 bloodstained; 35% once the stripped body is
      found); running, crouching, aiming, climbing or carrying a body undoes it; spotted outright,
      it's blown. Blast-killed men's uniforms are ruined. Saved.
- [x] Drivable vehicles (player/driving.js): E by any parked truck, car or motorcycle (and the patrol
      car once its crew are out, the reinforcements' truck once they're down): W/S, A/D, Space, E out;
      chase camera on the mouse; you sit in the seat; the engine is heard (guards come to look);
      walls and trees stop you (a hard crash hurts); men in the way are run down. Not saved (a loaded
      game has the vehicles back where they were parked).
- [x] Footprints in the snow pointed backwards (the user): turned round.

## Bell Tower's valley (2026-10-28)
The user: the town is far from the start, nothing on the way, no roads, patrols or farms.
- [x] The Contis' farm (the priest's notes already sent the children there): the arrest squad's
      billet, a two-storey farmhouse, an open barn, the truck that is to take the prisoners north
      (optional: wreck it), five guards, the transport order on the table; vines, hay, animals.
- [x] A farm lane down off the ridge, through the farmyard, to the valley road.
- [x] The crossroads checkpoint: a raised barrier, sentry box, four men, the field telephone on its
      pole (optional: cut it, hold E: no reinforcement truck).
- [x] A lookout with field glasses and his radio man on a knoll, watching the ridge (they glint).
- [x] A two-man lane patrol between the farm and the crossroads; the guards' map now reaches them.

## Smaller models: meshoptimizer (2026-10-29)
- [x] public/models compressed with EXT_meshopt_compression (tools/compress-models.mjs, npm run
      compress): 71 → 49 MB; the characters ~60% smaller, the animation clips ~75%. Positions stay
      float, so node transforms are untouched; normals, UVs and weights are quantized.
- [x] The loaders (gltf.js) decode with MeshoptDecoder and turn every attribute back into float32.
- [x] Checked old against new in the browser: every model's world-space positions identical,
      normals within 0.05%, clip rotations within 0.84°; all nine missions load without errors.
- [x] prepare-models.mjs and import-model.sh compress what they write.

## StableGen pilot: the Flak farmhouse skin (2026-10-31)
- [x] StableGen 0.4.0 in Blender 5.2, SDXL package + RealVisXL V5 in ComfyUI (~16 GB)
- [x] Export the builder's walls (tools/skins/export-walls.js), texture them unattended (tools/skins/stablegen-texture.py)
- [x] world/skins.js: the baked skin laid over the walls (polygon offset), walls keep collision/doors/inside
- [x] Refined: 13 cameras square on to the walls, damage prompt, 4096 bake → 1.3 MB; sharp up close
- Left: camera views paint slightly different stone where they meet; little scorching; ~11 min per building on the M2 Max

## Building skins for every mission: plan (2026-10-31, waiting for a go)
Counted in the game (tall builder boxes grouped into buildings; a terraced row counts as one):
| Mission | Setting | Buildings | Style that fits |
|---|---|---|---|
| Vineyard | Tuscany | ~7 | ochre-plastered stone farmhouses, terracotta |
| Bell Tower (town) | Umbria | ~29 (mostly terraced rows) | pale limestone and faded plaster, hill town |
| Low Tide (harbour) | Liguria | ~12 (5 big warehouses) | painted plaster, salt-stained, brick warehouses |
| Black Pine (forest) | Apennines | ~5 | dark rough stone, timber, mountain huts |
| Iron Road (railway) | Po valley | ~17 | red brick, soot, rail depot |
| Broken Span (bridge) | Serchio valley | ~3 | river stone, mill |
| Night Owl (airfield) | Lombardy | ~5 | concrete and brick hangar buildings |
| Sea Wall (radar) | Ligurian coast | ~4 | camouflage-painted concrete bunkers |
| Flak Line | Apennine foothills | ~4 more | rubble stone (farmhouse done) |
About 85 groups, ~60 of them real houses (the rest walls, platforms, sheds).
Cost per skin as built now: ~15 min on the M2 Max and ~1.5 MB; a terraced row needs 2-3x the cameras.
- A. Every building: ~20 h of generation (overnight batches), ~+100 MB download (town alone ~+35 MB).
- B. Landmarks only (~15: the buildings you enter or snipe at): ~4-5 h, ~+20 MB; the rest unchanged.
- C. Landmarks as unique skins + a StableGen-made texture set per style for all other houses: ~6-7 h, ~+30 MB.
- Chosen: C (2026-10-31).

## Landmark skins + style sets (2026-10-31 → 11-01)
- [x] Style texture sets per region (public/textures/styles/<style>/: plaster, plaster2, stone, concrete) from
      SDXL Lightning with wrap-around padding (tools/skins/style-textures.py + a small ComfyUI node); each map
      names its wallStyle; reviewed and the bad tiles redone
- [x] 20 walk-in landmarks exported from the built records (buildings.js `built`), batch-textured overnight
      (tools/skins/skin-all.sh); skins.js puts them on by mission and centre (SKINNED)
- [x] Checked in the game: aligned, no trees/sky on the walls, no flicker through the scope at 250 m
- Note: the Mac slept overnight and stalled the batch for 8 h; keep it awake for long runs

## Guard detail levels (2026-11-01)
- [x] world/lod.js: two simplified triangle lists per character model (30%, 10%; meshoptimizer, UV-weighted so
      the texture doesn't smear across Meshy's seams), sharing the full mesh's vertices; switched per camera
      in scene.onBeforeRender by on-screen size (scope zoom keeps the full mesh), ±10% hysteresis
- [x] X-ray ghost always uses the full mesh (fullGeometry); hits use the separate hit meshes, so unaffected
- [x] Town: skinned triangles 345k → 90k (−74%), in the main and shadow passes; 30 m level 1 looks identical,
      80 m level 2 keeps the silhouette; kill cam runs clean

### Skins: batch finished (2026-11-01)
- [x] All 20 landmark skins generated and in SKINNED; railway, town, vineyard checked in the game.
- [x] town/80_-87 (church annex) redone with seed 7 (stablegen-texture.py takes an optional seed): the two faces now match (pink plaster).
- [x] town/80_-87's painted landscape: not an inside face (a five-ray outside test kept the same faces and the regenerated skin
      had the same two sky patches on its walls). Painted out on the skin itself instead (2026-11-07): tools/skins/patch-sky.js
      finds sky on the walls through the skin's own UV layout and covers each patch with wall from beside it;
      replace-texture.py puts the image back into the GLB. Run over all 20 skins: only this one had real sky.

### From Athenaion (github.com/Leonxlnx/athenaion, MIT) (2026-11-01)
- [x] Haze like air (src/world/atmosphere.js): three's fog chunks replaced; the map's fog still sets the amount; thicker low down, blue fades first, glow toward the sun. Checked forest (FogExp2), vineyard (linear), winter town: no shader errors.
- [x] Leafy mips (src/world/foliage-mips.js): tree leaf cards and model-tree cards keep their coverage and colour at a distance (visible from above the forest: far crowns fuller).
- [ ] Next candidates: tree LODs by on-screen size + shadow-aware culling; procedural plaster facades for background houses.
- [x] Coppi roofs (src/world/roof-tiles.js, after Athenaion's terracotta.js): rows down the slope from world position + normal (no attributes), courses, mixed tiles, lichen, bleaching; fades to the average when sub-pixel (clean at 250 m through a 6° scope). Snow still lies on them.
- [x] Rock material (src/world/stone.js, after Athenaion's stone.js) on ground.js's stones and the rock prop; warmer/darker than Athenaion's. ~1 ms/step over the live build in the town (noise level).
- [x] Fixed: the rock prop's PROPS entry was inside a comment (props.js), so the rocks placed in vineyard, forest, flak, bridge and railway never appeared.

### Ruins: pilot block in the town (2026-11-04)
References: Ortona street photos, Bundesarchiv Cassino, Charles Comfort's painting of Ortona (Wikimedia Commons).
- [x] src/world/ruins.js: ruinWall (ragged extruded wall, hidden box strips under it; plaster/stone mixed from the map's photos by a per-wall field; floors' ghosts inside), rubble (mound + walkable stepped boxes, no cell more than 0.45 m above its neighbour + debris), charred, ruinPiece.
- [x] tools/blender/ruin_kit.py → public/models/ruin_kit.glb (lumps, slab, bricks, coppo shard, beam, bent girder).
- [x] town.js shelledBlock: corner house collapsed (one tall pier, party wall with both houses' rooms), burnt house beside it (no roof or floors, slogan on the east wall), mouse-hole through the party wall, rubble across the south street with a cleared lane.
- [x] Checked: no leftover window, door or frame in the footprint (scan of every mesh and instance; the neighbour's side-wall dressing is buried by a 0.8 m party wall); 2,514 debris pieces, none hovering; east breach, west door, mouse-hole and the heaps walked; bullets stop on walls, pass windows; South patrol does its whole round through the lane; winter compiles with snow.
- [ ] Next if the pilot's liked: same in the railway yard and harbour; sandbagged windows; a Fascist-era building.

## War damage in every mission (2026-11-05)

The town's block was the model. Every other mission now has ruins and craters.

Shared
- [x] `shellHouse()` in ruins.js: a free-standing ruin from a few numbers (ruinWall, rubble, charred); no kit dressing, so nothing can hang in the air. Walls over 18 m are split into an odd number of runs so the middle opening survives
- [x] `map.damage` in terrain.js: `pads` level the ground under a ruin, `craters` dig a bowl with a rim. heightAt and keepClear include them, so boots, trees and grass follow
- [x] `craters()` in ruins.js: finer ground over each bowl (the 2 m mesh sinks under it), clods round it, snowed in on winter maps
- [x] `ruinDust`: the rubble's paleness per map (1 in the town's low sun, 0.42 elsewhere); the walls follow it
- [x] Rubble keeps only the heap's triangles (on falling ground the flat sheet round it stood clear of the grass)

Sites
- [x] Vineyard: shelled byre at (62,-8), three craters north of the wall
- [x] Harbour: burnt warehouse in place of the plain box at (-90,30), craters by the back road
- [x] Forest: burnt store hut at the logging camp (-142,62), two craters in the meadow
- [x] Flak: the farmhouse (-150,215) is now really a ruin, its skin gone; table, bench and parts still in the room; the hatch sits in a real shell-hole; craters in the wire belt
- [x] Railway: houses at x 18 and 39 of the row at z -54 shelled; craters by the yard
- [x] Bridge: shelled roadman's house at (92,-22); craters near the camp
- [x] Airfield: wrecked crew hut (190,150); five bomb craters well off the runway
- [x] Coast: barracks hut (105,72) bombed; craters on the plateau

Checked in the game, every mission: walked in through each door and breach and in and out of a crater (on foot, in all 8 missions); bullets stop on a ruin wall; guards keep patrolling for 12 s with no alarm; no prop in a crater; forest, coast, railway and bridge seen under snow, the rest in summer or evening light. `npm test` 3/3, production build passes.
Not caused by this: route points the guards' paths can't reach in flak (trench, z 162-166) and the airfield (385,-185); neither is near any damage. Guards can't path through the 1.3 m ruin doors (players can): they use the breaches, where there is one.

## The guard dog rigged and animated (2026-11-05)
- [x] tools/blender/dog_rig.py: a canine skeleton of 34 bones on the Tripo shepherd (three-part spine,
      shoulder blades, full legs to the toes, two-part neck, jaw, ears, five-part tail), heat-weighted.
      The static source is models-src/animal_dog.glb (git-ignored, like the rest of models-src).
- [x] Clips solved in Python, no constraints: walk (true at 1.34 m/s), trot (3.23), rotary gallop
      (6.52), walk and trot with the nose down, idle, bite, die. Paws follow a path on the ground, IK
      down to wrist or hock, stance slip 0.06 m/s at the walk, 0.13 at the trot, about 1 at the gallop.
- [x] The solid mouth cut open on the lip line: palate, tongue-pink floor, four canines.
- [x] src/world/dog.js plays them (gait by speed, clip speed matched to the ground); bark, the lean
      into a turn and the head turning to you go on top, bone by bone. The dog left animals.js.
- [x] ai/dogs.js: from 9 to 5 m it now trots at 3.6 m/s with its nose down (it was galloping at
      6.5 with its head in the grass), then rushes you. `lie()` gave way to the die clip.

## No more 404s for textures (2026-11-05)
- [x] usePhotoTextures tried every texture in the map's style folder first and fell back on the 404,
      and looked for a plain concrete that has never existed: seven failed requests a load. It now
      asks only for what's there (`photoOf` in world/textures.js). Checked on a production build:
      all nine missions, 96–110 assets each, none missing. (Vite's dev server hides these.)


## Guards surrender, duck blasts and drag the wounded (2026-11-05)
Three clips from NVIDIA Kimodo run with no text model (poses and paths only, on the Mac's CPU), retargeted in
Blender: ~/Documents/Valexos/Research/kimodo-test (`run/moves.py`, `run/retarget.py`). No credits.
- [x] anim_surrender, anim_duck_cover, anim_drag_body (33-40 KB each). The drag is cut to one stride (frames
      109-133) so it loops, and set back over his feet (it was cut from mid-walk, 2.2 m along).
- [x] Duck: guards out of a blast's reach, inside 4 radii × size, cover their helmets for 3.1 s and hold fire;
      those at the stun edge do it too, after the shove.
- [x] Surrender (`checkYield`): alone (no armed comrade in 18 m), within 9 m, spotted and alerted, you facing him.
      One roll per stand-off, 55 %, 85 % if wounded. Rifle thrown down; he stays out of alarm, nest, repair and
      medic duty. Go 35 m away and he runs, shouting. Saved and restored.
- [x] Drag (`dragToSafety`): a helper who finds the wounded man in your sight hauls him up to 10 m to cover,
      or straight away from you, then bandages him. Out of your sight he bandages him where he lies, as before.

Checked in the game: all three in the first mission, town and harbour (no errors); airfield and forest before
the last drag fixes; save and load of a surrendered man; rules for surrender case by case. 11.9 s haul on open
ground with no wall between them in 191 samples. Not done: playing it by hand. No surrender voice line yet.

## Scanned ground and rubble test: plan (2026-11-06, waiting for a go)
Why: most of the ground and stone photographs are Higgsfield-generated; real scans may look better in the
new craters and ruins. Megascans went free on Fab (5-12 Nov 2026), but its licence is a problem for this game.

Licence, from the full Fab EULA (last updated 1 Oct 2024; Quixel's new terms may not be in it yet):
- Section 4c: games may include Content for the public, but end users may use it only "in object code", and
  "you must restrict end users from extracting" it. Section 5a: no standalone sharing except with
  collaborators in a private repository.
- This game serves plain .jpg and .glb files from public URLs, so anyone can save them, and the repo is
  public. Keeping the files out of git isn't enough. Packing them in a scrambled bundle might be, but the
  decoder would be in the public code. Only Fab can say what counts, so nothing from Megascans ships without
  a written answer from Fab support.
- So the test starts with CC0 scans (Poly Haven, already used here; ambientCG): no such limit, they can go in
  the public repo, and they use the same slots.

Round 1, CC0 (no licence question, can ship):
- [ ] Work in a separate git worktree, so nothing touches main or the live site until it's approved.
- [ ] Baseline shots with tools/shot.js at fixed cameras: Flak crater, Town rubble, Vineyard ground, one winter
      map. Three distances each: on foot, 100 m through the scope, far (for visible tiling). Baseline tools/bench.js.
- [ ] Ground: 2-3 dry Italian soil and rubble-strewn scans, 1024 px, into the existing `ground` photo slot
      (textures.js already derives the normal map). Check the tiling from far away and the snow blend.
- [ ] Stone: 2-3 broken masonry or rock scans in the `stone` slot of one map's style folder. ruin_kit debris is
      box-mapped to that photo, so the rubble and walls change with no new geometry. Check against ruinDust.
- [ ] Rubble chunks: 3-4 scanned rock or masonry meshes, cut to about 1-2k triangles (tools/shrink-glb.py,
      compress-models.mjs), mixed into rubble() as extra debris. Only if the textures alone aren't enough.

Round 2, Megascans (local comparison only, never deployed or committed):
- [ ] Only if the user has claimed assets: the same slots, same cameras, to show what it would add over CC0.
- [ ] Only if it's clearly better: the user asks Fab support about web delivery, and the answer decides.

Decide:
- [ ] One before/after sheet per spot, with load size and frame rate. Budget: under +1.5 MB per mission and no
      measurable frame-rate loss in tools/bench.js.
- [ ] Ship only what the user picks: credits in public/textures/CREDITS.md, all nine missions loaded, npm test,
      build. Deploying needs its own OK.

Round 1 results (2026-11-06; worktree ../sniper-slice-scan-test, branch scan-test, hooks uncommitted, nothing on main or live;
sheet: tasks/scan-test-round1.jpg; scans all Poly Haven, CC0):
- Ground slot: no visible gain. The painted vertex colours set the look and ground.jpg is a near-white pattern. Drop it.
- Crater, full colour + real normal map (dry_ground_rocks): clear gain in Flak and Vineyard. burned_ground_01 went grey.
- Rubble mound, full colour + real normal map (concrete_debris): the biggest gain, above all in Town.
- Correction to the plan: rubble and debris use the rock shader in stone.js, not the stone photo. Only the mound was changed.
- Stone slot (old_stone_wall): better on Vineyard's dry-stone walls, worse on Town's corner stones (blocks turn to a smear).
  Per map only. Others untested in the game beyond flak, where it barely showed.
- Winter: craters stay as they are, snow still lies on the rubble, nothing broke.
- Scanned meshes: not needed, the textures were enough.
- Cost: 1.72 MB for all four files (over the 1.5 MB budget); same draw calls and triangles. Frame time too noisy to judge on the
  hidden pane (85-102 ms before, 90-112 ms after): a real check is still owed.

Built (2026-11-06; sheet: tasks/scan-test-final.jpg; test worktree removed):
- [x] ruins.js: `scanned()`; craters on crater.jpg in summer (colours now a share of plain earth), mounds on rubble.jpg (flat UVs, 3 m a tile).
- [x] Normal maps at 512 px: 0.81 MB for the four files. styles/tuscany/stone.jpg is now Old Stone Wall, 76 KB smaller.
      (tools/skins/style-textures.py would overwrite it: put it back if that's ever rerun.)
- [x] Winter craters always on the pale ground detail: Forest's dark photo turned its crater black on the snow.
- [x] Production build, all nine missions in summer and Forest in winter: no failed requests, no console errors. npm test 3/3.
- [x] Render time looking at Town's biggest heap, four runs each, alternating: old 55.3 ms, new 55.2 ms (1920x1080, hidden pane).
Not done: playing it by hand; the mound no longer takes ruinDust (looked right on every map checked). Winter seen only in Forest on this build.

## Borrowed mechanics and four requests (2026-11-06)
From tasks/borrow-list.md, all six, plus the user's four. The "later" ideas there aren't in this pass.
- [x] Field telephone (Bell Tower): a hotspot on its box; a bullet does what cutting it does, the box hangs off its bracket, loads restore it. The only one in the game that does anything.
- [x] Knife takedown and bayonet kill: `search.takeFrom(s)` when the move ends. Dogs and animals aren't searched.
- [x] Distance in metres over the ring at the end of the arc (`items.landing`, hud.js); red with the arc when it's blocked. TNT too.
- [x] Shot feedback: the minimap ring was already there. New: a tick over each man who heard you and "HEARD BY n" for 2.5 s.
- [x] Animals: shots already flushed birds that guards notice (now `stealth.disturbance`); a herd you walk up to bolts and guards see that too.
- [x] world/alarms.js: 5 can lines and 3 glass patches from the seed, on open ground (never tall grass; second pass for yard-heavy maps; no glass in winter). Walk through a line on your feet: 34 m rattle. Crouched, or E to cut, is safe. Glass: footsteps x2.4.
- [x] ai/counterfire.js: shots heard from within 15 m of each other. Second: "THEY HAVE A BEARING". Third: up to 4 men flank (mode 'flank'), 75 s between squads. Masked (60 %+) or unheard shots don't count. Guards with a belt grenade lob it at 9-26 m, 14 s apart at most; a marker warns you.
- [x] stealth/clues.js: doors you left open, blood where a moved or hidden body fell, a partner gone 75 s. Noticed once each, wary only. Not saved: after a load they can be noticed again.
- [x] mission/garrison.js: habits in the profile, halved each mission. Over 3, the strongest sets the orders: lookouts (sight x1.2), pairs (hearing x1.3, partner 40 s), dogs (+1), alarms (+3). On the dispatch card as text (no voice) and in the briefing.
- [x] mission/challenges.js: up to 10 per mission in the briefing and end screen, kept in the profile; a part every 5.
- [x] Controls page.

Checked in the game: each feature by script, save and load of the telephone and a can line. Production build, all nine missions: no failed requests or console errors, three shots from one spot brought a squad wherever they were heard; grenades thrown in eight of nine.
Not done: playing it by hand, so the balance is a guess (REST, SQUAD, RATTLE, MATE_TIME). No throwing animation for guards. Spoken dispatch doesn't read the garrison line.

## Blue tint on Vineyard: the bloom's threshold (2026-11-06)
Reported: tower blue, trunks purple, far hills deep blue on Vineyard (1920x1080, seed 7, summer, briefed weather). A bug, not lighting, and on the live site too (same frame, same pixels).
- Cause: `src/core/post.js`, in the code since 25 Oct. The bloom's high pass took 8 off each channel on its own, and a high sun's clear sky is over 8 in blue alone: (3.9, 8.3, 12.2) 30° from the sun leaves (0, 0.26, 4). The blur spread that over whatever stood in front of the sky. Not the haze, the sky fill or the hemisphere light: each turned off, the blue stayed; bloom off, it went.
- It follows the camera, not the map: strongest with the sun near the top of the frame. Town and Flak have it too facing the sun, less because their sun is lower.
- [x] Fix: green and blue held to red before the threshold. Sheet: tasks/blue-bloom-before-after.jpg.
- [x] Reported view, bluest pixel in the hills band: (81, 101, 233) before, (107, 130, 156) after.
- [x] All nine missions facing the sun, blue added by bloom (mean / 99th percentile, 0-255): vineyard 13.5/114 to 0.3/8, town 7.8/43 to 2.1/16, flak 5.6/39 to 1.4/23, bridge 5.2/52 to -0.2/1, harbour 5.1/37 to 3.1/27, forest 4.6/45 to -0.6/5, railway 3.6/50 to -0.1/1, radar 2.2/39 to 0/5, airfield 0.2/8 to -0.3/7. Vineyard dusk unchanged, winter 1.7/37 to -0.8/2.
- [x] Warm light unchanged: test spheres at (30, 12, 3) and (40, 30, 12) bloom as before (no difference old to new), white differs by 1 of 255. An ordinary explosion never gets over 8, so it doesn't touch this bloom at all.
- [x] npm test 3/3, no console errors. Production build of the working tree (it holds other sessions' uncommitted work).
- [x] Deployed (ee8d7e7, Netlify 6aed907c): the code differs from what was live only by the bloom line. Same view on the live site: bluest pixel (111, 134, 160), no console errors.
Not done: playing it by hand.

## Broken Span's river and ladders, and how he moves (2026-11-06)
Reported after playing: stuck in the river, ladders in the air once the bridge is down, and the walk, run and rifle carry don't look right. Sheets: tasks/bridge-river-ladders.jpg, tasks/player-movement-before-after.jpg.
- [x] River, cause: the bank rose 3 m per metre just above the water and `map.maxSlope` is 0.9, so you could walk down it and not back. 6 of 6 walks to the water's edge on both banks ended stuck at 9.74 m from the river's line. The rescue teleport only caught you within 9 m.
- [x] River, fix: the bed shelves up to the bank (0.35 at its steepest, measured along the whole river) and is 1.1 m deep; `map.wade` lets you walk it, slower the deeper it is, no sprint past the knees, no crawl in it, crouch only in the shallows. The teleport is gone. A wading sound; the camera stays above the water. Briefing and notes say so.
- [x] Real walks in the game: back from the water's edge 6/6; out of mid-river 20/20 (10 places, both ways, at most 6 s); bank to bank 10/10 (12.25 s); falls into the river 4/4; mid-river up each gully to the plateau; the footbridge; past the stumps. Flood fill of the walking rules over 2.2 million cells: no trap, east bank reached.
- [x] That flood fill is weak on its own: on the old bank it found 1 trapped cell where real walks failed 6/6, as a shallow diagonal along the bank passes the slope rule. The walks and the 3.0 → 0.35 slope are the proof. It also doesn't count the footbridge.
- [x] Ladders: `ladder()` returns its meshes; each pier's ladder is hinged at its foot and topples away with the collapse, then lies across the bank. Off `world.ladders` at once: no prompt at the foot, and a man on one falls (checked at 13.7 m).
- [x] Also found: after the collapse each pier kept its full-height block, an invisible 33 m wall (a modelled pier is a child of its mesh, so the bounds never matched). It's now the stump's height, and solid.
- [x] Saves: one pier down (ladders stay), load, second pier; collapsed, load: 1 ladder left, ladders lying down, stumps 15.7 m. (First with `hotspots.wreck`, then with real satchels, below.)
- [x] Rifle: on his back walking and running, arms free. Comes round 0.12 s after he stops (0.5 s), in 0.22 s to aim, fire or reload, stows in 0.45 s. `Character.carryRifle`: right hand to the rifle at the shoulder, over and down, left hand last. Port to shoulder now blends too (it was a jump). A shot fired before it's up leaves from where the muzzle's going, 1.1 m ahead, not from his back.
- [x] Gaits: tools/loop-gait.mjs cuts seamless cycles that all start on the left heel, and they change in step. Walk under 2.3 m/s and jog above: Kimodo legs and spine (walk pace is 3.2 m/s, which the old walk clip played at 2.4x). Kimodo's arms stayed bent at the chest (elbows 50-79°, measured), so the arms come from the walk clip, more swing and bend at the jog. Left hand against right foot: correlation 0.89 at the jog, 0.58 at the run.
- [x] Run: the sprint clip's legs with the jog's top half. Kimodo can't run: 6.2 m/s came out as hopping at 3.1, and stronger path guidance broke the pose. Played at 1.15x with `CLIP_SPEED.run` 5.4, against the true 4.6, for a cadence that isn't frantic: the feet slip a little.
- [x] Still work, by script: crouch (still and moving), prone (still and moving), the tower ladder up and over, pistol out and back, scope (body hidden, 1.77 m/s while aiming), firing and walking on (rifle back on his back).
- [x] The walking-leg session was about cows and horses: nothing to build on for the player.
- [x] npm test 3/3. Production build, all nine missions: walk, jog, run and idle play, 14.1 m covered as expected, no console errors (the check does report a planted error).
Crouched, he keeps the rifle in his hands on purpose (sneaking, no free-arm crouch clip). Prone too. Pistol out, the arms stay on the old hold pose.
Not done: playing it by hand, so feel and timing are judged from frames. Not seen: heavy weapons on his back, wading under fire, a guard noticing the splashing (wading is as loud to them as walking). No splash or ripples round his legs.
- [x] One charge blew both piers: `splitProp`'s pieces share the whole model's vertices, so three's box for each was the whole bridge, and both piers' `center()` was (0, 22.7, 0). Pieces now get a box from their own triangles. Piers at x -11.3 and 11, 18.6 m apart, map markers on them.
- [x] Real satchels (tasks/bridge-one-pier-two-piers.jpg): one at the west pier's foot, west down, bridge stands, ladders stay; saved, loaded, same; one 5 m from the east pier does nothing (it must be within 4 m); one at its foot, the bridge falls. A charge in mid-river or on the deck no longer counts as on a pier. The mission now takes its two charges, so the player has to cross (the start kit has 2 satchels and 1 TNT). TNT on a pier not tried. Railway, with the other split tanks, loads with no errors; shots at its tanks not checked one by one (the box only tightens round each piece's own triangles).
- [x] The whole job on foot, bridge standing, no teleports, guards' damage off: from the foot of the west gully to the west pier (36.5 s), satchel, wade under the bridge to the east pier (15 s), satchel, away down the bank (11 s), both blown, bridge down at 68.5 s of the 7:00, then back across through the fallen bridge (22 s).
- [x] Deployed (e264151, Netlify 6aedbb51). Live site, Bridge: the three new clips load, walk, jog and run play with the rifle on his back, river bed 5.9, piers at x -11.3 and 11, no console errors.
Open: the stumps stop you but not bullets (their hidden block leaves the bullet targets in `collapse`, as before). A satchel on a pier says "SATCHEL ON THE VEHICLE".

## Guards that shout (2026-11-06)
- [x] The user: the German lines were far too calm. Multilingual v2 has no way to direct a shout, so all 13
      `vo_*` lines were redone with ElevenLabs Eleven v3 on fal.ai (`[shouting]` tag, capitals, stability 0.5;
      voices George, Daniel, Bill; about $0.25 for 77 takes). Median pitch went from about 135-260 Hz to about
      210-350 Hz. Pauses cut, compressed a little, peak -1.5 dB. Small talk (`chat_*`) stays calm.
- [x] A guard who hears something now challenges you ("Halt! Wer da?") rather than murmuring; it stays at the
      quieter gain and is the least intense set.
- [x] New: orders yelled in a firefight (`vo_combat_1`-`3`: "Los! Los! Vorwärts!", "Feuer frei! Schießt!",
      "Feuerschutz! Los, vorwärts!"), from `GuardAI.combat` as a guard fires, via `Audio.combatShout`: 5-10 s
      apart across the garrison.
- [x] Checked on a production build (town): 16 lines load; a 40 s firefight played spotted and combat lines
      at most 13 s apart, no console errors. `npm test` passes. Words checked with Whisper, not by ear.
- [x] The user approved the listening file. Deployed (2b79b94, Netlify 6aedc113): the live `vo_*` files match the repo's.

## Kestrel thinks aloud (2026-11-06)
- [x] The user: thoughts spoken out loud when assessing, scoping with binoculars, nearing objectives.
      `src/player/thoughts.js`: 32 whispered lines (`th_*.mp3`, ElevenLabs Eleven v3 on fal.ai, voice Charlie,
      picked by the user from four; about $0.39 with the audition). Kinds: binoculars held 1.5 s (45 s rest);
      a tag (guard, target, fuel, vehicle, siren, generator); first time within 40 m of the target or
      extraction, 25 m of any other compass objective, once each; the alarm or being seen (40 s rest).
- [x] 14 s of quiet after a line (the target and the alarm skip it); never over another line, a guard's shout or
      the kill cam; near and scan lines stop while the alarm's on. Each kind uses up its lines before repeating.
- [x] Checked on a production build (town): 32 lines load; holding B on a guard tagged him and played a guard and
      a scan line; target, vehicle, siren, near-target and alarm lines played when called directly; no console
      errors; `npm test` passes. Fuel and generator not played (town has neither): same lookup. Levels in a real
      mission not judged by ear.
- [x] Deployed (7c08aa7, Netlify 6aedc6c5): the live `th_*` files match the repo's and the live build asks for them.

## 6 November 2026: dogs no longer bite through walls

- [x] A bite needs a clear line at mouth height (`Dogs.walled`, over the same boxes that stop it walking).
- [x] With a wall between you it runs the guards' nav route round it (`Dogs.chase`, new every 0.5 s).
- [x] Checked by script on Vineyard: 0 bites through a wall in six set-ups. Round the compound's W and E walls it reached and bit in about 6.6 s; through an open door in 9.8 s; a shut door stopped it; on the N wall the route is so long it lost the scent. Not played by hand.

## Arms that run like a person's (2026-11-06)
Reported after playing: his arms look unnatural when running, like a gorilla. Sheet: tasks/run-arms-blender.jpg.
- [x] Cause, measured: the run's arms were the jog's, stretched to its cycle, and they didn't match: left elbow 41-93°, right 84-138°, the left hand drifting to the middle of the chest. The walk's arms hung nearly straight (162-178°), 30 cm out from the middle.
- [x] tools/blender/gait_arms.py solves the arms for walk, jog and run against the chest, opposite the legs, the same both sides; the numbers are in `GAITS`. tools/set-gait-arms.mjs writes only the arm bones' rotations, so legs and spine are unchanged. Then `node tools/prepare-models.mjs anim_jog.glb` and so on.
- [x] Now, left against right: run elbows 73-99° on both, jog 83-107°, walk 146-163°. Files stay about 18 KB. Reviewed on his real model from a locked side and front camera in Blender.
- [x] Tripo not used: it makes meshes, and the mesh is fine. No credits spent.
- [x] npm test 3/3. Production build: jog at 3.2 m/s and run at 6.2 m/s play with the rifle on his back, seen from the side and behind; no console errors.
Not done: playing it by hand. Only the free-arm gaits changed: crouch, prone and the rifle-in-hands poses are as they were; guards still use their own clips.
- [x] Deployed (e3cd42a, Netlify 6aee2d75). The three clips on the live site match the repo by hash.

## A real crouched walk and a leopard crawl (2026-11-06)
Asked for after the arms: better movement crouched and crawling. Sheet: tasks/crouch-crawl-blender.jpg.
- [x] Cause: the crawl was `Crawl_Backward_inplace`, a backward crawl played in reverse, mostly one reaching arm. The crouch had a hopping stride, knees wide, arms flung out.
- [x] tools/blender/low_gaits.py solves both from numbers on his rig, feet and hands placed by two-bone IK; tools/set-low-gaits.mjs builds the clips (13-15 KB). Crouch: narrow, heel to toe, feet planted. Crawl: opposite elbow and knee reach, then pull and push; hips and chest roll against each other.
- [x] The crawl now plays forward. `CLIP_SPEED.crouch` 1.42, `.crawl` 0.6, set from how fast the feet and hands travel. Wounded guards use the same clip: timeScale 0.55 (it was -0.9).
- [x] npm test 3/3. Production build: crouch 1.8 m/s, crawl 0.75 m/s, side and behind; stopping from a crouch still gives the kneel; a wounded guard crawled 0.9 m lying flat (hips 0.17 m, head 0.42 m, numbers only: no picture of him). No console errors.
Not done: playing it by hand. Rifle in hands while crawling keeps both hands on it, so with the rifle out his left arm follows the rifle, not the crawl. Not seen: crawling on slopes or in tunnels; the pistol out while crawling.
- [x] Deployed (4058f04, Netlify 6aee3027). Both clips on the live site match the repo by hash.

## 7 November 2026: bodies fall by the bullet; shot dogs saved; the papers job

- [x] `src/world/ragdoll.js`: a ragdoll of our own (no library). Points on his joints at fixed bone
      lengths, struts for chest and pelvis, gravity, knees one way, limbs that can't fold flat, legs
      and feet kept apart; floor, steps, slopes, walls and trunks; copied back onto the bones.
- [x] The hit: direction, power and exact point push the nearest joints (kept small; an arm moves
      with its shoulder unless it was the arm hit); his walking or running speed carries on.
- [x] Muscle by wound: head none; body fades over 0.5-1.2 s; leg: that leg at once; the legs go
      before the trunk; the arms hang.
- [x] Every shot or blast death goes through it (blasts replace the scripted flight). Takedowns,
      men already down and men riding in a vehicle keep the old way. The reeling clip before a
      death is gone (it threw the arms up and fought the fall).
- [x] He settles (2-4 s) and costs nothing after. 5 falling at once: +0.6 ms a frame.
- [x] Saves keep each body's pose (old saves use `deathClip`). Dragging: a body is turned head
      toward you. Hits he survives: the struck part knocked back (`Soldier.flinchAt`), no clip.
- [x] Shot dogs: in the save by handler, back dead and still on a load (`Dogs.snapshot/restore`).
- [x] The 3-papers job: the papers lay on crates in the open (any box of table height counted), so
      reading the villa's documents never counted. Now only tables under a roof, the papers are
      titled "Intelligence paper", and each one read says how many of 3.
- [x] Checked by script: contact sheets of 13 falls (head, chest, back, leg, arm, from above,
      running, a blast, against sandbags and a wall), survivor flinches, save and load (poses
      exact), drag; all nine missions with every man killed: no errors, no NaN, all settled.
      One Flak Line trench sentry once ended 0.4 m into the ground; five retries didn't repeat it.
- [ ] Not played by hand: the feel (push, muscle times) is judged from frames.

## 7 November 2026: triple kills

- [x] A round through a man skipped the rest of its flight step (about 1.3 m), so a man standing
      right behind him was never hit; and it lost so much speed (45%) that it never reached a third.
      Now the ray only ignores the man it went through (`raycastSegment(a, b, ignore)`), a round keeps
      70% of its speed through a body (80% AP) and can go on through three men.
- [x] Checked by script: three men in line die to one round, heads 0.5 m apart at 40 and 150 m, chests
      0.6 m apart at 100 m, 1.5 m apart at 200 m; at 300 m, 0.4 m apart, two died and the round
      passed under the third. A pistol round stops in the first man. Not played by hand.

## 7 November 2026: StableGen 0.5.0

- [x] Installed StableGen 0.5.0 in Blender (0.4.0 copied aside); stablegen-texture.py runs on it unattended, unchanged.
- [x] Its "softer seams": the Vineyard farmhouse redone on it came out practically the same as the 0.4.0 skin (the
      ARCHITECTURE preset takes each texel from the most square-on camera, so there's little blending to soften). The
      old skin stays. ComfyUI for the skins: `ComfyUI-Installs/ComfyUI/ComfyUI/.venv/bin/python main.py --port 8188`
      (the standalone-env Python has no torch).
- Not tried: PBR maps (would need normal maps on the skins in the game), TRELLIS.2 meshes (Meta's DINOv3 licence),
  SkinTokens rigging (needs an NVIDIA card).

## 2026-11-07 · Music rewritten in SuperCollider

- [x] Replaced the MusicGen loops (CC-BY-NC weights: couldn't ship in a sold game) with music written
      in code: `tools/music/` (compose.py → render.scd in SuperCollider → build.py). CC0 orchestral
      samples (VSCO 2 CE / VCSL) plus synth pads, air and hum; no bells. 64 bpm, 16 bars, 60 s loops.
- [x] Every mission gets its own alarm loop in its key (`music_alarm_<mission>.mp3`); `audio.js` loads
      it, falling back to `music_alarm.mp3`. Flak has its own score now (was the bridge's).
- [x] Levels as before: calm −24 LUFS, alarm −21 LUFS; seams checked (jump at the wrap ≈ one normal
      sample step); Chrome decodes the mp3s to exactly 60.000 s, so they loop gapless.
- [x] Checked in the game (flak): both files load, the alarm takes over in ~2.5 s when
      `stealth.alarm` goes up, and hands back cleanly.
- [x] User listened: disliked the violin and wind/brass solos. Every melody is now piano (Salamander,
      CC BY 3.0, credited), the alarms' violin tremolo became repeated piano chords, forest lost its
      violins. Rebuilt all 18; seams still continuous.
- [x] User approved the piano versions. Committed c0d74d8, pushed and deployed 2026-11-07.

## 8 November 2026: the idle's legs stand still

- [x] Standing still, the legs swung round under the body and the feet slid and pivoted (the right foot up to 0.46 m and some 50 degrees). Cause: Meshy's idle turns the hips through about 90 degrees on planted feet; we took that twist out of the hips to square him up, but the legs kept their counter-twist, so they swung instead.
- [x] `squareStance` in `src/world/characters.js`: the lower body holds the clip's first pose, turned to face forward; the spine, head and arms still breathe. Guards share the clip, so they stand still too.
- [x] Checked by measuring the feet over the clip (fixed to the millimetre now) and by frames before and after: `tasks/idle-legs-before-after.jpg` (rows 1 and 3 before, 2 and 4 after). Not yet looked at by hand in a mission.

## 8 November 2026: the view went wild on the MG42

- [x] On the Sea Wall nest's gun the camera tumbled (sky, ground, upside down, frame after frame). Cause: the recoil springs (`arsenal.js`, kick and roll) were stepped once per frame, and the kick's spring goes unstable once a frame takes longer than about 1/12 s. The recording shows the game at 6 to 10 fps there, and frames are capped at 0.1 s, so every burst grew instead of settling (simulated at 10 fps: 460,000 rad).
- [x] Now stepped in slices of at most 1/120 s. Tested: simulated at 60, 12 and 10 fps (the kick stays under 0.01 rad), and 160 rounds from the Sea Wall nest with the game run at 10 fps (the camera's pitch stayed within 0.4 degrees).
- [x] Why the game sank to 6 to 10 fps there: two costs that grew with a long burst, made worse by the fixed-step loop (a slow frame runs several game steps to catch up, which makes the next frame slower still).
  - Bullets: each round was raycast against the world's 710 targets six times a step (once a substep), some 100 raycasts a step with 15 to 20 MG42 rounds in the air. Now once a step along the chord (it strays about a millimetre from the curve); `simulate()` does the same, so the kill cam still matches. 300 random shots against the Sea Wall map hit the same thing in the same body zone both ways, at most 9 mm apart. Bullets: 6.5 to 1.8 ms a frame while firing.
  - Guards' routes (`nav.js`, `guards.js`): men up to 350 m off ran toward the gunfire and planned their whole route again every second as the spot shifted, 20 to 80 ms a search on the 640 m grid, with failed searches at about 40 ms. Now the search leans toward the goal (weighted A*, weight 2: the same 107 routes take 60 ms instead of 520, routes 2.3% longer on average, 11% at worst), a far-off target must move a tenth of the way before a new plan, and a place with no way there isn't searched again for 3 s. AI: 4.8 to 1.4 ms a frame; the second-by-second spikes of 100 to 200 ms are gone (one of 137 ms in 8 s of firing).
  - Rendering is still the biggest share (25 ms a frame in the hidden test pane, which isn't a fair measure of a real screen). Not played by hand yet.

## 8 November 2026: gamepad, training, movement, one look (plan)
The user played it and picked weak points 5 (look) and 6 (movement), plus gamepad controls and teaching them in the first mission. Full plan: ~/.claude/plans/twinkly-percolating-metcalfe.md.
- [x] A. Gamepad layer: `src/core/gamepad.js` turns the pad's buttons into the keys the game already reads (X holds E, RT holds the left mouse button…), so no system had to change. Analog left stick (`input.padMove`: half a push walks; driving steers with it), right stick look on a curve (3.4 rad/s full, scaled by zoom), sprint by clicking the stick (stays on while pushed forward), tap/hold on B, Y and the d-pad. The pad has its own "lock" (`input.lock()` / `unlock()`): no pointer lock needed. Settings: stick sensitivity, invert stick Y, vibration (shots, blasts near you, hits).
- [x] A. `src/ui/glyphs.js`: labels write keys as tokens (`{E} · OPEN THE DOOR`); `fill()` names them for the device in use (Xbox or PlayStation names). Prompts, HUD messages, the item box and wheel hub, binocular readout, map legend, document reader, the dispatch card, death screen, kill cam and play button. Controls page: a Gamepad section, first while you're on the pad.
- [x] A. `src/ui/padnav.js`: menus, loadout, workbench, save slots, end and death screens by d-pad (focus moves to the nearest control by row, sliders and lists change with left/right, A presses, B back, LB/RB tabs, Menu plays). Map: stick cursor, A waypoint, Y clear, B closes. Mission choice asks "press again" on the pad instead of a browser dialog it can't answer.
  Checked with a stand-in pad in the browser: every button and both sticks through `window.game` (move 3.2 / 1.25 m/s full / half, turn 3.4 rad/s, crouch, prone, aim, zero, zoom, fire, reload, binoculars, swap, both wheels with the stick picking, sprint latch, ammo, heal, pause/resume, map waypoint), menus walked from the tabs to the pad settings and back, workbench parts fitted. Not checked: a real controller (yours), rumble on real hardware.
- [x] B. `src/mission/tutorial.js`: training on Vineyard's start hill, the first time you play it, in seven steps each finished by doing it: look and walk; crouch and prone (grass, the noise ring); binoculars, tag the 300 m target; aim, zoom, zero to 300, hit it; hold breath and hit 400 or 500 m; item wheel, throw a bottle; then the way to the farm. "Skip training" in the pause menu, "Replay training" and a hints switch in Settings. First-time hints in every mission (takedown, body, climbing, MG nest, workbench, vehicle, sound masking, the alarm, a suspicious guard, hurt, the weapon wheel), each once ever, kept in the profile (`profile.tutorial`). Text in key caps for the device in use, redrawn when you switch.
  Checked by script on the pad: all seven steps finish in order and the profile keeps it done; a hint shows once, goes after 7 s and doesn't come back; Replay starts again from step 1 and clears the hints; Skip ends it and resumes. Not checked by hand: the wording and whether the steps feel too slow.
- [x] C. Guards throw their grenades with the throw clip (`soldier.throwGrenade`): the stick grenade in his right hand from the wind-up, leaving it 2.45 s into the clip as the arm comes over (0.53 s after he starts, at 1.35 m), rifle on his back meanwhile; shot before then he drops it at his feet.
- [x] C. Guards walk and run on the player's Kimodo gaits (free walk at ease, `walkFreeLegs` with the arms on the rifle when alert, jog to 3.6 m/s, run above), changing on the same foot, feet matched to speed. Turning eases (5× the angle left, 1.2 to 5 rad/s) instead of a flat 2.6, and they slow round sharp corners (down to 35%) without dropping out of their gait.
- [x] C. Turning on the spot: a standing guard turning more than ~35° steps round on his walk's legs and settles back (162° in 0.9 s). Done with the walk clip, not dedicated turn clips: Kimodo 90°/180° turns would look better.
- [x] C. Feet on slopes (`Character.footIK`): each foot to its own ground, the hips down by what the lower foot needs, legs re-bent by the two-bone IK; the player and guards within 45 m. On a 13 cm / 30 cm slope both feet stay 12–15 cm off their ground whichever way he faces (without: 5 to 23 cm, one buried, one hanging). Costs 0.03 ms a frame with 7 guards close.
- [x] C. Mantling follows the clip: the climb clip's own rise (the hang, then the pull) is kept before it's taken out of the clip, `player.tickClimb` lifts you along it and the avatar plays the clip frame for frame with the climb (0.93 s for a 1.5 m wall, a little slower than before: 0.5 + 0.3 s per metre).
- [x] C. Shoulder swap: Tab, or the right stick's click when there's no takedown or body there; the camera slides over.
- [x] C. Vault over low walls: Meshy library clip Vault_with_Rifle (id 425) rigged on the player model through Higgsfield `3d_rigging` (8 credits, the user's OK), `anim_vault`, same 24-bone skeleton. Its own path (2.27 m forward, hips up 33 cm and down) is kept and taken out of the clip, `player.findVault` offers it for a wall 0.55 to 1.3 m high and at most 0.9 m thick with ground within 0.8 m of your level beyond (wider tops still mantle), and you go over along the clip's path, frame for frame, landing at the pace you came in. The range sandbags (0.75 m): 0.8 s, in at 3.0 m/s, out at 3.2.
  Checked by script: the throw, the gaits by name and speed under an alarm, the turn, the slope feet measured, the mantle's height and clip time per frame. Not checked: how it all looks in motion at full speed (no contact sheets this time), by hand.
- [x] D. Look pass (own session, branch look-pass): audit, one material step, regional palettes, per-region grade. See "8 November 2026: one coherent look".

## 8 November 2026: the crawl's legs, one straight and one drawn up
"Normally people crawl with one knee bent and the other straight." Sheet: tasks/crawl-legs-before-after.jpg (old above, new below: side and top views).
- [x] Cause: both legs bent all the time, splayed wide like a frog's, the boots lifted off the ground (`tools/blender/low_gaits.py`, the crawl's legs).
- [x] Now a leopard crawl: one leg lies straight out behind, the other is drawn up with its knee out to the side along the ground, pushes out straight while the opposite arm pulls, then they change over (`leg_bend`); the boots stay on the ground with the inside of the boot down. Arms, hips and the clip's speed unchanged.
- [x] In the game, crawling forward: the knees alternate about 152° (straight) and 60° (drawn up). npm test 3/3. Not checked by hand; a wounded guard's crawl uses the same clip and wasn't looked at.

## 8 November 2026: training step 4 "doesn't get checked when done"
- [x] Cause: step 4 only finished on a hit on the 300 m target, but nothing said so and a miss said nothing, so aiming, zooming, zeroing and firing could all be done with the step left open. Every way of hitting it by script did finish it (plain hit, kill cam on, headshot, body shot); a shot that drops short (the zero starts at 150 m) or drifts in the wind didn't, silently.
- [x] Steps 4 and 5 now show a list that ticks as you go (aim, zoom in, zero at 300 m with the zero as it stands, hit; hold breath, hit far), the text says "Hit him to go on", and a miss says why in the panel (short of him, the zero at the wrong distance, or the wind: put the landing marker on him). A hit on the 400 or 500 m target counts for step 4 too.
- [x] Checked by script: the list and the live zero show; a miss at a 100 m zero gives the zero note; a hit finishes the step. Not checked by hand.

## 8 November 2026: the rest of the weak points (after "keep improving with the other points")
Order: difficulty settings, a smoke test of every mission, several ways in and out, special kills for the main targets, turn-on-the-spot clips. The look pass runs in its own session (branch look-pass).
- [x] Difficulty (`src/core/difficulty.js`), three parts set apart in Settings, as Sniper Elite 5 does. Ballistics: easy = no wind, the scope zeroes itself on whatever is under the crosshair ("ZERO 400 m (AUTO)"), landing marker always; hard = wind ×1.5, no marker. Guards: sight ×0.6 / 1 / 1.4, hearing ×0.75 / 1 / 1.25 (footsteps and shots). Enemy fire: damage ×0.5 / 1 / 1.6 (falls aren't scaled). Checked by script: wind 0 / 3.5 / 5.3 m/s, the auto zero on the 400 m target, the marker off on hard, a 20-point hit costs 10 / 20 / 32, footsteps 7.2 / 9.6 / 12 m, a shot heard 225 / 300 / 375 m. The sight multiplier wasn't measured on a guard (no clear line from the spot tried); it is a straight factor on the seeing rate.
- [x] Smoke test `tools/smoke.mjs` (`npm run smoke` with the dev server up): every mission loaded in a headless Chromium (the one Playwright keeps, over the DevTools protocol, no package), started as the pad would, 2 s calm then the alarm and four shots, 10 s timed in blocks of ten steps; console errors, exceptions and failed requests make it exit 1. First run: all nine clean, no errors or failed requests. Two huge one-off blocks (Harbour 10 s, Airfield 27 s) were the headless window compiling shaders; in the real browser Airfield's worst was the AI at 106-174 ms.
- [x] That AI spike: men hunting you on Airfield were sent to the start hill, which lies off the guards' map (it ends at 300 m); the search went to the grid's far corner and failed after 20-30 ms, per hunting man every 3 s. Now a target off the map is "no way" at once, and two cells in separate open areas (`Grid.regions`, worked out once, again when the bridge falls) are too. Airfield under alarm: failed searches 0.1 ms, worst AI tick 19 ms, mean 0.14 ms.
- [x] Several ways in and out (`src/mission/approaches.js`): besides each mission's own start, two more starting points on other sides of the target, found from the map (open level ground, not water, not on a building, 110 m+ from every guard, 180 m+ apart, scored for tall grass and distance from the guards; the same every load). Chosen in the Mission tab ("Way in") before setting out, locked once you start; not applied to a loaded game; the training only runs from the usual start. Once the job's done all three are pick-ups with green smoke and markers ("PICK-UP · NORTH-WEST"). Checked: Airfield from the north-west starts 814 m from the usual start, 243 m from the nearest guard, facing the target; the smoke test found three ways in on Vineyard and Town before it was cut off (the other seven not yet checked).

## 8 November 2026: one coherent look
Plan phase D. Sheets: tasks/look-before-after-1/2/3.jpg (all nine missions, three fixed views each, before above after, drawn through the whole post chain at 1200 × 750) and tasks/look-audit-before-after.jpg (weapons and trees under the grey reference light).
- [x] `tools/look-audit.js`: every model group (characters, weapons, vehicles, props, animals, foliage, the Blender kits, the 20 skins, the pickup crates: 154 assets) measured and drawn under one grey reference light, with contact sheets. Albedo, roughness and metalness are read from the maps at points on the model's own triangles, by area (a plain texture average counted the skins' black atlas gutters: one skin read 0.009) and with vertex colours (the kits). Flags albedo outside 0.04–0.8 and shine outside the kind's range. Before: 59 flagged. After: none.
- [x] `tools/look-shots.js`: the fixed views (spawn toward the work, 35 m short of it from 9 m up, the far hills from 14 m up), worked out from each mission so before and after line up; `prepare(m)` fixes the run's seed (4: the briefed weather everywhere), summer, no hints.
- [x] `src/world/materials.js` `normalize(material, kind, key)` and `normalizeModel()`, called once at load by characters.js (the people and the weapons), props.js, skins.js and pickup-models.js; tank.js, vehicle-models.js and dog.js lost their own roughness and env lines, props.js its env 0.6, the matte override in `modelParts` and the `bright` option (drums ×1.9 is now in materials.json). Per kind: metalness only where a kind can be metal and only as much as it allows, the average roughness pulled into a range, the brightness fix from `materials.json`, a share of the sky.
  - Found: every Meshy weapon, the Panzer IV and the Luftwaffe guard arrived fully metal with no map (wood stocks drawn as chrome; tank.js had patched only its own clone). Now 0.15 metal, roughness 0.85.
  - Found: three.js uses a material's `envMapIntensity` only when it has its own `envMap`. With only `scene.environment` set, every material got `scene.environmentIntensity` and all the per-loader values (0.15, 0.6) did nothing. `setEnvironment()` (world.js, after the sky is made) now gives each normalized material the scene's env map, at its kind's share (characters 1, weapons 1.3, foliage 0.6, skins and kits 0.85…).
  - Brightness fixes (from the audit): the umbrella pine ×2.6 and cypress ×2.4 (they read as black holes), drums 1.9, two wrecks, the water crane, the tank crewman's black uniform and the De Lisle a little.
  - Low-resolution props (maps of 768 px or less: 42 Tripo props and vehicles) get a shared detail grain from three world-space projections, ±14%, faded out by 30 m.
- [x] `tools/skins/region-palette.py`: the 20 skins and the 21 wall photographs matched per region (the map's wallStyle: tuscany, umbria, apennine, po, liguria, lombardy) in Lab, part of the way to the region's average (skins 60% of the colour gap, 40% of the lightness, walls 35%/25%), measured through the skins' real UV islands (`tools/skins/uv-mask.mjs`). E.g. the railway skins' yellow b 25.7 → 18.2, Lombardy's brick a 17.9 → 12.4, Umbria's grey skins warmed to the walls. Re-encoded so the set is 16 MB (was 18). Done files are listed in region-palette.json and skipped on a rerun.
- [x] Pale squares on the umbrella pines: specks of near-white in the Tripo texture landing on whole leaf triangles. `tools/skins/clean-foliage.py` gives each grey speck the nearest leaf colour (0.2% of the texels), written back into tree_pine.glb.
- [x] Grade per region: `post.js` takes warmth and saturation from the map's light (Tuscany 1.45 / 1.12, Umbria 1.2, the harbour 0.6, the coast 0.45, the forest 0.25 / 0.94, the Po 0.55 / 0.96…; warmth 1 is the old grade). The run's conditions move them: overcast and rain cooler and flatter, mist softer, dusk warmer, winter cold.
- [x] Distant mountains: the panoramas get local contrast (a texel's brightness against a blurred mip, to the power 1.8, held to −25%/+35%, only on solid land: a plain difference turned the Po's poplar rows black against the haze). Flak Line borrowed the bridge's panorama, rendered for another sun: it has its own now (skies.json sampled, horizon.py region serchio, tools/horizons.sh). The drawn fallback ridgelines (no mission uses them now unless a panorama fails) are lit by the sun's side, broken by gullies and washed into the map's fog.
- [x] Checked: audit out-of-range list empty (154 assets); frame time the same (before / after in the same pane, spawn and middle: vineyard 7.2/8.5 vs 7.1/8.8 ms, town 10.4/10.1 vs 10.4/10.9, radar 19.5/18.2 vs 19.0/17.2), draw calls and triangles equal; npm test 3/3; production build of all nine missions with no console errors.
- Not checked: by hand in play, at night/dusk and in winter (the grade's condition changes were looked at only as numbers).
- Next: six skins use 0.2–6% of their 4096 atlas (town/80_-33 only 0.2%: about 180 px of real texture), so they are blurred whatever their size says: re-bake their UVs (StableGen). The umbrella pine's underside stays near black against a bright sky (no light through the crown); foliage translucency would help. The airfield's view A changes run to run with its drifting dawn mist.

## 9 November 2026: six new characters, Tripo models rigged on our skeleton (the Kensei method)
"Create new and more characters with the Kensei method." Sheet: tasks/tripo-characters-rigged.jpg (each front, side, then an arm raised and a stride, to check the weights).
- [x] `tools/blender/tripo_rig.py`: a Tripo image-to-3D model (unrigged) onto the guard's 24-bone skeleton, so every clip plays on it. Joined and merged (Tripo's mesh comes in 99-569 loose pieces split along its seams; merged it is one), turned to face the way ours do (found from the feet, snapped to 90°), scaled to the guard's 1.8 m, weighted by Blender's bone heat (the copy of the guard's weights is the fallback: it gave the coat's side to the arm), the vertices baked into the armature's centimetre space, written like the Meshy files.
- [x] Two things found on the way: the mesh parented with its world transform kept came out 100 times too big in the game (glTF skinning ignores the mesh's own transform), and `prepare-models.mjs`'s optimize flattened the node tree, moving the armature's 0.01 onto the hips with the same result: now `--flatten false`.
- [x] Six characters (reference picture gpt_image_2_6 in the rig's A-pose, then Tripo H3.1 detailed texture, 12 credits each; about 80 credits for all six with the pictures, against 38-48 each for a rigged Meshy one): an Alpine trooper (edelweiss cap, anorak, puttees), a military policeman (greatcoat, gorget), a paratrooper (splinter smock, knee pads), an Italian RSI soldier (M33 helmet), a grenadier in a winter greatcoat, a sniper (veiled cap, camouflage smock, binoculars). 550-740 KB each in the game.
- [x] In the missions: Bridge two Alpine troopers, Forest the counter-snipers as snipers, Town field police at the crossroads and Italian patrols, Railway field police at the road checkpoint and a grenadier in the yard, Flak paratroops on the sentry posts and a grenadier on the wire, Airfield a paratrooper on the pens, Vineyard an Italian in the barn.
- [x] Checked: all six load with 24 bones bound by the clips, 1.77-1.80 m tall (the camo guard 1.79), feet on the ground, textured; the Alpine trooper seen in the game beside a camo guard, the right size, idle and holding his rifle.
- Not checked: the others in the game by eye (numbers only), how they look at full speed walking and running. The sniper's leafy camouflage trails a strip behind the back boot in a stride (seen in the Blender sheet). The greatcoats stretch between the legs at a long stride.

## 9 November 2026: the umbrella pine and the cypress grown in Blender
The Tripo pine and cypress were the weakest trees: near black in the game (brightness fixes ×2.6 and ×2.4), pale specks cleaned out of the pine's texture, and the pine's underside a black disc against a bright sky. Both are now grown from a seed in Blender, the way a procedural bonsai is. Sheets: tasks/procedural-pines-blender.jpg (old beside new, side-on in sun and from below against the sky), tasks/procedural-pines-vineyard.jpg and -town.jpg (before above after: under a pine looking up, the pines from 30 m, the cypresses from 30 m, look view A), tasks/procedural-pines-winter.jpg.
- [x] `tools/blender/trees.py` `grow()`: one recursive brancher with the bonsai's parameters (seed, depth of forking, split angle, taper, child length, how far each level bends flat, which levels are wood, leaf density, an optional ceiling no wood grows above). `stone_pine()`: a leaning 8.6 m bole forking into five limbs that climb 3.4 m and run flat under a broad roof of needle clumps (each a flattened dome of cards), open below so the limbs show. `cypress()`: a flame-shaped column (widest a third up, pointed), steep branch whorls up the leader (only the lowest few as wood) and a skin of upright sprays. Change `seed` in TREES for another tree of the kind. Near: pine 1,781 triangles (Tripo 2,033), cypress 1,438 (1,809); far: the usual two crossed cards rendered in Blender (4 triangles; the decimated Tripo far versions had 450 and 300). `ONLY=pine,cypress blender -b -P tools/blender/trees.py -- <tex> public/models`, then `npm run compress`.
- [x] `tools/blender/textures.py`: pine_spray (long needles in round tufts at the ends of forking twigs), cypress_spray (forking cords of scale leaves), bark_pine (deep-fissured plates), bark_cypress (thin fibrous strips).
- [x] The lit underside: the crown's normals bend out from its middle (so it shades as one mass, not a patchwork of cards) and then lean skyward (pine 0.4, cypress 0.2). Two things in the game had to follow (`props.js` `crownShading`): a double-sided material turns a normal round on a card's back face, which threw those normals into the crown and down (every card seen from behind went dark beside its sunlit neighbours), so both sides count as the front; and the grazing angle of skyward normals seen level made the sunny side mirror the sky white (Fresnel), so the crown has no sheen (needles are matte).
- [x] Found: the AO pass (`post.js`, GTAOPass) draws every mesh with one normal material that knows nothing of alpha, so each card counted as a solid quad and the big crown cards left dark rectangles round the crown against the sky. The pine and cypress crowns and far cards are flagged `noAO` (vegetation.js `type.noAO`). The fir, beech and olive have the same rectangles, less visible: not changed (follow-up).
- [x] Winter: the crown carries `_snow` (glTF _SNOW → `snowCover`), worked out in Blender: the top of the pine's roof (what nothing above covers, a 0.6 m grid), the outside of the cypress's column on the sprays that face up. `winter.js` `snowCoverOn` lays snow by it instead of by the normals (which lean skyward everywhere now). Snow lies on the upper branches only; the pine's underside stays green; near and far cypress match. No separate winter model.
- [x] materials.json: the pine ×2.6 and cypress ×2.4 fixes dropped; the Tripo files and their `*_lod.glb` far versions removed; props `pine`, `cypress`, `pineLod`, `cypressLod` → `treePine`, `treeCypress` (main.js, materials.js foliage list); vegetation.js loses the model+LOD branch (every modelled tree is a Blender tree now). Same places, same count: pine scale 0.65–0.95 (13 m at 1: 8.5–12 m, the old 7–11 m), cypress 0.75–1.15 (11.4 m at 1).
- [x] `tools/tree-shots.js`: before/after views of one kind of tree (the instance nearest the spawn, by material name), under it looking up, 30 m, 75 m (the far version), through the post chain.
- [x] Checked (static builds, fixed cameras at 1200 × 750, seed 4, summer): triangles drawn Vineyard 4.33 M → 4.05 M (view A), 3.71 → 3.51 M (B), 1.53 → 1.46 M (C); Town 6.72 → 6.43 M, 5.06 → 4.93 M, 1.78 → 1.71 M; draw calls 2–3% fewer. Frame time the same within the noise: another session's headless smoke test held the CPU at 800% throughout, runs of the same build scattered by ±0.5 ms and more; swapping which tab ran which build swapped which looked faster. Measured directly, hiding every pine and cypress saves 0.0–0.5 ms in either build. Download: +2.5 MB (0.34 MB for the four Tripo files; the two new GLBs are 1.6 and 1.3 MB, mostly their textures, like the fir and olive).
- [x] npm test 3/3. Smoke test (a copy on DevTools port 9341, as another session's run held 9333): all eleven missions clean, no console errors or failed requests. The full run stalled after Forest (headless Chromium idle past the script's own timeouts, the machine at load 16); Railway, Bridge, Airfield, Coast and Flak then each ran clean on their own. The 1.3 s (Harbour) and 2.2 s (Airfield) worst frames are the one-off headless shader compiles seen before.
- Not checked: by hand in play; at night or dusk; the other maps' pines only through the smoke test.
- Next: the same `noAO` (or an alpha-aware AO normal pass) for the fir, beech and olive crowns; the far cards' back faces still turn their normals round (all trees).

## 9 November 2026: trees that move in the wind (after the Bodhi tree in Sambodhaya)
"The leaves move with the wind: is that possible in Sniper Slice?" The grass already swayed; the trees stood still.
- [x] `src/world/tree-wind.js`: every tree (the Blender trees' trunk, crown and far cards; a drawn tree's trunk, core and cards) bends away from the game's own wind (`world.updateWind`: the gusts and the slow turn, the same wind the bullets drift in, so the trees tell you the wind), by the square of the height (the foot still, the crown most), leaning with its strength and rocking on each tree's own rhythm; the leaves flutter on top (crown and far cards only). An 11 m cypress in the usual 3 m/s: about 0.3 m at the top. In the vertex shader, chained after the materials' own patches (crown shading, winter, the fog), one patch per material for all the chunks.
- [x] The shadows move with them: each tree mesh gets a depth material with the same motion (and the cards' alpha cut).
- [x] `?nowind` in the address stands the trees still (to compare the cost).
- [x] Checked on the GPU (renders read back): a crown 0.5 s apart, 6528 of 65536 pixels changed in a 6.8 m/s wind and none with no wind; the crowns' shadows on the ground alone (trees and grass hidden) 493 pixels and none. 357 tree meshes on Vineyard, 372 on Forest, no shader errors. Frame time in the pane: Vineyard 5.6-6.3 / 7.2-8.5 ms (start / middle) against 5.5-6.3 / 7.1-7.5 without; Forest 3.3-3.5 / 4.2 against 3.4-3.5 / 4.2-4.3: about 0.3 ms at most, in the noise. A one-off hitch the first time trees are drawn (the new shaders compiling).
- One smoke run stalled on Forest for 9 minutes (headless Chromium at 970% CPU); Forest then ran clean on its own in 40 s with the wind, and frames headless are 3-4 ms with it. The pines session saw the same kind of stall today under load. Not the wind, as far as can be told; worth watching.
- Not checked: by hand in play, how it reads at long range through the scope.

## 9 November 2026: the Ponytail audit's twenty findings fixed (branch audit-fixes)
The audit (read-only, six agents, the must and top should findings re-read in the code) is in the
shared notes: ponytail-audit-2026-11-09.md. Fixed here in six groups by file, so no two hands touch one file.
- [x] 1 The tank commander's hit boxes leave with the crew (turrets.js).
- [x] 2 The kill cam: a moving target falls through to a normal bullet; near-miss cracks (arsenal.js).
- [x] 3 A save that fails part-way reloads clean (main.js).
- [x] 4 Hit normals on instanced trunks and rocks (world.js).
- [x] 5 The alarm sends guards where the alarm came from, not to the player (guards.js).
- [x] 6 A riding crewman isn't given the repair (guards.js).
- [x] 7 A wounded man on the ground doesn't spot (stealth.js).
- [x] 8 goTo giving up isn't taken for arriving (guards.js).
- [x] 9 The vineyard's cover patches stay on the vineyard (vegetation.js, terrain.js).
- [x] 10 A copied material keeps its shader patches (materials.js, props.js, vehicle-models.js, wreckage.js).
- [x] 11 The always-lethal 999 survives a pass through a man; a penetration test (arsenal.js, tests/).
- [x] 12 Side-job papers aren't mission documents (interact.js, sidejobs.js, challenges.js, mission.js).
- [x] 13 The convoy has its own engine loop; the synth truck fades when the samples arrive (audio.js, bridge.js).
- [x] 14 Keys pressed in the menu don't fire on resume (main.js).
- [x] 15 Coast: the gun messages (coast.js).
- [x] 16 Turned dugout walls block as they look (trenches.js).
- [x] 17 The HUD writes only what changed, no layout read per frame (hud.js).
- [x] 18 Settled corpses skip their update (world.js).
- [x] 19 Far grass and tall-grass patches across the whole play area (vegetation.js).
- [x] 20 Lean: the siren pole in kit.js; dead code; one rock program; one scene walk for the AO.
- [x] Also from the smaller list: A* stale entries, the dog's wall test on boxAlong, burn barrels flicker apart, air war / rocket geometry shared, kill-cam shards disposed, multi-material hits read the face's material, markers built once a tick, audio ramps only on change, run.js reads the save through saves.js, one silence() for the end, fail and death screens.
- [x] Checked: `npm test` 7/7 (3 ballistics, 4 new penetration). `vite build` clean. Smoke test, muted, all nine missions clean (each run alone, Chromium on port 9347). In the game (?mute): blowing up the Vineyard Panzer leaves the commander's boxes out of the raycast targets and scores nothing; a shot at six tree trunks of random yaw gets a normal facing the shooter every time; a key pressed in the menu is gone on resume; Town has none of the vineyard's three cover circles and patches out to 605 m from the centre, the Vineyard keeps them.
- Not checked by hand: the kill cam on a walking guard, the dugout walls in play, the HUD's look, a broken save reloading, winter wrecks keeping their snow.
- Left out on purpose: the refused checkpoint autosave (no retry yet), the drawn fallback textures built at load.

## 9 November 2026: the trees "vibrate up and down instead of swaying"
- [x] Cause: the leaves bobbed up and down about once a second (and each part of a card on its own timing, so cards wobbled), 9 cm in the usual wind, while the whole tree's sway was 9 cm once every 7 s: the jitter was what you saw.
- [x] Now (`tree-wind.js`): the tree leans downwind with the gusts and swings to and fro along the wind and a little across it, a bigger tree slower (an 11 m cypress in 3.2 m/s: its top 0 to 0.43 m downwind and back every 3.7 s, ±9 cm across); the leaves only rustle sideways (2-3 cm), their timing varying smoothly across the crown so a card moves as one piece; nothing moves up and down; the far cards sway but don't rustle.
- [x] Checked: the formula's path for the cypress top (above); in the game the shaders compile, a crown's pixels change smoothly every half second in 3.2 m/s (1200-2300 of 65536) and not at all with no wind. Not checked by hand.

## 9 November 2026: the flamethrower man
"A guy with a flamethrower perhaps?" (OK'd.) One in Town (clearing houses), one in Forest (burning the partisans out).
- [x] The man: reference picture (gpt_image_2_6, A-pose, twin fuel tanks, leather apron, gauntlets) → Tripo H3.1 (12 credits) → `tripo_rig.py`, with a new `--rigid-back 0.08`: what stands behind the upper spine between the shoulders (the tanks) is carried rigidly by Spine02 (bone heat gave the tank by the shoulder to the arm, and a raised arm bent the tank). Look `guardFlamer`, 615 KB.
- [x] `src/world/flamer.js`: the flame gun built in code (pipe, nozzle, pilot light, hose) in his hands instead of a rifle; a hit box over the tanks (zone 'tanks', on Spine02). He doesn't take cover or shoot: he comes for you (or where you were last seen) at a run, stops at 9.5 m with a clear line and fires bursts (2.2 s on, 1.5 s off) in a cone 13 m long (±0.3 rad): 34 health a second in it (the combat difficulty scales it), and the ground where it lands burns for 11 s (22 a second to stand in). A round in the tanks blows them (an explosion, burning ground; his belt grenade goes too) and kills him. A flame roar made in code (looped noise and crackle). Not sent to man the MG nests or run for the siren.
- [x] Found on the way: `goTo`'s corner slow-down measured the turn from where a guard faces, and an alert man keeps facing the threat as he runs, so he crawled at a third of his speed: now from the way he was last going (every guard). His line checks ignored his own body.
- [x] Checked in the game (muted): from 22 m he walks in at about 2.4 m/s, stops at 9.5 m, burns in bursts (standing in it: 100 → 20 in 2 s before the damage was lowered), sets the ground alight; one rifle round in the tanks from 21 m: zone 'tanks', killed, the tanks blew; the flame seen from the side. Smoke tests: Town and Forest clean each on their own.
- [x] `tools/smoke.mjs` starts a fresh Chromium for each mission: one browser playing several missions in a row stalled twice today (SwiftShader at 700-900% CPU for minutes), each mission alone ran clean.
- Not checked by hand; balance (his range, damage, how quickly he reaches you) is a first guess.

## 10 November 2026: review for loading and smoothness (done, not deployed)
"I want the right amount of loading needed to play a mission. Not everything right at the start. Some part can be loaded (near) just in time. I want a smooth running game."
Two code reviews (loading; frame pacing) and measurements in the pane on Vineyard (muted, each frame run and the GPU waited for).

Measured now:
- Before Play, Vineyard fetches 28.8 MB of models in 102 files (9 s on this Mac from localhost): all 17 characters (10.5 MB; the mission uses 4-5 looks), all 12 weapons, 4 vehicles, 24 clips, then 22 fixed props + trees (8.2 MB in every mission; Forest loads 2.8 MB of cypress and pine it plants none of), then 3 MB of photographs. The mission's chunk is fetched after the models, not alongside. "Click to play" shows before its click handler exists.
- The first Play click fetches and decodes all 141 samples at once (5.1 MB, about 60 MB decoded); the second click decodes two music tracks (about 46 MB) over the first frames of play. Music is 22 MB of the 30 MB sounds folder.
- No cache headers: every visit revalidates about 250 files.
- Steady play: 8-10 ms a frame, through the alarm and an explosion. Stutters are one-offs: 191 ms + 44 ms the first time you look round; 331 ms at the first X-ray kill cam and 246 ms at the second (every kill cam, not only the first).
- From the code (not yet measured): the boot prewarm compiles the wrong shader variant (no render target set: tone-mapped sRGB, while play draws into the half-float composer target), so everything compiles again when first seen; hidden pools (particles, kill cam, planes) and shadow programs aren't prewarmed; the skins (4096², about 89 MB of GPU memory each, five in Town) and the horizon arrive after the prewarm and upload mid-play; shooting out a searchlight hides its light, which changes the light count and recompiles every lit material; the resolution scaler reallocates the render targets and can oscillate; reinforcements build a truck and five soldiers in one tick; all guards repath on the same tick each second under the alarm; guards animate on the fixed 60 Hz tick with no interpolation and the tick loop can run six ticks after one slow frame; the IK allocates 40-60 objects per soldier per update.

Plan, in this order (each step measured before and after: MB and seconds to Play per mission, the hitch table above, the smoke test):
- [x] L1. Per mission: `loadAssets(onProgress, want)` loads you, the plain guard, the default officer, the tanker and the mission's own `looks` (a list in each mission module; a look that's asked for and not loaded falls back to the plain guard and is recorded in `assets.missed`, which the smoke test fails on); the Springfield, the weapons you carry and the MG42 where there are nests; trees by what the map plants. Vineyard: 8 characters instead of 17, 2 weapon models instead of 12.
- [x] L2. Just in time: `loadModel(key)`; the other weapons' models when the loadout or workbench is shown or one is put in your hands (a stand-in until it lands); the anatomy, the burnt-out truck and car and the two planes in idle moments after the first Play, their textures uploaded as they land (`loadLater`); samples in two waves (your weapons' shots and reloads, bullets, brass at once: 33 files; the rest four at a time, blasts and shouts first; sea and gulls only where there's water); the music is fetched at the first click.
- [x] L3. Boot: models and props load together under one bar, then "Building the map…", "Warming up…"; Play is disabled until the loop runs.
- [x] L4. `public/_headers`: hashed code immutable, models / sounds / textures a year, asked for with `?v=1` (`src/core/version.js` `asset()`: raise it when a file is replaced).
- [x] S1. Warm-up: skins and horizon awaited (12 s cap), winter applied, textures uploaded, shaders compiled for the post chain's target (not the screen), then six real frames drawn all round with one of each particle, and one X-ray pass.
- [x] S2. Kill cam: two causes. Each target's X-ray geometry was uploaded on the first X-ray frame: now at the cut to the bullet (`killCam.upload`, into one pixel). And the X-ray drew the world straight to the screen, which needs a second, tone-mapped program for every material in view (17 compiled in one frame, 194 ms): it now draws the world through the post chain like every other frame.
- [x] S3. A shot-out searchlight dims to 0 instead of hiding (hiding changed the light count: every lit material recompiled). The scaler steps only after two slow windows (four fast to go up) and never within 10 s of the last step. At most two route searches a tick, repath times staggered. Reinforcements measured: 4 ms for the truck and five men, left as it is.
- [x] S4. The 20 skins at 2048² (`gltf-transform resize`): 11.5 MB → 6.5 MB on disk, about 89 → 22 MB of GPU memory each. Note in tools/skins/README-sizes.txt.
- [ ] S5. Not needed so far (guards per frame, scratch objects in the IK): steady frames are 8-12 ms with no spikes in what was measured.

Measured after (Vineyard, the same pane and method):
- Before Play: 21.2 MB of models in 79 files (was 28.8 MB in 102), 8.3 s to an enabled Play button including the warm-up (was 9.0 s to a button that didn't work yet).
- First look round: worst frame 16 ms (was 191 + 44). First shot 23 ms. Alarm, explosion, truck with five men: nothing over 23 ms.
- X-ray kill cam: nothing over 25 ms at impact (was 331, 246 and once 182-194 ms); 28-52 ms on the frame of the cut to the bullet, where it doesn't show.
- Smoke test, all nine missions, silent: clean, no look missed; 21.6-27.1 MB before Play including textures (Vineyard 23.7; it was 31.7). Headless "ready" times (55-76 s) are the software renderer drawing the warm-up frames, not a real screen's.
- Not checked: by hand; a slow connection (timings are from localhost); an old or integrated GPU's warm-up time; that Netlify serves the new headers (after a deploy).
Not in this pass: KTX2 textures (a new encoder and loader), re-encoding the music smaller (a quality call for the user), code-splitting the kill cam and air war (the code is 1.6 MB against 29 MB of models).

## 11 November 2026: richer missions, step 1 (objectives as data) and the rig checklist

Plan: richer missions spread over more varied land (approved 11 Nov). Structure first, then Forest rebuilt as the pilot, then the other eight, two a round.

- [x] Rig checklist (after @maxt3chno's 11 fixes, `tasks/lessons.md`): `solveArmIK` eases its reach over the last 5% of a limb instead of a hard stop (2 mm of reach near straight was 3.2° of knee, now 0.8°), and leaves a limb the clip holds straight alone; `tripo_rig.py --sheet` adds a three-quarter view; `--arms DEG` rigs a model made with wider arms (to a T-pose) and brings it down to the rest pose; imported bones are cut to their real length before bone heat. That last one was the cause of the strip of boot trailing behind the heel: the shin's bone was metres long. Skeleton symmetry measured: legs exact, shoulders 12 mm apart in height, left alone.
- [x] `src/mission/objectives.js`: objectives say what counts as done (`kill`, `destroy`, `flag`, `reach`, `observe`, `read`, `when`, `anyOf` with the way remembered), when they open (`needs`), when you hear of them (`revealedBy`), and where they are (`marker`). `Mission.set(flag)`, flags and the way saved. Nine unit tests (`tests/objectives.test.js`).
- [x] Eight missions' simple objectives and markers moved out of their `tick` into data, messages unchanged. Set pieces (train, column, ship, radar tilt, engine run-up) stay in `tick`. Vineyard uses the built-in list.
- [ ] Zones: an alarm, a route grid and starts per zone; locked starts. Built with the Forest rebuild, where there is something to prove it on.
- [ ] Terrain kit and biomes (proposed as its own session).
- [ ] Forest rebuilt as the pilot; then Vineyard, Bridge, Harbour, Radar, Railway, Airfield, Flak, Town.
- [ ] In the Forest pilot (agreed 11 Nov, ideas taken from WorldX, none of its code): guards with a day (a short routine each and a tie or two to other men: the cook who brings the sentry coffee, two who always talk at the gate), written by hand or drafted once offline, never a model call in play; a talk overheard can reveal an objective (`revealedBy`). And the zone's letters, side-quest text and guard chatter drafted with a model at build time, then edited by hand.
- [x] Re-rigged with the bone fix: the sniper (his trailing strip) and the greatcoat men (26 Nov, section below).

## 26 November 2026: the sniper and the greatcoat men re-rigged with the bone fix
The three Tripo characters rigged on 9 Nov, before `tripo_rig.py` cut the imported bones to their real length (11 Nov), rigged again from their own Tripo sources (`models-src/tripo/guard_{sniper,mp,winter}.glb`). No new generation, no credits. Sheets: tasks/rerig-bone-fix-before-after.jpg (the stride pose front, side and three-quarter, old rig left of the red line, new right, both rendered by the same script) and tasks/rerig-bone-fix-in-game.jpg (in the game: the grenadier walking and running and the military policeman running in Railway, the sniper's walk and run clips in Forest).
- [x] `blender -b -P tools/blender/tripo_rig.py -- models-src/tripo/guard_X.glb …` for the sniper, the military policeman and the winter grenadier: one closed mesh each (569, 136, 150 pieces merged), 1.80 m, bone heat weighted every vertex (none left over for the copied weights).
- [x] The sniper's strip of leafy camouflage trailing behind the back boot in a stride is gone (the shin's bone had run on behind the heel).
- [x] The greatcoats: their references (`models-src/refs/guard_mp.png`, `guard_winter.png`) are the rig's ~30° A-pose, so no `--arms` (that is for a model made with arms held wider). In the stride sheet the old and new rigs look alike, with the coat neither stretched between the legs nor dragged by the raised arm. Running in the game, the skirt swings with the legs and nothing tears.
- [x] `node tools/prepare-models.mjs guard_mp.glb guard_winter.glb guard_sniper.glb`, `ASSET_VERSION` ?v=1 → ?v=2. Found on the way: `prepare-models.mjs` ran the compressor over every model, not just the ones named, so 20 region skins (`skin_*.glb`) came out recompressed as a side effect. Restored from git, and the script now passes its file list on to `compress-models.mjs`.
- [x] Checked: all 31 clips (1690 tracks) bind on each of the three (24 bones, none missing), each 1.80 m tall, fetched as `?v=2`; npm test 37/37; smoke test (static build): all nine missions clean, no console errors or failed requests (Flak's 57 ms worst frame is the one-off headless shader compile seen before).
- Not checked: played by hand. The sniper never leaves his tower in Forest, so his walk and run were seen by playing the clips on the game's own character, moved to open ground, not driven by the AI.

## 26 November 2026: developer panel (?dev)

A tuning panel so the look and feel can be judged and adjusted by hand while playing (the blue tint,
the light, the camera, the sight cones), instead of one AI round trip per number. README, "Developer panel".
- [x] `src/dev/panel.js` on lil-gui 0.21.0 (pinned, a dev dependency). main.js imports it only when
  `import.meta.env.DEV || MODE === 'dev'` and the address has `?dev`: the normal build folds that to
  false, and its output has no panel or lil-gui code (checked: no "lil-gui" or panel strings in the
  build; the dev build with `?dev` shows it, without `?dev` it doesn't fetch the chunk).
- [x] Every control sits on the value where the game keeps it: the map's `light`/`fog` (LIGHT in
  world.js under the mission's own), the post chain's passes and grade uniforms, `renderer.toneMapping`,
  and three things that were locked inside their modules, now exported: camera-rig.js `OFFSETS`,
  `PIVOT_H` and a new `RIG` (the easing rates that were literals), atmosphere.js `ATMO` (haze height
  and sun glow, were `H`/`GLOW`), stealth.js `SIGHT` (for the cones).
- [x] Find the tint: a switch for each pass, the haze, the fog, the sky reflections, the sky dome, the
  lights, and every top-level scene part by name. Sky changes bake the reflections again and move each
  material onto the new cube (materials keep their own envMap).
- [x] Play: god mode (wraps `player.damage`), refill, spawn a guard at the crosshair or a click (named
  'Reinforcement' so saves put him back without shifting the original men), clear (quiet deaths, hidden;
  the target spared by default, his death would end the mission), time scale, pause, sight cones (outline
  plus faint fill: a dozen solid cones hid the ground), sound rings, restart, missions, checkpoints.
- [x] Saving: Copy values (only what changed, grouped by file and object, colours as 0x hex), Save
  (localStorage, light/fog per mission), Reset, Download overrides → `dev-overrides.json` at the root
  (git-ignored), read through `import.meta.glob` so it's in dev builds only.
- [x] Checked in the dev server by script, sound off (`?dev&mute&nofly`): every button and the free
  cursor; save, reload and reset; the overrides file. 37/37 tests; smoke test on all nine missions with
  `?dev`. Not played by hand.
- [x] Fixed 27 Nov: `world.relight()` (nightfall) freed the old sky bake while materials still held it as
  their own envMap. Worse than noted: copies of normalized materials (every tree, dog, vehicle: 34 of
  104 on Vineyard) were out of reach of setEnvironment, so even the panel's rebake missed them, and no
  material got dusk's stronger reflections. Now `world.bakeEnv` bakes into one render target for good
  (a kept CubeCamera + PMREMGenerator.fromCubemap into the same target), so the texture every material
  holds never changes; setEnvironment also walks the scene for copies and scales each strength by the
  change (keeps values set on purpose, ruins.js's 0.2). Checked: 104/104 on the one texture after
  dusk and after the panel's rebake, all scaled ×1.35; the bake within 1% of the old fromScene's.

## 27 November 2026: livelier guards

- [x] Asked for together with Slackwater's: "make the movements of the enemies more lively". The guards
  already flinched where a round struck, ducked from near misses and covered from blasts; what they
  lacked was life between those moments. `soldier.js` `LIFE` (tuned in the dev panel's "Guards (life)"):
  standing, his weight goes foot to foot (hips roll, the spine takes it back) and his head looks about
  (a third as far walking); at ease he stretches his back now and then; turns pick up speed
  (`turnAccel`) instead of starting at full rate. Alerted from calm he starts: a jolt back, his head
  snaps to it ahead of his body, a crouch for half a second or so, then off. Patrols (`guards.js`):
  each man walks at his own pace (±15%), a little different leg to leg, and stops at a waypoint that
  has no stop of its own one time in three (1.5–4.5 s, half the time with a look round); under fire
  he dashes to cover at 1.2× the run.
- [x] On top of the existing clips, as the flinch is: bones turned about world axes after the clip,
  the crouch and the feet, and undone before the next frame's clip (a bone no clip drives, the hips
  under a legs-only clip, gathered the turns: the first capture had a guard tip over). No rig or clip
  changed, so the 11-point rigging checklist has nothing to redo; frames checked from a 3/4 view
  (`tasks/guard-life-idle.jpg`, `tasks/guard-life-startle.jpg`).
- [x] Vineyard, a minute of play: paces 0.87–1.15, 1–4 stops a minute on each round, heads up to
  0.6 rad. 37/37 tests; smoke test muted on vineyard, town and bridge. Not played by hand.

## 27 November 2026: acid (not in the game) and thunderstorms

- [x] Acid attack: asked for with Slackwater's ("the acid attack should look more realistic"). Searched the
  code, tools, notes and README for acid or a corrosive effect: Sniper Slice has none, so none was made.
- [x] Thunderstorm, a run's conditions beside overcast, rain, mist and dusk (`conditions.js` 'storm',
  weight 0.08): heavy rain, the sun all but gone, a slate sky, close grey-blue haze, a gale (6–11 m/s),
  guards seeing 0.68 as far. The Sky shader only draws fair-weather clouds on blue, so `storm.js` adds a
  thunderhead dome inside its box (1900 m, drawn just after it, no depth), the haze's colour at the
  horizon, drifting with the wind. In winter a storm is heavy snow (no thunder).
- [x] Lightning every 7–18 s (`STORM`): two to four strokes in half a second light the scene (a sky light,
  a key from the strike's side, the exposure, the haze and the dome from inside toward the strike); a
  forked bolt (white core, soft blue glow, crossed ribbons) when it's within 2.6 km; three in ten close
  (45–420 m), half of those ground strikes: a white light on the spot, sparks, smoke downwind, a scorch
  that fades in a minute; a guard within 14 m ducks, within 4 m he's knocked back. No birdsong in a storm.
- [x] Thunder in SuperCollider (`tools/music/thunder.scd`, `thunder.py`; filtered noise, no tones or bells):
  three close strikes (crack, tear, roll), four far rolls, two ground-strike snaps, a 30 s rumble-and-wind
  loop. Each arrives a second per 343 m after its flash (checked: 1.00 s at 343 m), close ones crack, far
  ones only roll, duller with distance. Fetched only on a storm's run. `tasks/storm-thunder-spectra.jpg`.
- [x] How it plays (chosen): thunder covers a shot. While a roll is overhead (2.8 s close, less far off)
  your shot is masked as under a plane, "SOUND MASKED · THUNDER" on the HUD: a rifle heard at 48 m instead
  of 294 m in plain rain. The flash comes first, so you count and fire on the thunder. And a flash shows
  you up: at its height the guards see half again as far (`world.flashSight` in stealth.js).
- [x] Reduced flashes (Settings, "Lightning flashes"; `settings.flashes`): one soft glow a quarter as
  bright, no flicker, no strike nearer than 160 m. Checked: one rise, peak 0.25 (full: four strokes, 0.98).
- [x] Dev panel "Weather": force the weather (restarts), the flash setting, every `STORM` value, Strike
  now, Strike near ahead. Pictures: `tasks/storm-strikes.jpg`, `tasks/storm-ground-strike.jpg`,
  `tasks/storm-dev-panel.jpg`. A storm run with the alarm and shots: no console errors, frame median 1.3 ms.
  37/37 tests; smoke test muted. Not played by hand; the thunder not listened to by a person.

## 28 November 2026: the Switch Pro Controller

Asked for: play the whole game with a Nintendo Switch Pro Controller, as the user plays Slackwater; then
(the user, during the pass) a Controller settings screen, Sniper Elite 5's button layout as the default, and
the cancel button shown while a throw is aimed. The 8 November pad layer read `buttons[i]` / `axes[i]` as the
browser sent them and knew only Xbox and PlayStation names. A Pro Controller arrives three ways: Chrome sends
the "standard" mapping by position (index 0 the bottom button, Switch B); macOS's GameController (Safari)
names Nintendo buttons by label, so A/B and X/Y arrive swapped; Firefox has sent both "standard" and the raw
HID report (B A Y X by position, the d-pad as a hat axis, Home and Capture at 12 / 13), and has been seen
calling an untouched pad pressed. (From reports and source notes, not a shelf of controllers.)
- [x] `src/core/padmap.js` (no DOM): which pad by its id, which browser, whether the face buttons came by
  label (auto: a Nintendo pad in Safari; the setting overrides), one positional layout from any of the three
  (the hat axis found by its rest value past 1: a spare axis at 0 read as "down" until that), the stick
  (radial dead zone, rescaled so its edge reads 0, full at 0.96), the look curve with the zoom, the layouts,
  the remap and the button names that follow from them. Buttons held when a pad is first seen wait for a release.
- [x] Layouts, by position (the user chose position over letters): **Sniper Elite 5** (default; its "Classic"):
  A climb, B crouch / hold prone, X reload and the takedown when one is offered, Y interact / held with
  nothing to use the other shoulder, LB the item wheel, R3 binoculars on / off, RB the item (scoped: hold
  breath, decided when it goes down), d-pad ↑ rifle ← pistol → heavy (the one in hand: nothing; the user
  found a second ↑ changing the round, which reloads, read as "↑ reloads"; held ↑ is the next round), ↓ heal / hold
  uniform, scoped or through the binoculars ↑ / ↓ zoom in / out, scoped ← / → the zero (the user: as in
  Sniper Elite; first built on ↑ / ↓ held); in the map X the
  objectives. Not in Sniper Slice, so not on the pad: the lethal melee (one takedown), Focus, tag, quick chat,
  drop item. The d-pad's weapons go on its release (← held is the weapon wheel, → held the satchel fuse).
  **Slackwater's** (bottom lie down, right knife, left reload, top climb in and out) and the old **classic**
  stay in the list. On a Switch pad the names are B A Y X, L R ZL ZR, − +, L-STICK / R-STICK. Menus keep
  Slackwater's and Sniper Elite's: the bottom button presses, the right goes back, + plays ("Press + to play":
  after L / R the focus is on a tab and B would press that).
- [x] Controller tab in the menu (so in the pause screen too), worked by the pad: aim and scope sensitivity,
  the curve, invert Y, a dead zone per stick, the layout, the A/B setting, each face button, R3 and LB remapped
  (a job given to a button swaps with the one that had it, as Slackwater's rebind), vibration with a test
  (and a note where the browser can't), reset; a live picture of the pad with the sticks' raw and
  dead-zoned values and what the pressed button does. All in localStorage with the other settings.
  (Fixed on the way: a remap redrew the lists and the focus fell back to Play.)
- [x] While a throw is aimed the prompt says "RELEASE R · THROW · ZL · CANCEL" (keyboard: G, right mouse).
- [x] Prompts on snow (the user: "hardly visible"): the prompt and the HUD messages under the crosshair have a
  dark backing, the message sits below the prompt (they overlapped), the HUD text a double shadow, the item
  box's small line brighter. Checked on a winter Vineyard: `docs/pad-snow-prompt.jpg`.
- [x] `tests/gamepad.test.js`: 32 tests (70 in all with the rest): every button and the hat in each browser's
  form, the swap setting, the sticks and curve, the names, every layout, held vs tapped, the shared buttons,
  binoculars, the d-pad, R's breath, the remap, the settings reaching the pad.
- [x] `tools/padplay.mjs`: a stand-in Pro Controller in headless Chromium (as Chrome, as Safari with its user
  agent, as Firefox's raw report), every input the pad's. Passed on the builds of the pass: the pad found and
  named, menus and tabs by L / R and the d-pad, the Controller tab (live view, remap saved, reset), the
  briefing, walking 6.3 m in 2 s, the look curve (3.40 rad/s full, 0.68 at half), the dead zone, sprint,
  crouch and prone, binoculars, the item wheel, scope, zoom by R3 and the d-pad, zero by the d-pad, the
  scoped turn cut by the zoom (0.15 rad/s), held breath, ZR firing, reload, pause and the Controller tab from
  it, resume; no console errors. **Not yet passed by script:** the kill (the script first fired through the
  start hill's grass, then aimed over a sitting Oberst; it now finds a spot 60-90 m off with a clear line and
  aims at his chest). **Then all three passed every step** (34 each: as Chrome, as Safari, as Firefox's raw
  report; the build of 03260f8): the above, the throw prompt and ZL putting the throw away, zoom out and in on
  ↓ / ↑, the zero on →, the Oberst down by ZR (2 shots, 1 hit, 40 m), Y reloading, back near the start hill
  and the pick-up walked on the stick, the result screen, its focus on "Next mission" by d-pad and B loading
  Bell Tower; no console errors. What the script does for itself (said in it): the aim is pointed by
  `game.aimAt`, the player is put at a firing spot 30-80 m off with a clear line (another if the Oberst takes
  cover under the alarm) and can't be killed from there, and is put back near the start hill after the
  shot. Pictures: `docs/pad-*.jpg`. An earlier Firefox-mode run once stopped on a game error (an AudioParam
  set to a non-finite value) while walking toward a far pick-up; not seen again, not found.
- [ ] Not played with a real controller; rumble not felt on hardware; Safari's and Firefox's mapping are
  stand-ins built from reports.

## 29 November 2026: a tower's searchlight drops when its man is killed
"When a tower patrol with a searchlight gets killed the searchlight keeps moving from side to side ... It should point to the ground."
- [x] `src/world/searchlights.js`: a lamp with a guard at it when it's lit (within 3 m across, his feet 0.5-3 m below the lamp) is worked by him. With him dead, taken down, downed, surrendered or gone from it, the lamp stops sweeping, keeps the way it faced, and tips forward (slowly at first, gathering speed, about 1.75 s) till it points 80° down at the foot of its tower. An unworked lamp catches no one. Another guard who comes to stand at it takes it over and it eases back up onto its sweep (the sweep now eases whenever the beam is far off it, which also smooths its return from following you).
- Which lamps have a man (measured at light-up, every mission): Vineyard both towers, Town the bell tower, Forest the three counter-sniper towers, Railway the tower lookout, Coast both. The ground searchlight props (Harbour, Flak ×2, Bridge, Airfield ×2, Radar ×2) have nobody within 12 m and sweep on their own as before.
- [x] Checked: Vineyard at dusk, tower guard killed: yaw held at 9.9°, pitch −8.5° → −80.2° in 1.75 s, the other tower's lamp still sweeping; pictures side-on at dusk (beam out over the fields, tipping, pointing down at the tower's foot). npm test 70/70; smoke: all nine missions clean, no console errors or failed requests (Flak's 54 ms worst frame is the usual one-off headless shader compile).
- Not checked: played by hand. A lookout who leaves his tower when the alarm goes up also leaves his lamp pointing down until he's back.

## 29 November 2026: realistic scenery on every map

**What's wrong (pictures of all nine maps, before):** every map plants its trees the same way: a
noise mask, and inside it trees dropped one at a time at random with a spacing check. From any
height that reads as savanna: lone trees dotted evenly over bare grass, no woods with edges, no
rows, no orchards. The Tuscan maps (Vineyard, Bell Tower, Low Tide) scatter single umbrella pines
and cypresses everywhere. Low Tide's warehouses stand evenly spaced on an empty quay, with green
savanna behind instead of Liguria's terraces; Bell Tower is a square walled block on a flat top;
Iron Road's hedges are bare lines with trees sprinkled in the fields between.

**Reference (researched; numbers marked est. are typical values, not quoted):**
- Tuscany 1944 is mixed farming (coltura promiscua), not monoculture: olives on a grid 6–7 × 7–8 m
  (old groves 140–200 trees/ha), one row per terrace; cypress as double avenues ~4 m apart along
  drives, 1–3 sentinels 10–20 m from a farmhouse, clumps of 3–5 on knolls; stone pines alone or in
  2–4s on crests and by roads; oak/holm-oak woods only on steep ground and in gullies, as strips
  down the stream lines.
- Liguria (Porto Venere): dry-stone terraces of vine and olive from just above the shore, 2–5 m
  strips; tower-houses 4–7 floors, 5–7 m wide, wall to wall on the waterfront, ochre/red/pink, each
  ±1 floor; stepped lanes straight uphill; maquis above, Aleppo/maritime pines on rocky spurs
  8–20 m apart; warehouses long side to the quay, sizes varying.
- Bocage: ~1 ha fields, hedge banks with oak/ash every 5–15 m; tall-stem apple orchards by farms
  7–10 m apart; poplar rows along streams 5–8 m apart.
- Alpine gorge: alder/willow belts 5–20 m on the river, spruce on north slopes, larch/pine on
  south ones; a closed forest with clearings and hard edges.
- Heath airfield: open heather, lone birch/pine 30–100 m apart, denser saplings at wood edges,
  straight-edged pine plantation blocks 3–5 rows deep as wind breaks.
- Coast cliffs: nothing tall within ~100 m of the edge; wind-bent pines in hollows inland.
- Karst ridge: scrub, dry-stone walls, black-pine planted blocks, scattered juniper.

**The plan**
1. [x] A planting kit in `world/vegetation.js` that places trees in *patterns* instead of one by
   one: `stand` (woods: a dense core and a thinning, ragged edge, from a few clustered seeds),
   `line` (along a road, track, hedge or stream, with gaps), `grid` (an orchard on a planted grid,
   rows turned to the slope or the field, a few trees missing), `sentinel` (1–3 by a building),
   `lone` (rare singles in the open). Each tree also gets a size spread (young at edges, old in
   cores) and a slight lean on exposed ground.
2. [x] Each biome's recipe rewritten with the kit (tuscan default, coast, heath, bocage, limestone,
   alpine) from the rules above; the forest map's own forest given clearings and hard edges.
3. [x] Tuscan maps: olive groves on the terraces and the gentle south slopes, cypress avenues on
   the drives to the farm and the villa, sentinels by houses, oak strips in the gullies, pines in
   small groups on crests; Vineyard's vine plots kept.
4. [x] Low Tide: Ligurian hillside: olive/vine terraces above the docks, maquis and pine on the
   rocky spurs; warehouses given different lengths, depths and setbacks (patrol routes and the two
   walk-ins with pickups kept where they are); a waterfront of tower-houses (scenery, not
   enterable) west of the docks along the shore road, climbing the slope.
5. [x] Bell Tower: the square softened: houses outside the wall line stepping down the slope,
   gardens and olives round the town, cypresses at the cemetery; the streets inside unchanged
   (routes, intel, sightlines).
6. [x] Iron Road: trees along the hedges, an apple orchard by each farm, poplars along the stream.
7. [x] The rest (Black Pine, Flak Line, Broken Span, Night Owl, Sea Wall): their biome recipes
   from step 2, checked one by one.
8. [x] Checks: before/after pictures of each map from the same views (docs/scenery-*.jpg), no
   tree in a path, door, route or on a pickup (navcheck), frame time no worse than before
   (bench.js), `npm test`.

**Kept as they are:** every building you can enter, every patrol route, pickup, objective and
spawn; the streets inside Bell Tower; the trench lines, runway and rail lines. Changes to where
buildings stand stay outside the paths the guards walk.

**Result**
- `src/world/planting.js` (new, pure, `tests/planting.test.js`): woods (a closed core of older trees,
  a thinner ragged edge, the odd sapling in front, open ground round it), lines (in runs, gaps,
  either side), orchards on a turned grid, clumps, lone trees, field parcels; `landHelpers` reads
  crests and gullies (relief), the contour and the slope off the height function.
- `src/world/recipes.js` (new): a recipe per country from the reference above: tuscan, liguria,
  coast, heath, bocage, limestone, alpine. `biomes.js` picks it (`recipeFor`: a map's own `plant`,
  its biome's, or tuscan; Black Pine keeps its own `forest`). `vegetation.js` plants what a recipe
  gives in order, each tree clear of the roads, the map's clearings, the water, 1.6 m off every
  guard's beat and at its own spacing; the woods keep off the target area and the line from the
  start to it (the long look in). A map's own `planting(kit, c)` goes first.
- What changed on the maps (pictures: `docs/scenery-<map>.jpg`, before above, after below):
  - Vineyard: olive groves on the grid with rows along the contour, wheat fields with rows of
    trees, cypress avenues on the road and the tracks, pines in twos to fours on the crests,
    cypress clumps on knolls, oak woods (the beech model) in the gullies at the edges.
  - Bell Tower: the same country; a borgo of houses straggling down the road below the west gate,
    a walled cemetery with a chapel and a ring of cypresses below the north wall, olive gardens on
    the slopes under the walls. The streets inside are as they were.
  - Low Tide (`plant: 'liguria'`): terraced olives over the hillside, pines on the rocky spurs; a
    village of tower-houses (4–6 floors, slate roofs, each its own colour and height) along the
    shore road west of the gate, lanes up the hill and smaller houses stepping up behind; the two
    shut warehouses each their own size and set-back (the walk-ins, the burnt shed, the pickups
    and the patrols where they were).
  - Iron Road: trees standing in the hedges, poplar rows (birch) along the tracks, copses, willows
    round the pond, instead of trees sprinkled through the fields.
  - Night Owl: spruce plantation blocks (fir) a few rows deep, birch woods spreading saplings
    over the heath, a lone birch or pine far apart. Sea Wall: nothing tall near the cliffs, pines
    in the hollows inland, bent away from the sea. Flak Line: hardly a tree, small olive groves in
    the hollows, pines on the crests, cypress by the tracks. Broken Span: closed larch woods with
    hard edges and clearings, fir on the north slopes, alder (birch) along the river.
- Checks (headless Chromium, all nine maps, old code served from `git archive HEAD` side by side):
  no tree on a guard's beat, on a pickup or in a building (the one pickup each on Low Tide, Black
  Pine and Broken Span that a tree stood by was so before too); no beat runs through a new
  building (the counts of beats through doors are as before); frame time the same within the
  noise (Bell Tower back to back: 21.4/17.7 ms new, 23.0/21.5 old), draw calls the same,
  triangles up 10–40% on the Tuscan maps (more trees, far cards beyond 55 m). `npm test`: 78 pass.
- Not done: Black Pine's forest is as it was (it is a forest; its density is its gameplay). Not
  played by hand; the pictures are headless renders.

## Slackwater's thunder and lightning (29 Nov, built; checked in the browser, not heard by hand)

Asked: reuse the thunder and lightning sounds from Slackwater (coop-shooter) in Sniper Slice.
- [x] Copied from `coop-shooter/assets/sounds`: `thunder_far_1`–`3` (made there in SuperCollider), `thunder_far_4`
      (the user's recorded big rumble) and `lightning_strike_1`–`2` (the user's two recorded strikes, 14 s and 10.5 s).
      Same names, so nothing else had to change. `storm_bed` stays ours.
- [x] As in Slackwater, a close strike (under 900 m) now plays one of the two recordings, which carry the crack and the
      roll together (a ground strike near you 15% louder). The synthesised `thunder_near_*` are no longer played, so they are
      removed. Far rolls are as before, but 0.6× gain: Slackwater's are levelled about 5 dB louder (−16.4 to −17.6 LUFS
      against our −22 to −19). `src/core/audio.js` `thunder()`.
- [x] Credits updated. The recordings' source and licence were never recorded in Slackwater either, and this repo is public.
- [x] Checked (storm forced on the Vineyard): all six files load (mono, 44.1 kHz). A storm strike at 250 m plays a
      recording, and one at 2500 m plays a far roll after its delay. No console errors. `npm test` passes and the build is clean.

## Rivers and trees that look real (3 Dec 2026; checked headless, not played by hand)

Asked (from the user's "the water and trees look fake", tried on Operation Black Pine): the rivers their
own shader, the trees ez-tree near and octahedral impostors far, CC0 textures only.
- [x] Rivers, lakes, marsh (`src/world/water.js`, `makeWaterBody`; the sea is unchanged): ripples from a
      normal map made at load, carried downstream in the river's own coordinates (two phases, so
      nothing stretches), quicker where it falls or narrows, slow at the banks; ponds and marsh only
      ruffle. The frame under the water is copied once just before it draws (colour and depth,
      blitted from the post chain's target): depth from the depth buffer, the bed tinted by the water
      it is seen through and bent by the ripples, the trees and reeds mirrored (screen-space, the
      sky's map where the march finds nothing, misted as the sky is), white water where it falls or
      runs thin over something. Kill cam (drawn straight to the screen): the old baked-map look.
- [x] Banks not dug by hand (the user, mid-pass): `riverBed({ rough, seed })` (landforms.js): each bank
      wanders on its own, pools and riffles, stones, lip and slope varying, lumps at the waterline.
      On for the forest stream (1) and the town river (0.7); off by default (the tests pin the old
      shape). The water ribbon and the wading outline follow the same widths (`water.half`).
      Wet ground at every bank (terrain.js): darker and glossy for ~0.7 m above the water.
- [x] Fir and beech grown with ez-tree (MIT, dev dependency, `tools/eztree/`: grow.js, export.mjs,
      textures.py), scaled to the Blender trees' heights; CC0 photo leaves (ambientCG LeafSet019,
      LeafSet009, composed into twig sprays) and bark (Poly Haven bark_brown_02, chinese_hackberry_bark),
      embedded as WebP. 5.1 k / 6.0 k triangles, 354 / 193 KB (the Blender ones 1.6 MB / 0.9 MB).
      The fir's cards are kept inside a cone. Crowns carry `_snow` (winter) and the crown shading.
- [x] Octahedral impostors for every tree kind (`src/world/impostor.js`): 8 × 8 views over the upper
      hemisphere, 256 px each, albedo and normals, baked at load in one instanced draw (15 ms on the
      GPU); three views blended per quad, lit by their normals, swaying with the wind; they cast every
      tree's shadow (the whole trees cast none). Detail by 31 m cells instead of 125 m chunks, by
      screen size as before (55 m × the scope's zoom); a chunk's cells hang under one group.
- [x] Pictures: `docs/realism/compare-briefed-mist.jpg` and `compare-thin-mist.jpg` (Black Pine's mist
      at a third, or 300 m is fog), single views `docs/realism/{before,after}[-thin]-*.jpg`, made by
      `node tools/realism-shots.mjs <tag> <url>` (`BENCH=1`: frame times of the same views).
- [x] Numbers. Smoke (all nine, muted): clean. MB before Play, baseline → now: vineyard 24.6 → 23.9,
      town 28.4 → 27.7, harbour 24.5 → 24.5, forest 22.3 → 20.3, flak 22.5 → 22.0, railway 26.7 → 25.5,
      bridge 28.7 → 27.4, airfield 28 → 26.2, radar 21.1 → 21.6 (the same 95 files on both builds when
      listed side by side: the baseline run counted two late). Frame medians all within the runs'
      noise (±0.4 ms: forest 1.6 → 1.8, flak 4.3 → 3.4, bridge 2.3 → 1.7). Its frame time is
      CPU (the simulation and draw submission): forest 1.23 → 1.26–1.33 ms (probe, alternating builds);
      that was 1.65 until the river ribbon got a BVH (every sight ray tried all its triangles).
      GPU (M2 Max, 1200×750, pane): eye view 3.48 → 3.40 ms, stream 3.26 → 3.65 (the copy and the
      reflections), woods through the scope 2.98 → 3.62 (whole trees out to 435 m at 4×).
- [x] The fir reworked (the user, after the first pictures: it was a smooth round cone through the
      scope): its branches drawn to 21 whorls up the trunk (ez-tree spreads them evenly: its random
      source patched while the fir grows), the fronds squeezed flat so the tiers and the gaps show,
      a sharper cone; crown a shade darker. Same triangles. Forest smoke after: 20.3 MB, 1.6 ms.
- [ ] Open: the scope view's extra 0.6 ms on the GPU. Not played by hand; winter only checked for loading.

## 4 Dec 2026: heavy weapons that sound heavy

The user: the heavy weapons "all sound like light weapons being fired"; a rocket launcher should sound like one.
- [x] `tools/sound/heavy_guns.py`: every heavy sound rebuilt from real recordings in `../sound-library/itch`
      (Western Front Sound Sampler, the CC0 military pack, RetroFleshed's CC0 foley), cut, slowed, layered and
      levelled to the loudest 50 ms of the sound it replaces (the gains in audio.js hold). No Sonniss: a web
      game serves its files, which that licence doesn't allow without asking.
      MG42 round and echo: a real .50 cal (Avenger M3P). Strafing: that whole burst. 2 cm flak: a heavy MG
      slowed to 270 rpm over an anti-tank rifle. 8.8 cm flak: a field gun. Panzerschreck, Panzerfaust, PIAT:
      layered (crack, roar, rush; blast and back-blast; spring and tube thunk). The user approved all of them
      on a before/after page.
- [x] Tanks' main guns fire with their own report (`audio.cannon`, `tank_gun.mp3`), not the explosion.
- [x] Credits in `public/sounds/CREDITS.md`. Tests 78/78; smoke (bridge, flak, airfield, muted) clean; every new
      sample decodes in the build and `cannon()` plays (checked on a muted offline context).
- [ ] Open: no real rocket-launch recording yet (the launchers are layered). Not heard in play by me.

## 5 Dec 2026: light shafts in the haze (trial)

- [x] `src/fx/shafts.js`: half-size march through the haze against the sun's shadow map, after the AO (uses its depth; medium/high only). Method from Yuri Artiukh's "Nest" notes; none of his code (no licence).
- [x] Off everywhere unless a map's light sets `shafts`, or `?shafts` (`?shafts=0.6`) is in the address.
- [x] Dev-only weather `sunbreak` ("Sun through the mist"), never drawn: the forest with a low morning sun, no rain.
- [x] Found on the way: no tree cast a shadow on any map. Impostor quads face the sun, and three draws a front-sided mesh's back faces in the shadow pass. `shadowSide = DoubleSide` in impostor.js; no measurable cost.
- [x] Checked: before/after shots in Black Pine, Vineyard's olives shadow the hill again, frame cost within noise, 78 unit tests pass.
- [x] Made a real condition (your OK, 5 Dec): one forest run in three draws "Sun through the mist", with its own briefing line; no other map gets it.

## 10 Dec 2026: ivy on one ruined house

- [x] Operation Black Pine, the first ruin in `map.cover.ruins`: ivy grown over that house's own walls with tree.js 1.0.0 and frozen to `ivy_ruin.glb` (515 KB, 23k triangles). Needs `TREEJS=<checkout of v1.0.0>` for `tools/ivy/grow.mjs`; npm only has 0.10.0.
- [x] `src/world/ivy.js`: stirs in the game's wind, patches of snow in winter, no collision (it gives no cover). `?noivy` leaves it off.
- [x] The leaf is our own drawing (`tools/ivy/leaf.py`): tree.js's lobed one reads as oak.
- [x] Checked: before/after pictures in `docs/realism/ivy-*`, frame cost within noise, the wind moves the leaves, winter, 78 unit tests, Forest smoke clean.
- [x] Deployed (c020bd9, Netlify 6b1a8600): the live model and page match the build by hash.
- [ ] Grown for that ruin only: move or reseed it and it has to be grown again. Other missions' ruins are still bare.

## 11 Dec 2026: the Springfield's second barrel

- [x] The generated model had a pipe with its own muzzle from behind the bolt over the stock. Cut off and both holes closed (`models-src/refs/remove_rifle_pipe.py`, original beside it; models-src is not in git). The other long guns looked at (Enfield, G43, M1 Carbine, De Lisle, trench gun, MG42) are fine.
- [x] Scaled to its real length without the pipe, it is about 6% bigger in the hands and the grip sits on the stock's wrist; the muzzle is where it was (0.781 m from the grip).
- [x] Asset version raised to 3, or returning players would keep the old model for a year.
- [x] Checked: carried and aimed against the old model, the loadout picture, 78 unit tests, build.

## 12 Dec 2026: wildflowers in the Tuscan fields

- [x] Tested ProcThreeTree / TreeGen (MIT) against our plants (`Research/vendor-trials/treegen-test/NOTES.md`): its shrubs and ferns are heavier and darker than ours, no swap; its wildflower cards cost the same as our cards.
- [x] Poppy and crown anemone cards, grown with TreeGen and merged by `tools/flowers/build.mjs` into `ground_flowers.glb` (150 KB, two 6-triangle meshes, WebP maps). Loaded only on maps whose ground lists them.
- [x] In the open Tuscan mix, Vineyard and the town (7000 poppies, 3000 anemones), and the harbour inland above the dunes (4000 / 1800). None in winter.
- [x] Checked in the browser: all placed, no console errors, frame time unchanged (~8.5 ms with or without), none in winter; 78 unit tests; harbour smoke clean. Vineyard and town smoke runs timed out on a loaded Mac (the baseline did too), so they were checked by hand instead.
- [x] Deployed (51dd387, Netlify 6b1d2ac5): the live model and code match the build by hash.

## 16 Dec 2026: daily contract with a challenge link (PLAN, waiting for the OK)

One contract a day, the same for everyone, and a link that lets a friend play it against your score. No server, no accounts.

What is there already: `core/run.js` draws weather, wind, dogs, patrols, alarms, air war and side jobs from one seed. Missing: a seed from the date or a link, equal terms, a score, a share button.

**Rules**
- The date (UTC) gives the mission (all nine, no repeat two days running), the seed, and one bonus condition from `challenges.js` that fits that mission.
- Equal terms: a fixed loadout drawn for the day, difficulty "normal", the season from the seed, no learnt perks, no garrison orders from your habits. Your own settings and loadout come back afterwards.
- Open to everyone, also a mission the campaign still has locked: a friend with a link plays at once.
- It never touches the campaign: no mission unlocked, no habits noted. Weapon parts you find are kept.
- Guards still act with some chance (`Math.random` in guards.js), so it is the same contract, not an identical replay. The text says "same mission, weather, kit and side jobs".
- Checkpoints work; manual and quick saves are off. Going back to a checkpoint costs points.

**Score** (one pure function): 10,000 to start; minus for time over par, alarms, times spotted, bodies found, checkpoint reloads; plus for optional objectives, side jobs, the longest kill and the day's bonus. Shown as a short table on the end screen, so you see what cost you.

**Link**: `?contract=<date>&beat=<score>`. The score in it is only a claim (anyone can edit a URL): shown as "Score to beat", never as a ranking. No name or other personal data in it.

**Steps**
- [x] `src/core/contract.js` (pure): date → contract, read and write the link, score. Unit tests: same date gives the same contract, bad links are ignored, score limits.
- [x] `run.js`, `campaign.js`, `main.js`: start in a contract (seed, mission, loadout, difficulty, season, perks, orders); leave it cleanly.
- [x] `saves.js`: the contract goes in the save, so a checkpoint loads back into it.
- [x] Menu, Mission tab: a card above the campaign with today's mission, conditions, kit, bonus, your best today and days in a row.
- [x] End screen: score table, "Score to beat" result, Copy link, Try again. Works on the pad.
- [x] Page title, text and picture for link previews (index.html has none).
- [x] Check in the browser: a contract run start to end, a link in a clean profile, a checkpoint reload, the campaign and profile unchanged afterwards. Then commit, push, deploy.

Left out: leaderboards (they need a server and cheat checks), links for past days beyond replaying them, sharing a run of your own.

**Done 16 Dec 2026.** Checked in the browser on a production build: a link on a clean profile with the
mission still locked; the same weather, wind, side jobs, dogs and guard count for two different
profiles; settings on easy and winter didn't leak in and came back; manual and quick saves refused;
a checkpoint loaded back into the contract and cost 500; the campaign, loadout and habits untouched;
leaving from the pad asks first. The bonuses take turns by day (drawn at random, "ghost" came up five
days in ten). Contract checkpoints have their own slot, so they never write over the campaign's.
The missions' ends were triggered from the console: nobody has played a contract through by hand yet,
so the score's weights are a first guess.

## The horse and the cows from AnimaJS (19 Dec 2026)

- [x] Tried beside ours in the vineyard, then made the only ones: `src/world/animajs.js`, `src/vendor/animajs` (MIT), notice in `public/models/CREDITS-animajs.txt`.
- [x] Ours bowed the head back under the neck when grazing and trotted stiff-legged at a gallop's speed. Planted hooves now slide under 0.1 mm a frame on average; frame time the same within noise.
- [x] Checked in the vineyard, the town, the railway and flak (`tools/herd-shots.js`, smoke test).
- [x] The goat and the deer had the same grazing fault: horns on the grass, muzzle to the chest. Neck rooted lower and bowing at two joints, the skull hinged at the poll and turned back, the lips on the ground on slopes too (`buildRig` in `animals.js`; 24 spots each in the town, the coast and the forest: 2 cm under to 8 cm over).
- [ ] They still fall over stiffly when killed, and every cow has the same coat.

## Simulated fire (20 Dec 2026)

- [x] Burn barrels and explosions play films of fire simulated in Blender (`tools/blender/fire`: `run.sh` then `pack.py`; `src/fx/flipbook.js`), two sheets of 250 KB together. `?oldfire` brings the puffs back.
- [x] Turn about in one page (`tools/fire-shots.js`, `versus`): no measurable cost. Looked at by day and at dusk.
- [ ] Burning wrecks, the flamethrower and its burning ground still use the old puffs.
- [ ] The dust ring round a blast is too pale at dusk (as it was).

## 27 Dec 2026: one scene up to the desert-sniper clip (branch `aaa-scene`, nothing live before the user's OK)

Reference: x.com/Leo_Elory/status/2136931844734251487. One vineyard scene; every step shown next to the clip.

- [x] Soldier (v3, no pack; vineyard checked, not played by hand): new Tripo model with layered WWII sniper kit (look approved first), rigged, movements redone, dust at the feet
- [ ] Scope: a real 3D scope the camera moves into and out of, soft dark edges, slight shift with the breath; ballistics untouched
  - [x] Built (`src/fx/scopeview.js`), checked in the vineyard; 85 unit tests pass, no measurable frame cost, not played by hand yet
- [x] Explosion: a fuel fireball some 20 m across that turns to hanging black smoke, a second blast out of it, torn panels, a dust wave, a smoke column and flames on wrecks, and the cloud's shadow on the ground. Films from `tools/fire/make.mjs` (volumes marched on the GPU: a Blender simulation was tried first and came out too soft); `src/fx/flipbook.js` plays them. Three at once cost no more than the old puffs.
  - Still on old puffs: the flamethrower, burning ground, crashed planes' trails. Grenades keep the earlier Blender fireball, with the new dust.
- [x] Landscape: low sun, shadows across the valley, natural colours, ground detail, motion blur
  - Shadows of hills, woods and houses at any distance (`world/farshadow.js`: one picture of the valley from the sun), cloud shadows, dry grass and bare earth, light through leaves, motion blur (`fx/motionblur.js`, switch in Settings). Only the vineyard in clear weather has the new light (`softLight` for the rest).
  - Cost 3–4 ms a frame at 1600×900 (16.6 → 20.2 on the hill, 15.8 → 18.7 in the yard); load time the same.
  - Other missions went white at first (an empty shadow slot): fixed, and `tools/smoke.mjs` now fails on WebGL errors.
- [x] Frame rate before and after (above)
- [x] The user said yes: merged to main and deployed, 28 December 2026. The live check found the ground's photo refused by the graphics chip (its drawn texture was uploaded early by the valley's shadow): fixed in `usePhotoTextures`, the smoke test now also fails on that, all nine missions clean on the graphics chip.

## 28 December 2026: the vineyard's light for the other missions (live)

- [x] Each its own hour: harbour, town, flak, railway (now broken cloud), bridge (early afternoon), airfield, radar; shadows over the whole map, cloud shade. The light they had is `softLight`, for the other weathers. The forest keeps its rain (calmer greens; far shadows when the sun breaks through).
- [x] Each region's natural colours: `src/world/looks.js` (ground, soil, grass, crowns, bushes).
- [x] Found on the way: ground photos striped on steep slopes (blurred there), cliffs now textured from the side, far patches of dry grass drawn as black blots by the AO (the vineyard's too).
- Checked: 85 tests, all nine missions in the smoke test on the build, pictures in clear weather for all, and rain, dusk, winter and sunbreak for some. Frame cost about 2 to 6 ms more. Not played by hand.

## 28 December 2026: the player's gaits from recordings of real people (live)

- [x] The same recordings as the model workshop's editor: CMU 02_01 (walk) and 09_01 (its run, 3.3 m/s on his legs: the jog), Quaternius' Sprint_Loop (steps shortened to 6.7 m/s). `tools/mocap-gaits.mjs` replaces make-gaits.mjs, whose strides were calculated.
- [ ] Not the crouch: the editor's is a 0.6 m/s sneak, he crouch-walks at 1.8 m/s; the old clip stays.
- Checked: tests, smoke on two missions, old and new filmed side by side, walk to sprint to stop on the stick. Not played by hand; guards keep their own gaits.

## 28 December 2026: his crouched walk from a recording (live)

- [x] The recorded walk (CMU 02_01) bent low: hips down, trunk forward, steps a quarter longer (`crouch` in tools/mocap-gaits.mjs → anim_player_crouch.glb). A recorded sneak is too slow for 1.8 m/s. A stride takes 0.85 s instead of 0.63; the weight-bearing foot slides a third as much; the head is as low as before.
- Checked: 85 tests, build, smoke on two missions, walk to crouch to kneel to aiming, a 35% slope up and down. Not played by hand; guards keep the old clip.

## 29 December 2026: the railway's plants grow for a reason (live)

- [x] `src/world/ecotope.js` works out sun, damp, wall feet and footsteps (guards' beats, trails, ways between doors) on a half-metre grid; grass, ferns, poppies, bare paths and moss on shaded walls follow from that. The station yard had nothing growing at all. `?noeco` shows it without.
- [x] Supplies and work benches lie on trodden ground, so none is lost in the grass. Winter keeps its snow: the rules are off.
- Cost: the plants up to about 1 ms a frame (the Mac was busy; the ground and moss shading not measured apart), about 0.3 s of loading. From the start hill hardly anything changes.
- Checked: 92 tests, build, smoke on railway and town, pictures in clear weather, rain, dusk, winter. Not played by hand; plants hide nobody from the guards.
- [ ] Seen, and there before this: at dusk grass glows orange in shadow. (The white edge on the hill: fixed, below.)

## 29 December 2026: the far country at dusk (live)

- [x] The white edge behind the railway: the far mountains are a picture rendered by day and kept that brightness at dusk, in every mission with one. `lightHorizon()` (world/horizon.js) dims, hazes and makes them solid, also when evening falls during a mission.
- [x] The dusk haze was brighter than the evening sky, so distant hills and sea stood out pale: darker now. The airfield's mist patches no longer glow at dusk.
- Checked: 92 tests, build, smoke on railway and airfield, pictures at dusk in eight missions, evening falling in three, winter dusk, daylight unchanged. Not played by hand: guards far off at dusk stand against a darker haze than before.

## 30 December 2026: grass glowing in the shade at dusk (live)
- [x] Cause: dry grass is lit by a fixed lean to the sun (vegetation.js dryTuft), whatever ground it stands on: 2-3 times the ground's light by day, 16 times with the sun at the horizon, on slopes turned from it too.
- [x] Fix: as the sun sinks past 80° a blade takes most of its light from the lie of its own ground (groundLit, tellGround, grassSun); nothing changes by day.
- [x] Checked in pictures: railway, vineyard, airfield, harbour, flak at dusk, evening falling on the railway, the vineyard by day (the same). Not played by hand.

## 31 December 2026: building edges that aren't ruled lines (on a branch, not merged)

- [x] Walls stay plain boxes to walk into, shoot at and hide behind, but aren't drawn: `src/world/wear.js` draws the same faces bent near their true outer edges. Rubble follows the stones of its own photo (`stone_h.png`, `tools/wall-relief.mjs`), plaster wavers and breaks off to the masonry, boards end unevenly, concrete is chipped. Seams between wall pieces stay flat. `?noedges` shows the old look.
- [x] Tried parallax (SPOM) against real geometry on a stone wall: parallax livened the face but left the nearest corner straight, at the same frame time. Geometry it is, with the relief also in the stone's normal map.
- [x] The landmarks' baked skins are laid over the bent walls; cornerstones are single stones; base courses and window stones waver; no more sky between a gable and its roof edge.
- Cost: frame time in town the same within the noise (about 8 ms either way, two views), 1.5–2.3 million more triangles, about 200 fewer draw calls; building the edges adds about 0.2 s (vineyard) to 1.1 s (harbour) of loading.
- Checked: 92 tests, build, all nine missions in the smoke test (a copy of it on the graphics chip), 6,000 rays in town landing where they did, pictures old and new close, mid and through the scope, dusk, winter, bullet holes. Pictures: `docs/edges-*.jpg`, `tools/edge-shots.mjs`. Not played by hand.
- [x] After a review, same day: the church's shaded wall had gone dark (half as bright by the corner, black under the eaves). Not shadows or sun: a landmark's skin has its directions averaged round the house's corners, and wearSkin gave it the wall's own. It keeps its own now, plus the lean of the bumps; church, town hall and villa measure as before.
- [x] The worn edges popped in at 28 m: now at 80 m, where it is about a pixel (town 8.8 ms against 8.5, within the noise). From beyond the switch a gate post's side had a hole beside its wall: closed. `docs/edges-walkup.jpg`.
- [x] The user said yes: merged to main and deployed (a4c7007, Netlify 6b36c43c). The live page, code and stone height maps match the build by hash; all nine missions ran clean on the live site.
- [ ] Not done: crates, sheds outside the houses, ruins' turned blocks and round towers keep their edges. The town hall's skin is a blurry picture; its edges are better, its walls aren't.

## 2 January 2027: grass you can read the wind in (live)

After a post on grass rendering the user sent (x.com/lichanglong6/status/2138965050505498746): theirs rolls, ours shook as one carpet.

- [x] `src/world/grass-life.js`: one piece of shader for all the grass (round you, far tufts, tall patches, a site's own).
- [x] Gusts about 20 m across roll downwind. The old one was a 250 m wave that always crossed the map the same way. Bullets' wind is untouched; the grass leans with its strength and direction.
- [x] Light: a gust shows the blades' pale side, tips glow against the sun; only the sun's own share, so none of it in shade (dusk pictures as before). Broad brightness change over time in the same view: 1.3 before, 6.1 now (of 255).
- [x] Tread: you and men within 24 m push the grass aside, it rises over some seconds. Only the look: hiding doesn't ask it.
- [x] Blades keep their length as they bend. Sliders in the developer panel (Grass).
- [x] Frame time in open grass 6.6-6.8 ms against 6.2, 6.4-6.7 against 6.0; 0.15 ms of script with grass pressed. 92 tests, build, all nine missions clean.
- [x] The user said yes: merged to main and deployed (bb23149, Netlify 6b38babd). The live page, code and styles match the build by hash; all nine missions ran clean on the live site. Not played by hand.
- [ ] Seen, not done: the trees' and ivy's gusts still cross the map in one fixed direction; vehicles and animals don't press the grass.

