/* ============================================================
   SHILE IS BACK : THE BATTLE
   A medieval sword-fighting game. The Shilangers are the village NPCs.
   ============================================================ */
const $ = id => document.getElementById(id);
const PEOPLE = [...document.querySelectorAll('#shilangers .card img')].map(i => ({ src: i.src, name: i.alt }));
const LINES = [
  'The Shadow Legion is coming through the gate. Hold the line, and Shile holds with you.',
  'I sharpened your blade myself. Try not to drop it this time.',
  'When the horn sounds, we all stand together. That is the Shilanger way.',
  'When their blades glow red, raise your shield. When they stumble, strike.',
  'My crown may be laurel, but my courage is iron.',
  'They burned the old banners. Today we raise new ones.',
  'Roll away from the big ones. Nobody wins by being flattened.',
  'They say the Hollow King hides behind his army. Make him come out.',
  'Seventeen of us, one phoenix. The odds are on our side.',
  'Fight well, knight. I will be cheering the loudest.',
  'Every scar is a story. Go and collect a few.',
  'The phoenix always rises. So will you.',
  'Breathe between swings. Your stamina is not endless.',
  'If you fall, we will carry you home. But please do not fall.',
  'I saw the raiders on the hills. Dark armor, red eyes, bad manners.',
  'Shile was never gone. It was only waiting for you.',
  'Win this and the feast is on me. Bread for everyone.'
];
const STORY = [
  ['PROLOGUE', 'The Golden Village', 'Behind the old stone walls lies Shile, home of the seventeen Shilangers. For years the banners flew high and the laurel crowns shone.'],
  ['PROLOGUE', 'The Shadow Legion', 'Now Malakar, the Hollow King, marches from the hills with his Shadow Legion: raiders, swift runners, archers and giant brutes. Six waves will come.'],
  ['PROLOGUE', 'The Shilangers', 'The Shilangers are the villagers of Shile: woodcutters, stonemasons and builders. They cannot hold a blade against the Legion, but together you can build a castle.', true],
  ['PROLOGUE', 'Rise, Phoenix Knight', 'Take your pickaxe. Chop trees for wood and break rocks for stone, and the Shilangers will work beside you as villagers. Raise a castle from a timber camp to a golden citadel, then sound the horn and defeat the Hollow King.']
];

let booted = false, api = null;
window.startGame = () => {
  if (api) { api.resume(); return; }
  if (booted) return;
  booted = true;
  boot().catch(e => { console.error(e); $('gloadT').textContent = 'THE REALM FAILED TO LOAD. CHECK YOUR CONNECTION.'; });
};
window.stopGame = () => api && api.pause();

const prog = (f, t) => { $('gloadF').style.transform = `scaleX(${f})`; if (t) $('gloadT').textContent = t; };
const yieldFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

