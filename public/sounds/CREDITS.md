# Sound credits

Most sounds here were generated with ElevenLabs Sound Effects (via fal.ai) for this game; the guards' small talk (`chat_*.mp3`: voices George, Daniel and Bill) with ElevenLabs Multilingual v2 text-to-speech (German), and their shouts (`vo_*.mp3`, same voices) with ElevenLabs Eleven v3 text-to-speech, directed to shout. Kestrel's thoughts (`th_*.mp3`): ElevenLabs Eleven v3, voice Charlie (English), whispered.

The air war (`bombers_drone`, `flak_burst`, `plane_crash`, `radio_static`): ElevenLabs Sound Effects (`plane_crash` trimmed to 3.2 s, fading out from 1.8 s).

The storm's thunder and lightning are Slackwater's (the same author's other game, `coop-shooter/assets/sounds`): `thunder_far_1`–`3` synthesised there in SuperCollider (filtered noise, no samples), and `thunder_far_4` (a big rumble) and `lightning_strike_1`–`2` from recordings the user supplied (their source and licence were not recorded). `storm_bed` was synthesised for this game in SuperCollider (`tools/music/thunder.scd`, rendered by `tools/music/thunder.py`); the rendered audio is ours.

The shore (`sea_waves`, `sea_distant`, `gull_1`–`gull_3`): ElevenLabs Sound Effects.

The campaign's story (`story_<mission>_intro.mp3` / `_outro.mp3`: Major Ellis's orders and reports) was read with ElevenLabs Multilingual v2 text-to-speech, voice George (English).

From Pixabay (Pixabay Content License: free to use in a game, no attribution required; not to be
redistributed as standalone sound files):
- `plane_flyover.mp3`: "Airplane Flyover" by freesound_community, https://pixabay.com/sound-effects/city-airplane-flyover-61082/ (the bomber stream's pass; trimmed to 20 s, levelled)
- `plane_lowpass.mp3`: "Low Airplane Fly By" by freesound_community, https://pixabay.com/sound-effects/film-special-effects-low-airplane-fly-by-90354/ (the Thunderbolts' pass; levelled)
- `plane_prop.mp3`: "Small propeller airplane" by Ahmed_Abdulaal, https://pixabay.com/sound-effects/film-special-effects-small-propeller-airplane-337002/ (the plane crossing the valley; levelled)
- `bomb_fall.mp3`: "Falling Bomb" by freesound_community, https://pixabay.com/sound-effects/film-special-effects-falling-bomb-41038/ (a strike's bombs coming down; levelled)
- `plane_start.mp3`: "Airplane start propeller" by freesound_community, https://pixabay.com/sound-effects/city-airplane-start-propeller-94940/ (the airfield's engine run-up; levelled)

- `shot_trenchgun.mp3`: "Shotgun Firing (4)" by freesound_community, https://pixabay.com/sound-effects/film-special-effects-shotgun-firing-4-6746/ (trimmed, levelled)
- `pump.mp3`: the first full rack (back and forward) from "Pump Action Shotgun Cycle" by freesound_community, https://pixabay.com/sound-effects/film-special-effects-pump-action-shotgun-cycle-81021/ (cut, levelled)
- `tank_tracks.mp3`: "Tank Track Ratteling" by u_3rdmeaw7un, https://pixabay.com/sound-effects/film-special-effects-tank-track-ratteling-197409/ (cut into a seamless loop, levelled)
- `tank_turret.mp3`: "Tank Turret Rotate" by freesound_community, https://pixabay.com/sound-effects/film-special-effects-tank-turret-rotate-14879/ (cut into a seamless loop, levelled)
- `army_truck.mp3`: the steady middle of "A semi-truck drives by" by spinopel, https://pixabay.com/sound-effects/film-special-effects-a-semi-truck-drives-by-626428/ (cut into a seamless loop, levelled)
- `truck_start.mp3`: 3.5–12 s of "Truck start moving" by spinopel, https://pixabay.com/sound-effects/film-special-effects-truck-start-moving-290808/ (faded in and out, levelled)
- `siren.mp3`: "Air Raid Siren Sound Effect" by 11325622, https://pixabay.com/sound-effects/film-special-effects-air-raid-siren-sound-effect-241383/ (trimmed to one wind-up and wind-down, looped, levelled)
- `dog_bark_1.mp3`–`dog_bark_5.mp3`: five barks cut from "Dog Barking" by DRAGON-STUDIO, https://pixabay.com/sound-effects/nature-dog-barking-406629/ (cut at the silences, faded, levelled)
- `dog_bark_6.mp3`: "Free Dog Bark" by DRAGON-STUDIO, https://pixabay.com/sound-effects/nature-free-dog-bark-419014/ (trimmed, levelled)
- `dog_bark_7.mp3`–`dog_bark_11.mp3`: five barks cut from "German shepherd barking" by AudioPapkin, https://pixabay.com/sound-effects/nature-german-shepherd-barking-302356/ (cut at the silences, faded, levelled)
- `casing_1.mp3`–`casing_5.mp3`: five drops cut from ".30 Shell Bouncing" by freesound_community, https://pixabay.com/sound-effects/film-special-effects-30-shell-bouncing-87453/ (cut at the silences, faded, levelled)
- `casing_6.mp3`–`casing_11.mp3`: six drops cut from "Bouncing Shell Casings (Various Sizes)" by freesound_community, https://pixabay.com/sound-effects/film-special-effects-bouncing-shell-casings-various-sizes-32291/ (cut at the silences, faded, levelled)

