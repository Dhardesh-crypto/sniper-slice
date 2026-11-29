# Sound credits

Most sounds here were generated with ElevenLabs Sound Effects (via fal.ai) for this game; the guards' small talk (`chat_*.mp3`: voices George, Daniel and Bill) with ElevenLabs Multilingual v2 text-to-speech (German), and their shouts (`vo_*.mp3`, same voices) with ElevenLabs Eleven v3 text-to-speech, directed to shout. Kestrel's thoughts (`th_*.mp3`): ElevenLabs Eleven v3, voice Charlie (English), whispered.

The air war (`bombers_drone`, `strafe_50cal`, `flak_burst`, `flak88_fire`, `plane_crash`, `radio_static`): ElevenLabs Sound Effects (`plane_crash` trimmed to 3.2 s, fading out from 1.8 s).

The storm's thunder and lightning are Slackwater's (the same author's other game, `coop-shooter/assets/sounds`): `thunder_far_1`–`3` synthesised there in SuperCollider (filtered noise, no samples), and `thunder_far_4` (a big rumble) and `lightning_strike_1`–`2` from recordings the user supplied (their source and licence were not recorded). `storm_bed` was synthesised for this game in SuperCollider (`tools/music/thunder.scd`, rendered by `tools/music/thunder.py`); the rendered audio is ours.

The shore (`sea_waves`, `sea_distant`, `gull_1`–`gull_3`): ElevenLabs Sound Effects.

The campaign's story (`story_<mission>_intro.mp3` / `_outro.mp3`: Major Ellis's orders and reports) was read with ElevenLabs Multilingual v2 text-to-speech, voice George (English).

From Pixabay (Pixabay Content License: free to use in a game, no attribution required; not to be
redistributed as standalone sound files):
- `plane_flyover.mp3`: "Airplane Flyover" by freesound_community, https://pixabay.com/sound-effects/city-airplane-flyover-61082/ (the bomber stream's pass; trimmed to 20 s, levelled)
- `plane_lowpass.mp3`: "Low Airplane Fly By" by freesound_community, https://pixabay.com/sound-effects/film-special-effects-low-airplane-fly-by-90354/ (the Thunderbolts' pass; levelled)
- `plane_prop.mp3`: "Small propeller airplane" by Ahmed_Abdulaal, https://pixabay.com/sound-effects/film-special-effects-small-propeller-airplane-337002/ (the plane crossing the valley; levelled)
- `flak20_fire.mp3`: "antiair" by freesound_community, https://pixabay.com/sound-effects/film-special-effects-antiair-85147/ (the 2 cm flak guns firing; levelled)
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
- `shot_mg42.mp3` and `mg42_tail.mp3`: the last round of the burst, and the echo after it, from "Machine Gun" by DennisH18, https://pixabay.com/sound-effects/film-special-effects-machine-gun-129929/ (cut, levelled to the clips they replace; the round plays once per shot at the gun's rate, the echo when the trigger's let go). Used for the MG42 you carry, the nests' guns (yours and the guards')
- `casing_1.mp3`–`casing_5.mp3`: five drops cut from ".30 Shell Bouncing" by freesound_community, https://pixabay.com/sound-effects/film-special-effects-30-shell-bouncing-87453/ (cut at the silences, faded, levelled)
- `casing_6.mp3`–`casing_11.mp3`: six drops cut from "Bouncing Shell Casings (Various Sizes)" by freesound_community, https://pixabay.com/sound-effects/film-special-effects-bouncing-shell-casings-various-sizes-32291/ (cut at the silences, faded, levelled)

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
