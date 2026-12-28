// Shadows beyond the sun's own shadow map (180 m round what you look at): one picture of the whole
// valley from the sun, taken when the map is built and again when evening falls. Hills, woods, walls
// and houses then throw their shadows however far off you see them, through a scope too. Nothing that
// moves is in it (that has the near map). And the shadows of the clouds, drifting over the land.
// For maps whose light asks for it (light.far, light.cloudShade); every other map: as it was.
// Patched into three's own shadow line, like the haze (atmosphere.js), whose world position it reads.
import * as THREE from 'three';
import { MAP_HALF_X, MAP_HALF_Z } from './terrain.js';

// Where there is no picture: a blank one, fully lit. (Never an empty slot: a shadow sampler with nothing
// bound makes the graphics chip skip the whole draw, with no error in the console: a white map.)
const BLANK = new THREE.DepthTexture(1, 1);
BLANK.compareFunction = THREE.LessEqualCompare; BLANK.needsUpdate = true;
const MAP = { length: 1, 0: BLANK };               // (array-like, not an array: three copies arrays per material, and this one changes)
const MATRIX = new Float32Array(16), PARAMS = new Float32Array(4);   // on (1) / off, cloud shade 0…1, the clouds' drift (x, z)

const PARS = /* glsl */ `
#if defined( USE_SHADOWMAP ) && defined( USE_FOG ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform sampler2DShadow farShadowMap[ 1 ];
  uniform mat4 farShadowMatrix;
  uniform vec4 farShadow;
  float cloudHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float cloudNoise( vec2 p ) {
    vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( cloudHash( i ), cloudHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( cloudHash( i + vec2( 0.0, 1.0 ) ), cloudHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
  }
  // near: what the sun's own map says; c: this spot in it. Toward its edge the valley's picture takes over.
  float sunReach( float near, vec4 c, vec3 w ) {
    if ( farShadow.x < 0.5 ) return near;
    vec2 e = abs( c.xy / c.w - 0.5 ) * 2.0;
    float out1 = smoothstep( 0.86, 0.98, max( e.x, e.y ) );
    if ( out1 > 0.0 ) {
      vec3 s = ( farShadowMatrix * vec4( w, 1.0 ) ).xyz;
      float f = 1.0;
      if ( s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z < 1.0 ) {
        s.z -= 0.0011;
        vec2 t = 0.8 / vec2( textureSize( farShadowMap[ 0 ], 0 ) );
        f = 0.25 * ( texture( farShadowMap[ 0 ], s + vec3( t.x, t.y, 0.0 ) ) + texture( farShadowMap[ 0 ], s + vec3( - t.x, t.y, 0.0 ) )
          + texture( farShadowMap[ 0 ], s + vec3( t.x, - t.y, 0.0 ) ) + texture( farShadowMap[ 0 ], s - vec3( t.x, t.y, 0.0 ) ) );
      }
      near = mix( near, f, out1 );
    }
    if ( farShadow.y > 0.0 ) {
      vec2 p = w.xz / 210.0 + farShadow.zw;
      float n = cloudNoise( p ) * 0.62 + cloudNoise( p * 2.3 + 7.1 ) * 0.26 + cloudNoise( p * 5.1 ) * 0.12;
      near *= 1.0 - farShadow.y * smoothstep( 0.52, 0.66, n );
    }
    return near;
  }
#endif
`;

// Call once, before anything is drawn (after installAtmosphere).
export function installFarShadows() {
  const chunk = THREE.ShaderChunk, was = /getShadow\( directionalShadowMap\[ i \],[^;]*?vDirectionalShadowCoord\[ i \] \)/;
  if (!was.test(chunk.lights_fragment_begin)) { console.warn('farshadow: three changed its shadow line; far shadows are off'); return; }
  chunk.lights_fragment_begin = chunk.lights_fragment_begin.replace(was, (s) => `sunFar( ${s}, UNROLLED_LOOP_INDEX )`);
  // (a macro, so a material without haze or shadows keeps three's own line)
  chunk.shadowmap_pars_fragment += PARS + `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  #if defined( USE_FOG ) && defined( SHADOWMAP_TYPE_PCF )
    #define sunFar( s, n ) ( n == 0 ? sunReach( s, vDirectionalShadowCoord[ 0 ], vFogWorld ) : s )
  #else
    #define sunFar( s, n ) s
  #endif
#endif
`;
  for (const lib of Object.values(THREE.ShaderLib)) {
    if (!lib.uniforms?.fogColor) continue;
    lib.uniforms.farShadowMap = { value: MAP };
    lib.uniforms.farShadowMatrix = { value: MATRIX };
    lib.uniforms.farShadow = { value: PARAMS };
  }
}

// Take the valley's picture. The sun's own shadow camera is widened to the whole map for one pass, by
// three's own shadow code (so instanced trees and their own depth shaders are in it), and the map it
// drew is kept; the sun gets its own back.
export function bakeFarShadows(renderer, scene, sun, sunDir, { far = false, cloudShade = 0 } = {}) {
  PARAMS[0] = far ? 1 : 0; PARAMS[1] = far ? cloudShade : 0;
  if (!far) { MAP[0] = BLANK; return; }
  const sh = sun.shadow, cam = sh.camera, keep = { l: cam.left, r: cam.right, t: cam.top, b: cam.bottom, n: cam.near, f: cam.far, map: sh.map, x: sh.mapSize.x, y: sh.mapSize.y, pos: sun.position.clone(), to: sun.target.position.clone() };
  const R = Math.hypot(MAP_HALF_X, MAP_HALF_Z), tall = 90;
  cam.left = -R; cam.right = R; cam.top = R * sunDir.y + tall; cam.bottom = -cam.top; cam.near = 1; cam.far = 2 * R + 700;
  cam.updateProjectionMatrix();
  sun.target.position.set(0, 0, 0); sun.position.copy(sunDir).multiplyScalar(R + 350);
  sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  sh.map = sh._farMap ?? null; sh.mapSize.set(4096, 2048);
  const eye = new THREE.PerspectiveCamera(1, 1, 0.1, 0.2), rt = new THREE.WebGLRenderTarget(1, 1), target = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
  eye.position.y = 3000; eye.rotation.x = Math.PI / 2; eye.updateMatrixWorld(); // (looking at nothing: only the shadow pass matters)
  MAP[0] = BLANK;                                  // (never read while it is drawn)
  renderer.shadowMap.needsUpdate = true;
  renderer.setRenderTarget(rt); renderer.render(scene, eye); renderer.setRenderTarget(target);
  renderer.shadowMap.autoUpdate = auto;
  sh._farMap = sh.map; MAP[0] = sh.map.depthTexture; MATRIX.set(sh.matrix.elements);
  sh.map = keep.map; sh.mapSize.set(keep.x, keep.y);
  Object.assign(cam, { left: keep.l, right: keep.r, top: keep.t, bottom: keep.b, near: keep.n, far: keep.f }); cam.updateProjectionMatrix();
  sun.position.copy(keep.pos); sun.target.position.copy(keep.to); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  rt.dispose(); renderer.shadowMap.needsUpdate = true;
}

export function driftClouds(time, wind) { PARAMS[2] = -wind.x * time * 0.004; PARAMS[3] = -wind.z * time * 0.004; }