async function boot() {
  prog(.1, 'SUMMONING THE ENGINE');
  const THREE = await import('three');
  const mods = await Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'),
    import('three/addons/postprocessing/ShaderPass.js'),
    import('three/addons/postprocessing/OutputPass.js'),
    import('three/addons/utils/BufferGeometryUtils.js')
  ]);
  const { EffectComposer } = mods[0], { RenderPass } = mods[1], { UnrealBloomPass } = mods[2],
    { ShaderPass } = mods[3], { OutputPass } = mods[4], { mergeGeometries, mergeVertices } = mods[5];
  // open-source engines compiled to WebAssembly: Jolt Physics, Recast Navigation, meshoptimizer
  const CDN = 'https://cdn.jsdelivr.net/npm/';
  const libP = Promise.all([
    import(CDN + 'jolt-physics@1.1.2/dist/jolt-physics.wasm.js').then(m => m.default()).catch(e => (console.warn('Jolt', e), null)),
    Promise.all([import(CDN + '@recast-navigation/core@0.44.0/+esm'), import(CDN + '@recast-navigation/generators@0.44.0/+esm'), import(CDN + '@recast-navigation/wasm@0.44.0/dist/recast-navigation.wasm-compat.js')]).then(async ([R_, G_, W_]) => { await R_.init(W_.default); return { R: R_, G: G_ }; }).catch(e => (console.warn('Recast', e), null)),
    import(CDN + 'meshoptimizer@1.3.0/meshopt_simplifier.js').then(async m => { await m.MeshoptSimplifier.ready; return m.MeshoptSimplifier; }).catch(e => (console.warn('meshoptimizer', e), null))
  ]);
  const V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2;
  const L = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => t * t * (3 - 2 * t);
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const angLerp = (a, b, t) => { const d = ((b - a + PI) % TAU + TAU) % TAU - PI; return a + d * t; };
  const touch = matchMedia('(pointer:coarse)').matches;
  if (touch) $('game').classList.add('touch');
  const LOW = touch;

  /* ---------- height fog: fog thickens near the ground and thins with altitude ---------- */
  const SC = THREE.ShaderChunk;
  SC.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth;\nvarying vec3 vFogW;\n#endif';
  SC.fog_vertex = '#ifdef USE_FOG\nvFogDepth = -mvPosition.z;\nvFogW = (inverse(viewMatrix) * mvPosition).xyz;\n#endif';
  SC.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor;\nvarying float vFogDepth;\nvarying vec3 vFogW;\n#ifdef FOG_EXP2\nuniform float fogDensity;\n#else\nuniform float fogNear;\nuniform float fogFar;\n#endif\n#endif';
  SC.fog_fragment = '#ifdef USE_FOG\n#ifdef FOG_EXP2\nfloat dF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);\n#else\nfloat dF = smoothstep(fogNear, fogFar, vFogDepth);\n#endif\nfloat hF = exp(-max(vFogW.y, 0.0) * 0.075);\nfloat fogFactor = clamp(dF * (0.3 + 0.9 * hF) + hF * 0.14 * smoothstep(10.0, 90.0, vFogDepth), 0.0, 1.0);\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);\n#endif';

  /* ---------- renderer ---------- */
  const canvas = $('gl');
  const R = new THREE.WebGLRenderer({ canvas, antialias: !LOW, powerPreference: 'high-performance' });
  R.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1.25 : 1.75));
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
  R.outputColorSpace = THREE.SRGBColorSpace;
  const S = new THREE.Scene();
  const FOGC = new THREE.Color(0xd9a47a);
  S.fog = new THREE.FogExp2(FOGC, .0068);
  const cam = new THREE.PerspectiveCamera(55, 1, .1, 900);

  /* ============================================================
     PROCEDURAL MATERIAL MAPS: albedo, normal, roughness, ambient occlusion, metalness
     ============================================================ */
  prog(.3, 'FORGING MATERIALS'); await yieldFrame();
  const hash = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  function vnoise(x, y, px, py, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const mx = a => ((a % px) + px) % px, my = a => ((a % py) + py) % py;
    const a = hash(mx(xi), my(yi), s), b = hash(mx(xi + 1), my(yi), s), c = hash(mx(xi), my(yi + 1), s), d = hash(mx(xi + 1), my(yi + 1), s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, px, py, s, oct = 5) { let f = 0, a = .5, q = 1; for (let i = 0; i < oct; i++) { f += a * vnoise(x * q, y * q, px * q, py * q, s + i * 13); a *= .5; q *= 2; } return f; }
  const noise2 = (x, z, s = 0) => fbm(x, z, 1e5, 1e5, s, 4);
  function voro(u, v, n, s) {
    const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y); let f1 = 9, f2 = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j, mx = ((cx % n) + n) % n, my = ((cy % n) + n) % n;
      const px = cx + .15 + .7 * hash(mx, my, s), py = cy + .15 + .7 * hash(my, mx, s + 3), d = Math.hypot(px - x, py - y);
      if (d < f1) { f2 = f1; f1 = d; id = hash(mx, my, s + 9); } else if (d < f2) f2 = d;
    }
    return { f1, f2, id };
  }
  const TN = LOW ? 128 : 256;
  function texSet(fn, rep, nStr = 2, N = TN) {
    const H = new Float32Array(N * N), C = new Uint8Array(N * N * 4), O = new Uint8Array(N * N * 4), Nm = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, o = fn(x / N, y / N); H[i] = o.h;
      C[i * 4] = clamp(o.c[0], 0, 1) * 255; C[i * 4 + 1] = clamp(o.c[1], 0, 1) * 255; C[i * 4 + 2] = clamp(o.c[2], 0, 1) * 255; C[i * 4 + 3] = 255;
      O[i * 4 + 1] = clamp(o.r, 0, 1) * 255; O[i * 4 + 2] = (o.m || 0) * 255; O[i * 4 + 3] = 255;
    }
    const at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)];
    const k = nStr * N / 64;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, dx = (at(x + 1, y) - at(x - 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1);
      Nm[i * 4] = (-dx / l * .5 + .5) * 255; Nm[i * 4 + 1] = (-dy / l * .5 + .5) * 255; Nm[i * 4 + 2] = (1 / l * .5 + .5) * 255; Nm[i * 4 + 3] = 255;
      let s = 0; for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, -2], [2, -2], [-2, 2]]) s += at(x + a, y + b);
      O[i * 4] = clamp(1 - (s / 8 - H[i]) * 3.5, .25, 1) * 255;
    }
    const mk = (d, srgb) => { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    const orm = mk(O);
    return { map: mk(C, true), normalMap: mk(Nm), aoMap: orm, roughnessMap: orm, metalnessMap: orm };
  }
  const TEX = {
    cobble: texSet((u, v) => { const r = voro(u, v, 9, 1), e = clamp((r.f2 - r.f1) * 6, 0, 1), n = fbm(u * 16, v * 16, 16, 16, 2, 4); const g = .34 + r.id * .18 + n * .12; return { h: Math.sqrt(e) * .8 + n * .2, c: e < .12 ? [.11, .09, .07] : [g * 1.04, g * .95, g * .8], r: e < .12 ? 1 : .62 + n * .3 }; }, 5, 2.5),
    grass: texSet((u, v) => { const n = fbm(u * 8, v * 8, 8, 8, 5), d = fbm(u * 32, v * 32, 32, 32, 6, 3); const t = clamp((n - .45) * 4, 0, 1); return { h: n * .4 + d * .6, c: [.16 + .14 * t + d * .06, .24 + .03 * t + d * .1, .08 + .03 * t], r: .94 }; }, 60, 1.5),
    wall: texSet((u, v) => { const rows = 8, y = v * rows, row = Math.floor(y), x = u * 4 + (row % 2) * .5, col = Math.floor(x), fx = x - col, fy = y - row; const e = clamp(Math.min(Math.min(fx, 1 - fx) / 4, Math.min(fy, 1 - fy) / 8) * 60, 0, 1); const n = fbm(u * 16, v * 16, 16, 16, 7), id = hash(((col % 4) + 4) % 4, row, 4); const g = (.78 + id * .3) * (.8 + n * .35); return { h: e < .2 ? e : .6 + n * .4, c: e < .2 ? [.2, .18, .15] : [.5 * g, .44 * g, .36 * g], r: e < .2 ? 1 : .78 + n * .2 }; }, 1, 2.5),
    wood: texSet((u, v) => { const pl = Math.floor(u * 5), fu = u * 5 - pl, gap = fu < .04 || fu > .96; const gr = .5 + .5 * Math.sin(fu * 22 + fbm(u * 5, v * 3, 5, 3, 3 + pl, 4) * 9); const k = .7 + gr * .35 + hash(pl, 1, 2) * .2; return { h: gap ? 0 : .6 + gr * .25, c: gap ? [.08, .05, .03] : [.36 * k, .22 * k, .12 * k], r: gap ? 1 : .72 }; }, 1, 2),
    steel: texSet((u, v) => { const n = fbm(u * 64, v * 4, 64, 4, 4, 3), s = fbm(u * 8, v * 8, 8, 8, 8, 4), sc = hash(Math.floor(u * 96), Math.floor(v * 24), 3) > .992 ? .25 : 0; const g = .62 + n * .14 - sc; return { h: n * .25 + s * .2 - sc, c: [g, g * .98, g * .95], r: .26 + s * .3 + sc, m: 1 }; }, 1, 1),
    dark: texSet((u, v) => { const n = fbm(u * 48, v * 6, 48, 6, 11, 3), s = fbm(u * 6, v * 6, 6, 6, 12, 4); const g = .13 + n * .07; return { h: n * .3 + s * .3, c: [g * 1.1, g * .95, g], r: .35 + s * .35, m: .85 }; }, 1, 1.5),
    cloth: texSet((u, v) => { const a = Math.sin(u * 64 * TAU), b = Math.sin(v * 64 * TAU), n = fbm(u * 8, v * 8, 8, 8, 9, 4); const w = (a * b > 0 ? Math.abs(a) : Math.abs(b)); const g = .78 + n * .2 + w * .08; return { h: w * .6 + n * .3, c: [g, g * .97, g * .92], r: .96 }; }, 2, 1),
    gold: texSet((u, v) => { const n = fbm(u * 24, v * 24, 24, 24, 21, 4); return { h: n, c: [1, .77 + n * .06, .36], r: .22 + n * .22, m: 1 }; }, 1, .8)
  };
  const mat = (set, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, metalnessMap: set.metalnessMap, aoMap: set.aoMap, roughness: 1, metalness: set.metalnessMap ? 1 : 0 }, o));
  const M = {
    cobble: mat(TEX.cobble, { metalness: 0 }), grass: mat(TEX.grass, { metalness: 0 }),
    wall: mat(TEX.wall, { metalness: 0 }), plaster: mat(TEX.wall, { metalness: 0, color: 0xf2e2c4 }),
    wood: mat(TEX.wood, { metalness: 0 }), roof: mat(TEX.wood, { metalness: 0, color: 0x9a4a32 }),
    steel: mat(TEX.steel), dark: mat(TEX.dark), gold: mat(TEX.gold),
    leather: mat(TEX.cloth, { metalness: 0, color: 0x3a2414 }),
    skin: new THREE.MeshPhysicalMaterial({ color: 0xd9a37c, roughness: .55, sheen: .6, sheenColor: new THREE.Color(0xff9a7a), sheenRoughness: .5 }),
    hair: new THREE.MeshStandardMaterial({ color: 0x1c120c, roughness: .7 })
  };
  M.wall.map.repeat.set(3, 1.6); // shared by wall pieces

  /* ---------- sky ---------- */
  const SUN = new V3(-.62, .5, .6).normalize();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: SUN } },
    vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 vD;uniform vec3 sun;void main(){float h=clamp(vD.y,0.,1.);vec3 hor=vec3(.92,.62,.40),zen=vec3(.26,.30,.46);vec3 c=mix(hor,zen,pow(h,.55));float s=max(dot(vD,sun),0.);c+=vec3(1.,.72,.42)*pow(s,8.)*.55+vec3(1.,.9,.7)*pow(s,400.)*4.;c=mix(c,vec3(.79,.55,.37),clamp(-vD.y*4.,0.,1.));gl_FragColor=vec4(c,1.);}'
  }));
  S.add(sky);

  /* ---------- lights ---------- */
  S.add(new THREE.HemisphereLight(0xffd8aa, 0x4a3828, 1.05));
  const sun = new THREE.DirectionalLight(0xffc48a, 3.0);
  sun.castShadow = true; sun.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 160 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  S.add(sun, sun.target);

  /* ============================================================
     PROCEDURAL WORLD
     ============================================================ */
  prog(.45, 'RAISING THE WALLS'); await yieldFrame();
  const ARENA = 16, WALL = 58, GATE = -PI / 2;
  const groundH = (x, z) => { const r = Math.hypot(x, z); const out = ease(clamp((r - 54) / 40, 0, 1)); return noise2(x * .05, z * .05, 3) * .35 * clamp((r - ARENA - 1) / 6, 0, 1) + out * (6 + noise2(x * .012, z * .012, 9) * 26); };
  {
    const seg = LOW ? 150 : 240, g = new THREE.PlaneGeometry(600, 600, seg, seg); g.rotateX(-PI / 2);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, groundH(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const t = new THREE.Mesh(g, M.grass); t.receiveShadow = true; S.add(t);
    const cob = new THREE.Mesh(new THREE.CircleGeometry(ARENA, 72).rotateX(-PI / 2), M.cobble); cob.position.y = .06; cob.receiveShadow = true; S.add(cob);
    const curb = new THREE.Mesh(new THREE.TorusGeometry(ARENA, .28, 10, 96).rotateX(PI / 2), M.wall); curb.position.y = .05; curb.receiveShadow = curb.castShadow = true; S.add(curb);
  }
  const obstacles = [];
  // castle wall: one merged segment, drawn with GPU instancing
  {
    const N = 40, len = TAU * WALL / N * 1.04, H = 8, T = 2.4;
    const parts = [new THREE.BoxGeometry(len, H, T, 4, 3, 1).translate(0, H / 2, 0)];
    for (let i = 0; i < 3; i++) parts.push(new THREE.BoxGeometry(len / 6, 1.3, T * .9).translate((i - 1) * len / 3, H + .65, 0));
    const segGeo = mergeGeometries(parts);
    const keep = []; for (let i = 0; i < N; i++) { const a = i / N * TAU; if (Math.abs(((a - GATE + PI) % TAU + TAU) % TAU - PI) < .16) continue; keep.push(a); }
    const im = new THREE.InstancedMesh(segGeo, M.wall, keep.length), d = new THREE.Object3D();
    keep.forEach((a, i) => { d.position.set(Math.cos(a) * WALL, groundH(Math.cos(a) * WALL, Math.sin(a) * WALL) - .5, Math.sin(a) * WALL); d.rotation.set(0, -a + PI / 2, 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
    im.castShadow = im.receiveShadow = true; S.add(im);
    // towers: instanced bodies, crenels and roofs
    const TA = []; for (let i = 0; i < 8; i++) TA.push(i / 8 * TAU + PI / 8);
    TA.push(GATE - .2, GATE + .2);
    const bodyG = new THREE.CylinderGeometry(3.6, 4.1, 14, 24, 4).translate(0, 7, 0);
    const crenG = mergeGeometries(Array.from({ length: 10 }, (_, k) => new THREE.BoxGeometry(1.2, 1.3, 1).translate(Math.cos(k / 10 * TAU) * 3.6, 14.6, Math.sin(k / 10 * TAU) * 3.6)));
    const roofG = new THREE.ConeGeometry(4.6, 6, 24).translate(0, 18.4, 0);
    const bodies = new THREE.InstancedMesh(bodyG, M.wall, TA.length), crens = new THREE.InstancedMesh(crenG, M.wall, TA.length), roofs = new THREE.InstancedMesh(roofG, M.roof, TA.length);
    TA.forEach((a, i) => { d.position.set(Math.cos(a) * WALL, groundH(Math.cos(a) * WALL, Math.sin(a) * WALL) - .5, Math.sin(a) * WALL); d.rotation.set(0, 0, 0); d.scale.setScalar(i >= 8 ? .8 : 1); d.updateMatrix(); bodies.setMatrixAt(i, d.matrix); crens.setMatrixAt(i, d.matrix); roofs.setMatrixAt(i, d.matrix); });
    [bodies, crens, roofs].forEach(m => { m.castShadow = m.receiveShadow = true; S.add(m); });
    d.scale.setScalar(1);
    // gate arch
    const arch = new THREE.Mesh(new THREE.TorusGeometry(4.2, .7, 10, 24, PI), M.wall); arch.position.set(0, 7.5, -WALL); arch.castShadow = true; S.add(arch);
    S.userData.towers = TA;
  }
  // village houses: procedural boxes, gables and doors
  const houses = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + .35; if (Math.abs(((a - GATE + PI) % TAU + TAU) % TAU - PI) < .45) continue;
    const r = 41 + (i % 2) * 4, w = 6 + hash(i, 1, 1) * 3, dd = 5 + hash(i, 2, 1) * 2, h = 3.4 + hash(i, 3, 1) * 1.2;
    const g = new THREE.Group(); g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.rotation.y = -a - PI / 2;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), M.plaster); body.position.y = h / 2; body.castShadow = body.receiveShadow = true;
    const sh = new THREE.Shape(); sh.moveTo(-dd / 2 - .4, 0); sh.lineTo(0, 2.6); sh.lineTo(dd / 2 + .4, 0); sh.lineTo(-dd / 2 - .4, 0);
    const roofG = new THREE.ExtrudeGeometry(sh, { depth: w + .8, bevelEnabled: false }); roofG.translate(0, 0, -(w + .8) / 2); roofG.rotateY(PI / 2);
    const roof = new THREE.Mesh(roofG, M.roof); roof.position.y = h; roof.castShadow = true;
    const beams = new THREE.Mesh(new THREE.BoxGeometry(w + .1, .25, dd + .1), M.wood); beams.position.y = h - .12;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.1, .12), M.wood); door.position.set(0, 1.05, dd / 2 + .02);
    g.add(body, roof, beams, door); S.add(g);
    obstacles.push({ x: g.position.x, z: g.position.z, r: Math.max(w, dd) / 2 + .6 });
    houses.push({ a, r, g });
  }
  // trees and rocks: procedural meshes, GPU instanced
  prog(.55, 'LOADING PHYSICS AND NAVIGATION'); const [Jolt, RC, MS] = await libP;
  prog(.58, 'PLANTING THE FOREST'); await yieldFrame();
  let TREE_G, ROCK_G; const SITE = new V3(0, 0, 31);
  {
    const trunk = new THREE.CylinderGeometry(.22, .45, 5, 8, 6).translate(0, 2.5, 0);
    const tp = trunk.attributes.position; for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); tp.setX(i, tp.getX(i) + Math.sin(y * .9) * .18); tp.setZ(i, tp.getZ(i) + Math.cos(y * .7) * .12); }
    trunk.computeVertexNormals();
    const blob = (r, x, y, z, s) => { const g = new THREE.IcosahedronGeometry(r, 3); const p = g.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(); v.addScaledVector(n, (noise2(v.x * 1.6 + s, v.y * 1.6 + v.z * 1.3, s) - .5) * r * .55); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g.translate(x, y, z); };
    const crown = mergeGeometries([blob(2.1, 0, 5.6, 0, 1), blob(1.6, 1.2, 4.9, .4, 2), blob(1.5, -1, 5, -.6, 3), blob(1.3, .2, 6.8, .2, 4)]);
    TREE_G = [trunk, crown]; const spots = [];
    // meshoptimizer: a lighter crown for the distant forest
    let crownFar = crown;
    if (MS) try { const g = mergeVertices(crown.clone().deleteAttribute('normal').deleteAttribute('uv'), 1e-4), ix = new Uint32Array(g.index.array); const [out] = MS.simplify(ix, g.attributes.position.array, 3, Math.floor(ix.length * .2 / 3) * 3, .06); g.setIndex(new THREE.BufferAttribute(out, 1)); g.computeVertexNormals(); crownFar = g; console.log('meshoptimizer: tree crown ' + crown.attributes.position.count / 3 + ' -> ' + out.length / 3 + ' triangles'); } catch (e) { console.warn('meshopt', e); }
    for (let i = 0; i < 420 && spots.length < (LOW ? 140 : 230); i++) { const a = hash(i, 5, 2) * TAU, r = 66 + hash(i, 6, 2) * 150; if (Math.abs(((a - GATE + PI) % TAU + TAU) % TAU - PI) < .12 && r < 110) continue; spots.push([Math.cos(a) * r, Math.sin(a) * r]); }
    [[20, 30], [-26, 22], [30, -12], [-32, -14], [-12, -36]].forEach(s => spots.push(s));
    const tm = new THREE.InstancedMesh(trunk, M.wood, spots.length);
    const fm = new THREE.InstancedMesh(crownFar, new THREE.MeshStandardMaterial({ roughness: .88, color: 0xffffff }), spots.length);
    const d = new THREE.Object3D(), col = new THREE.Color();
    spots.forEach(([x, z], i) => { d.position.set(x, groundH(x, z) - .2, z); d.rotation.y = hash(i, 7, 1) * TAU; d.scale.setScalar(.8 + hash(i, 8, 1) * .9); d.updateMatrix(); tm.setMatrixAt(i, d.matrix); fm.setMatrixAt(i, d.matrix);
      const au = hash(i, 9, 1); col.setHSL(au > .8 ? .07 + au * .03 : .22 + au * .08, .5 + au * .2, au > .8 ? .38 : .2 + au * .08); fm.setColorAt(i, col);
      if (Math.hypot(x, z) < 50) obstacles.push({ x, z, r: .9 }); });
    [tm, fm].forEach(m => { m.castShadow = true; m.receiveShadow = true; S.add(m); });
    const rock = new THREE.IcosahedronGeometry(1, 2); { const p = rock.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(.75 + noise2(v.x * 2 + 9, v.y * 2 + v.z * 2, 4) * .6); p.setXYZ(i, v.x, v.y * .7, v.z); } rock.computeVertexNormals(); }
    ROCK_G = rock; const rm = new THREE.InstancedMesh(rock, M.wall, 90);
    for (let i = 0; i < 90; i++) { const a = hash(i, 11, 3) * TAU, r = i < 30 ? 20 + hash(i, 12, 3) * 30 : 62 + hash(i, 12, 3) * 90, x = Math.cos(a) * r, z = Math.sin(a) * r; d.position.set(x, groundH(x, z), z); d.rotation.set(hash(i, 1, 4) * 3, hash(i, 2, 4) * 3, 0); d.scale.setScalar(Math.hypot(x - SITE.x, z - SITE.z) < 11 ? .0001 : i < 30 ? .3 + hash(i, 3, 4) * .5 : .8 + hash(i, 3, 4) * 2.5); d.updateMatrix(); rm.setMatrixAt(i, d.matrix); }
    rm.castShadow = rm.receiveShadow = true; S.add(rm);
  }
  // harvestable trees and boulders: each one is an instance of a GPU-instanced mesh
  const nodes = [], NM = {};
  const UPV = new V3(0, 1, 0), nodeQ = new THREE.Quaternion(), nodeQ2 = new THREE.Quaternion(), nodeD = new THREE.Object3D();
  {
    let nw = 0;
    for (let i = 0; nodes.length < 28 && i < 1200; i++) {
      const a = hash(i, 21, 5) * TAU, r = 24 + hash(i, 22, 5) * 14, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(((a - GATE + PI) % TAU + TAU) % TAU - PI) < .3) continue;
      if (Math.hypot(x - SITE.x, z - SITE.z) < 12.5 || obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 2.5) || nodes.some(n => Math.hypot(n.x - x, n.z - z) < 3.6)) continue;
      const wood = nw < 17; if (wood) nw++;
      const n = { kind: wood ? 'wood' : 'stone', x, z, hp: wood ? 3 : 4, max: wood ? 3 : 4, s: wood ? .8 + hash(i, 23, 5) * .3 : 1 + hash(i, 23, 5) * .35, rot: hash(i, 24, 5) * TAU, fall: 0, grow: 1, regrow: 0, shake: 0, dirty: true, axis: new V3(1, 0, 0) };
      n.ob = { x, z, r: wood ? .85 : 1.15 * n.s }; obstacles.push(n.ob); nodes.push(n);
    }
    const W_ = nodes.filter(n => n.kind === 'wood'), S_ = nodes.filter(n => n.kind === 'stone');
    W_.forEach((n, i) => n.i = i); S_.forEach((n, i) => n.i = i);
    NM.t = new THREE.InstancedMesh(TREE_G[0], M.wood, W_.length);
    NM.c = new THREE.InstancedMesh(TREE_G[1], new THREE.MeshStandardMaterial({ roughness: .88 }), W_.length);
    NM.r = new THREE.InstancedMesh(ROCK_G, M.wall, S_.length);
    const col = new THREE.Color();
    W_.forEach((n, i) => { col.setHSL(.23 + hash(i, 3, 8) * .07, .55, .22 + hash(i, 4, 8) * .07); NM.c.setColorAt(i, col); });
    S_.forEach((n, i) => { col.setHSL(.08, .12, .62 + hash(i, 5, 8) * .12); NM.r.setColorAt(i, col); });
    Object.values(NM).forEach(m => { m.castShadow = m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; S.add(m); });
  }
  function nodeMatrix(n) {
    const g = n.gone ? 0 : n.grow, sh = Math.sin(n.shake * 48) * n.shake;
    nodeD.position.set(n.x, groundH(n.x, n.z) - (n.kind === 'wood' ? .2 : .1), n.z);
    nodeQ.setFromAxisAngle(UPV, n.rot);
    if (n.kind === 'wood') { nodeQ2.setFromAxisAngle(n.axis, Math.pow(n.fall, 2) * 1.5 + sh * .12); nodeQ.premultiply(nodeQ2); }
    nodeD.quaternion.copy(nodeQ);
    nodeD.scale.setScalar(Math.max(.0001, n.s * g * (n.kind === 'stone' ? 1 + sh * .08 : 1)));
    nodeD.updateMatrix();
    if (n.kind === 'wood') { NM.t.setMatrixAt(n.i, nodeD.matrix); NM.c.setMatrixAt(n.i, nodeD.matrix); NM.t.instanceMatrix.needsUpdate = NM.c.instanceMatrix.needsUpdate = true; }
    else { NM.r.setMatrixAt(n.i, nodeD.matrix); NM.r.instanceMatrix.needsUpdate = true; }
  }
  nodes.forEach(nodeMatrix);

  // grass: instanced blades with vertex-shader wind
  const windU = { value: 0 };
  {
    const tuft = [];
    for (let k = 0; k < 4; k++) { const g = new THREE.PlaneGeometry(.06, .34, 1, 3).translate(0, .17, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / .34; p.setX(i, p.getX(i) * (1 - y * .8)); p.setZ(i, y * y * .08); } g.rotateY(k / 4 * PI + hash(k, 1, 9)); g.translate((hash(k, 2, 9) - .5) * .12, 0, (hash(k, 3, 9) - .5) * .12); tuft.push(g); }
    const blade = mergeGeometries(tuft);
    const bp = blade.attributes.position, cols = [];
    for (let i = 0; i < bp.count; i++) { const y = bp.getY(i) / .34; const k = .45 + y * .55; cols.push(k, k, k); }
    blade.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const gm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide });
    gm.onBeforeCompile = s => { s.uniforms.uWind = windU; s.vertexShader = 'uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 ip=instanceMatrix[3];float hh=position.y*2.;float w=sin(uWind*1.7+ip.x*.31+ip.z*.23)*.22+sin(uWind*3.3+ip.x*1.7)*.06;transformed.x+=w*hh*hh;transformed.z+=w*.6*hh*hh;'); };
    const n = LOW ? 4500 : 11000, im = new THREE.InstancedMesh(blade, gm, n), d = new THREE.Object3D(), c = new THREE.Color();
    let k = 0; for (let i = 0; k < n && i < n * 3; i++) { const a = Math.random() * TAU, r = ARENA + 1 + Math.sqrt(Math.random()) * 38; const x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.hypot(x - SITE.x, z - SITE.z) < 10 || obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r)) continue;
      d.position.set(x, groundH(x, z), z); d.rotation.y = Math.random() * TAU; d.scale.setScalar(.8 + Math.random() * .9); d.updateMatrix(); im.setMatrixAt(k, d.matrix); c.setHSL(.17 + Math.random() * .07, .45, .27 + Math.random() * .1); im.setColorAt(k, c); k++; }
    im.count = k; im.receiveShadow = true; S.add(im);
  }
  // torches
  const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const torches = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + PI / 4, x = Math.cos(a) * (ARENA + 1.2), z = Math.sin(a) * (ARENA + 1.2);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.09, .12, 3, 8), M.wood); pole.position.set(x, 1.5, z); pole.castShadow = true;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.35, .18, .3, 12), M.dark); bowl.position.set(x, 3.1, z);
    const fire = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xff8a2a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); fire.position.set(x, 3.6, z); fire.scale.set(1.2, 1.8, 1);
    S.add(pole, bowl, fire);
    let light = null; if (!LOW || i % 2 === 0) { light = new THREE.PointLight(0xff8a3a, 14, 16, 1.7); light.position.set(x, 3.8, z); S.add(light); }
    torches.push({ fire, light, ph: i * 1.7 });
    obstacles.push({ x, z, r: .4 });
  }

  /* ---------- banner art ---------- */
  const bannerTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 180; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 180); gr.addColorStop(0, '#9c1410'); gr.addColorStop(1, '#5a0806'); g.fillStyle = gr; g.fillRect(0, 0, 256, 180);
    g.strokeStyle = '#e8b54a'; g.lineWidth = 6; g.strokeRect(10, 10, 236, 160);
    g.fillStyle = '#f0c35a'; g.save(); g.translate(128, 92);
    for (const sx of [1, -1]) { g.beginPath(); g.moveTo(0, -6); g.bezierCurveTo(30 * sx, -50, 70 * sx, -48, 92 * sx, -30); g.lineTo(70 * sx, -20); g.lineTo(82 * sx, -8); g.lineTo(58 * sx, -4); g.lineTo(64 * sx, 10); g.bezierCurveTo(36 * sx, 6, 16 * sx, 8, 0, 14); g.fill(); }
    g.beginPath(); g.ellipse(0, 0, 12, 30, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(0, -36, 10, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(-10, 26); g.lineTo(0, 64); g.lineTo(10, 26); g.fill(); g.restore();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })();

  /* ============================================================
     CLOTH SIMULATION (Verlet integration with distance constraints)
     ============================================================ */
  class Cloth {
    constructor(cols, rows, w, h, material) {
      this.c = cols; this.r = rows; this.sx = w / (cols - 1); this.sy = h / (rows - 1);
      this.geo = new THREE.PlaneGeometry(w, h, cols - 1, rows - 1);
      const n = cols * rows; this.n = n; this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.pin = new Uint8Array(n);
      this.mesh = new THREE.Mesh(this.geo, material); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
      this.acc = 0;
    }
    place(fn) { const v = new V3(); for (let j = 0; j < this.r; j++) for (let i = 0; i < this.c; i++) { const k = (j * this.c + i) * 3; fn(i, j, v); this.p[k] = this.o[k] = v.x; this.p[k + 1] = this.o[k + 1] = v.y; this.p[k + 2] = this.o[k + 2] = v.z; } }
    sat(a, b, rest) {
      const p = this.p, ia = a * 3, ib = b * 3, dx = p[ib] - p[ia], dy = p[ib + 1] - p[ia + 1], dz = p[ib + 2] - p[ia + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = (d - rest) / d, pa = this.pin[a], pb = this.pin[b];
      if (pa && pb) return;
      const wa = pa ? 0 : pb ? 1 : .5, wb = pb ? 0 : pa ? 1 : .5;
      p[ia] += dx * f * wa; p[ia + 1] += dy * f * wa; p[ia + 2] += dz * f * wa;
      p[ib] -= dx * f * wb; p[ib + 1] -= dy * f * wb; p[ib + 2] -= dz * f * wb;
    }
    update(dt, wind, time, pinFn, collide) {
      this.acc = Math.min(this.acc + dt, 1 / 20);
      const h = 1 / 60;
      while (this.acc >= h) {
        this.acc -= h;
        const p = this.p, o = this.o, h2 = h * h;
        for (let k = 0; k < this.n; k++) {
          if (this.pin[k]) continue;
          const i = k * 3, x = p[i], y = p[i + 1], z = p[i + 2], gust = .55 + .45 * Math.sin(time * 2.6 + k * .41) * Math.sin(time * 1.3 + k * .07);
          p[i] += (x - o[i]) * .982 + wind.x * gust * h2; p[i + 1] += (y - o[i + 1]) * .982 + (wind.y - 9.8) * h2; p[i + 2] += (z - o[i + 2]) * .982 + wind.z * gust * h2;
          o[i] = x; o[i + 1] = y; o[i + 2] = z;
        }
        pinFn(p, o);
        for (let it = 0; it < 4; it++) {
          for (let j = 0; j < this.r; j++) for (let i = 0; i < this.c; i++) { const k = j * this.c + i; if (i < this.c - 1) this.sat(k, k + 1, this.sx); if (j < this.r - 1) this.sat(k, k + this.c, this.sy); if (i < this.c - 1 && j < this.r - 1) this.sat(k, k + this.c + 1, Math.hypot(this.sx, this.sy)); }
          if (collide) collide(p);
        }
      }
      this.geo.attributes.position.array.set(this.p); this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
    }
  }
  const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, normalMap: TEX.cloth.normalMap, roughness: .9, side: THREE.DoubleSide });
  const banners = [];
  S.userData.towers.slice(0, 8).filter((_, i) => i % 2 === 0).concat([GATE - .2, GATE + .2]).forEach((a, i) => {
    const big = i >= 4, x = Math.cos(a) * (WALL - (big ? 3.4 : 0)), z = Math.sin(a) * (WALL - (big ? 3.4 : 0)), top = groundH(x, z) + (big ? 12 : 23);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, big ? 4.5 : 4, 6), M.wood); pole.position.set(x, top - (big ? 2.25 : 2), z); S.add(pole);
    const w = big ? 3.2 : 3, hh = big ? 2.2 : 2; const cl = new Cloth(12, 9, w, hh, bannerMat);
    for (let j = 0; j < cl.r; j++) cl.pin[j * cl.c] = 1;
    cl.place((ii, jj, v) => v.set(x + ii * cl.sx, top - jj * cl.sy, z));
    S.add(cl.mesh); banners.push({ cl, x, z, top });
  });

  /* ============================================================
     YOUR CASTLE: five stages raised from procedural geometry
     ============================================================ */
  const CASTLE = [
    { name: 'Timber Camp', wood: 10, stone: 0, line: 'A palisade of sharpened logs, and tents for the workers. It is a start.' },
    { name: 'Wooden Keep', wood: 18, stone: 0, line: 'A timber watchtower over the village. Now we need stone from the rocks.' },
    { name: 'Stone Keep', wood: 10, stone: 14, line: 'Stone instead of timber. Now it is a real keep.' },
    { name: 'Walled Castle', wood: 14, stone: 24, line: 'Stone walls and four towers. No raider gets through these.' },
    { name: 'Grand Citadel', wood: 20, stone: 30, line: 'A golden spire over Shile. The phoenix has a home again.' }
  ];
  const castle = new THREE.Group(); castle.position.set(SITE.x, groundH(SITE.x, SITE.z) - .05, SITE.z); S.add(castle);
  const stageG = [], stageOb = [];
  const addM = (g, geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const crenRow = (x0, z0, x1, z1, y, n) => { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(.7, .8, .7), M.wall, n), d = new THREE.Object3D(); for (let i = 0; i < n; i++) { const t = (i + .5) / n; d.position.set(L(x0, x1, t), y, L(z0, z1, t)); d.updateMatrix(); im.setMatrixAt(i, d.matrix); } im.castShadow = im.receiveShadow = true; return im; };
  const sitePad = new THREE.Mesh(new THREE.CircleGeometry(9.8, 56).rotateX(-PI / 2), M.cobble); sitePad.position.y = .1; sitePad.receiveShadow = true; castle.add(sitePad);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(.8, 1.6, 44, 24, 1, true).translate(0, 22, 0), beaconMat); castle.add(beacon);
  const siteRing = new THREE.Mesh(new THREE.RingGeometry(9.3, 9.8, 72).rotateX(-PI / 2), beaconMat.clone()); siteRing.material.opacity = .55; siteRing.position.y = .14; castle.add(siteRing);
  // 1: timber camp
  { const g = new THREE.Group(), logG = mergeGeometries([new THREE.CylinderGeometry(.2, .22, 2.6, 7).translate(0, 1.3, 0), new THREE.ConeGeometry(.2, .45, 7).translate(0, 2.82, 0)]);
    const A = []; for (let i = 0; i < 64; i++) { const a = i / 64 * TAU; if (Math.abs(((a + PI / 2 + PI) % TAU + TAU) % TAU - PI) < .2) continue; A.push(a); }
    const im = new THREE.InstancedMesh(logG, M.wood, A.length), d = new THREE.Object3D();
    A.forEach((a, i) => { d.position.set(Math.cos(a) * 8.6, 0, Math.sin(a) * 8.6); d.rotation.set((hash(i, 1, 7) - .5) * .12, hash(i, 2, 7) * 3, (hash(i, 3, 7) - .5) * .12); d.scale.set(1, .85 + hash(i, 4, 7) * .3, 1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
    im.castShadow = im.receiveShadow = true; g.add(im);
    const tentM = new THREE.MeshStandardMaterial({ map: TEX.cloth.map, normalMap: TEX.cloth.normalMap, color: 0xa8401c, roughness: 1 });
    addM(g, new THREE.ConeGeometry(1.9, 2.6, 6).translate(0, 1.3, 0), tentM, 4.4, 0, 3.4); addM(g, new THREE.ConeGeometry(1.5, 2.2, 6).translate(0, 1.1, 0), tentM, -4.6, 0, 3.8, .4);
    const pile = mergeGeometries(Array.from({ length: 9 }, (_, k) => { const row = k < 4 ? 0 : k < 7 ? 1 : 2, col = k < 4 ? k : k < 7 ? k - 4 : k - 7, n = [4, 3, 2][row]; return new THREE.CylinderGeometry(.2, .2, 1.8, 8).rotateZ(PI / 2).translate(0, .2 + row * .36, (col - (n - 1) / 2) * .4); }));
    addM(g, pile, M.wood, -5, 0, -1.6, .3);
    addM(g, new THREE.ConeGeometry(.35, .9, 7).translate(0, .45, 0), new THREE.MeshBasicMaterial({ color: 0xffa040 }), 0, 0, -5).castShadow = false;
    for (const x of [-1.9, 1.9]) addM(g, new THREE.CylinderGeometry(.26, .28, 3.6, 8).translate(0, 1.8, 0), M.wood, x, 0, -8.6);
    stageG.push(g); stageOb.push(A.filter((_, i) => i % 2 === 0).map(a => ({ x: SITE.x + Math.cos(a) * 8.6, z: SITE.z + Math.sin(a) * 8.6, r: .9 })));
  }
  // 2: wooden keep
  { const g = new THREE.Group();
    addM(g, new THREE.BoxGeometry(4, 5, 4, 2, 3, 2).translate(0, 2.5, 0), M.wood, 0, 0, 0);
    for (const [x, z] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]]) addM(g, new THREE.CylinderGeometry(.24, .26, 7.4, 8).translate(0, 3.7, 0), M.wood, x, 0, z);
    addM(g, new THREE.BoxGeometry(5.2, .3, 5.2), M.wood, 0, 5.2, 0);
    for (let s = 0; s < 4; s++) for (let k = 0; k < 4; k++) { const t = (k + .5) / 4 * 5 - 2.5, x = s === 0 ? t : s === 1 ? 2.5 : s === 2 ? -t : -2.5, z = s === 0 ? -2.5 : s === 1 ? t : s === 2 ? 2.5 : -t; addM(g, new THREE.CylinderGeometry(.06, .06, 1, 5).translate(0, .5, 0), M.wood, x, 5.35, z); }
    addM(g, new THREE.ConeGeometry(3.9, 2.8, 4).rotateY(PI / 4).translate(0, 1.4, 0), M.roof, 0, 7.3, 0);
    addM(g, new THREE.BoxGeometry(1.3, 2.2, .12), M.dark, 0, 1.1, -2.03);
    stageG.push(g); stageOb.push([{ x: SITE.x, z: SITE.z, r: 3 }]);
  }
  // 3: stone keep
  { const g = new THREE.Group();
    addM(g, new THREE.BoxGeometry(6, 9, 6, 3, 4, 3).translate(0, 4.5, 0), M.wall, 0, 0, 0);
    addM(g, new THREE.BoxGeometry(6.6, .5, 6.6), M.wall, 0, 9.1, 0);
    [[-3, -3, 3, -3], [3, -3, 3, 3], [3, 3, -3, 3], [-3, 3, -3, -3]].forEach(([a, b, c, e]) => g.add(crenRow(a, b, c, e, 9.75, 4)));
    for (const [x, z, ry] of [[-1.5, -3.02, 0], [1.5, -3.02, 0], [3.02, 0, PI / 2], [0, 3.02, 0], [-3.02, 0, PI / 2]]) addM(g, new THREE.BoxGeometry(.6, 1.2, .08), M.dark, x, 6.4, z, ry);
    addM(g, new THREE.BoxGeometry(1.7, 2.8, .1), M.dark, 0, 1.4, -3.03);
    addM(g, new THREE.TorusGeometry(.85, .12, 8, 20, PI), M.gold, 0, 2.8, -3.06);
    stageG.push(g); stageOb.push([{ x: SITE.x, z: SITE.z, r: 4.2 }]);
  }
  // 4: curtain walls and towers
  { const g = new THREE.Group(), H = 4.4, h = 8;
    const wall = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0); addM(g, new THREE.BoxGeometry(len, H, 1.1, 4, 2, 1).translate(0, H / 2, 0), M.wall, (x0 + x1) / 2, 0, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0)); g.add(crenRow(x0, z0, x1, z1, H + .4, Math.round(len / 1.4))); };
    wall(-h, h, h, h); wall(-h, -h, -h, h); wall(h, -h, h, h); wall(-h, -h, -2, -h); wall(2, -h, h, -h);
    for (const [x, z] of [[-h, -h], [h, -h], [-h, h], [h, h]]) { addM(g, new THREE.CylinderGeometry(1.6, 1.8, 6.6, 16).translate(0, 3.3, 0), M.wall, x, 0, z); addM(g, new THREE.ConeGeometry(2.1, 3, 16).translate(0, 1.5, 0), M.roof, x, 6.6, z); }
    for (const x of [-2.6, 2.6]) addM(g, new THREE.CylinderGeometry(1.05, 1.2, 5.8, 12).translate(0, 2.9, 0), M.wall, x, 0, -h);
    addM(g, new THREE.BoxGeometry(6.2, 1.2, 1.4), M.wall, 0, 5.2, -h);
    addM(g, new THREE.TorusGeometry(1.6, .25, 8, 20, PI), M.wall, 0, 3.9, -h);
    const obs = [], seg = (x0, z0, x1, z1) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.3); for (let i = 0; i <= n; i++) obs.push({ x: SITE.x + L(x0, x1, i / n), z: SITE.z + L(z0, z1, i / n), r: .85 }); };
    seg(-h, h, h, h); seg(-h, -h, -h, h); seg(h, -h, h, h); seg(-h, -h, -2.2, -h); seg(2.2, -h, h, -h);
    stageG.push(g); stageOb.push(obs);
  }
  // 5: grand citadel with a golden spire
  { const g = new THREE.Group();
    addM(g, new THREE.CylinderGeometry(2, 2.3, 7, 20, 3).translate(0, 3.5, 0), M.wall, 0, 9.3, 0);
    { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(.6, .7, .6), M.wall, 10), d = new THREE.Object3D(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; d.position.set(Math.cos(a) * 2.05, 16.6, Math.sin(a) * 2.05); d.rotation.y = -a; d.updateMatrix(); im.setMatrixAt(i, d.matrix); } im.castShadow = true; g.add(im); }
    addM(g, new THREE.ConeGeometry(2.6, 5.2, 20).translate(0, 2.6, 0), M.gold, 0, 16.4, 0);
    addM(g, new THREE.SphereGeometry(.35, 14, 10), M.gold, 0, 21.8, 0);
    for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) addM(g, new THREE.SphereGeometry(.28, 12, 8), M.gold, x, 9.8, z);
    const emb = addM(g, new THREE.CircleGeometry(1.2, 40), new THREE.MeshStandardMaterial({ map: bannerTex, roughness: .6, metalness: .3, emissive: 0x552200, emissiveIntensity: .5 }), 0, 6.5, -3.08); emb.rotation.y = PI;
    stageG.push(g); stageOb.push([]);
  }
  stageG.forEach(g => { g.visible = false; castle.add(g); });
  function raiseBanners() {
    for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8], [0, 0]]) {
      const cx = SITE.x + x, cz = SITE.z + z, top = castle.position.y + (x || z ? 12.4 : 25);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3, 6), M.wood); pole.position.set(cx, top - 1.4, cz); S.add(pole);
      const cl = new Cloth(12, 9, 2.6, 1.8, bannerMat); for (let j = 0; j < cl.r; j++) cl.pin[j * cl.c] = 1;
      cl.place((ii, jj, v) => v.set(cx + ii * cl.sx, top - jj * cl.sy, cz)); S.add(cl.mesh); banners.push({ cl, x: cx, z: cz, top });
    }
  }

  /* ============================================================
     CHARACTER RIG: skeleton of 17 bones, skinned mesh, procedural animation
     ============================================================ */
  prog(.7, 'RAISING THE SHILANGERS'); await yieldFrame();
  const BONES = [['hips', null, [0, 1, 0]], ['spine', 'hips', [0, .12, 0]], ['chest', 'spine', [0, .22, 0]], ['neck', 'chest', [0, .27, 0]], ['head', 'neck', [0, .08, 0]],
    ['lUA', 'chest', [.22, .2, 0]], ['lFA', 'lUA', [0, -.29, 0]], ['lH', 'lFA', [0, -.26, 0]], ['rUA', 'chest', [-.22, .2, 0]], ['rFA', 'rUA', [0, -.29, 0]], ['rH', 'rFA', [0, -.26, 0]],
    ['lTh', 'hips', [.11, -.05, 0]], ['lSh', 'lTh', [0, -.44, 0]], ['lFt', 'lSh', [0, -.43, 0]], ['rTh', 'hips', [-.11, -.05, 0]], ['rSh', 'rTh', [0, -.44, 0]], ['rFt', 'rSh', [0, -.43, 0]]];
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12);
  const sph = (r, ...a) => new THREE.SphereGeometry(r, 18, 14, ...a);
  const swordGeo = (() => {
    const s = new THREE.Shape(); s.moveTo(-.035, 0); s.lineTo(-.03, .82); s.lineTo(0, .95); s.lineTo(.03, .82); s.lineTo(.035, 0); s.lineTo(-.035, 0);
    const blade = new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: true, bevelThickness: .006, bevelSize: .006, bevelSegments: 1 }); blade.translate(0, .1, -.006);
    return { blade, guard: mergeGeometries([new THREE.BoxGeometry(.26, .035, .05).translate(0, .1, 0), new THREE.CylinderGeometry(.022, .022, .18, 8).translate(0, 0, 0), new THREE.SphereGeometry(.04, 10, 8).translate(0, -.1, 0)]) };
  })();
  function buildRig(type, opt = {}) {
    const B = {}, idx = {}, bones = [];
    BONES.forEach(([n, p, pos], i) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(pos); B[n] = b; idx[n] = i; bones.push(b); if (p) B[p].add(b); });
    B.hips.updateMatrixWorld(true);
    const armored = type !== 'npc';
    const body = type === 'hero' ? M.steel.clone() : type === 'npc' ? new THREE.MeshStandardMaterial({ map: TEX.cloth.map, normalMap: TEX.cloth.normalMap, roughnessMap: TEX.cloth.roughnessMap, aoMap: TEX.cloth.aoMap, color: opt.color, roughness: 1, side: THREE.DoubleSide }) : M.dark.clone();
    if (armored) body.side = THREE.DoubleSide;
    const accent = type === 'hero' ? M.gold : type === 'npc' ? M.gold : new THREE.MeshStandardMaterial({ color: 0x220404, emissive: 0xff1a10, emissiveIntensity: 2.5 });
    const mats = [body, M.skin, M.leather, accent, M.hair];
    const parts = [];
    const P = (g, bone, off, m, rot, scl) => parts.push({ g, bone, off, m, rot, scl });
    P(new THREE.BoxGeometry(.34, .2, .22, 2, 2, 2), 'hips', [0, 0, 0], armored ? 0 : 2);
    P(cap(.19, .26), 'spine', [0, .16, 0], 0, null, [1.2, 1, .78]); P(cap(.16, .12), 'chest', [0, .08, 0], 0, null, [1.45, .9, .85]);
    P(new THREE.CylinderGeometry(.06, .07, .12, 10), 'neck', [0, .02, 0], 1);
    for (const s of ['l', 'r']) {
      P(cap(.075, .2), s + 'UA', [0, -.15, 0], 0);
      P(cap(.065, .19), s + 'FA', [0, -.13, 0], armored ? 0 : 1);
      P(sph(.06), s + 'H', [0, -.03, 0], armored ? 2 : 1);
      P(cap(.095, .28), s + 'Th', [0, -.22, 0], armored ? 0 : 2);
      P(cap(.08, .28), s + 'Sh', [0, -.21, 0], armored ? 0 : 2);
      P(new THREE.BoxGeometry(.12, .09, .26), s + 'Ft', [0, -.04, .05], 2);
      if (armored) {
        P(sph(.135, 0, TAU, 0, PI / 2), s + 'UA', [0, .01, 0], type === 'hero' ? 3 : 0, null, [1, .85, 1.1]);
        P(sph(.085), s + 'Sh', [0, 0, .04], 0);
      }
    }
    if (armored) {
      P(new THREE.CylinderGeometry(.21, .28, .26, 18, 1, true), 'hips', [0, -.1, 0], 0);
      P(new THREE.TorusGeometry(.205, .025, 8, 28), 'spine', [0, 0, 0], 3, [PI / 2, 0, 0], [1.12, .8, 1]);
      P(new THREE.CylinderGeometry(.165, .17, .24, 20), 'head', [0, .1, 0], 0);
      P(sph(.168, 0, TAU, 0, PI / 2), 'head', [0, .22, 0], 0);
      P(new THREE.BoxGeometry(.24, .025, .04), 'head', [0, .13, .158], type === 'hero' ? 2 : 3);
      if (type === 'hero') P(new THREE.ConeGeometry(.03, .22, 6), 'head', [0, .43, 0], 3);
      if (type === 'boss') for (let k = 0; k < 5; k++) P(new THREE.ConeGeometry(.035, .22, 6), 'head', [Math.cos(k / 5 * PI) * .14, .36, Math.sin(k / 5 * PI) * .06 - .03], 3);
    } else {
      P(sph(.15), 'head', [0, .13, 0], 1, null, [.92, 1.08, 1]); P(new THREE.ConeGeometry(.03, .07, 8), 'head', [0, .1, .155], 1, [PI / 2, 0, 0]); P(sph(.03), 'head', [.15, .12, 0], 1); P(sph(.03), 'head', [-.15, .12, 0], 1);
      P(sph(.162, 0, TAU, 0, PI * .5), 'head', [0, .15, -.012], 4);
      P(new THREE.CylinderGeometry(.2, .3, .38, 18, 1, true), 'hips', [0, -.15, 0], 0);
      P(new THREE.TorusGeometry(.2, .028, 8, 28), 'hips', [0, .05, 0], 2, [PI / 2, 0, 0], [1.1, .85, 1]);
      P(new THREE.TorusGeometry(.158, .022, 8, 32), 'head', [0, .19, 0], 3, [PI / 2 - .12, 0, 0]);
    }
    const byMat = mats.map(() => []);
    const w = new V3();
    for (const p of parts) {
      const g = p.g; if (p.scl) g.scale(...p.scl); if (p.rot) { g.rotateX(p.rot[0]); g.rotateY(p.rot[1]); g.rotateZ(p.rot[2]); }
      w.setFromMatrixPosition(B[p.bone].matrixWorld); g.translate(w.x + p.off[0], w.y + p.off[1], w.z + p.off[2]);
      const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { si[i * 4] = idx[p.bone]; sw[i * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      byMat[p.m].push(g);
    }
    const geos = [], used = [];
    byMat.forEach((list, i) => { if (list.length) { geos.push(mergeGeometries(list)); used.push(mats[i]); } });
    const mesh = new THREE.SkinnedMesh(mergeGeometries(geos, true), used);
    mesh.add(B.hips); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    const root = new THREE.Group(); root.add(mesh);
    let sword = null, blade = null, shield = null;
    if (armored) {
      blade = (type === 'hero' ? M.steel : M.dark).clone(); if (type !== 'hero') blade.emissive = new THREE.Color(0xff2010), blade.emissiveIntensity = 0;
      sword = new THREE.Group(); const bm = new THREE.Mesh(swordGeo.blade, blade), gm = new THREE.Mesh(swordGeo.guard, type === 'hero' ? M.gold : M.dark);
      bm.castShadow = gm.castShadow = true; sword.add(bm, gm);
      if (type === 'boss') sword.scale.set(1.6, 1.5, 1.6);
      sword.rotation.x = PI / 2; sword.position.set(0, -.04, .02); B.rH.add(sword);
    }
    if (type === 'hero') {
      shield = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(.33, .33, .05, 36).rotateX(PI / 2), M.steel); disc.castShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.33, .025, 8, 40), M.gold);
      const emb = new THREE.Mesh(new THREE.CircleGeometry(.29, 36), new THREE.MeshStandardMaterial({ map: bannerTex, roughness: .6, metalness: .2 })); emb.position.z = .027;
      shield.add(disc, rim, emb); B.chest.add(shield);
    }
    if (opt.face) {
      const tex = new THREE.TextureLoader().load(opt.face, t => { const im = t.image, ry = .5, rx = Math.min(1, ry * im.height / im.width * .95); t.repeat.set(rx, ry); t.offset.set(.5 - rx / 2, .3); });
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(.157, .157, .25, 20, 1, true, -.85, 1.7), new THREE.MeshStandardMaterial({ map: tex, roughness: .6, side: THREE.FrontSide }));
      plate.position.set(0, .12, 0); B.head.add(plate);
    }
    return { root, mesh, B, sword, blade, shield, body };
  }

  /* ---------- procedural animation ---------- */
  const STYLES = [
    { a: { ux: -2.7, uz: -.55, fx: -.5, sy: -.6, sx: 0 }, b: { ux: -.35, uz: .55, fx: -.2, sy: .55, sx: .1 } },
    { a: { ux: -1.45, uz: -1.25, fx: -.35, sy: -.85, sx: 0 }, b: { ux: -1.35, uz: .95, fx: -.25, sy: .75, sx: 0 } },
    { a: { ux: -3.05, uz: -.1, fx: -1.0, sy: -.1, sx: -.25 }, b: { ux: -.6, uz: .1, fx: -.1, sy: 0, sx: .5 } }
  ];
  function pose(c) {
    const B = c.B, t = c.t;
    for (const k in B) B[k].rotation.set(0, 0, 0);
    B.hips.position.set(0, 1, 0);
    const s = clamp(c.speed / 4.2, 0, 1), sw = Math.sin(c.walkPh), cw = Math.cos(c.walkPh);
    B.lTh.rotation.x = -sw * .75 * s; B.rTh.rotation.x = sw * .75 * s;
    B.lSh.rotation.x = .05 + Math.max(0, cw) * 1.1 * s; B.rSh.rotation.x = .05 + Math.max(0, -cw) * 1.1 * s;
    B.lFt.rotation.x = sw * .25 * s; B.rFt.rotation.x = -sw * .25 * s;
    B.hips.position.y = 1 - Math.abs(cw) * .05 * s - .02 * s;
    B.hips.rotation.y = sw * .12 * s;
    B.spine.rotation.x = .12 * s; B.chest.rotation.y = -sw * .1 * s;
    B.chest.rotation.x = Math.sin(t * 2) * .025;
    B.lUA.rotation.set(sw * .55 * s, 0, .12); B.rUA.rotation.set(-sw * .55 * s, 0, -.12);
    B.lFA.rotation.x = -.25 - .3 * s; B.rFA.rotation.x = -.25 - .3 * s;
    B.head.rotation.y = c.look || 0;
    if (c.armed) {
      B.rUA.rotation.set(-.35 - sw * .25 * s, 0, -.25); B.rFA.rotation.x = -1.05;
      B.spine.rotation.y = -.15; B.lUA.rotation.z = .25;
    }
    if (c.shield) {
      const b = ease(c.blockAmt);
      c.shield.position.set(L(.33, .06, b), L(-.08, .04, b), L(.04, .42, b)); c.shield.rotation.set(L(.1, -.05, b), L(1.4, 0, b), L(.15, 0, b));
      B.lUA.rotation.x = L(B.lUA.rotation.x, -1.15, b); B.lUA.rotation.z = L(B.lUA.rotation.z, -.25, b); B.lFA.rotation.x = L(B.lFA.rotation.x, -1.2, b);
      B.spine.rotation.y += .2 * b; B.hips.position.y -= .06 * b;
    }
    if (c.atk) {
      const a = c.atk, p = a.t / a.dur, st = STYLES[a.style], w = a.w, sEnd = w + a.sw;
      const stance = { ux: B.rUA.rotation.x, uz: B.rUA.rotation.z, fx: B.rFA.rotation.x, sy: B.spine.rotation.y, sx: B.spine.rotation.x };
      let A, Bp, k;
      if (p < w) { A = stance; Bp = st.a; k = easeOut(p / w); }
      else if (p < sEnd) { A = st.a; Bp = st.b; k = easeOut((p - w) / a.sw); }
      else { A = st.b; Bp = stance; k = ease((p - sEnd) / (1 - sEnd)); }
      B.rUA.rotation.x = L(A.ux, Bp.ux, k); B.rUA.rotation.z = L(A.uz, Bp.uz, k); B.rFA.rotation.x = L(A.fx, Bp.fx, k);
      B.spine.rotation.y = L(A.sy, Bp.sy, k); B.spine.rotation.x = L(A.sx, Bp.sx, k);
      if (a.style === 2 && p > w) B.hips.position.y -= .12 * Math.sin(clamp((p - w) / (1 - w), 0, 1) * PI);
      B.lTh.rotation.x -= .25; B.rTh.rotation.x += .2; B.lSh.rotation.x += .2;
    }
    if (c.atk && c.atk.bow) { const p = c.atk.t / c.atk.dur, k = p < c.atk.w ? ease(p / c.atk.w) : 1 - (p - c.atk.w) / (1 - c.atk.w);
      B.lUA.rotation.set(-1.5, .2, 0); B.lFA.rotation.x = -.1; B.rUA.rotation.set(-1.45, 0, -.2 - .5 * k); B.rFA.rotation.x = -1.6 * k; B.spine.rotation.y = -.5; B.head.rotation.y = .4; }
    if (c.roll > 0) {
      const r = 1 - c.roll / .5, k = Math.sin(r * PI);
      B.hips.position.y -= .45 * k; B.spine.rotation.x += 1.1 * k; B.neck.rotation.x += .4 * k;
      B.lTh.rotation.x -= 1.4 * k; B.rTh.rotation.x -= 1.2 * k; B.lSh.rotation.x += 1.8 * k; B.rSh.rotation.x += 1.8 * k;
      B.lUA.rotation.x -= .8 * k; B.rUA.rotation.x -= .6 * k;
    }
    if (c.hitT > 0) { const h = Math.sin(clamp(c.hitT / .35, 0, 1) * PI * .5), sd = c.hitSide || 1, big = c.hitBig ? 1.8 : 1; B.spine.rotation.x -= .55 * h * big; B.spine.rotation.z += .45 * sd * h * big; B.chest.rotation.y += .5 * sd * h; B.head.rotation.x -= .45 * h * big; B.head.rotation.z += .3 * sd * h; B.lUA.rotation.z += .7 * h; B.rUA.rotation.z -= .7 * h; B.lTh.rotation.x -= .35 * h * big; B.rSh.rotation.x += .5 * h * big; B.hips.position.y -= .1 * h * big; }
    if (c.cheerT > 0) {
      const k = clamp(c.cheerT * 2, 0, 1), wv = Math.sin(t * 12 + c.ph);
      B.lUA.rotation.set(L(B.lUA.rotation.x, -.3, k), 0, L(B.lUA.rotation.z, 2.7 + wv * .2, k)); B.rUA.rotation.set(L(B.rUA.rotation.x, -.3, k), 0, L(B.rUA.rotation.z, -2.7 + wv * .2, k));
      B.lFA.rotation.x = L(B.lFA.rotation.x, -.4, k); B.rFA.rotation.x = L(B.rFA.rotation.x, -.4, k);
      B.hips.position.y += Math.abs(Math.sin(t * 7 + c.ph)) * .12 * k;
    }
    if (c.chopT > 0) { const k = (t * 1.5) % 1, up = k < .62 ? ease(k / .62) : 1 - easeOut((k - .62) / .38);
      B.rUA.rotation.set(-.3 - 2.6 * up, 0, -.12); B.lUA.rotation.set(-.3 - 2.4 * up, 0, .12); B.rFA.rotation.x = -.5 - .3 * up; B.lFA.rotation.x = -.6 - .3 * up; B.spine.rotation.x = .3 - .45 * up; B.hips.position.y -= .06 * (1 - up); }
    else if (c.carry > 0) { B.rUA.rotation.set(-.4, 0, -2.3); B.rFA.rotation.x = -1.5; B.lUA.rotation.set(-.4, 0, 2.3); B.lFA.rotation.x = -1.5; }
    if (c.talkT > 0) { B.rUA.rotation.x = -.9 + Math.sin(t * 5) * .2; B.rUA.rotation.z = -.4; B.rFA.rotation.x = -1.2; B.head.rotation.x = Math.sin(t * 6) * .06; }
    if (c.deadT >= 0) {
      const d = easeOut(clamp(c.deadT * 1.5, 0, 1));
      c.mesh.rotation.x = -d * 1.5; c.mesh.position.y = -d * .1;
      B.lUA.rotation.z = L(B.lUA.rotation.z, 1.3, d); B.rUA.rotation.z = L(B.rUA.rotation.z, -1.3, d); B.head.rotation.x = -.4 * d;
    } else { c.mesh.rotation.x = 0; c.mesh.position.y = 0; }
  }

  /* ============================================================
     ACTORS
     ============================================================ */
  const actors = [];
  function makeActor(type, opt = {}) {
    const r = buildRig(type, opt), sc = opt.scale || 1;
    r.root.scale.setScalar(sc); S.add(r.root);
    const c = Object.assign(r, { type, sc, pos: new V3(opt.x || 0, 0, opt.z || 0), vel: new V3(), face: opt.face0 || 0, speed: 0, walkPh: Math.random() * 6, t: Math.random() * 10, ph: Math.random() * 6,
      hp: opt.hp || 100, maxHp: opt.hp || 100, atk: null, blockAmt: 0, roll: 0, hitT: 0, cheerT: 0, talkT: 0, deadT: -1, stag: 0, flash: 0, armed: type !== 'npc', name: opt.name || '', look: 0 });
    actors.push(c); return c;
  }
  const hero = makeActor('hero', { z: 10, face0: PI, hp: 100 });
  hero.st = 100; hero.stDelay = 0; hero.combo = 0; hero.queued = false; hero.iframe = 0;
  // the hero's cape: cloth pinned to the shoulders, colliding with the body
  const capeMat = new THREE.MeshStandardMaterial({ map: TEX.cloth.map, normalMap: TEX.cloth.normalMap, roughnessMap: TEX.cloth.roughnessMap, color: 0x8e1410, roughness: 1, side: THREE.DoubleSide });
  const cape = new Cloth(9, 12, .62, 1.12, capeMat);
  for (let i = 0; i < cape.c; i++) cape.pin[i] = 1;
  S.add(cape.mesh);
  const tmpA = new V3(), tmpB = new V3(), tmpC = new V3(), tmpD = new V3();
  const shoulderPts = () => { hero.B.chest.updateWorldMatrix(true, false); tmpA.set(.19, .24, -.17).applyMatrix4(hero.B.chest.matrixWorld); tmpB.set(-.19, .24, -.17).applyMatrix4(hero.B.chest.matrixWorld); };
  shoulderPts(); cape.place((i, j, v) => v.lerpVectors(tmpA, tmpB, i / (cape.c - 1)).add(tmpC.set(0, -j * cape.sy, -.05)));

  const NPC_COLORS = [0x2e4a7a, 0x7a2e2e, 0x2f6a44, 0x6a4a1e, 0x5a2e6a, 0x1f5f66, 0x8a5a20, 0x44506a, 0x7a3a5a, 0x3a5a2a, 0x6a2a1a, 0x2a3a6a, 0x5a5a2a, 0x2a6a5a, 0x6a3a2a, 0x3a2a6a, 0x7a6a3a];
  const npcs = PEOPLE.map((p, i) => {
    let a = i / PEOPLE.length * TAU + .2; if (Math.abs(((a - GATE + PI) % TAU + TAU) % TAU - PI) < .4) a += .6;
    const r = 19 + (i % 2) * 2.5, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const c = makeActor('npc', { x, z, color: NPC_COLORS[i % NPC_COLORS.length], face: p.src, name: p.name, scale: .96 + hash(i, 2, 2) * .1 });
    c.person = p; c.line = LINES[i % LINES.length]; c.home = new V3(x, 0, z); c.target = c.home.clone(); c.wait = Math.random() * 3; c.mode = 'wander';
    c.safe = new V3(Math.cos(a) * 21, 0, Math.sin(a) * 21); c.talked = false; c.face = Math.atan2(-x, -z);
    return c;
  });

  // the pickaxe: procedural handle and double head
  const pickGeo = { h: new THREE.CylinderGeometry(.022, .028, .9, 8).translate(0, .32, 0), k: mergeGeometries([new THREE.ConeGeometry(.045, .34, 8).rotateZ(-PI / 2 - .25).translate(.19, .74, 0), new THREE.ConeGeometry(.045, .34, 8).rotateZ(PI / 2 + .25).translate(-.19, .74, 0), new THREE.BoxGeometry(.1, .12, .1).translate(0, .76, 0)]) };
  function makePick() { const g = new THREE.Group(), a = new THREE.Mesh(pickGeo.h, M.wood), b = new THREE.Mesh(pickGeo.k, M.steel); a.castShadow = b.castShadow = true; g.add(a, b); g.rotation.x = PI / 2; g.position.set(0, -.04, .02); return g; }
  hero.pick = makePick(); hero.B.rH.add(hero.pick); hero.pick.visible = false; hero.tool = 'sword';
  const logsG = mergeGeometries([0, 1, 2].map(k => new THREE.CylinderGeometry(.07, .07, .95, 7).rotateZ(PI / 2).translate(0, (k === 2 ? .11 : 0), (k === 1 ? .13 : k === 2 ? .065 : 0))));
  const stoneG = new THREE.IcosahedronGeometry(.19, 1);
  npcs.forEach(n => {
    n.pick = makePick(); n.B.rH.add(n.pick); n.pick.visible = false;
    n.cW = new THREE.Mesh(logsG, M.wood); n.cW.position.set(0, .3, -.2); n.cW.castShadow = true; n.cW.visible = false; n.B.chest.add(n.cW);
    n.cS = new THREE.Mesh(stoneG, M.wall); n.cS.position.set(0, .32, -.22); n.cS.castShadow = true; n.cS.visible = false; n.B.chest.add(n.cS);
    n.job = null; n.task = 'go'; n.carry = 0; n.node = null; n.chopT = 0; n.lastPh = 0;
  });

  /* ---------- particles: sparks, leaves, slash trail ---------- */
  const SPK = 260, spkGeo = new THREE.BufferGeometry(), spkPos = new Float32Array(SPK * 3), spkVel = new Float32Array(SPK * 3), spkLife = new Float32Array(SPK), spkCol = new Float32Array(SPK * 3);
  spkGeo.setAttribute('position', new THREE.BufferAttribute(spkPos, 3)); spkGeo.setAttribute('color', new THREE.BufferAttribute(spkCol, 3));
  const sparks = new THREE.Points(spkGeo, new THREE.PointsMaterial({ size: .16, map: soft, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; S.add(sparks); let spkI = 0;
  function burst(p, n, col, spd = 6) { const c = new THREE.Color(col); for (let k = 0; k < n; k++) { const i = (spkI++ % SPK); spkPos.set([p.x, p.y, p.z], i * 3); const th = Math.random() * TAU, ph = Math.acos(Math.random() * 2 - 1), v = spd * (.4 + Math.random()); spkVel.set([Math.sin(ph) * Math.cos(th) * v, Math.abs(Math.cos(ph)) * v * .8 + 1, Math.sin(ph) * Math.sin(th) * v], i * 3); spkLife[i] = .4 + Math.random() * .4; spkCol.set([c.r, c.g, c.b], i * 3); } }
  // leaves: instanced, tumbling in the wind
  const leafShape = new THREE.Shape(); leafShape.moveTo(0, -.5); leafShape.bezierCurveTo(.45, -.2, .4, .35, 0, .6); leafShape.bezierCurveTo(-.4, .35, -.45, -.2, 0, -.5);
  const NL = LOW ? 140 : 320, leaves = new THREE.InstancedMesh(new THREE.ShapeGeometry(leafShape, 4).scale(.13, .13, .13), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8 }), NL);
  const leafD = [], dummy = new THREE.Object3D();
  for (let i = 0; i < NL; i++) { leafD.push({ p: new V3((Math.random() - .5) * 70, Math.random() * 16, (Math.random() - .5) * 70), ax: new V3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(), a: Math.random() * 6, s: 1 + Math.random() * 2.5, f: .6 + Math.random() * .8 }); const h = Math.random(); leaves.setColorAt(i, new THREE.Color().setHSL(h < .6 ? .06 + h * .07 : .2, .75, .38 + Math.random() * .15)); }
  leaves.frustumCulled = false; leaves.castShadow = true; S.add(leaves);
  // sword slash trail
  const TR = 14, trGeo = new THREE.BufferGeometry(), trPos = new Float32Array(TR * 2 * 3), trCol = new Float32Array(TR * 2 * 3), trIdx = [];
  for (let i = 0; i < TR - 1; i++) { const a = i * 2; trIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  trGeo.setIndex(trIdx); trGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3)); trGeo.setAttribute('color', new THREE.BufferAttribute(trCol, 3));
  const trail = new THREE.Mesh(trGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  trail.frustumCulled = false; S.add(trail); const trSamples = [];

  /* ---------- post-processing ---------- */
  const comp = new EffectComposer(R);
  comp.addPass(new RenderPass(S, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .42, .55, .86); comp.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uFlash: { value: 0 }, uHurt: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D tDiffuse;uniform float uFlash,uHurt;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);float l=dot(c.rgb,vec3(.299,.587,.114));c.rgb=mix(vec3(l),c.rgb,1.1)*vec3(1.04,1.,.93);vec2 d=vUv-.5;float v=1.-dot(d,d)*.9;c.rgb*=v;c.rgb=mix(c.rgb,vec3(l*1.2,l*.3,l*.2),uHurt*.5*(1.-v+.3));c.rgb+=uFlash*vec3(1.,.86,.62);gl_FragColor=c;}'
  });
  comp.addPass(grade); comp.addPass(new OutputPass());
  function resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; R.setSize(w, h, false); comp.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  resize(); addEventListener('resize', resize);

  /* ============================================================
     INPUT
     ============================================================ */
  const key = {}, joy = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
  let camYaw = PI * .0, camPitch = .32, camDist = touch ? 6.8 : 6.2, blockHeld = false;
  addEventListener('keydown', e => { if (!running) return; const k = e.key.toLowerCase(); key[k] = true; if (k === ' ') { e.preventDefault(); doRoll(); } if (k === 'j') doAttack(); if (k === 'k') blockHeld = true; if (k === 'e') doTalk(); if (k === 'b') build(); });
  addEventListener('keyup', e => { const k = e.key.toLowerCase(); key[k] = false; if (k === 'k') blockHeld = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  const drags = new Map();
  canvas.addEventListener('pointerdown', e => {
    canvas.focus();
    if (e.pointerType === 'mouse' && e.button === 2) { blockHeld = true; return; }
    drags.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: 0, mouse: e.pointerType === 'mouse' }); canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => { const d = drags.get(e.pointerId); if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy); camYaw -= dx * .0065; camPitch = clamp(camPitch + dy * .004, .05, 1.0); });
  const endDrag = e => { if (e.pointerType === 'mouse' && e.button === 2) { blockHeld = false; return; } const d = drags.get(e.pointerId); if (d && d.mouse && d.moved < 8) doAttack(); drags.delete(e.pointerId); };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  const joyEl = $('joy'), ring = joyEl.querySelector('.ring'), knob = joyEl.querySelector('.knob');
  joyEl.addEventListener('pointerdown', e => { joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; const r = joyEl.getBoundingClientRect(); ring.style.left = (e.clientX - r.left) + 'px'; ring.style.top = (e.clientY - r.top) + 'px'; ring.style.opacity = 1; joyEl.setPointerCapture(e.pointerId); });
  joyEl.addEventListener('pointermove', e => { if (e.pointerId !== joy.id) return; let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const l = Math.hypot(dx, dy), m = 50; if (l > m) { dx *= m / l; dy *= m / l; } joy.x = dx / m; joy.y = dy / m; knob.style.transform = `translate(${dx}px,${dy}px)`; });
  const joyEnd = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; ring.style.opacity = 0; };
  joyEl.addEventListener('pointerup', joyEnd); joyEl.addEventListener('pointercancel', joyEnd);
  const pad = (id, down, up) => { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('dn'); el.setPointerCapture(e.pointerId); down(); }); const u = () => { el.classList.remove('dn'); up && up(); }; el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); };
  pad('pAtk', () => doAttack()); pad('pBlk', () => blockHeld = true, () => blockHeld = false); pad('pRol', () => doRoll()); pad('pTalk', () => doTalk());

  /* ============================================================
     GAME STATE
     ============================================================ */
  let phase = 'prologue', wave = 0, waveQueue = [], spawnT = 0, restT = 0, hitStop = 0, shake = 0, flash = 0, hurt = 0, running = true, talkCount = 0, nearNpc = null, dlgT = 0, boss = null, endT = -1;
  const enemies = [];
  const WAVES = [
    { raider: 3, runner: 2 },
    { raider: 4, runner: 4 },
    { raider: 4, runner: 3, archer: 3 },
    { raider: 5, runner: 4, archer: 3, brute: 1 },
    { raider: 5, runner: 6, archer: 4, brute: 2 },
    { boss: 1, raider: 5, runner: 5, archer: 4, brute: 2 }
  ];
  const WNAME = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];
  function setObj(k, t, skip) { $('objK').textContent = k; $('objT').textContent = t; $('skipBtn').style.display = skip ? '' : 'none'; }
  function banner(t, s) { const b = $('banner'); $('banT').textContent = t; $('banS').textContent = s || ''; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }
  function say(c, text, kicker) { $('dlgImg').src = c.person.src; $('dlgN').textContent = c.name; $('dlgP').textContent = text; $('dlgK').textContent = kicker || 'SHILANGER'; $('dlg').classList.add('on'); dlgT = 4.8; }
  $('skipBtn').addEventListener('click', () => { if (phase === 'village') startWave(); });
  function startWave() {
    if (wave >= WAVES.length) return;
    phase = 'wave'; const w = WAVES[wave]; waveQueue = [];
    for (const k in w) if (k !== 'boss') for (let i = 0; i < w[k]; i++) waveQueue.push(k);
    for (let i = waveQueue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [waveQueue[i], waveQueue[j]] = [waveQueue[j], waveQueue[i]]; }
    if (w.boss) waveQueue.splice(Math.min(3, waveQueue.length), 0, 'boss');
    spawnT = 1.2; sfx('horn'); banner(w.boss ? 'The Hollow King' : 'Wave ' + WNAME[wave], w.boss ? 'MALAKAR AND HIS WHOLE LEGION' : w.brute ? 'BRUTES ARE COMING' : w.archer ? 'WATCH FOR ARCHERS' : 'THE SHADOW LEGION ATTACKS');
    $('waveLbl').textContent = 'WAVE ' + (wave + 1) + ' OF ' + WAVES.length;
    npcs.forEach(n => n.mode = 'safe');
  }
  function spawn(kind) {
    const gate = kind === 'boss' ? 0 : Math.floor(Math.random() * 3), ga = [GATE, GATE + 1.3, GATE - 1.3][gate], gr = WALL - 3 - Math.random() * 2;
    const x = Math.cos(ga) * gr + (Math.random() - .5) * 4, z = Math.sin(ga) * gr + (Math.random() - .5) * 4, K = KIND[kind];
    const e = makeActor(kind === 'boss' ? 'boss' : 'raider', { x, z, hp: K.hp, scale: K.sc, name: K.name });
    if (K.col) e.body.color.setHex(K.col);
    if (kind === 'archer') { e.sword.visible = false; e.bow = new THREE.Mesh(bowGeo, M.wood); e.bow.rotation.set(0, PI / 2, 0); e.bow.position.set(0, -.05, 0); e.bow.castShadow = true; e.B.lH.add(e.bow); }
    e.kind = kind; e.state = 'march'; e.cool = 1 + Math.random(); e.side = Math.random() < .5 ? 1 : -1; e.token = false;
    enemies.push(e); if (kind === 'boss') { boss = e; $('bossBar').classList.add('on'); }
    burst(tmpA.set(x, 1, z), 30, 0x8a1020, 4);
  }
  function aliveEnemies() { return enemies.filter(e => e.deadT < 0); }
  const fwd = c => tmpD.set(Math.sin(c.face), 0, Math.cos(c.face));

  let AC = null;
  function clash(kind) {
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
      const t = AC.currentTime, out = AC.createGain(); out.gain.setValueAtTime(kind === 'swing' ? .18 : .5, t); out.gain.exponentialRampToValueAtTime(.001, t + (kind === 'swing' ? .25 : kind === 'block' ? 1.1 : .5)); out.connect(dest());
      if (kind !== 'swing') [523, 1187, 1873, 2649, 3511].forEach((f, i) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f * (kind === 'block' ? 1.25 : .8) * (0.97 + Math.random() * .06); g.gain.value = .5 / (i + 1); o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.2); });
      const len = AC.sampleRate * .25, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, kind === 'swing' ? 1 : 4);
      const n = AC.createBufferSource(), bf = AC.createBiquadFilter(); n.buffer = buf; bf.type = kind === 'swing' ? 'bandpass' : 'highpass'; bf.frequency.value = kind === 'swing' ? 900 : 2500; n.connect(bf); bf.connect(out); n.start(t);
    } catch (e) { }
  }
  /* ============================================================
     JOLT PHYSICS: destructible brick walls, crates and barrels (WebAssembly)
     ============================================================ */
  const PHYS = { bodies: [] };
  if (Jolt) { try {
    const settings = new Jolt.JoltSettings();
    const ofl = new Jolt.ObjectLayerPairFilterTable(2); ofl.EnableCollision(0, 1); ofl.EnableCollision(1, 1);
    const bpi = new Jolt.BroadPhaseLayerInterfaceTable(2, 2); bpi.MapObjectToBroadPhaseLayer(0, new Jolt.BroadPhaseLayer(0)); bpi.MapObjectToBroadPhaseLayer(1, new Jolt.BroadPhaseLayer(1));
    settings.mObjectLayerPairFilter = ofl; settings.mBroadPhaseLayerInterface = bpi;
    settings.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(bpi, 2, ofl, 2);
    PHYS.jolt = new Jolt.JoltInterface(settings); Jolt.destroy(settings);
    PHYS.bi = PHYS.jolt.GetPhysicsSystem().GetBodyInterface(); PHYS.v = new Jolt.Vec3(0, 0, 0);
    const bi = PHYS.bi;
    const add = (shape, x, y, z, ry, dyn, mesh, i) => {
      const cs = new Jolt.BodyCreationSettings(shape, new Jolt.RVec3(x, y, z), new Jolt.Quat(0, Math.sin(ry / 2), 0, Math.cos(ry / 2)), dyn ? Jolt.EMotionType_Dynamic : Jolt.EMotionType_Static, dyn ? 1 : 0);
      cs.mFriction = .75; cs.mRestitution = .12; const b = bi.CreateBody(cs); Jolt.destroy(cs); bi.AddBody(b.GetID(), Jolt.EActivation_DontActivate);
      if (dyn) { PHYS.bodies.push({ b, id: b.GetID(), mesh, i, x, y, z }); nodeD.position.set(x, y, z); nodeD.quaternion.set(0, Math.sin(ry / 2), 0, Math.cos(ry / 2)); nodeD.scale.setScalar(1); nodeD.updateMatrix(); mesh.setMatrixAt(i, nodeD.matrix); }
    };
    add(new Jolt.BoxShape(new Jolt.Vec3(60, .5, 60), .05, null), 0, -.44, 0, 0, false);
    const spots = { brick: [], crate: [], barrel: [] };
    [.3, PI - .3, -.95, -PI + .95].forEach(a => { const cx = Math.cos(a) * 12.6, cz = Math.sin(a) * 12.6, tx = -Math.sin(a), tz = Math.cos(a), ry = -Math.atan2(tz, tx);
      for (let j = 0; j < 6; j++) for (let i = 0; i < 5; i++) { if (j % 2 && i === 4) continue; const o = (i - 2 + (j % 2 ? .5 : 0)) * .62; spots.brick.push([cx + tx * o, .06 + .155 + j * .31, cz + tz * o, ry]); } });
    [PI / 2 - .55, PI / 2 + .55].forEach(a => { const cx = Math.cos(a) * 13, cz = Math.sin(a) * 13, tx = -Math.sin(a), tz = Math.cos(a), ry = -Math.atan2(tz, tx);
      [[-1, 0], [0, 0], [1, 0], [-.5, 1], [.5, 1], [0, 2]].forEach(([o, j]) => spots.crate.push([cx + tx * o * .74, .06 + .35 + j * .71, cz + tz * o * .74, ry + (Math.random() - .5) * .2])); });
    [-PI / 2 - .5, -PI / 2 + .5].forEach(a => { const cx = Math.cos(a) * 11.5, cz = Math.sin(a) * 11.5; [[0, 0], [.64, 0], [0, .64], [.64, .64]].forEach(([dx, dz]) => spots.barrel.push([cx + dx, .06 + .45, cz + dz, Math.random() * 3])); });
    const barrelM = new THREE.MeshStandardMaterial({ map: TEX.wood.map, normalMap: TEX.wood.normalMap, roughnessMap: TEX.wood.roughnessMap, color: 0x9a6a3a, roughness: 1 });
    const defs = { brick: [(g => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * .22 + Math.random() * .0, u.getY(i) * .12); return g; })(new THREE.BoxGeometry(.6, .3, .3)), M.wall, new Jolt.BoxShape(new Jolt.Vec3(.3, .15, .15), .02, null)], crate: [new THREE.BoxGeometry(.7, .7, .7), M.wood, new Jolt.BoxShape(new Jolt.Vec3(.35, .35, .35), .03, null)], barrel: [new THREE.CylinderGeometry(.3, .3, .9, 16), barrelM, new Jolt.CylinderShape(.45, .3, .03, null)] };
    for (const k in spots) { const [g, m, sh] = defs[k], im = new THREE.InstancedMesh(g, m, spots[k].length); im.castShadow = im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; S.add(im); spots[k].forEach(([x, y, z, ry], i) => add(sh, x, y, z, ry, true, im, i)); }
    console.log('Jolt Physics: ' + PHYS.bodies.length + ' rigid bodies');
  } catch (e) { console.warn('Jolt setup failed', e); PHYS.jolt = null; } }
  function kick(p, vx, vy, vz) { PHYS.v.Set(vx, vy, vz); PHYS.bi.AddLinearVelocity(p.id, PHYS.v); PHYS.v.Set((Math.random() - .5) * 6, (Math.random() - .5) * 6, (Math.random() - .5) * 6); PHYS.bi.SetAngularVelocity(p.id, PHYS.v); PHYS.bi.ActivateBody(p.id); }
  function physBlast(c, radius, power, dir) {
    if (!PHYS.jolt) return;
    for (const p of PHYS.bodies) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d > radius) continue; const f = power * (1 - d / radius * .6), nx = dx / (d || 1), nz = dz / (d || 1); kick(p, (nx + (dir ? dir.x : 0)) * f, f * .45 + 1.5, (nz + (dir ? dir.z : 0)) * f); }
  }
  function physStep(dt) {
    if (!PHYS.jolt) return;
    for (const c of actors) { if (c.deadT >= 0) continue; const sp = Math.hypot(c.vel.x, c.vel.z); if (sp < .6) continue;
      for (const p of PHYS.bodies) { if (p.y > 1.8) continue; const dx = p.x - c.pos.x, dz = p.z - c.pos.z, d = Math.hypot(dx, dz); if (d < .7 * c.sc && d > .01 && !p.kt) { p.kt = .25; kick(p, c.vel.x * .9 + dx / d * 1.5, 1.2, c.vel.z * .9 + dz / d * 1.5); } } }
    PHYS.jolt.Step(clamp(dt, 1 / 240, 1 / 30), 1);
    for (const p of PHYS.bodies) {
      if (p.kt > 0) p.kt -= dt;
      if (!PHYS.bi.IsActive(p.id)) continue;
      const ps = p.b.GetPosition(), q = p.b.GetRotation(); p.x = ps.GetX(); p.y = ps.GetY(); p.z = ps.GetZ();
      nodeD.position.set(p.x, p.y, p.z); nodeD.quaternion.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW()); nodeD.scale.setScalar(p.y < -3 ? .0001 : 1); nodeD.updateMatrix();
      p.mesh.setMatrixAt(p.i, nodeD.matrix); p.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  /* ---------- fire explosions: additive fireball, smoke and shockwave ---------- */
  const booms = [];
  { const fm = new THREE.SpriteMaterial({ map: soft, color: 0xff9a40, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), rm = new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) { const f = new THREE.Sprite(fm.clone()), c = new THREE.Sprite(fm.clone()), r = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 48).rotateX(-PI / 2), rm.clone()); c.material.color.set(0xfff2c8); [f, c, r].forEach(o => { o.visible = false; S.add(o); }); booms.push({ f, c, r, t: 1, s: 1 }); } }
  let boomI = 0;
  function boom(p, s) { const b = booms[boomI++ % booms.length]; b.t = 0; b.s = s; b.f.position.copy(p); b.c.position.copy(p); b.r.position.set(p.x, groundH(p.x, p.z) + .15, p.z); [b.f, b.c, b.r].forEach(o => o.visible = true); burst(p, Math.round(30 * s), 0xff7a20, 7 * s); }
  function updateBooms(dt) { for (const b of booms) { if (b.t >= 1) continue; b.t = Math.min(1, b.t + dt * 1.6); const e = easeOut(b.t), k = 1 - b.t; b.f.scale.setScalar(b.s * (1 + e * 5)); b.f.material.opacity = k * k; b.c.scale.setScalar(b.s * (.6 + e * 2)); b.c.material.opacity = Math.max(0, 1 - b.t * 3); b.r.scale.setScalar(b.s * (.5 + e * 9)); b.r.material.opacity = k * .8; if (b.t >= 1) [b.f, b.c, b.r].forEach(o => o.visible = false); } }

  /* ============================================================
     RECAST NAVIGATION: a navmesh over the village for enemies and villagers
     ============================================================ */
  let NAV = null;
  function buildNav() {
    if (!RC) return;
    try {
      const t0 = performance.now(), pos = [], idx = [], N = 62, S2 = N + 1;
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = -62 + i * 2, z = -62 + j * 2; pos.push(x, groundH(x, z), z); }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * S2 + i, b = a + 1, c = a + S2, d = c + 1; idx.push(a, c, b, b, c, d); }
      for (const o of obstacles) { if (o.r <= 0 || Math.hypot(o.x, o.z) > 62) continue; const y0 = groundH(o.x, o.z) - .5, y1 = y0 + 2, r = o.r, v = pos.length / 3;
        [[-r, -r], [r, -r], [r, r], [-r, r]].forEach(([dx, dz]) => pos.push(o.x + dx, y0, o.z + dz)); [[-r, -r], [r, -r], [r, r], [-r, r]].forEach(([dx, dz]) => pos.push(o.x + dx, y1, o.z + dz));
        for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; idx.push(v + k, v + k2, v + 4 + k2, v + k, v + 4 + k2, v + 4 + k); }
        idx.push(v + 4, v + 5, v + 6, v + 4, v + 6, v + 7); }
      const r = RC.G.generateSoloNavMesh(pos, idx, { cs: .4, ch: .2, walkableSlopeAngle: 40, walkableHeight: 10, walkableClimb: 3, walkableRadius: 1, maxEdgeLen: 24, maxSimplificationError: 1.3, minRegionArea: 8, mergeRegionArea: 20, maxVertsPerPoly: 6, detailSampleDist: 6, detailSampleMaxError: 1 });
      if (!r.success) throw new Error(r.error || 'navmesh failed');
      const old = NAV; NAV = { m: r.navMesh, q: new RC.R.NavMeshQuery(r.navMesh) }; actors.forEach(c => c.nav = null);
      if (old) try { old.q.destroy(); old.m.destroy(); } catch (e) { }
      console.log('Recast navmesh built in ' + Math.round(performance.now() - t0) + ' ms');
    } catch (e) { console.warn('navmesh', e); }
  }
  const navExt = { x: 3, y: 4, z: 3 };
  function navDir(c, target, out) {
    if (!NAV) return out.copy(target);
    const p = c.nav || (c.nav = { pts: [], i: 0, tx: 1e9, tz: 1e9, time: -9 });
    if (Math.hypot(target.x - p.tx, target.z - p.tz) > 1.5 || T - p.time > 2.5 || p.i >= p.pts.length) {
      let res_ = null; try { res_ = NAV.q.computePath({ x: c.pos.x, y: groundH(c.pos.x, c.pos.z), z: c.pos.z }, { x: target.x, y: groundH(target.x, target.z), z: target.z }, { halfExtents: navExt }); } catch (e) { }
      p.pts = res_ && res_.success ? res_.path.map(v => new V3(v.x, 0, v.z)) : []; p.i = 1; p.tx = target.x; p.tz = target.z; p.time = T;
    }
    while (p.i < p.pts.length - 1 && Math.hypot(p.pts[p.i].x - c.pos.x, p.pts[p.i].z - c.pos.z) < .8) p.i++;
    return p.i < p.pts.length ? out.copy(p.pts[p.i]) : out.copy(target);
  }
  const tmpW = new V3(), tmpW2 = new V3();

  /* ---------- the Shadow Legion: raiders, runners, brutes, archers ---------- */
  const KIND = {
    raider: { name: 'Shadow Raider', hp: 60, sc: 1, spd: 1, reach: 2.1, dmg: 12, dur: .95, w: .52, col: null, loot: ['wood', 2] },
    runner: { name: 'Shadow Runner', hp: 34, sc: .86, spd: 1.55, reach: 1.9, dmg: 7, dur: .7, w: .45, col: 0x2a3550, loot: ['wood', 2] },
    brute: { name: 'Shadow Brute', hp: 170, sc: 1.42, spd: .72, reach: 2.7, dmg: 26, dur: 1.3, w: .62, col: 0x5a2420, loot: ['stone', 6] },
    archer: { name: 'Shadow Archer', hp: 45, sc: .95, spd: 1.05, reach: 2, dmg: 9, dur: 1.1, w: .72, col: 0x2a3a24, loot: ['wood', 3] },
    boss: { name: 'Malakar', hp: 420, sc: 1.38, spd: 1, reach: 2.9, dmg: 22, dur: 1, w: .5, col: null, loot: ['stone', 12] }
  };
  const bowGeo = mergeGeometries([new THREE.TorusGeometry(.38, .022, 6, 20, PI * .9).rotateZ(PI * .05 - PI / 2), new THREE.CylinderGeometry(.004, .004, .74, 4)]);
  // arrows: enemy arrows hurt the knight; golden castle arrows hunt the Legion
  const arrows = [], arrowGeo = mergeGeometries([new THREE.CylinderGeometry(.015, .015, .8, 5).rotateX(PI / 2), new THREE.ConeGeometry(.04, .14, 6).rotateX(PI / 2).translate(0, 0, .45)]);
  const arrowM = [new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: .8 }), new THREE.MeshStandardMaterial({ color: 0xffc060, emissive: 0xff9a20, emissiveIntensity: 2.2 })];
  function shoot(from, to, friendly, lead) {
    let a = arrows.find(x => x.life <= 0); if (!a) { if (arrows.length > 40) return; a = { m: new THREE.Mesh(arrowGeo, arrowM[0]), p: new V3(), v: new V3(), life: 0 }; a.m.castShadow = true; S.add(a.m); arrows.push(a); }
    a.m.material = arrowM[friendly ? 1 : 0]; a.friendly = friendly; a.p.copy(from); a.stuck = 0;
    const tgt = tmpB.copy(to); if (lead) tgt.addScaledVector(lead, from.distanceTo(to) / 24);
    const dist = from.distanceTo(tgt), tFly = dist / 24; a.v.subVectors(tgt, from).divideScalar(tFly); a.v.y += 4 * tFly * .5; a.life = 4; a.m.visible = true; a.src = { pos: from.clone() };
  }
  function updateArrows(dt) {
    for (const a of arrows) {
      if (a.life <= 0) continue; a.life -= dt;
      if (a.stuck) { if (a.life <= 0) a.m.visible = false; continue; }
      a.v.y -= 4 * dt; a.p.addScaledVector(a.v, dt); a.m.position.copy(a.p); a.m.lookAt(tmpA.copy(a.p).add(a.v));
      if (a.friendly) { for (const e of enemies) { if (e.deadT >= 0) continue; if (Math.hypot(e.pos.x - a.p.x, e.pos.z - a.p.z) < .6 * e.sc && a.p.y < e.root.position.y + 2 * e.sc) { e.hp -= 22; e.flash = .14; e.hitT = .3; burst(a.p, 14, 0xffc060, 4); a.life = 0; a.m.visible = false; if (e.hp <= 0) killEnemy(e); break; } } }
      else if (hero.deadT < 0 && Math.hypot(hero.pos.x - a.p.x, hero.pos.z - a.p.z) < .55 && a.p.y < hero.root.position.y + 2) { a.src.pos.copy(a.p).sub(a.v); damageHero(9, a.src); a.life = 0; a.m.visible = false; continue; }
      if (a.p.y < groundH(a.p.x, a.p.z)) { a.stuck = 1; a.life = 2.5; }
    }
  }
  let towerT = 2;
  function castleDefense(dt) {
    if (phase !== 'wave' || level < 2) return; towerT -= dt; if (towerT > 0) return;
    towerT = Math.max(.45, 2.2 - level * .35);
    let best = null, bd = 34; for (const e of enemies) { if (e.deadT >= 0) continue; const d = Math.hypot(e.pos.x - SITE.x, e.pos.z - SITE.z); if (d < bd) { bd = d; best = e; } }
    if (!best) return;
    const tw = level >= 4 ? [[-8, -8], [8, -8], [-8, 8], [8, 8]][Math.floor(Math.random() * 4)] : [0, 0];
    shoot(tmpC.set(SITE.x + tw[0], castle.position.y + (level >= 4 ? 7.5 : level >= 3 ? 10 : 6), SITE.z + tw[1]), tmpA.set(best.pos.x, best.root.position.y + 1.1 * best.sc, best.pos.z), true, best.vel);
    if (Math.hypot(best.pos.x - hero.pos.x, best.pos.z - hero.pos.z) < 25) sfx('swing', .5);
  }
  // loot orbs: golden health orbs dropped by the Legion
  const orbs = [], orbM = new THREE.SpriteMaterial({ map: soft, color: 0xffd070, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  function dropOrb(p) { const s = new THREE.Sprite(orbM); s.scale.setScalar(.9); S.add(s); orbs.push({ s, p: p.clone(), t: 0 }); }
  function updateOrbs(dt) {
    for (let i = orbs.length - 1; i >= 0; i--) { const o = orbs[i]; o.t += dt; o.s.position.set(o.p.x, groundH(o.p.x, o.p.z) + .7 + Math.sin(o.t * 4) * .15, o.p.z); o.s.scale.setScalar(.8 + Math.sin(o.t * 6) * .12);
      const d = Math.hypot(o.p.x - hero.pos.x, o.p.z - hero.pos.z); if (d < 4) o.p.lerp(tmpA.set(hero.pos.x, 0, hero.pos.z), clamp(dt * (5 - d) * 1.5, 0, 1));
      if (d < 1 || o.t > 25) { if (d < 1) { hero.hp = Math.min(100, hero.hp + 18); popup('+18 Health', tmpA.set(hero.pos.x, hero.root.position.y + 2.2, hero.pos.z), 'hp'); sfx('coin'); } S.remove(o.s); orbs.splice(i, 1); } }
  }
  // combos and kill streaks
  let combo = 0, comboT = 0, streak = 0, streakT = 0;
  function streakMsg(t) { const el = $('streak'); el.textContent = t; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
  function addCombo() { combo++; comboT = 2.6; const el = $('combo'); el.innerHTML = `<b>${combo}</b><small>HIT COMBO</small>`; el.classList.toggle('on', combo >= 3); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  function killEnemy(e) {
    if (e.deadT >= 0) return; e.hp = 0; e.deadT = 0; e.token = false; e.atk = null;
    boom(tmpA.copy(e.pos).setY(e.root.position.y + 1), e.kind === 'boss' ? 2.2 : e.kind === 'brute' ? 1.4 : .8); physBlast(e.pos, 3, 7);
    npcs.forEach(n => n.cheerT = 1.6 + Math.random());
    const K = KIND[e.kind]; addRes(K.loot[0], K.loot[1], tmpA.set(e.pos.x, e.root.position.y + 2.4 * e.sc, e.pos.z), false);
    if (Math.random() < (e.kind === 'brute' ? .9 : .3)) dropOrb(e.pos);
    streak = streakT > 0 ? streak + 1 : 1; streakT = 2.4;
    if (streak >= 2) streakMsg(['', '', 'Double Kill', 'Triple Kill', 'Multi Kill', 'Rampage'][Math.min(streak, 5)] || 'Unstoppable');
    if (streak >= 5) streakMsg('Unstoppable');
  }
  function updateCombo(dt) { comboT -= dt; if (comboT <= 0 && combo) { combo = 0; $('combo').classList.remove('on'); } streakT -= dt; }

  /* ---------- castle economy: wood, stone, villagers at work ---------- */
  let level = 0, rising = null, buildCam = 0, cineK = 0, fireworks = 0, resT = 0;
  const res = { wood: 0, stone: 0 };
  const JOBLINE = { wood: 'Every log I haul makes the castle taller. Keep chopping, knight.', stone: 'Stone from the rocks. Our walls will never fall.' };
  function canBuild() { const c = CASTLE[level]; return !!c && res.wood >= c.wood && res.stone >= c.stone; }
  function build() {
    if (!canBuild() || rising || phase === 'wave' || phase === 'end' || phase === 'prologue') return;
    const c = CASTLE[level]; res.wood -= c.wood; res.stone -= c.stone;
    const g = stageG[level]; g.visible = true; g.scale.set(1, .001, 1);
    rising = { g, k: 0, idx: level, old: level === 2 ? stageG[1] : level === 3 ? stageG[0] : null, ob: stageOb[level], oldOb: level === 2 ? stageOb[1] : level === 3 ? stageOb[0] : null };
    level++; buildCam = 3.8; banner(c.name, 'THE SHILANGERS RAISE YOUR CASTLE');
    say(npcs[Math.floor(Math.random() * npcs.length)], c.line, 'MASTER BUILDER');
    assignJobs(); updateResHud();
  }
  $('buildBtn').addEventListener('click', build); $('game').appendChild($('buildBtn'));
  function assignJobs() {
    const nW = level === 0 ? 3 : Math.min(npcs.length, 3 + level * 3);
    npcs.forEach((n, i) => {
      const was = n.job; n.job = i < nW ? (level >= 2 && i % 3 === 1 ? 'stone' : 'wood') : null;
      if (n.job !== was) { n.task = 'go'; n.carry = 0; n.node = null; }
      if (n.job && n.mode === 'wander') n.mode = 'work'; if (!n.job && n.mode === 'work') n.mode = 'wander';
    });
  }
  function nearNode(maxD) { let best = null, bd = maxD; for (const n of nodes) { if (n.gone || n.felling || n.dying || n.growing) continue; const d = Math.hypot(n.x - hero.pos.x, n.z - hero.pos.z) - (n.kind === 'stone' ? n.s * 1.1 : .4); if (d < bd) { bd = d; best = n; } } return best; }
  function nodeFor(w) { const list = nodes.filter(n => n.kind === w.job && !n.gone && !n.felling && !n.dying && !n.growing).sort((a, b) => Math.hypot(a.x - w.pos.x, a.z - w.pos.z) - Math.hypot(b.x - w.pos.x, b.z - w.pos.z)); return list[Math.floor(Math.random() * Math.min(3, list.length))] || null; }
  const pops = [];
  function popup(text, p, kind) { const el = document.createElement('div'); el.className = 'pop ' + kind; el.textContent = text; tagLayer.appendChild(el); pops.push({ el, p: p.clone(), t: 0 }); }
  function addRes(kind, amt, p, mine) { res[kind] += amt; popup(`+${amt} ${kind === 'wood' ? 'Wood' : 'Stone'}`, p, kind); if (mine) sfx('coin'); updateResHud(kind); }
  function hitNode(n) {
    if (n.gone || n.felling || n.dying || Math.hypot(n.x - hero.pos.x, n.z - hero.pos.z) > 3.2 + (n.kind === 'stone' ? n.s : 0)) return;
    n.hp--; n.shake = .4; const last = n.hp <= 0, p = tmpA.set(n.x, groundH(n.x, n.z) + (n.kind === 'wood' ? 1.4 : 1), n.z);
    addRes(n.kind, last ? 4 : 2, p, true);
    burst(p, n.kind === 'wood' ? 24 : 30, n.kind === 'wood' ? 0xc08850 : 0xd8d0c4, 5); sfx(n.kind);
    hitStop = Math.max(hitStop, .07); shake = Math.max(shake, .2);
    if (last) {
      if (n.kind === 'wood') { n.felling = true; n.fall = 0; const dx = n.x - hero.pos.x, dz = n.z - hero.pos.z, l = Math.hypot(dx, dz) || 1; n.axis.set(dz / l, 0, -dx / l); }
      else { n.dying = true; burst(p, 60, 0xbdb3a2, 8); shake = Math.max(shake, .4); }
    }
  }
  function updateNodes(dt) {
    for (const n of nodes) {
      let ch = false;
      if (n.shake > 0) { n.shake = Math.max(0, n.shake - dt); ch = true; }
      if (n.felling) { n.fall = Math.min(1, n.fall + dt * (.35 + n.fall * 2.4)); ch = true;
        if (n.fall >= 1) { n.felling = false; n.dying = true; const dir = tmpB.crossVectors(n.axis, UPV); burst(tmpA.set(n.x + dir.x * 3.5, groundH(n.x, n.z) + .3, n.z + dir.z * 3.5), 50, 0xbfa57a, 7); if (n.x * 0 + Math.hypot(n.x - hero.pos.x, n.z - hero.pos.z) < 20) { shake = Math.max(shake, .35); sfx('fell'); } } }
      if (n.dying) { n.grow = Math.max(0, n.grow - dt * (n.kind === 'wood' ? 1.1 : 4)); ch = true; if (n.grow <= 0) { n.dying = false; n.gone = true; n.regrow = n.kind === 'wood' ? 40 : 50; n.ob.r = 0; } }
      if (n.gone) { n.regrow -= dt; if (n.regrow <= 0) { n.gone = false; n.grow = 0; n.fall = 0; n.hp = n.max; n.growing = true; n.ob.r = n.kind === 'wood' ? .85 : 1.15 * n.s; ch = true; } }
      if (n.growing) { n.grow = Math.min(1, n.grow + dt * .8); ch = true; if (n.grow >= 1) n.growing = false; }
      if (ch || n.dirty) { n.dirty = false; nodeMatrix(n); }
    }
  }
  function updateBuild(dt) {
    if (rising) {
      const r = rising; r.k = Math.min(1, r.k + dt / 2.8); r.g.scale.y = Math.max(.001, easeOut(r.k));
      if (r.old) r.old.scale.y = Math.max(.001, 1 - ease(Math.min(1, r.k * 1.6)));
      r.hT = (r.hT || 0) - dt;
      if (r.hT <= 0 && r.k < 1) { r.hT = .2; sfx('build'); const a = Math.random() * TAU; burst(tmpA.set(SITE.x + Math.cos(a) * 7, castle.position.y + .5, SITE.z + Math.sin(a) * 7), 16, 0xcdb48a, 4); }
      if (r.k >= 1) {
        if (r.old) r.old.visible = false;
        r.ob.forEach(o => obstacles.push(o)); if (r.oldOb) r.oldOb.forEach(o => { const i = obstacles.indexOf(o); if (i >= 0) obstacles.splice(i, 1); });
        if (r.idx === 4) raiseBanners(); buildNav(); boom(tmpA.set(SITE.x, castle.position.y + 8, SITE.z), 2.5);
        fireworks = 2.6; npcs.forEach(n => n.cheerT = 2 + Math.random()); sfx('fanfare'); sfx('cheer', .8); rising = null;
        if (level >= CASTLE.length) banner('Citadel Complete', 'THE PHOENIX HAS A HOME');
      }
    }
    beacon.visible = siteRing.visible = level < CASTLE.length && phase !== 'wave';
    beaconMat.opacity = .12 + Math.sin(T * 2.4) * .05 + (canBuild() ? .2 : 0);
    if (fireworks > 0) { fireworks -= dt; if (Math.random() < dt * 7) burst(tmpA.set(SITE.x + (Math.random() - .5) * 16, castle.position.y + 13 + Math.random() * 9, SITE.z + (Math.random() - .5) * 16), 44, [0xffd070, 0xff8030, 0xfff0c0][Math.floor(Math.random() * 3)], 9); }
    resT -= dt; if (resT <= 0) { resT = .3; updateResHud(); }
  }
  function villageObj() {
    if (phase !== 'village') return;
    const nx = CASTLE[level];
    setObj('CASTLE ' + level + ' OF ' + CASTLE.length, nx ? (canBuild() ? `You can build the ${nx.name}. Tap Build.` : `Chop trees and break rocks with your pickaxe to build the ${nx.name}`) : 'Your citadel stands. Sound the horn and defend Shile.', true);
    $('skipBtn').textContent = wave === 0 ? 'Sound the horn' : 'Start wave ' + (wave + 1);
  }
  $('roster').innerHTML = PEOPLE.map(p => `<img src="${p.src}" alt="${p.name}" title="${p.name}">`).join('');
  const rosterImgs = [...$('roster').children];
  function updateResHud(bump) {
    { const nx_ = CASTLE[level]; $('rW').textContent = nx_ ? res.wood + ' / ' + nx_.wood : res.wood; $('rS').textContent = nx_ && nx_.stone ? res.stone + ' / ' + nx_.stone : res.stone; $('rSbox').style.display = (nx_ && nx_.stone) || res.stone ? '' : 'none'; }
    $('cLvl').textContent = level ? CASTLE[level - 1].name : 'Empty Plot'; $('cNum').textContent = level + ' / ' + CASTLE.length;
    const nx = CASTLE[level], ok = canBuild() && !rising && phase !== 'wave' && phase !== 'end';
    if (nx) { $('bName').textContent = 'Build ' + nx.name; $('bW').textContent = nx.wood; $('bS').textContent = nx.stone; $('bS').parentElement.style.display = nx.stone ? '' : 'none'; $('bW').parentElement.classList.toggle('lack', res.wood < nx.wood); $('bS').parentElement.classList.toggle('lack', res.stone < nx.stone); $('buildBtn').querySelector('.cost').style.display = ''; }
    else { $('bName').textContent = 'Citadel complete'; $('buildBtn').querySelector('.cost').style.display = 'none'; }
    $('buildBtn').classList.toggle('ready', ok);
    npcs.forEach((n, i) => rosterImgs[i] && rosterImgs[i].classList.toggle('w', !!n.job));
    $('rJ').textContent = npcs.filter(n => n.job).length;
    if (bump) { const el = $(bump === 'wood' ? 'rWbox' : 'rSbox'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    villageObj();
  }
  /* ---------- sound: ambient wind, birds, footsteps and a medieval score ---------- */
  let sndOn = localStorage.getItem('shileSnd') !== 'off', amb = null, SFXG = null;
  function dest() { if (!SFXG) { SFXG = AC.createGain(); SFXG.connect(AC.destination); } SFXG.gain.value = sndOn ? 1 : 0; return SFXG; }
  function startAmb() {
    if (amb || !running) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
      const ac = AC, master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination); master.gain.linearRampToValueAtTime(sndOn ? 1 : 0, ac.currentTime + 2.5);
      const len = ac.sampleRate * 6, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5 * Math.min(1, i / 4000, (len - i) / 4000); }
      const wn = ac.createBufferSource(); wn.buffer = buf; wn.loop = true; const wf = ac.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 500; const wg = ac.createGain(); wg.gain.value = .2; wn.connect(wf); wf.connect(wg); wg.connect(master); wn.start();
      const musG = ac.createGain(); musG.gain.value = .55; musG.connect(master);
      amb = { ac, master, wg, wf, musG, next: ac.currentTime + .6, step: 0, birdT: 2, lastStep: 0 };
    } catch (e) { }
  }
  addEventListener('pointerdown', () => { if ($('game').classList.contains('on')) startAmb(); }); addEventListener('keydown', () => { if ($('game').classList.contains('on')) startAmb(); });
  function setSnd(on) { sndOn = on; localStorage.setItem('shileSnd', on ? 'on' : 'off'); $('sndU').setAttribute('href', on ? '#i-sound' : '#i-mute'); if (amb) amb.master.gain.setTargetAtTime(on ? 1 : 0, amb.ac.currentTime, .1); if (SFXG) SFXG.gain.value = on ? 1 : 0; }
  $('sndBtn').addEventListener('click', e => { e.stopPropagation(); startAmb(); setSnd(!sndOn); }); setSnd(sndOn);
  const SCALE = [146.8, 164.8, 174.6, 196, 220, 246.9, 261.6, 293.7], MEL = [0, 2, 4, 7, 4, 2, 3, 1, 0, 4, 5, 7, 6, 4, 2, 4];
  function pluck(f, t, g, dur = 1.6, type = 'triangle') { const ac = amb.ac, o = ac.createOscillator(), o2 = ac.createOscillator(), gg = ac.createGain(), lp = ac.createBiquadFilter(); o.type = type; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2.005; lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 8, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + dur); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(g, t + .012); gg.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(lp); o2.connect(lp); lp.connect(gg); gg.connect(amb.musG); o.start(t); o2.start(t); o.stop(t + dur + .1); o2.stop(t + dur + .1); }
  function drum(t, f, g) { const ac = amb.ac, o = ac.createOscillator(), gg = ac.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .4, t + .25); gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(.001, t + .4); o.connect(gg); gg.connect(amb.musG); o.start(t); o.stop(t + .45); }
  function chirp(t) { const ac = amb.ac, n = 2 + Math.floor(Math.random() * 3), f0 = 2200 + Math.random() * 1500; for (let i = 0; i < n; i++) { const o = ac.createOscillator(), gg = ac.createGain(), tt = t + i * (.09 + Math.random() * .05); o.frequency.setValueAtTime(f0, tt); o.frequency.exponentialRampToValueAtTime(f0 * 1.5, tt + .06); gg.gain.setValueAtTime(0, tt); gg.gain.linearRampToValueAtTime(.035, tt + .01); gg.gain.exponentialRampToValueAtTime(.001, tt + .08); o.connect(gg); gg.connect(amb.master); o.start(tt); o.stop(tt + .1); } }
  function footstep(t) { const ac = amb.ac, len = Math.floor(ac.sampleRate * .07), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2); const s_ = ac.createBufferSource(), f = ac.createBiquadFilter(), gg = ac.createGain(); s_.buffer = b; f.type = 'lowpass'; f.frequency.value = 600 + Math.random() * 300; gg.gain.value = .22; s_.connect(f); f.connect(gg); gg.connect(amb.master); s_.start(t); }
  function updateAmb(dt) {
    if (!amb) return; const ac = amb.ac, now = ac.currentTime, battle = phase === 'wave';
    amb.wg.gain.setTargetAtTime(.14 + .08 * Math.sin(T * .3), now, .6); amb.wf.frequency.setTargetAtTime(320 + 260 * (Math.sin(T * .23) * .5 + .5), now, .6);
    if (amb.next < now - 1) amb.next = now + .1;
    while (amb.next < now + .25) { const t = amb.next, s_ = amb.step++;
      if (battle) { if (s_ % 4 === 0) drum(t, 95, .55); if (s_ % 4 === 2) drum(t, 130, .3); if (s_ % 8 === 7) drum(t, 170, .25); if (s_ % 2 === 0) pluck(SCALE[MEL[(s_ / 2 | 0) % 16]], t, .045, .45, 'sawtooth'); if (s_ % 16 === 0) pluck(SCALE[0] / 2, t, .1, 4.5, 'sawtooth'); }
      else { if (s_ % 2 === 0) pluck(SCALE[MEL[(s_ / 2 | 0) % 16]] * (s_ % 64 < 32 ? 1 : 2), t, .07); if (s_ % 16 === 0) { pluck(SCALE[0] / 2, t, .08, 5); pluck(SCALE[4] / 2, t, .05, 5); } }
      amb.next += battle ? .28 : .4; }
    if (!battle) { amb.birdT -= dt; if (amb.birdT <= 0) { amb.birdT = 1.5 + Math.random() * 4.5; chirp(now + .05); } }
    const ph = Math.floor(hero.walkPh / PI); if (ph !== amb.lastStep) { amb.lastStep = ph; if (hero.speed > 1.2 && hero.deadT < 0) footstep(now + .02); }
  }
  function sfx(kind, vol = 1) {
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
      const t = AC.currentTime, out = AC.createGain(); out.gain.value = vol; out.connect(dest());
      const tone = (f, type, dur, g, t0 = 0, f2) => { const o = AC.createOscillator(), gg = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t + t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + t0 + dur); gg.gain.setValueAtTime(g, t + t0); gg.gain.exponentialRampToValueAtTime(.001, t + t0 + dur); o.connect(gg); gg.connect(out); o.start(t + t0); o.stop(t + t0 + dur + .05); };
      const noise = (dur, type, f, g, t0 = 0) => { const len = Math.floor(AC.sampleRate * dur), b = AC.createBuffer(1, len, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); const s = AC.createBufferSource(), bf = AC.createBiquadFilter(), gg = AC.createGain(); s.buffer = b; bf.type = type; bf.frequency.value = f; gg.gain.value = g; s.connect(bf); bf.connect(gg); gg.connect(out); s.start(t + t0); };
      if (kind === 'wood') { tone(150, 'sine', .25, .7, 0, 80); noise(.18, 'lowpass', 1200, .6); }
      else if (kind === 'stone') { tone(420, 'triangle', .12, .35, 0, 300); noise(.2, 'highpass', 1800, .7); tone(1250, 'sine', .3, .12); }
      else if (kind === 'fell') { tone(90, 'sine', .7, .9, 0, 40); noise(.8, 'lowpass', 500, .9); }
      else if (kind === 'build') { tone(700 + Math.random() * 200, 'square', .06, .06); noise(.08, 'bandpass', 2400, .5); tone(180, 'sine', .15, .4, 0, 90); }
      else if (kind === 'fanfare') [392, 523, 659, 784].forEach((f, i) => { tone(f, 'triangle', .5, .22, i * .13); tone(f * 2, 'sine', .4, .05, i * .13); });
      else if (kind === 'horn') { tone(110, 'sawtooth', 1.8, .18); tone(165, 'sawtooth', 1.8, .12, .05); tone(220, 'triangle', 1.6, .1, .1); }
      else if (kind === 'cheer') { for (let i = 0; i < 7; i++) noise(.7 + Math.random() * .5, 'bandpass', 700 + Math.random() * 900, .35, i * .07); tone(880, 'triangle', .5, .05, .1); }
      else if (kind === 'coin') { tone(1320, 'sine', .12, .1); tone(1760, 'sine', .18, .08, .06); }
      else if (kind === 'swing') clash('swing');
    } catch (e) { }
  }

  function doAttack() {
    if (phase === 'prologue' || phase === 'end' || hero.deadT >= 0) return;
    if (hero.roll > 0) return;
    if (hero.tool === 'pick') {
      if (hero.atk) { if (hero.atk.t / hero.atk.dur > .5) hero.queued = true; return; }
      const n = nearNode(2.2);
      if (n) { hero.atk = { t: 0, dur: .6, w: .42, sw: .18, style: 2, hit: false, dmg: 0, node: n }; hero.face = Math.atan2(n.x - hero.pos.x, n.z - hero.pos.z); hero.st = Math.max(0, hero.st - 4); hero.stDelay = .5; setTimeout(() => sfx('swing'), 200); return; }
      hero.tool = 'sword';
    }
    if (hero.atk) { if (hero.atk.t / hero.atk.dur > .45) hero.queued = true; return; }
    if (hero.st < 8) return;
    const style = hero.combo % 3, dur = [.5, .5, .68][style];
    hero.atk = { t: 0, dur, w: [.32, .3, .42][style], sw: .2, style, hit: false, dmg: [20, 22, 38][style] };
    hero.st -= 13; hero.stDelay = .7; hero.combo++; setTimeout(() => clash('swing'), dur * 300);
    const tgt = nearestEnemy(4.5); if (tgt) hero.face = Math.atan2(tgt.pos.x - hero.pos.x, tgt.pos.z - hero.pos.z);
  }
  function doRoll() {
    if (phase === 'prologue' || phase === 'end' || hero.deadT >= 0 || hero.roll > 0 || hero.st < 18) return;
    hero.atk = null; hero.queued = false; hero.roll = .5; hero.iframe = .4; hero.st -= 20; hero.stDelay = .8;
    const mv = moveVec(); if (mv.lengthSq() > .01) hero.face = Math.atan2(mv.x, mv.z);
    hero.rollDir = fwd(hero).clone();
  }
  function doTalk() {
    if (!nearNpc || phase === 'wave' || phase === 'end') return;
    const c = nearNpc; c.talkT = 3; c.face = Math.atan2(hero.pos.x - c.pos.x, hero.pos.z - c.pos.z);
    say(c, c.job && c.talked ? JOBLINE[c.job] : c.line, c.job ? (c.job === 'wood' ? 'WOODCUTTER' : 'STONEMASON') : 'SHILANGER'); c.talked = true;
  }
  function nearestEnemy(maxD) { let best = null, bd = maxD; for (const e of enemies) { if (e.deadT >= 0) continue; const d = e.pos.distanceTo(hero.pos); if (d < bd) { bd = d; best = e; } } return best; }
  const mvTmp = new V3();
  function moveVec() {
    let ix = (key.d || key.arrowright ? 1 : 0) - (key.a || key.arrowleft ? 1 : 0) + joy.x, iy = (key.w || key.arrowup ? 1 : 0) - (key.s || key.arrowdown ? 1 : 0) - joy.y;
    const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    return mvTmp.set(fx * iy - fz * ix, 0, fz * iy + fx * ix);
  }
  function damageHero(amount, from) {
    if (hero.deadT >= 0 || hero.iframe > 0) return 'miss';
    const toE = tmpC.subVectors(from.pos, hero.pos).setY(0).normalize(), f = fwd(hero);
    if (hero.blockAmt > .6 && f.dot(toE) > .35) {
      hero.st -= amount * .7; hero.stDelay = .9;
      burst(tmpA.copy(hero.pos).addScaledVector(toE, .5).setY(hero.pos.y + 1.3), 22, 0xfff0b0, 7);
      hitStop = Math.max(hitStop, .06); shake = Math.max(shake, .25);
      if (hero.st <= 0) { hero.st = 0; hero.hitT = .35; hero.hp -= amount * .5; flashHurt(); return 'break'; }
      clash('block'); from.stag = .45; from.atk = null; return 'block';
    }
    clash('hit'); hero.hp -= amount; hero.hitT = .4; hero.hitBig = amount > 20; hero.hitSide = Math.random() < .5 ? -1 : 1; hero.atk = null; hero.vel.addScaledVector(toE, -5);
    burst(tmpA.copy(hero.pos).setY(hero.pos.y + 1.3), 26, 0xff4020, 5);
    hitStop = Math.max(hitStop, .09); shake = Math.max(shake, .5); flashHurt();
    if (hero.hp <= 0) { hero.hp = 0; hero.deadT = 0; finish(false); }
    return 'hit';
  }
  function flashHurt() { hurt = 1; $('game').classList.remove('shake'); void $('game').offsetWidth; $('game').classList.add('shake'); }
  function hitEnemies() {
    const a = hero.atk, f = fwd(hero).clone(); let any = false, kills = 0;
    physBlast(tmpA.copy(hero.pos).addScaledVector(f, 1.3), a.style === 2 ? 2.4 : 1.8, a.style === 2 ? 9 : 6, f);
    for (const e of enemies) {
      if (e.deadT >= 0) continue;
      const to = tmpC.subVectors(e.pos, hero.pos).setY(0), d = to.length(); if (d > 2.7 + (e.kind === 'boss' ? .6 : e.kind === 'brute' ? .4 : 0) || f.dot(to.normalize()) < .3) continue;
      any = true; e.hp -= a.dmg; e.hitT = a.style === 2 ? .55 : .35; e.hitBig = a.style === 2; e.hitSide = a.style === 1 ? -1 : 1; e.flash = .14; e.vel.addScaledVector(to, e.kind === 'boss' ? 1.5 : (a.style === 2 ? 7 : 4));
      if ((e.kind !== 'boss' && e.kind !== 'brute') || a.style === 2) { e.stag = e.kind === 'boss' ? .35 : .5; e.atk = null; e.token = false; }
      burst(tmpA.copy(e.pos).setY(e.pos.y + 1.2 * e.sc), a.style === 2 ? 40 : 24, 0xffc060, a.style === 2 ? 9 : 6);
      addCombo(); if (e.hp <= 0) { kills++; killEnemy(e); }
    }
    if (any) clash('hit');
    if (any) { hitStop = Math.max(hitStop, a.style === 2 ? .14 : .075); shake = Math.max(shake, a.style === 2 ? .55 : .28); flash = a.style === 2 ? .18 : .07; }
    if (kills && boss && boss.deadT >= 0) { hitStop = .35; flash = .5; }
  }
  function finish(win) {
    if (phase === 'end') return; phase = 'end'; endT = win ? 3.2 : 2.4;
    $('eK').textContent = win ? 'VICTORY' : 'DEFEAT'; $('eT').textContent = win ? 'Shile is Back' : 'You Have Fallen';
    $('eP').textContent = win ? 'Malakar falls. The Shadow Legion scatters into the hills, and the Shilangers raise the phoenix banner over the gate once more.' : 'The Shilangers carry you from the field. Rest, rise, and try again.';
    faces($('eF'), PEOPLE); $('bossBar').classList.remove('on');
    if (win) { npcs.forEach((n, i) => { n.mode = 'gather'; n.gi = i; }); banner('Victory', 'THE PHOENIX RISES AGAIN'); }
  }
  function faces(el, list) { el.innerHTML = ''; list.forEach((p, i) => { const im = new Image(); im.src = p.src; im.alt = p.name; im.style.animationDelay = i * 40 + 'ms'; el.appendChild(im); }); }
  function reset() {
    arrows.forEach(a => { a.life = 0; a.m.visible = false; }); orbs.forEach(o => S.remove(o.s)); orbs.length = 0;
    enemies.forEach(e => { S.remove(e.root); if (e.tag) e.tag.remove(); const i = actors.indexOf(e); if (i >= 0) actors.splice(i, 1); }); enemies.length = 0; boss = null;
    hero.pos.set(0, 0, 10); hero.vel.set(0, 0, 0); hero.hp = 100; hero.st = 100; hero.deadT = -1; hero.atk = null; hero.face = PI; hero.roll = 0;
    wave = 0; talkCount = 0; npcs.forEach(n => { n.mode = 'wander'; n.talked = false; n.pos.copy(n.home); n.cheerT = 0; });
    phase = 'village'; assignJobs(); updateResHud(); $('waveLbl').textContent = 'THE VILLAGE'; $('bossBar').classList.remove('on');
    shoulderPts(); cape.place((i, j, v) => v.lerpVectors(tmpA, tmpB, i / (cape.c - 1)).add(tmpC.set(0, -j * cape.sy, -.05)));
  }
  $('again').addEventListener('click', () => { $('end').classList.remove('on'); reset(); });

  // prologue
  let si = 0;
  $('sD').innerHTML = STORY.map(() => '<i></i>').join('');
  function nextStory() {
    if (si >= STORY.length) { $('story').classList.remove('on'); reset(); banner('Shile', 'THE VILLAGE OF THE SHILANGERS'); return; }
    const [k, t, p, f] = STORY[si]; $('sK').textContent = k; $('sT').textContent = t; $('sP').textContent = p; faces($('sF'), f ? PEOPLE : []);
    [...$('sD').children].forEach((d, i) => d.classList.toggle('on', i === si));
    $('sNext').textContent = si === STORY.length - 1 ? 'Take up the sword' : 'Continue'; $('story').classList.add('on'); si++;
  }
  $('sNext').addEventListener('click', nextStory);

  /* ---------- tags (names and enemy bars) ---------- */
  const tagLayer = $('tags');
  function tagFor(c) {
    if (c.tag) return c.tag; const el = document.createElement('div'); el.className = 'tag' + (c.type === 'npc' ? ' npc' : '');
    el.innerHTML = c.type === 'npc' ? `<img src="${c.person.src}" alt="" style="display:block;width:42px;height:52px;object-fit:cover;object-position:center 30%;border-radius:10px;margin:0 auto 3px;box-shadow:0 0 0 1.5px #f0c35a,0 0 14px rgba(255,150,40,.5)"><b></b>` : (c.kind === 'boss' ? '' : `<b></b><div class="bar"><i class="ghost"></i><i class="fill"></i></div>`);
    if (el.querySelector('b')) el.querySelector('b').textContent = c.name;
    tagLayer.appendChild(el); c.tag = el; return el;
  }
  const projV = new V3();
  function setBar(el, f) { const fi = el.querySelector('.fill'), gh = el.querySelector('.ghost'); if (fi) fi.style.transform = `scaleX(${f})`; if (gh) gh.style.transform = `scaleX(${f})`; }

  /* ============================================================
     MAIN LOOP
     ============================================================ */
  const clock = new THREE.Clock(); let T = 0;
  const wind = new V3();
  const camTarget = new V3(0, 1.5, 10), camPos = new V3(0, 4, 18);
  function separate() {
    for (const c of actors) {
      if (c.deadT >= 0) continue;
      for (const o of obstacles) { const dx = c.pos.x - o.x, dz = c.pos.z - o.z, d = Math.hypot(dx, dz), m = o.r + .35 * c.sc; if (d < m && d > 1e-4) { c.pos.x += dx / d * (m - d); c.pos.z += dz / d * (m - d); } }
      const r = Math.hypot(c.pos.x, c.pos.z), lim = c.state === 'march' ? WALL + 4 : WALL - 3; if (r > lim) { c.pos.x *= lim / r; c.pos.z *= lim / r; }
    }
    for (let i = 0; i < actors.length; i++) for (let j = i + 1; j < actors.length; j++) {
      const a = actors[i], b = actors[j]; if (a.deadT >= 0 || b.deadT >= 0) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), m = .42 * (a.sc + b.sc);
      if (d < m && d > 1e-4) { const k = (m - d) / d * .5; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k; }
    }
  }
  function updateHero(dt) {
    const h = hero;
    h.iframe -= dt; h.stDelay -= dt; if (h.stDelay <= 0) h.st = Math.min(100, h.st + 26 * dt);
    const blocking = blockHeld && !h.atk && h.roll <= 0 && h.deadT < 0 && h.st > 0 && phase !== 'prologue';
    h.blockAmt = clamp(h.blockAmt + (blocking ? dt * 8 : -dt * 6), 0, 1);
    if (blocking) { h.st -= 6 * dt; h.stDelay = .4; }
    const mv = moveVec(); let target = new V3();
    if (h.deadT >= 0 || phase === 'prologue') { }
    else if (h.roll > 0) { h.roll -= dt; target.copy(h.rollDir).multiplyScalar(8.5); }
    else if (h.atk) {
      const a = h.atk; a.t += dt; const p = a.t / a.dur;
      if (p > a.w && p < a.w + a.sw) target.copy(fwd(h)).multiplyScalar(a.style === 2 ? 3.5 : 5);
      if (!a.hit && p >= a.w + a.sw * .45) { a.hit = true; if (a.node) hitNode(a.node); else hitEnemies(); }
      if (a.t >= a.dur) { h.atk = null; if (h.queued) { h.queued = false; doAttack(); } else h.combo = 0; }
    } else {
      const spd = h.blockAmt > .3 ? 2 : 5.2; target.copy(mv).multiplyScalar(spd);
      if (mv.lengthSq() > .01) h.face = angLerp(h.face, Math.atan2(mv.x, mv.z), clamp(dt * 12, 0, 1));
      if (h.blockAmt > .3) { const e = nearestEnemy(6); if (e) h.face = angLerp(h.face, Math.atan2(e.pos.x - h.pos.x, e.pos.z - h.pos.z), dt * 8); }
    }
    h.vel.x = L(h.vel.x, target.x, clamp(dt * 12, 0, 1)); h.vel.z = L(h.vel.z, target.z, clamp(dt * 12, 0, 1));
    h.pos.addScaledVector(h.vel, dt);
    // nearby Shilanger to talk to
    nearNpc = null;
    if (phase !== 'wave' && phase !== 'end' && phase !== 'prologue') { let bd = 2.8; for (const n of npcs) { const d = n.pos.distanceTo(h.pos); if (d < bd) { bd = d; nearNpc = n; } } }
    if (!h.atk) { const nn = phase !== 'wave' && phase !== 'end' && phase !== 'prologue' && !nearestEnemy(6) ? nearNode(2.2) : null; h.tool = nn ? 'pick' : 'sword'; h.nn = nn; }
    h.sword.visible = h.tool === 'sword'; h.pick.visible = h.tool === 'pick';
    if ($('pAtkU').getAttribute('href') !== (h.tool === 'pick' ? '#i-pick' : '#i-sword')) $('pAtkU').setAttribute('href', h.tool === 'pick' ? '#i-pick' : '#i-sword');
    $('pTalk').classList.toggle('on', !!nearNpc); $('talkKey').classList.toggle('on', !!nearNpc || (h.tool === 'pick' && !!h.nn));
    if (nearNpc) $('talkKey').textContent = 'Press E to talk to ' + nearNpc.name;
    else if (h.tool === 'pick' && h.nn) $('talkKey').textContent = h.nn.kind === 'wood' ? 'Click to chop the tree' : 'Click to break the rock';
  }
  function updateEnemies(dt) {
    let tokens = enemies.filter(e => e.token && e.deadT < 0).length;
    for (const e of enemies) {
      if (e.deadT >= 0) { e.deadT += dt; if (e.deadT > 5 && !e.gone) { e.gone = true; S.remove(e.root); } continue; }
      e.stag -= dt; e.flash -= dt;
      const to = tmpC.subVectors(hero.pos, e.pos).setY(0), d = to.length(); to.normalize();
      const boss_ = e.kind === 'boss', K = KIND[e.kind], reach = K.reach, archer = e.kind === 'archer';
      let tv = new V3();
      if (hero.deadT >= 0) { e.atk = null; e.face = angLerp(e.face, Math.atan2(to.x, to.z), dt * 3); }
      else if (e.stag > 0) { }
      else if (e.atk) {
        const a = e.atk; a.t += dt; const p = a.t / a.dur;
        if (p < a.w) e.face = angLerp(e.face, Math.atan2(to.x, to.z), dt * 6);
        if (e.blade) e.blade.emissiveIntensity = p < a.w + a.sw ? 3 * Math.min(1, p / a.w) : 0;
        if (p > a.w && p < a.w + a.sw) tv.copy(fwd(e)).multiplyScalar(boss_ ? 2 : 3);
        if (!a.hit && p >= a.w + a.sw * .5 && a.bow) { a.hit = true; e.B.lH.updateWorldMatrix(true, false); shoot(tmpC.setFromMatrixPosition(e.B.lH.matrixWorld), tmpA.set(hero.pos.x, hero.root.position.y + 1.2, hero.pos.z), false, hero.vel); }
        if (!a.hit && p >= a.w + a.sw * .5) {
          a.hit = true; const f = fwd(e).clone(); const toH = tmpB.subVectors(hero.pos, e.pos).setY(0); const dd = toH.length();
          if (dd < reach + .4 && f.dot(toH.normalize()) > .35) damageHero(a.dmg, e);
          if (e.kind === 'brute') { burst(tmpA.copy(e.pos).addScaledVector(f, 2).setY(.2), 40, 0xc0a080, 7); shake = Math.max(shake, .35); physBlast(tmpA, 3.5, 9); }
          if (boss_ && a.style === 2) { burst(tmpA.copy(e.pos).addScaledVector(f, 2).setY(.2), 50, 0xff8030, 8); shake = Math.max(shake, .5); boom(tmpA.copy(e.pos).addScaledVector(f, 2).setY(.6), 1.4); physBlast(tmpA, 4.5, 12); }
        }
        if (a.t >= a.dur) { e.atk = null; if (e.token) tokens--; e.token = false; e.cool = (boss_ ? 1.1 : archer ? 2.2 : e.kind === 'runner' ? 1 : 1.6) + Math.random() * 1.4; if (e.blade) e.blade.emissiveIntensity = 0; }
      } else {
        e.cool -= dt; e.face = angLerp(e.face, Math.atan2(to.x, to.z), dt * 5);
        if (e.state === 'march') { const w = navDir(e, hero.pos, tmpW); tv.set(w.x - e.pos.x, 0, w.z - e.pos.z).normalize().multiplyScalar(3.4 * K.spd); e.face = angLerp(e.face, Math.atan2(tv.x, tv.z), dt * 5); if (d < 10 || Math.hypot(e.pos.x, e.pos.z) < WALL - 6) e.state = 'engage'; }
        else if (archer) {
          const tan = tmpB.set(-to.z, 0, to.x).multiplyScalar(e.side * 1.4), radial = d < 8 ? -3 : d > 14 ? 3.2 : 0;
          if (d > 16) { const w = navDir(e, hero.pos, tmpW); tv.set(w.x - e.pos.x, 0, w.z - e.pos.z).normalize().multiplyScalar(3.6); }
          else tv.copy(to).multiplyScalar(radial).add(tan);
          if (Math.random() < dt * .25) e.side *= -1;
          if (e.cool <= 0 && d < 22) e.atk = { t: 0, dur: K.dur, w: K.w, sw: .1, style: 1, hit: false, dmg: K.dmg, bow: true };
        }
        else {
          const wantAtk = e.cool <= 0 && (e.token || tokens < 3 || boss_);
          if (wantAtk && !e.token && !boss_) { e.token = true; tokens++; }
          if (wantAtk) {
            if (d > 4) { const w = navDir(e, hero.pos, tmpW); tv.set(w.x - e.pos.x, 0, w.z - e.pos.z).normalize().multiplyScalar((boss_ ? 3.4 : 4.2) * K.spd); }
            else if (d > reach - .2) tv.copy(to).multiplyScalar((boss_ ? 3.4 : 4.2) * K.spd);
            else if (boss_) { const style = Math.random() < .5 ? 2 : 0; e.atk = { t: 0, dur: style === 2 ? 1.35 : 1.0, w: style === 2 ? .55 : .5, sw: .16, style, hit: false, dmg: style === 2 ? 30 : 22 }; }
            else { const style = e.kind === 'brute' ? 2 : Math.random() < .5 ? 0 : 1; e.atk = { t: 0, dur: K.dur, w: K.w, sw: .16, style, hit: false, dmg: K.dmg }; }
          } else {
            const tan = tmpB.set(-to.z, 0, to.x).multiplyScalar(e.side * 1.6);
            const radial = d < 3.4 ? -1.8 : d > 4.8 ? 2.2 : 0;
            tv.copy(to).multiplyScalar(radial).add(tan); if (Math.random() < dt * .3) e.side *= -1;
          }
        }
      }
      e.vel.x = L(e.vel.x, tv.x, clamp(dt * 6, 0, 1)); e.vel.z = L(e.vel.z, tv.z, clamp(dt * 6, 0, 1));
      e.pos.addScaledVector(e.vel, dt);
      if (e.body.emissive) { e.body.emissive.setRGB(1, .5, .3); e.body.emissiveIntensity = Math.max(0, e.flash) * 14; }
    }
    if (phase === 'wave') {
      const alive = aliveEnemies().length;
      spawnT -= dt; if (waveQueue.length && spawnT <= 0 && alive < 9) { spawn(waveQueue.shift()); spawnT = .8; }
      setObj('WAVE ' + (wave + 1) + ' OF ' + WAVES.length, boss && boss.deadT < 0 ? 'Defeat Malakar, the Hollow King' : `Defeat the Shadow Legion (${alive + waveQueue.length} remaining)`, false);
      if (!waveQueue.length && alive === 0) {
        wave++;
        if (wave >= WAVES.length) finish(true);
        else { phase = 'village'; const n = npcs[Math.floor(Math.random() * npcs.length)]; hero.hp = Math.min(100, hero.hp + 45); say(n, 'Hold still, knight. Let me tend your wounds. Then back to building.', 'HEALER'); n.cheerT = 2; $('waveLbl').textContent = 'THE VILLAGE'; banner('Wave Cleared', 'BUILD, THEN SOUND THE HORN'); sfx('cheer', .9); npcs.forEach(m => m.cheerT = 2 + Math.random()); updateResHud(); }
      }
    }
    if (phase === 'rest') { restT -= dt; if (restT <= 0) startWave(); }
    if (boss) setBar($('bossBar'), boss.hp / boss.maxHp);
  }
  function updateNpcs(dt) {
    for (const n of npcs) {
      n.talkT -= dt; n.cheerT -= dt;
      let goal = null, spd = 1.4;
      if (n.mode === 'wander') { n.wait -= dt; if (n.wait <= 0) { n.wait = 3 + Math.random() * 5; n.target.set(n.home.x + (Math.random() - .5) * 3, 0, n.home.z + (Math.random() - .5) * 3); } goal = n.target; }
      else if (n.mode === 'safe') { goal = n.safe; spd = 3.2; n.chopT = 0; if (phase !== 'wave' && phase !== 'rest') n.mode = n.job ? 'work' : 'wander'; }
      else if (n.mode === 'work') {
        spd = 2.4;
        if (n.task === 'go') {
          if (!n.node || n.node.gone || n.node.dying || n.node.felling) n.node = nodeFor(n);
          if (n.node) { const d = Math.hypot(n.node.x - n.pos.x, n.node.z - n.pos.z); if (d < (n.node.kind === 'stone' ? 1.6 * n.node.s + .6 : 1.6)) { n.task = 'chop'; n.chopT = 3.6; } else goal = tmpB.set(n.node.x, 0, n.node.z); }
        } else if (n.task === 'chop') {
          if (!n.node || n.node.gone || n.node.dying || n.node.felling) { n.task = 'go'; n.chopT = 0; }
          else { n.face = angLerp(n.face, Math.atan2(n.node.x - n.pos.x, n.node.z - n.pos.z), dt * 6); n.chopT -= dt; const ph = (n.t * 1.5) % 1;
            if (n.lastPh < .62 && ph >= .62) { n.node.shake = .22; burst(tmpA.set(n.node.x, groundH(n.node.x, n.node.z) + (n.job === 'wood' ? 1.1 : .8), n.node.z), 6, n.job === 'wood' ? 0xc08850 : 0xd8d0c4, 3); if (n.pos.distanceTo(hero.pos) < 12) sfx(n.job, .3); }
            n.lastPh = ph; if (n.chopT <= 0) { n.task = 'haul'; n.carry = 2; } }
        } else if (n.task === 'haul') {
          goal = tmpB.set(SITE.x + Math.sin(n.ph * 3) * 4, 0, SITE.z - 11); const d = Math.hypot(goal.x - n.pos.x, goal.z - n.pos.z);
          if (d < 1.4) { addRes(n.job, 2, tmpA.set(n.pos.x, n.root.position.y + 2.6, n.pos.z), false); n.carry = 0; n.task = 'go'; n.node = null; }
        }
      }
      else if (n.mode === 'gather') { const a = n.gi / npcs.length * TAU; goal = tmpB.set(hero.pos.x + Math.cos(a) * 4.2, 0, hero.pos.z + Math.sin(a) * 4.2); spd = 3.5; }
      if (goal && NAV && n.mode !== 'gather' && Math.hypot(goal.x - n.pos.x, goal.z - n.pos.z) > 3) goal = navDir(n, goal, tmpW2);
      n.pick.visible = !!n.job && n.mode !== 'gather'; n.cW.visible = n.carry > 0 && n.job === 'wood'; n.cS.visible = n.carry > 0 && n.job === 'stone';
      if (n.mode !== 'work' || n.task !== 'chop') n.chopT = 0;
      const tv = new V3();
      if (goal && n.talkT <= 0) { const dx = goal.x - n.pos.x, dz = goal.z - n.pos.z, d = Math.hypot(dx, dz); if (d > .4) { tv.set(dx / d * spd, 0, dz / d * spd); n.face = angLerp(n.face, Math.atan2(dx, dz), dt * 5); } }
      n.vel.x = L(n.vel.x, tv.x, clamp(dt * 5, 0, 1)); n.vel.z = L(n.vel.z, tv.z, clamp(dt * 5, 0, 1)); n.pos.addScaledVector(n.vel, dt);
      const toH = Math.atan2(hero.pos.x - n.pos.x, hero.pos.z - n.pos.z), dH = n.pos.distanceTo(hero.pos);
      if (n.vel.length() < .3 && (dH < 7 || n.mode !== 'wander')) n.face = angLerp(n.face, toH, dt * 2.5);
      n.look = clamp(((toH - n.face + PI) % TAU + TAU) % TAU - PI, -.8, .8) * (dH < 6 ? 1 : 0);
      if (n.mode === 'gather' && n.vel.length() < .5) n.cheerT = Math.max(n.cheerT, .6);
    }
  }
  function animate(c, dt) {
    c.t += dt; c.hitT -= dt; c.speed = Math.hypot(c.vel.x, c.vel.z); c.walkPh += dt * c.speed * 2.3 / c.sc;
    c.root.position.set(c.pos.x, groundH(c.pos.x, c.pos.z) + (c.pos.y || 0), c.pos.z); c.root.rotation.y = c.face;
    pose(c);
  }
  function updateCape(dt) {
    shoulderPts();
    { const k = (cape.n - 4) * 3; if (Math.hypot(cape.p[k] - tmpA.x, cape.p[k + 1] - tmpA.y, cape.p[k + 2] - tmpA.z) > 2.6) cape.place((i, j, v) => v.lerpVectors(tmpA, tmpB, i / (cape.c - 1)).add(tmpC.set(0, -j * cape.sy, 0)).addScaledVector(fwd(hero), -.25)); }
    const f = fwd(hero).clone(); hero.B.chest.updateWorldMatrix(true, false); const chest = tmpC.setFromMatrixPosition(hero.B.chest.matrixWorld);
    const hipsW = new V3().setFromMatrixPosition(hero.B.hips.matrixWorld);
    cape.update(dt, tmpD.set(wind.x * .12 - hero.vel.x * 1.6, 0, wind.z * .12 - hero.vel.z * 1.6), T, p => {
      for (let i = 0; i < cape.c; i++) { const k = i * 3, v = new V3().lerpVectors(tmpA, tmpB, i / (cape.c - 1)); p[k] = v.x; p[k + 1] = v.y; p[k + 2] = v.z; }
    }, p => {
      for (let k = cape.c; k < cape.n; k++) {
        const i = k * 3; let dx = p[i] - chest.x, dy = p[i + 1] - chest.y, dz = p[i + 2] - chest.z;
        const along = dx * f.x + dz * f.z; if (along > -.2) { p[i] -= f.x * (along + .2); p[i + 2] -= f.z * (along + .2); }
        dx = p[i] - hipsW.x; dy = p[i + 1] - hipsW.y; dz = p[i + 2] - hipsW.z; const d = Math.hypot(dx, dy, dz); if (d < .3) { p[i] += dx / d * (.3 - d); p[i + 1] += dy / d * (.3 - d); p[i + 2] += dz / d * (.3 - d); }
        const gy = groundH(p[i], p[i + 2]) + .03; if (p[i + 1] < gy) p[i + 1] = gy;
      }
    });
  }
  function updateTrail(dt) {
    const active = hero.atk && !hero.atk.node && hero.atk.t / hero.atk.dur > hero.atk.w - .05 && hero.atk.t / hero.atk.dur < hero.atk.w + hero.atk.sw + .1;
    if (active) { hero.sword.updateWorldMatrix(true, true); trSamples.unshift([new V3(0, .2, 0).applyMatrix4(hero.sword.matrixWorld), new V3(0, 1.05, 0).applyMatrix4(hero.sword.matrixWorld), 1]); }
    trSamples.forEach(s => s[2] -= dt * 5); while (trSamples.length > TR || (trSamples.length && trSamples[trSamples.length - 1][2] <= 0)) trSamples.pop();
    for (let i = 0; i < TR; i++) {
      const s = trSamples[Math.min(i, trSamples.length - 1)];
      if (!s) { trPos.fill(0); trCol.fill(0); break; }
      trPos.set([s[0].x, s[0].y, s[0].z], i * 6); trPos.set([s[1].x, s[1].y, s[1].z], i * 6 + 3);
      const a = Math.max(0, s[2]) * (1 - i / TR) * (i < trSamples.length ? 1 : 0); trCol.set([a * .5, a * .3, a * .1], i * 6); trCol.set([a, a * .78, a * .45], i * 6 + 3);
    }
    trGeo.attributes.position.needsUpdate = true; trGeo.attributes.color.needsUpdate = true;
  }
  function updateFx(dt, rdt) {
    for (let i = 0; i < SPK; i++) { if (spkLife[i] <= 0) { spkPos[i * 3 + 1] = -99; continue; } spkLife[i] -= dt; spkVel[i * 3 + 1] -= 14 * dt; spkPos[i * 3] += spkVel[i * 3] * dt; spkPos[i * 3 + 1] += spkVel[i * 3 + 1] * dt; spkPos[i * 3 + 2] += spkVel[i * 3 + 2] * dt; const f = Math.max(0, spkLife[i]) * 1.6; spkCol[i * 3] *= .985; }
    spkGeo.attributes.position.needsUpdate = true; spkGeo.attributes.color.needsUpdate = true;
    for (let i = 0; i < NL; i++) {
      const l = leafD[i]; l.p.x += (wind.x * .25 + Math.sin(T * l.f + i) * .6) * dt; l.p.z += (wind.z * .25 + Math.cos(T * l.f * .7 + i) * .5) * dt; l.p.y -= l.f * .9 * dt; l.a += l.s * dt;
      if (l.p.y < groundH(l.p.x, l.p.z) || l.p.distanceTo(hero.pos) > 45) { l.p.set(hero.pos.x + (Math.random() - .5) * 60, 10 + Math.random() * 8, hero.pos.z + (Math.random() - .5) * 60); }
      dummy.position.copy(l.p); dummy.quaternion.setFromAxisAngle(l.ax, l.a); dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix);
    }
    leaves.instanceMatrix.needsUpdate = true;
    torches.forEach(t => { const f = .85 + Math.sin(T * 13 + t.ph) * .08 + Math.sin(T * 27 + t.ph) * .06; t.fire.scale.set(1.1 * f, 1.8 * f, 1); if (t.light) t.light.intensity = 13 * f; });
    for (const b of banners) b.cl.update(rdt, wind, T, p => { for (let j = 0; j < b.cl.r; j++) { const k = j * b.cl.c * 3; p[k] = b.x; p[k + 1] = b.top - j * b.cl.sy; p[k + 2] = b.z; } });
  }
  const siteTag = document.createElement('div'); siteTag.className = 'tag site'; siteTag.innerHTML = '<svg class="i"><use href="#i-hammer"/></svg><b></b>'; 
  function updateHud() {
    if (!siteTag.parentNode) tagLayer.appendChild(siteTag);
    { projV.set(SITE.x, castle.position.y + (level ? [0, 6, 10, 12, 12, 24][level] : 4), SITE.z).project(cam); const d = Math.hypot(SITE.x - hero.pos.x, SITE.z - hero.pos.z), show = projV.z < 1 && phase !== 'prologue' && phase !== 'wave';
      siteTag.style.opacity = show ? clamp(d / 14 - .3, .25, 1) : 0; siteTag.querySelector('b').textContent = level ? CASTLE[level - 1].name : 'Castle Site';
      if (show) siteTag.style.transform = `translate(${(projV.x * .5 + .5) * canvas.clientWidth}px,${(-projV.y * .5 + .5) * canvas.clientHeight}px) translate(-50%,-100%)`; }
    for (let i = pops.length - 1; i >= 0; i--) { const q = pops[i]; q.t += 1 / 60; projV.set(q.p.x, q.p.y + q.t * 1.3, q.p.z).project(cam); q.el.style.opacity = clamp(1.4 - q.t, 0, 1) * (projV.z < 1 ? 1 : 0); q.el.style.transform = `translate(${(projV.x * .5 + .5) * canvas.clientWidth}px,${(-projV.y * .5 + .5) * canvas.clientHeight}px) translate(-50%,-50%) scale(${1 + Math.max(0, .25 - q.t)})`; if (q.t > 1.4) { q.el.remove(); pops.splice(i, 1); } }
    const hf = clamp(hero.hp / 100, 0, 1); setBar($('hpBar'), hf); $('hpBar').classList.toggle('low', hf < .3);
    $('stBar').querySelector('.fill').style.transform = `scaleX(${clamp(hero.st / 100, 0, 1)})`;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    for (const c of actors) {
      if (c === hero) continue;
      const isNpc = c.type === 'npc'; if (!isNpc && c.kind === 'boss') continue;
      const el = tagFor(c), d = c.pos.distanceTo(hero.pos);
      projV.set(c.pos.x, c.root.position.y + 2.15 * c.sc, c.pos.z).project(cam);
      const show = projV.z < 1 && c.deadT < 0 && (isNpc ? d < 18 && phase !== 'prologue' : phase !== 'prologue');
      el.style.opacity = show ? (isNpc ? clamp(1.5 - d / 18, 0, 1) : 1) : 0; if (isNpc) el.style.scale = clamp(1.2 - d / 30, .6, 1.1);
      if (show) { el.style.transform = `translate(${(projV.x * .5 + .5) * W}px,${(-projV.y * .5 + .5) * H}px) translate(-50%,-100%)`; if (!isNpc) setBar(el, c.hp / c.maxHp); }
    }
  }
  function frame() {
    if (!running) return; requestAnimationFrame(frame);
    const rdt = Math.min(clock.getDelta(), .05); let dt = rdt;
    if (hitStop > 0) { hitStop -= rdt; dt = rdt * .03; }
    T += dt; windU.value = T; wind.set(Math.sin(T * .3) * 6 + 9, 0, Math.cos(T * .23) * 4 + 3);
    if (phase !== 'prologue') { updateHero(dt); updateEnemies(dt); }
    updateAmb(rdt); updateNpcs(dt); updateNodes(dt); updateBuild(dt); separate(); physStep(dt); updateBooms(dt); updateArrows(dt); castleDefense(dt); updateOrbs(dt); updateCombo(rdt);
    actors.forEach(c => animate(c, dt));
    updateCape(dt); updateTrail(dt); updateFx(dt, dt);
    if (dlgT > 0) { dlgT -= rdt; if (dlgT <= 0) $('dlg').classList.remove('on'); }
    if (endT > 0) { endT -= rdt; if (endT <= 0) $('end').classList.add('on'); }
    // camera
    buildCam -= rdt; cineK = clamp(cineK + (buildCam > 0 ? rdt * 1.6 : -rdt * 1.3), 0, 1); const ck = ease(cineK);
    tmpA.set(hero.pos.x, hero.root.position.y + 1.45, hero.pos.z).lerp(tmpB.set(SITE.x, castle.position.y + 6, SITE.z), ck);
    camTarget.lerp(tmpA, clamp(rdt * (ck > 0 ? 20 : 8), 0, 1));
    const dist = L(camDist + (boss && boss.deadT < 0 ? 1.8 : 0) + (phase === 'prologue' ? 3 : 0), 30, ck);
    if (phase === 'prologue') camYaw += rdt * .08;
    const yawC = angLerp(camYaw, PI + .55, ck), pitC = L(camPitch, .36, ck);
    camPos.set(camTarget.x + Math.sin(yawC) * Math.cos(pitC) * dist, camTarget.y + Math.sin(pitC) * dist, camTarget.z + Math.cos(yawC) * Math.cos(pitC) * dist);
    const gy = groundH(camPos.x, camPos.z) + .5; if (camPos.y < gy) camPos.y = gy;
    cam.position.copy(camPos); shake = Math.max(0, shake - rdt * 2.2);
    cam.position.x += (Math.random() - .5) * shake * .35; cam.position.y += (Math.random() - .5) * shake * .35;
    cam.lookAt(camTarget);
    sun.position.copy(hero.pos).addScaledVector(SUN, 80); sun.target.position.copy(hero.pos);
    flash = Math.max(0, flash - rdt * 3); hurt = Math.max(0, hurt - rdt * 1.5);
    grade.uniforms.uFlash.value = flash; grade.uniforms.uHurt.value = hurt + (hero.hp < 30 ? .25 + Math.sin(T * 5) * .1 : 0);
    updateHud();
    comp.render(rdt);
  }
  window.__shile = { hero, npcs, enemies, nodes, res, build, cam: v => camDist = v, yaw: v => camYaw = v, pitch: v => camPitch = v, level: () => level, busy: () => !!rising, setWave: v => wave = v, start: () => startWave(), enemiesN: () => aliveEnemies().map(e => e.kind).join(',') };
  prog(.95, 'WEAVING THE NAVMESH'); await yieldFrame(); buildNav();
  prog(1, 'READY'); await yieldFrame();
  $('gload').classList.add('hide'); setTimeout(() => $('gload').remove(), 900);
  setObj('OBJECTIVE', 'Build your castle', false);
  nextStory();
  frame();
  api = {
    pause() { running = false; if (AC) AC.suspend(); for (const k in key) key[k] = false; blockHeld = false; },
    resume() { if (!running) { running = true; if (AC && amb) AC.resume(); clock.getDelta(); resize(); frame(); } }
  };
}

if ($('game').classList.contains('on')) window.startGame();
