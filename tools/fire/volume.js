// The volumes behind make.mjs: what each film is (SPEC) and the page that marches through it.
// `time` and `view` here must match how src/fx/flipbook.js plays the sheet (SHEETS there).
export const SPEC = {
  // frame f of 63 is second 12·(f/63)^2.2: most frames in the first second; the card grows as the cloud does.
  fuel: { cell: 512, cols: 8, frames: 64, aspect: 1, mode: 0, lobes: 20, seed: 5 },
  // a loop: every billow is born at the foot, climbs and thins out at the top.
  plume: { cell: 512, cols: 8, frames: 64, aspect: 0.5, mode: 1, lobes: 30, seed: 11 },
  dust: { cell: 256, cols: 8, frames: 32, aspect: 1.5, mode: 2, lobes: 14, seed: 8 },
};

export function page({ kind, cell, cols, frames, preview, spec }) {
  const H = cell, W = Math.round(cell * spec.aspect);
  const gl = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  const sheet = Object.assign(document.createElement('canvas'), { width: W * cols, height: H * Math.ceil(frames.length / cols) }), ctx = sheet.getContext('2d');
  const vs = '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}';
  const program = (fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); return p; };

  // Cellular noise that tiles: round bumps with sharp creases between them, four sizes in RGBA.
  const N = 128, noise = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, noise); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, N, N, N);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
  const pn = program(`#version 300 es
    precision highp float; out vec4 o; uniform float z;
    vec3 h(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
    float w(vec3 p,float n){p*=n;vec3 i=floor(p),f=p-i;float m=1.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int k=-1;k<=1;k++){vec3 g=vec3(x,y,k),d=g+h(mod(i+g,n)+n*7.)-f;m=min(m,dot(d,d));}return 1.-m;}
    void main(){vec3 p=vec3(gl_FragCoord.xy,z)/${N}.;o=vec4(w(p,4.),w(p,8.),w(p,16.),w(p,32.));}`);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, N, N); gl.useProgram(pn);
  for (let z = 0; z < N; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, noise, 0, z); gl.uniform1f(gl.getUniformLocation(pn, 'z'), z + 0.5); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const L = spec.lobes;
  const pv = program(`#version 300 es
    precision highp float; precision highp sampler3D; out vec4 o;
    uniform sampler3D N; uniform vec4 lobe[${L}]; uniform vec4 skin[${L}]; uniform vec2 px; uniform float H, thick, edge, wisp, rough; uniform int mode;
    // lobe: centre, radius. skin: how hot, how solid, roll, seed.
    float crease;
    float field(vec3 p, out float heat, out float solid){
      float d=1e3; heat=0.; solid=0.; float ws=0., cr=0.;
      for(int i=0;i<${L};i++){
        vec3 v=p-lobe[i].xyz; float R=lobe[i].w, d0=length(v)-R;
        if(skin[i].y<=0.||d0>R*.75+.3) { d=min(d,max(d0-R*.45,R*.2+.1)); continue; }
        vec3 q=v/R; float a=skin[i].z, c=cos(a), s=sin(a); q.xy=mat2(c,-s,s,c)*q.xy; q.yz=mat2(c,s,-s,c)*q.yz;
        vec3 u=q*.17+vec3(.37,.71,.13)*skin[i].w;
        vec4 n=texture(N,u); vec4 m=texture(N,u*2.7+.31);
        float b=n.x*.42+n.y*.30+n.z*.16+m.z*.08+m.w*.04;
        float e=d0-R*rough*(b-.42);
        float w=exp(-max(e,0.)*3./R)*step(e,R*.4)+1e-4;
        float dep=clamp(-e/R,0.,1.);
        heat+=w*(skin[i].x+dep*.9+(texture(N,u*vec3(1.5,1.1,1.5)+(n.yzx-.5)*.16).x*.5+texture(N,u*3.4+(m.yzx-.5)*.2).y*.5-.6)*2.1); solid+=w*skin[i].y; cr+=w*smoothstep(.30,.66,b); ws+=w;
        float k=.12*R, hh=max(k-abs(d-e),0.)/k; d=min(d,e)-hh*hh*k*.25;
      }
      if(ws>0.){heat/=ws; solid/=ws; crease=cr/ws;}
      if(wisp>0.){ vec4 g=texture(N,p*.045+.2); d+=wisp*(1.-(g.x*.5+g.y*.3+g.z*.2))*2.4; }
      return d;
    }
    void main(){
      vec2 uv=gl_FragCoord.xy/px; vec3 p=vec3((uv.x-.5)*H*px.x/px.y,uv.y*H,${'H'}*.62), dir=vec3(0,0,-1);
      vec3 key=normalize(vec3(-.55,.72,.42));
      float T=1.,fire=0.,lit=0.,far=-H*.62, h,s;
      float jit=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5);
      p.z-=jit*H*.004;
      for(int i=0;i<220&&p.z>far&&T>.012;i++){
        float d=field(p,h,s);
        if(d<edge){
          float st=H*.0042, dens=smoothstep(edge,-edge,d)*thick*s*smoothstep(0.,H*.012,p.y);
          float a=1.-exp(-dens*st), cr=crease;
          if(a>.0005){
            float sh=0.,h2,s2; vec3 r=p; float l=H*.012;
            for(int k=0;k<7;k++){ r+=key*l; float dd=field(r,h2,s2); sh+=smoothstep(edge,-edge,dd)*thick*s2*l; l*=1.6; }
            float light=.62*exp(-sh*.55)+.38*exp(-sh*.09);                       // (light seeps a little way in)
            light*=mix(.28,1.,cr)*(.55+.45*clamp(p.y/H*1.8,0.,1.));
            fire+=T*a*clamp(h,0.,1.); lit+=T*a*light; T*=1.-a;
          }
          p.z-=st;
        } else p.z-=max(d*.55,H*.0042);
      }
      float al=1.-T; vec2 e=min(uv,1.-uv); float cut=smoothstep(0.,.05,e.x)*smoothstep(0.,.07,1.-uv.y);
      o=vec4(vec3(fire,lit,al)*cut,1.);
    }`);
  const U = (n) => gl.getUniformLocation(pv, n);
  let sd = spec.seed * 1000; const rnd = (a = 0, b = 1) => { sd = (sd * 16807 + 11) % 2147483647; return a + (b - a) * (sd / 2147483647); };
  for (let i = 0; i < 9; i++) rnd();
  const S = Array.from({ length: L }, (_, i) => ({ a: i * 2.4 + rnd(-.4, .4), r: rnd(), u: rnd(), v: rnd(), w: rnd(), seed: rnd(1, 40), spin: rnd(-1, 1) }));
  const ex = (k, t) => 1 - Math.exp(-k * t);

  // Every billow at frame f: [x, y, z, radius, heat, solid, roll, seed].
  function scene(f) {
    if (spec.mode === 0) {
      const t = 12 * (f / (spec.frames - 1)) ** 2.2, h = 17 + 11 * ex(0.8, t);
      const cool = 0.76 - 0.70 * t ** 0.8;
      const lobes = S.map((s, i) => {
        const core = i < 4, skirt = i > 15, go = ex(4.2, t), side = i % 2 ? 1 : -1;
        const x = core ? [-1.4, 2.4, -3.9, 5.2][i] : side * (2 + 5.3 * s.r), up = core ? [5.2, 3, 3.4, 3.6][i] : skirt ? 0.5 : 0.8 + 4 * s.u * (1.3 - Math.abs(x) / 9);
        const rise = core ? [9, 7, 8, 6][i] : skirt ? 1.5 : 3 + 6 * s.v;
        const R = (core ? [2.7, 2.4, 2.1, 1.9][i] : skirt ? 1.2 : 1.2 + 0.9 * s.w) * (0.2 + 0.8 * ex(7, t)) + (skirt ? 0.8 : 1.7) * ex(0.6, t);
        return [x * go * (1 + 0.12 * ex(0.4, t)), 0.8 + up * go + rise * ex(0.42, t), (s.u - 0.5) * 7 * go, R,
          cool + (skirt ? 0.12 : 0) + (s.v - 0.5) * 0.35, skirt ? Math.max(0, 1 - t / 5) : 1, s.spin * 0.4 * Math.log(1 + 3 * t), s.seed];
      });
      return { H: h, lobes, thick: 8 * Math.exp(-t * 0.4) + 0.25, edge: 0.07 + 0.11 * t, wisp: Math.max(0, t - 2.5) * 0.17, rough: 1.5 };
    }
    if (spec.mode === 1) {
      const lobes = S.map((s, i) => {
        const a = (i / L + f / spec.frames) % 1, y = 0.3 + 18.5 * a ** 0.92;
        return [(s.r - 0.5) * (1.1 + 2.6 * a), y, (s.u - 0.5) * (1 + 3 * a), 0.65 + 0.25 * s.w + 1.75 * a ** 0.8, 0.42 - a * 6.5, Math.min(1, a * 25) * Math.max(0, 1 - Math.max(0, a - 0.3) / 0.68) ** 2.6, s.spin * 2.2 * a, s.seed];
      });
      return { H: 20, lobes, thick: 3.2, edge: 0.3, wisp: 0, rough: 1.3 };
    }
    const t = 2.6 * (f / (spec.frames - 1)) ** 1.4, k = t / 2.6;
    const lobes = S.map((s, i) => [((i + 0.5) / L * 2 - 1) * 2.1 * ex(3, t) + (s.v - 0.5) * 0.4, 0.2 + (0.2 + 1.7 * s.u) * (1 - Math.abs((i + 0.5) / L * 2 - 1) * 0.7) * ex(2.2, t), Math.sin(s.a) * 1.3 * s.r, (0.45 + 0.35 * s.w) * (0.3 + 0.7 * ex(7, t)) + 0.65 * k, -9, 1, s.spin * k, s.seed]);
    return { H: 4.8, lobes, thick: 4.2 * (1 - k) ** 1.7 , edge: 0.12 + 0.45 * k, wisp: 0.15 + 0.6 * k, rough: 1.4 };
  }

  gl.useProgram(pv); gl.viewport(0, 0, W, H);
  gl.uniform2f(U('px'), W, H); gl.uniform1i(U('mode'), spec.mode);
  const ramp = (c) => { const s = (v, a, b) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); }; return [0, 1, 2].map(i => [1, .1, .012][i] * s(c, 0, .45) * .9 + [1.2, .55, .08][i] * s(c, .3, .8) * 1.2 + [1, .9, .55][i] * s(c, .7, 1) * 1.6); };
  window.draw = (i) => {
    const s = scene(frames[i]), a = [], b = [];
    for (const l of s.lobes) { a.push(l[0], l[1], l[2], l[3]); b.push(l[4], l[5], l[6], l[7]); }
    gl.uniform4fv(U('lobe'), a); gl.uniform4fv(U('skin'), b);
    for (const k of ['H', 'thick', 'edge', 'wisp', 'rough']) gl.uniform1f(U(k), s[k]);
    gl.enable(gl.SCISSOR_TEST);                              // (in strips: one long draw would trip the driver's watchdog)
    for (let y = 0; y < H; y += 64) { gl.scissor(0, y, W, 64); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); }
    gl.disable(gl.SCISSOR_TEST);
    const x = (i % cols) * W, y = Math.floor(i / cols) * H; ctx.drawImage(gl.canvas, x, y);
    if (!preview) return true;                               // the preview: the game's colours on sand
    const im = ctx.getImageData(x, y, W, H), d = im.data, bg = [.52, .42, .29], sm = spec.mode === 2 ? [.62, .5, .35] : [.075, .072, .072];
    for (let j = 0; j < d.length; j += 4) {
      const r = ramp(d[j] / 255), g = d[j + 1] / 255, al = d[j + 2] / 255;
      for (let c = 0; c < 3; c++) { let v = bg[c] * (1 - al) + sm[c] * (.35 * al + 1.8 * g) + r[c] * 1.25; v = v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14); d[j + c] = 255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2); }
    }
    ctx.putImageData(im, x, y); return true;
  };
  window.finish = async () => { const b = await new Promise(r => sheet.toBlob(r, 'image/png')); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  return true;
}
