'use strict';
/* How a picture of the cinema is made: what the floor mirrors, soft shadows from above, then the whole scene with more brightness than a
   screen can show, the glow of what is bright, and film-like tones (ACES). Where the film is, the picture stays see-through all the way. */
const CinemaPicture = (() => {
  const T = THREE, R = CinemaRules, FLOOR = R.UP;
  const VERT = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';

  /* Gives a floor its mirror. The mirror is only mixed into what faces up, more at a flat angle and less where the floor is dull. */
  const mirror = { tMirror: { value: null }, mMirror: { value: new T.Matrix4() }, kMirror: { value: 0 } };
  function shiny(mat, strength) {
    const k = { value: strength };
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, mirror, { kFloor: k });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mMirror;varying vec4 vMirror;varying float vUp;').replace('#include <project_vertex>', '#include <project_vertex>\nvMirror=mMirror*modelMatrix*vec4(transformed,1.);vUp=normal.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tMirror;uniform float kMirror,kFloor;varying vec4 vMirror;varying float vUp;').replace('#include <aomap_fragment>', `#include <aomap_fragment>
        // The floor shows what is really above it, through its mirror. Without this it would also show a bright spot for each light, where no lamp hangs, and the lamps of the made-up room.
        if(vUp>.5){reflectedLight.directSpecular*=.06;reflectedLight.indirectSpecular*=1.-.85*kMirror;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect*=.04;clearcoatSpecularIndirect*=1.-.9*kMirror;
        #endif
        }`).replace('#include <opaque_fragment>', `
        if(kMirror>0.&&vUp>.5&&vMirror.w>0.){
          vec2 m=vMirror.xy/vMirror.w+(normal-nonPerturbedNormal).xy*.06;float l=clamp(roughnessFactor*7.,0.,5.),e=.0012*exp2(l);
          vec3 c=textureLod(tMirror,m,l).rgb*.36+(textureLod(tMirror,m+vec2(e,e),l).rgb+textureLod(tMirror,m+vec2(-e,e),l).rgb+textureLod(tMirror,m+vec2(e,-e),l).rgb+textureLod(tMirror,m-vec2(e,e),l).rgb)*.16;
          float f=pow(1.-clamp(dot(nonPerturbedNormal,geometryViewDir),0.,1.),4.);
          outgoingLight+=min(c,vec3(6.))*mix(.1,.85,f)*(1.-.75*roughnessFactor)*kFloor*kMirror;
        }
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'mirror'; return mat;
  }

  /* What metal and varnish show of a room around them: warm lamps above, dark walls. */
  function around(gl, c) {
    const s = new T.Scene(), box = (color, k, x, y, z, w, h, d) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); s.add(m); };
    box(c.wall, .5, 0, 0, 0, 20, 12, 20); for (const x of [-5, 0, 5]) for (const z of [-5, 0, 5]) box('#ffd9a6', 9, x, 5.6, z, 1.3, .1, 1.3); box(c.velvet, .7, 0, -5.8, 0, 19, .1, 19); box(c.bulb, 2.2, 0, 1.5, 9.8, 7, 1, .1);
    const p = new T.PMREMGenerator(gl), t = p.fromScene(s, .03); p.dispose(); s.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); }); return t.texture;
  }

  function make(gl, world, cam, colours, rich) {
    const scene = world.scene; let level = rich ? 0 : 2, W = 0, H = 0, frame = 0;
    gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.shadowMap.autoUpdate = false;
    scene.environment = around(gl, colours); scene.environmentIntensity = .4;

    /* ---- targets and passes ---- */
    const target = (o = {}) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...o });
    const main = target({ samples: 4, depthBuffer: true }), glass = target({ depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), steps = Array.from({ length: 5 }, () => target());
    mirror.tMirror.value = glass.texture;
    const flat = new T.Scene(), lens = new T.Object3D(), view = new T.PerspectiveCamera(), sheet = new T.Mesh(new T.PlaneGeometry(2, 2)); sheet.frustumCulled = false; flat.add(sheet);
    const pass = (fragmentShader, uniforms, o = {}) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform vec2 d;' + fragmentShader, uniforms: { t: { value: null }, d: { value: new T.Vector4() }, ...uniforms }, depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false, ...o });
    // Only what is brighter than paper in full light glows, and it comes in softly.
    const bright = pass('vec3 f(vec2 p){vec3 c=min(texture2D(t,p).rgb,vec3(7.));float l=max(c.r,max(c.g,c.b));return c*smoothstep(.95,1.9,l)/(1.+l*.12);}void main(){gl_FragColor=vec4((f(u+d.xy)+f(u-d.xy)+f(u+vec2(d.x,-d.y))+f(u+vec2(-d.x,d.y)))*.25,1.);}');
    const less = pass('void main(){gl_FragColor=vec4(texture2D(t,u).rgb*.5+(texture2D(t,u+d.xy).rgb+texture2D(t,u-d.xy).rgb+texture2D(t,u+vec2(d.x,-d.y)).rgb+texture2D(t,u+vec2(-d.x,d.y)).rgb)*.125,1.);}');
    const more = pass('void main(){vec2 x=vec2(d.x*2.,0.),y=vec2(0.,d.y*2.);gl_FragColor=vec4((texture2D(t,u+x).rgb+texture2D(t,u-x).rgb+texture2D(t,u+y).rgb+texture2D(t,u-y).rgb+2.*(texture2D(t,u+d.xy).rgb+texture2D(t,u-d.xy).rgb+texture2D(t,u+vec2(d.x,-d.y)).rgb+texture2D(t,u+vec2(-d.x,d.y)).rgb))/12.,1.);}', {}, { blending: T.AdditiveBlending, transparent: true });
    // A grain too fine to see keeps dark walls from showing bands.
    const last = pass(`uniform sampler2D b;uniform float k,s;float n(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+s)*43758.5453);}
      void main(){vec4 c=texture2D(t,u);gl_FragColor=vec4(max(c.rgb,0.)+texture2D(b,u).rgb*k,clamp(c.a,0.,1.));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(n(gl_FragCoord.xy)-.5)/255.*gl_FragColor.a;}`, { b: { value: steps[0].texture }, k: { value: .2 }, s: { value: 0 } }, { toneMapped: true });
    const run = (mat, from, to, clear = true) => { sheet.material = mat; mat.uniforms.t.value = from.texture; mat.uniforms.d.value.set(1 / from.width, 1 / from.height, 0, 0); gl.setRenderTarget(to); const a = gl.autoClear; gl.autoClear = clear; gl.render(flat, view); gl.autoClear = a; };

    /* ---- the mirror: the same scene seen from under the floor, without what lies below it ---- */
    const from = new T.PerspectiveCamera(), at = new T.Vector3(), way = new T.Vector3(), up = new T.Vector3(), cut = new T.Vector4(), q = new T.Vector4(), floors = world.floors, HALF = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
    function reflect(hide) {
      at.setFromMatrixPosition(cam.matrixWorld); way.set(0, 0, -1).transformDirection(cam.matrixWorld); up.set(0, 1, 0).transformDirection(cam.matrixWorld);
      from.position.set(at.x, 2 * FLOOR - at.y, at.z); from.up.set(up.x, -up.y, up.z); from.lookAt(at.x + way.x, 2 * FLOOR - at.y - way.y, at.z + way.z); from.near = cam.near; from.far = 60; from.updateMatrixWorld(); from.projectionMatrix.copy(cam.projectionMatrix);
      mirror.mMirror.value.copy(HALF).multiply(from.projectionMatrix).multiply(from.matrixWorldInverse);
      // The near side of the view is laid on the floor itself (Lengyel), so nothing under it gets in.
      const e = from.projectionMatrix.elements; cut.set(0, 1, 0, -FLOOR - .004).applyMatrix4(from.matrixWorld.clone().transpose()); q.set((Math.sign(cut.x) + e[8]) / e[0], (Math.sign(cut.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cut.multiplyScalar(2 / cut.dot(q)); e[2] = cut.x; e[6] = cut.y; e[10] = cut.z + 1; e[14] = cut.w; from.projectionMatrixInverse.copy(from.projectionMatrix).invert();
      const off = [...floors, ...hide].filter(m => m.visible); for (const m of off) m.visible = false; gl.setRenderTarget(glass); gl.render(scene, from); for (const m of off) m.visible = true;
    }

    /* ---- the light from above, which goes with the viewer so that its shadows stay sharp enough ---- */
    const sun = world.sun, WIDE = 15; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 2.6; sun.shadow.normalBias = .02; sun.shadow.bias = -.0004; Object.assign(sun.shadow.camera, { left: -WIDE, right: WIDE, top: WIDE, bottom: -WIDE, near: 1, far: 40 }); sun.shadow.camera.updateProjectionMatrix();
    const GRID = 2 * WIDE / 2048 * 8;
    function follow() { way.set(0, 0, -1).transformDirection(cam.matrixWorld); const x = Math.round((cam.position.x + way.x * 7) / GRID) * GRID, z = Math.round((cam.position.z + way.z * 7) / GRID) * GRID; sun.target.position.set(x, 2, z); sun.position.set(x + 9, 19, z + 7.5); sun.target.updateMatrixWorld(); }

    function size(w, h, ratio) { const pw = Math.max(2, Math.round(w * ratio)), ph = Math.max(2, Math.round(h * ratio)); if (pw === W && ph === H) return; W = pw; H = ph; main.setSize(W, H); glass.setSize(Math.max(2, W >> 1), Math.max(2, H >> 1)); steps.forEach((s, i) => s.setSize(Math.max(2, W >> i + 1), Math.max(2, H >> i + 1))); }
    return {
      get level() { return level; }, size,
      /* For a PC that cannot keep up: first without the mirror, then without moving shadows and glow. Says whether there was anything left to take away. */
      less() { if (level > 1) return false; level++; return true; },
      draw(hide) {
        frame++; if (sun.castShadow !== level < 2) sun.castShadow = level < 2;
        if (level < 2 && (level === 0 || frame % 2)) { follow(); gl.shadowMap.needsUpdate = true; }
        const wet = level === 0 && cam.position.z > 9 && cam.position.y > FLOOR; mirror.kMirror.value = wet ? 1 : 0; if (wet) reflect(hide);
        gl.setRenderTarget(main); gl.render(scene, cam);
        if (level < 2) { run(bright, main, steps[0]); for (let i = 1; i < steps.length; i++) run(less, steps[i - 1], steps[i]); for (let i = steps.length - 1; i > 0; i--) run(more, steps[i], steps[i - 1], false); }
        last.uniforms.k.value = level < 2 ? .2 : 0; last.uniforms.s.value = frame % 64; run(last, main, null);
      },
    };
  }
  return { make, shiny };
})();
