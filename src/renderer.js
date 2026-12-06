'use strict';
// WebGL2 ASCII renderer.
// Pass 1: shadow map from the moon.  Pass 2: G-buffer at 2x2 texels per text cell (4x4 for env.v2 scenes, see v2.js)
// (lit colour + material, depth/sway/fog, emissive).  Pass 3: one glyph per cell.

const SS = 2; // G-buffer texels per cell, per axis

class AsciiRenderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.cellCss = opts.cell || [6, 11];
    this.font = opts.font || '"JetBrains Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace';
    this.dpr = opts.dpr || Math.min(window.devicePixelRatio || 1, 2);
    this.shadowSize = 2048;
    this.worldProg = this.program(WORLD_VS, WORLD_FS);
    this.shadowProg = this.program(WORLD_VS, SHADOW_FS);
    this.pointProg = this.program(POINT_VS, POINT_FS);
    this.makeShadowMap();
    this.pointBuf = gl.createBuffer();
    this.pointVao = gl.createVertexArray();
    gl.bindVertexArray(this.pointVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
    gl.bindVertexArray(null);
    this.emptyVao = gl.createVertexArray();
    this.buildFont();
  }

  // ---------- GL helpers ----------
  shader(type, src) {
    const gl = this.gl, s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      const lines = src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n');
      console.error(log + '\n' + lines);
      throw new Error('Shader compile failed: ' + log);
    }
    return s;
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    gl.attachShader(p, this.shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, this.shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link failed: ' + gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const name = info.name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }
  tex(w, h, { filter, mip = false, internal, format, type } = {}) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal || gl.RGBA8, w, h, 0, format || gl.RGBA, type || gl.UNSIGNED_BYTE, null);
    const f = filter || gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  makeShadowMap() {
    const gl = this.gl, S = this.shadowSize;
    this.shadowTex = this.tex(S, S, { filter: gl.LINEAR, internal: gl.DEPTH_COMPONENT24, format: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---------- font / glyph atlas ----------
  buildFont() {
    const gl = this.gl;
    this.cellW = Math.round(this.cellCss[0] * this.dpr);
    this.cellH = Math.round(this.cellCss[1] * this.dpr);
    this.atlas = buildGlyphAtlas(this.cellW, this.cellH, this.font);
    if (this.atlasTex) gl.deleteTexture(this.atlasTex);
    this.atlasTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.atlas.canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // half-size atlas for the fine-detail glyph grid (same slot layout)
    this.atlasF = buildGlyphAtlas(Math.max(3, Math.round(this.cellW / 2)), Math.max(5, Math.round(this.cellH / 2)), this.font);
    if (this.atlasFTex) gl.deleteTexture(this.atlasFTex);
    this.atlasFTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.atlasFTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.atlasF.canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.compProg = this.program(QUAD_VS, compositeFS(glyphTablesGLSL(this.atlas)));
    this.gW = 0; // force G-buffer rebuild
  }

  ensureGBuffer() {
    const gl = this.gl;
    const W = this.canvas.width, H = this.canvas.height;
    // a snapping camera slides the grid by up to a cell each way, so it needs a wider margin
    const pad = this.snap ? 6 : 2;
    let cols = Math.ceil(W / this.cellW) + pad, rows = Math.ceil(H / this.cellH) + pad;
    const v2 = this.useV2();
    const ss = v2 ? (this.scene.env.v2.ss || 4) : SS;   // the game samples 8x8 per cell for finer glyph shapes
    if (v2) { cols += cols & 1; rows += rows & 1; }   // double-size glyphs need an even grid
    if (cols === this.cols && rows === this.rows && this.gW && ss === this.ss) return;
    this.cols = cols; this.rows = rows; this.ss = ss;
    const w = cols * ss, h = rows * ss; this.gW = w; this.gH = h;
    if (this.gb) { this.gb.tex.forEach((t) => gl.deleteTexture(t)); gl.deleteRenderbuffer(this.gb.depth); gl.deleteFramebuffer(this.gb.fb); }
    const tex = [this.tex(w, h, { filter: gl.LINEAR, mip: true }), this.tex(w, h), this.tex(w, h, { filter: gl.LINEAR, mip: true }), this.tex(w, h)];
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.gb = { fb, tex, depth };
  }

  useV2() { return !!(this.scene && this.scene.env.v2 && !this.legacy); }

  // ---------- scene ----------
  loadScene(scene) {
    const gl = this.gl;
    this.scene = scene;
    if (this.mesh) this.freeMesh(this.mesh);
    this.mesh = this.uploadMesh(scene.build()); this.mesh.data = null;   // only actors keep their vertex data
    this.vao = this.mesh.vao; this.count = this.mesh.count;
    this.actors = [];
  }

  // A mesh on the GPU. Moving things (the player) are their own meshes, drawn with a model matrix.
  uploadMesh(data, usage) {
    const gl = this.gl, vao = gl.createVertexArray(), vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW);
    const B = STRIDE * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, B, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, B, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, B, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, B, 36);
    gl.bindVertexArray(null);
    return { vao, vbo, count: data.length / STRIDE, data };
  }
  freeMesh(m) { const gl = this.gl; gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vbo); if (m.surfVbo) { gl.deleteBuffer(m.surfVbo); gl.deleteVertexArray(m.surfVao); } }
  drawAll(prog) {
    const gl = this.gl;
    gl.uniformMatrix4fv(prog.u.uModel, false, M4.ident());
    if (prog.u.uHero) gl.uniform1f(prog.u.uHero, 0);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.count);
    for (const a of this.actors || []) {
      if (!a.mesh || a.hidden) continue;
      gl.uniformMatrix4fv(prog.u.uModel, false, (prog === this.shadowProg && a.shadowModel) || a.model);
      if (prog.u.uHero) gl.uniform1f(prog.u.uHero, a.hero ? 1 : 0);
      gl.bindVertexArray(a.mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, a.mesh.count);
    }
    if (prog.u.uHero) gl.uniform1f(prog.u.uHero, 0);
  }

  resize(cssW, cssH) {
    const W = Math.round(cssW * this.dpr), H = Math.round(cssH * this.dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
  }

  camera() {
    const c = this.scene.camera;
    const W = this.canvas.width, H = this.canvas.height;
    const wpp = c.viewH / H; // world units per device pixel at the focus plane
    const p = c.pitch, y = c.yaw || 0;
    const f = [-Math.sin(y) * Math.cos(p), -Math.sin(p), -Math.cos(y) * Math.cos(p)];
    const D = c.dist || 60;
    let target = c.target;
    // Snapping camera (game mode): the camera only moves in whole steps of 2 cells across the screen,
    // so every surface keeps the same glyph from frame to frame instead of shimmering. The remainder
    // is applied as a pixel shift of the finished image (resid), so the motion itself stays smooth.
    this.resid = [0, 0]; this.camCell = [0, 0];
    if (this.snap) {
      const rt = V.norm(V.cross(f, [0, 1, 0])), up = V.cross(rt, f);
      const wppF = c.fov ? 2 * D * Math.tan(c.fov / 2) / H : wpp;
      const S = 2, pr = this.cellW * wppF * S, pu = this.cellH * wppF * S;
      const tr = V.dot(target, rt), tu = V.dot(target, up);
      const kr = Math.round(tr / pr), ku = Math.round(tu / pu);
      target = V.add(target, V.add(V.mul(rt, kr * pr - tr), V.mul(up, ku * pu - tu)));
      // whole device pixels only: a fractional shift spreads every 1-pixel blade over two pixels at half
      // strength, so thin strokes dimmed and shimmered while the view moved
      this.resid = [Math.round((tr - kr * pr) / wppF), Math.round((tu - ku * pu) / wppF)];
      this.camCell = [kr * S, ku * S];
    }
    const eye = V.sub(target, V.mul(f, D));
    const view = M4.lookAt(eye, target, [0, 1, 0]);
    const gw = this.cols * this.cellW, gh = this.rows * this.cellH;
    let proj, near, far;
    if (c.fov) {
      near = 1; far = D + 160;
      const t = Math.tan(c.fov / 2) * gh / H;
      proj = M4.persp(2 * Math.atan(t), gw / gh, near, far);
    } else {
      near = 1; far = D + 120;
      const hw = gw * wpp / 2, hh = gh * wpp / 2;
      proj = M4.ortho(-hw, hw, -hh, hh, near, far);
    }
    return { eye, f, view, proj, vp: M4.mul(proj, view), near, far, target };
  }

  setLightUniforms(u, cam, t, lights) {
    const gl = this.gl, e = this.scene.env;
    gl.uniform3fv(u.uCamPos, cam.eye); gl.uniform3fv(u.uCamFwd, cam.f);
    gl.uniform1f(u.uNear, cam.near); gl.uniform1f(u.uFar, cam.far);
    gl.uniform1f(u.uTime, t);
    gl.uniformMatrix4fv(u.uShadowVP, false, this.shadowVP);
    gl.uniform1f(u.uShadowTexel, 1 / this.shadowSize);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.uniform1i(u.uShadow, 0);
    gl.uniform3fv(u.uMoonDir, V.norm(e.moonDir)); gl.uniform3fv(u.uMoonCol, e.moonCol);
    gl.uniform3fv(u.uSkyCol, e.sky); gl.uniform3fv(u.uGroundCol, e.ground);
    const lp = new Float32Array(48), lc = new Float32Array(48);
    lights.slice(0, 12).forEach((L, i) => { lp.set([...L.p, L.r], i * 4); lc.set([...L.c, 1], i * 4); });
    gl.uniform4fv(u.uLPos, lp); gl.uniform4fv(u.uLCol, lc);
    const F = e.fog;
    gl.uniform3fv(u.uFogCol, F.col); gl.uniform4fv(u.uFog, [F.base, F.density, F.distStart, F.distEnd]);
    gl.uniform1f(u.uFogAmt, F.amt); gl.uniform1f(u.uDistFogAmt, F.distAmt);
    gl.uniform1f(u.uExposure, e.exposure || 1.6);
    // distance fog is measured from a fixed point in the game (env.fogRef), not the moving camera,
    // so the far ground does not change glyphs every time the camera steps
    gl.uniform3fv(u.uTarget, e.fogRef || cam.target); gl.uniform1f(u.uFogDrift, e.fogDrift ?? 1); gl.uniform1f(u.uGrassWind, e.grassWind ?? 1); gl.uniform1f(u.uGroundDetail, e.groundDetail ?? 0);
    gl.uniform3fv(u.uWaterCol, e.water ? e.water.col : [0, 0, 0]); gl.uniform1f(u.uWaterY, e.water ? e.water.y : -99);
    gl.uniform3fv(u.uDirtCol, e.dirt || [0.2, 0.15, 0.1]);
    const fl = e.flowers || { a: [1, 1, 1], b: [1, 1, 1], density: 0 };
    gl.uniform3fv(u.uFlowerA, fl.a); gl.uniform3fv(u.uFlowerB, fl.b); gl.uniform1f(u.uFlowerDensity, fl.density);
    gl.uniform3fv(u.uRimCol, e.rim || [0.1, 0.12, 0.2]);
  }

  render(t) {
    const gl = this.gl, sc = this.scene, e = sc.env;
    this.ensureGBuffer();
    const cam = this.camera();
    const lights = sc.lights ? sc.lights(t) : [];

    // ---- shadow pass ----
    const sb = sc.shadowBox || { center: sc.camera.target, half: 30 };
    const L = V.norm(e.moonDir);
    const sEye = V.add(sb.center, V.mul(L, 80));
    const sView = M4.lookAt(sEye, sb.center, Math.abs(L[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
    this.shadowVP = M4.mul(M4.ortho(-sb.half, sb.half, -sb.half, sb.half, 1, 200), sView);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.shadowProg.p);
    gl.uniformMatrix4fv(this.shadowProg.u.uVP, false, this.shadowVP);
    gl.uniform1f(this.shadowProg.u.uTime, t); gl.uniform1f(this.shadowProg.u.uWind, e.shadowWind ?? e.wind ?? 1);
    this.drawAll(this.shadowProg);

    // ---- G-buffer pass ----
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.gb.fb);
    gl.viewport(0, 0, this.gW, this.gH);
    const fogDisp = e.fog.col.map((v) => Math.pow(1 - Math.exp(-v * (e.exposure || 1.6)), 1 / 2.2));
    gl.clearBufferfv(gl.COLOR, 0, [...fogDisp, 0]);
    gl.clearBufferfv(gl.COLOR, 1, [1, 1, 0.5, 1]);
    gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 1]);
    gl.clearBufferfv(gl.COLOR, 3, [0, 0, 0, 0]);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const wp = this.worldProg;
    gl.useProgram(wp.p);
    gl.uniformMatrix4fv(wp.u.uVP, false, cam.vp);
    gl.uniform1f(wp.u.uWind, e.wind ?? 1);
    gl.uniform1f(wp.u.uAspect, (this.cols * this.cellW) / (this.rows * this.cellH));
    gl.uniform1f(wp.u.uTileFreq, e.tile ?? 4);
    gl.uniform1f(wp.u.uStrokes, e.strokes ? 1 : 0);
    gl.uniform1f(wp.u.uRays, e.rays ? e.rays.amt : 0);
    gl.uniform1f(wp.u.uRayLen, e.rays ? e.rays.len : 30);
    gl.uniform3fv(wp.u.uRayCol, e.rays ? e.rays.col : [0, 0, 0]);
    const fe = e.fine || {}, mask = (l) => (l || []).reduce((a, k) => a | (1 << MAT[k]), 0);
    gl.uniform1i(wp.u.uFineAny, mask(fe.mats));
    gl.uniform1i(wp.u.uFineZoneMats, mask(fe.zoneMats));
    const zones = (typeof fe.zones === 'function' ? fe.zones(t) : fe.zones || []).slice(0, 8);
    const zf = new Float32Array(32); zones.forEach((z, i) => zf.set(z, i * 4));
    gl.uniform1i(wp.u.uFineN, zones.length); gl.uniform4fv(wp.u.uFineZ, zf);
    this.setLightUniforms(wp.u, cam, t, lights);
    this.drawAll(wp);

    // particles
    const parts = sc.particles ? sc.particles(t) : [];
    this.v2Parts = parts;
    if (parts.length) {
      const arr = new Float32Array(parts.length * 8);
      parts.forEach((q, i) => arr.set([...q.p, ...q.c, q.s * this.ss, q.m], i * 8));
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      const pp = this.pointProg;
      gl.useProgram(pp.p);
      gl.uniformMatrix4fv(pp.u.uVP, false, cam.vp);
      this.setLightUniforms(pp.u, cam, t, lights);
      gl.bindVertexArray(this.pointVao);
      // v2 draws particles as free glyphs later; here they only feed the bloom
      const v2p = this.useV2();
      if (v2p) { gl.drawBuffers([gl.NONE, gl.NONE, gl.COLOR_ATTACHMENT2, gl.NONE]); gl.depthMask(false); }
      gl.drawArrays(gl.POINTS, 0, parts.length);
      if (v2p) { gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]); gl.depthMask(true); }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.gb.tex[2]);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindTexture(gl.TEXTURE_2D, this.gb.tex[0]);
    gl.generateMipmap(gl.TEXTURE_2D);

    if (this.useV2()) { this.compositeV2(t, cam); this.lastCam = cam; return; }
    // ---- composite ----
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.DEPTH_TEST);
    const cp = this.compProg, u = cp.u;
    gl.useProgram(cp.p);
    const bind = (unit, tex, name) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u[name], unit); };
    bind(0, this.gb.tex[0], 'uC'); bind(1, this.gb.tex[1], 'uD'); bind(2, this.gb.tex[2], 'uE'); bind(3, this.atlasTex, 'uAtlas'); bind(4, this.gb.tex[3], 'uS'); bind(5, this.atlasFTex, 'uAtlasF');
    gl.uniform1f(u.uPure, e.pure ? 1 : 0); gl.uniform1f(u.uPureGain, e.pureGain ?? 1.7); gl.uniform1f(u.uPureDen, e.pureDen ?? 0.8); gl.uniform1f(u.uPureCut, e.pureCut ?? 0.05); gl.uniform1f(u.uInkPaper, e.inkPaper ?? 0.62); gl.uniform1f(u.uGlowBg, e.glowBg ?? 0); gl.uniform1f(u.uGlowLod, e.glowLod ?? 4.5); gl.uniform1f(u.uBloomBg, e.bloomBg ?? 0.25); gl.uniform1f(u.uLightKey, e.lightKey ? 1 : 0); gl.uniform1f(u.uShadowK, e.shadowK ?? 0);
    gl.uniform3fv(u.uWB, e.wb || [1, 1, 1]); gl.uniform3fv(u.uGround, e.ground2 || [0.012, 0.012, 0.016]);
    gl.uniform1f(u.uMarbleBg, e.marbleBg ?? 0.75);
    gl.uniform1f(u.uInk, e.ink ? 1 : 0);
    gl.uniform1f(u.uBgSharp, e.bgSharp ?? 0);
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform2f(u.uCell, this.cellW, this.cellH);
    gl.uniform2f(u.uGrid, this.cols, this.rows);
    gl.uniform2f(u.uOff, 0, 0);
    gl.uniform2f(u.uAtlasGrid, this.atlas.cols, this.atlas.rows);
    gl.uniform2f(u.uCamCell, 0, 0);
    gl.uniform1f(u.uTime, t);
    gl.uniform1f(u.uBgAmt, e.bg ?? 0.16);
    gl.uniform1f(u.uFgGain, e.fg ?? 1.35);
    gl.uniform1f(u.uGlow, e.glow ?? 1.0);
    gl.uniform1f(u.uVignette, e.vignette ?? 0.45);
    gl.uniform1f(u.uRaw, this.raw ? 1 : 0);
    gl.uniform1f(u.uSat, e.sat ?? 1.35);
    gl.uniform1f(u.uRedKeep, e.redKeep ?? 0);
    gl.uniform1f(u.uAOK, e.ao ?? 0.45);
    gl.uniform1f(u.uRampGamma, e.rampGamma ?? 0.7);
    gl.uniform1f(u.uRampScale, e.rampScale ?? 1.0);
    gl.uniform1f(u.uVoidBg, e.voidBg ?? 0.08);
    gl.uniform1f(u.uCloudBg, e.cloudBg ?? 0.7);
    gl.uniform3fv(u.uVoidTop, e.voidTop || fogDisp);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.lastCam = cam;
  }

  // Project a world point to CSS pixels (for labels).
  project(p) {
    const cam = this.lastCam || this.camera();
    const v = cam.vp;
    const x = v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12];
    const y = v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13];
    const w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15];
    const gw = this.cols * this.cellW, gh = this.rows * this.cellH;
    const r = this.resid || [0, 0];
    const sx = (x / w) * gw / 2 + this.canvas.width / 2 - r[0], sy = -(y / w) * gh / 2 + this.canvas.height / 2 + r[1];
    return [sx / this.dpr, sy / this.dpr];
  }
}