## Heavy weapons (real recordings)

The heavy weapons were rebuilt on 4 Dec 2026 from real recordings, cut, slowed, filtered, layered and levelled by
`tools/sound/heavy_guns.py` (the recordings stay outside the repo; this game carries only the finished mixes):
- Western Front Sound Sampler v2.1 by Turkraft Games, https://turkraftgames.itch.io/western-front-sound-sampler (free; use and
  edit in games, ship inside the game, no re-uploading the files, no ML training): the field gun, howitzer, trench
  mortar, anti-tank rifle, flamethrower and flare launch.
- Modern Military Weapons Sound Pack v0.2 by hamsunqiu, https://hamsunqiu.itch.io/modern-military-weapons-sound-pack-38-wav-cc0, CC0:
  "Air Defense Artillery Avenger Training 5" by qubodup (freesound.org/s/160355, a .50 cal M3P firing) and "Heavy Machine Gun"
  by ShawnyBoy (freesound.org/s/165394).
- RetroFleshed Arsenal 128 v2 Real Audio, https://retrofleshed.itch.io/arsenal-128-free-3d-guns, CC0 (buddingmonkey/FreeFirearmsSFXLibrary):
  `foley_bolt_push_forward` (the PIAT's spring).

- `shot_mg42.mp3` and `mg42_tail.mp3` (the MG42 you carry and the nests' guns): one round of the .50 cal, a touch faster, with weight
  under it, played at the gun's rate; the echo is that recording's own tail after its last round.
- `strafe_50cal.mp3` (the Thunderbolts): the whole .50 cal burst and its echo.
- `flak20_fire.mp3` (the 2 cm flak): the heavy machine gun slowed to 270 rounds a minute, the anti-tank rifle's report under each round.
- `flak88_fire.mp3`: the field gun. `tank_gun.mp3` (a tank's main gun): the field gun slowed, the howitzer under it.
- `shot_panzerschreck.mp3`: the anti-tank rifle's crack, the flamethrower's roar closing down as the rocket flies off, the flare launch slowed.
- `shot_panzerfaust.mp3`: the field gun's report (sharp), the anti-tank rifle, the flamethrower's rush as back-blast, a flare's short flight.
- `shot_piat.mp3`: the bolt's clack slowed (the spring) and the trench mortar slowed (the bomb leaving the tube).

## Music

`music_<mission>.mp3` (one per mission: vineyard, town, harbour, forest, flak, railway, bridge,
airfield, radar), `music_alarm_<mission>.mp3` (each mission's alarm layer, same key, tempo and
length) and `music_alarm.mp3` (a fallback copy of the vineyard alarm) were written for this game
in code: `tools/music/compose.py` writes the notes, `tools/music/render.scd` plays them in
SuperCollider (https://supercollider.github.io, GPL; the rendered audio is ours), and
`tools/music/build.py` folds each loop's tail onto its start, EQs it (rumble and the 2–4 kHz voice
range pulled back) and levels it. 64 bpm, 16 bars, 60 s loops.

Instrument samples: VS Chamber Orchestra Community Edition and the Versilian Community Sample
Library by Versilian Studios / Sam Gossner (https://github.com/sgossner/VSCO-2-CE,
https://github.com/sgossner/VCSL), both **CC0 1.0**: no attribution required, credited with thanks.
Piano: "Salamander Grand Piano V3" by Alexander Holm, licensed under CC BY 3.0
(https://creativecommons.org/licenses/by/3.0/). It plays every melody and the alarms' repeated
chords. Pads, air and hum are synthesised in SuperCollider. Nothing here limits commercial use;
the piano needs this credit line wherever the game's credits are shown.
