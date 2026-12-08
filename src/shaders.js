'use strict';
// GLSL sources. The world pass renders a small G-buffer (2x2 texels per text cell);
// the composite pass turns every cell into one coloured glyph.

const MAT_GLSL = Object.entries(MAT).map(([k, v]) => `const int M_${k} = ${v};`).join('\n');

const GLSL_NOISE = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s/.9375; }
`;

const WORLD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec3 aCol;
layout(location=3) in vec3 aMat;
uniform mat4 uVP;
uniform mat4 uModel;
uniform float uTime;
uniform float uWind;
uniform float uHero;   // the player: no wind sway (its animation moves it, and its surface glyphs sit on the unswayed mesh)
out vec3 vPos; out vec3 vNor; out vec3 vCol; flat out int vMat; out float vAux; out float vAux2;
${MAT_GLSL}
void main(){
  vec3 p = (uModel * vec4(aPos, 1.0)).xyz;
  int m = int(aMat.x + 0.5);
  float aux = aMat.y;
  // plants and cloth sway with the wind; aux is the sway weight for these materials
  if (uHero < 0.5 && (m == M_LEAF || m == M_BARK || m == M_CLOTH || m == M_GHOST || m == M_PAPER)) {
    float w = aux * uWind;
    p.x += w * (sin(uTime * 1.3 + p.z * 0.4 + p.x * 0.2) * 0.10 + sin(uTime * 2.9 + p.x * 1.7) * 0.03);
    p.z += w * sin(uTime * 1.1 + p.x * 0.3) * 0.05;
    p.y += (m == M_GHOST) ? sin(uTime * 1.6 + p.y * 2.0) * 0.03 * aux : 0.0;
  }
  vPos = p;
  vNor = normalize(mat3(uModel) * aNor);
  vCol = aCol; vMat = m; vAux = aux; vAux2 = aMat.z;
  gl_Position = uVP * vec4(p, 1.0);
}`;

const SHADOW_FS = `#version 300 es
precision highp float;
flat in int vMat;
${MAT_GLSL}
void main(){ if (vMat == M_WATER || vMat == M_GHOST || vMat == M_CLOUD) discard; }`;

const LIGHT_UNIFORMS = `
uniform vec3 uCamPos, uCamFwd; uniform float uNear, uFar;
uniform float uTime;
uniform mat4 uShadowVP; uniform highp sampler2DShadow uShadow; uniform float uShadowTexel;
uniform vec3 uMoonDir, uMoonCol, uSkyCol, uGroundCol;
uniform vec4 uLPos[12]; uniform vec4 uLCol[12];
uniform vec3 uFogCol; uniform vec4 uFog;      // x: height-fog base y, y: height density, z: dist start, w: dist end
uniform float uFogAmt, uExposure, uDistFogAmt;
uniform vec3 uTarget; uniform float uFogDrift, uGrassWind, uGroundDetail;
uniform vec3 uWaterCol; uniform float uWaterY;
uniform vec3 uDirtCol;
uniform vec3 uFlowerA, uFlowerB; uniform float uFlowerDensity;
uniform vec3 uRimCol;
`;

const LIGHT_FUNCS = `
float shadowAt(vec3 P, vec3 N){
  vec4 sp = uShadowVP * vec4(P + N * 0.06, 1.0);
  vec3 sc = sp.xyz / sp.w * 0.5 + 0.5;
  if (sc.x < 0. || sc.x > 1. || sc.y < 0. || sc.y > 1.) return 1.0;
  float s = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1) - .5, float(i >> 1) - .5) * 1.5 * uShadowTexel;
    s += texture(uShadow, vec3(sc.xy + o, sc.z - 0.0012));
  }
  return s * 0.25;
}
// returns lit colour; fogLight accumulates light scattered by fog
vec3 shade(vec3 P, vec3 N, vec3 alb, float wrap, float spec, float rim, inout vec3 fogLight){
  vec3 Vd = -uCamFwd;
  float sh = shadowAt(P, N);
  float ndl = clamp((dot(N, uMoonDir) + wrap) / (1. + wrap), 0., 1.);
  vec3 hemi = mix(uGroundCol, uSkyCol, N.y * 0.5 + 0.5);
  vec3 c = alb * (uMoonCol * ndl * sh + hemi);
  // moon specular (water glints, wet stone)
  c += uMoonCol * spec * pow(max(dot(reflect(-uMoonDir, N), Vd), 0.), 60.) * sh * 3.0;
  for (int i = 0; i < 12; i++) {
    float r = uLPos[i].w; if (r <= 0.) continue;
    vec3 d = uLPos[i].xyz - P; float dist = length(d); vec3 l = d / max(dist, 1e-4);
    float att = pow(clamp(1. - dist / r, 0., 1.), 2.) / (1. + dist * dist * 0.25);
    float nl = clamp((dot(N, l) + wrap) / (1. + wrap), 0., 1.);
    c += alb * uLCol[i].rgb * nl * att * 2.2;
    c += uLCol[i].rgb * spec * pow(max(dot(reflect(-l, N), Vd), 0.), 30.) * att * 2.5;
    fogLight += uLCol[i].rgb * pow(clamp(1. - dist / r, 0., 1.), 3.);
  }
  // cool rim from behind gives silhouettes depth
  float fr = pow(1. - clamp(dot(N, Vd), 0., 1.), 3.);
  c += uRimCol * fr * rim * (0.4 + 0.6 * sh);
  return c;
}
vec3 applyFog(vec3 c, vec3 P, vec3 fogLight, out float fogAmt){
  // the mist drifts in the lookbook; in the game it holds still, so the ground's glyphs do not churn
  float n = fbm(P.xz * 0.16 + vec2(uTime * 0.05, -uTime * 0.035) * uFogDrift);
  float hf = clamp(exp(-(P.y - uFog.x) * uFog.y) * smoothstep(0.3, 0.8, n) * 1.3, 0., 1.) * uFogAmt;
  float vd = dot(P - uTarget, uCamFwd);
  float df = smoothstep(uFog.z, uFog.w, vd) * uDistFogAmt;
  float f = clamp(1. - (1. - hf) * (1. - df), 0., 0.94);
  fogAmt = f;
  return mix(c, uFogCol * (0.7 + 0.6 * n) + fogLight * 0.12, f);
}
vec3 tonemap(vec3 c){ c = 1. - exp(-c * uExposure); return pow(c, vec3(1. / 2.2)); }
vec2 encDepth(float vd){ float t = clamp((vd - uNear) / (uFar - uNear), 0., 1.) * 255.; return vec2(floor(t) / 255., fract(t)); }
`;

const WORLD_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; in vec3 vCol; flat in int vMat; in float vAux; in float vAux2;
layout(location=0) out vec4 oCol;
layout(location=1) out vec4 oData;
layout(location=2) out vec4 oEmit;
layout(location=3) out vec4 oDir;   // x: screen angle of the stroke / PI, y: stroke on, z: line mask
${MAT_GLSL}
${LIGHT_UNIFORMS}
uniform mat4 uVP; uniform float uAspect, uTileFreq, uStrokes;
uniform float uRays, uRayLen; uniform vec3 uRayCol;
uniform int uFineAny, uFineZoneMats, uFineN; uniform vec4 uFineZ[8]; uniform float uHero;
${GLSL_NOISE}
${LIGHT_FUNCS}
// screen-space angle (0..1 = 0..PI) of a world direction at P
float screenAngle(vec3 P, vec3 d){
  vec4 a = uVP * vec4(P, 1.), b = uVP * vec4(P + d * 0.05, 1.);
  vec2 s = b.xy / b.w - a.xy / a.w; s.x *= uAspect;
  float th = atan(s.y, s.x); if (th < 0.) th += 3.14159265;
  return th / 3.14159265;
}
// light shafts: march from the surface toward the eye through the sun's shadow map
float shafts(vec3 P){
  vec3 toEye = uCamPos - P; float D = min(length(toEye), uRayLen); vec3 dir = normalize(toEye);
  float j = hash12(gl_FragCoord.xy + fract(uTime) * 61.);
  float lit = 0.;
  for (int i = 0; i < 24; i++) {
    vec3 X = P + dir * D * (float(i) + j) / 24.;
    vec4 sp = uShadowVP * vec4(X, 1.); vec3 sc = sp.xyz / sp.w * 0.5 + 0.5;
    float s = (sc.x < 0. || sc.x > 1. || sc.y < 0. || sc.y > 1.) ? 1. : texture(uShadow, vec3(sc.xy, sc.z - 0.002));
    lit += s;
  }
  return lit / 24. * D / uRayLen;
}
float flicker(vec3 P){ return 0.8 + 0.2 * vnoise(vec2(uTime * 9. + P.x * 3., P.z * 3.)) + 0.1 * sin(uTime * 23. + P.y * 7.); }
void main(){
  vec3 P = vPos, N = normalize(vNor);
  int m = vMat; vec3 alb = vCol; vec3 emit = vec3(0); float sway = 0.5;
  float wrap = 0.15, spec = 0., rim = 1.0; float aux = vAux;
  vec3 fogLight = vec3(0);
  if (m == M_GRASS) {
    float n1 = fbm(P.xz * 0.35), n2 = vnoise(P.xz * 2.7);
    // uGrassWind 0 holds the grass still (阴间's ground in the game: its glyphs must not churn)
    float gt = uTime * uGrassWind;
    float wave = sin(dot(P.xz, vec2(0.55, 0.25)) - gt * 1.6);
    float gust = fbm(P.xz * 0.12 - vec2(gt * 0.25, gt * 0.1));
    sway = clamp(0.5 + 0.55 * wave * gust + (n2 - 0.5) * 0.35, 0., 1.);
    alb = vCol * (0.7 + 0.6 * n1) * (0.85 + 0.35 * smoothstep(0.6, 0.95, sway));
    wrap = 0.5; rim = 0.25;
    if (uGroundDetail > 0.) {
      // fine ground texture: tufts, pebbles and hairline cracks, so the ground has detail at glyph scale
      float n3 = vnoise(P.xz * 7.3), pb = vnoise(P.xz * 11.7 + 5.3), ck = abs(vnoise(P.xz * 2.6 + 1.7) - 0.5);
      float peb = smoothstep(0.74, 0.8, pb), crack = 1. - smoothstep(0.012, 0.035, ck);
      alb *= mix(1., (0.7 + 0.6 * n3) * (1. + 0.9 * peb) * (1. - 0.6 * crack), uGroundDetail);
    }
    float dirt = aux + (n1 - 0.5) * 0.55;
    if (dirt > 0.5) { m = M_DIRT; alb = uDirtCol * (0.7 + 0.6 * n2) * mix(1., 0.75 + 0.5 * vnoise(P.xz * 9.1), uGroundDetail); wrap = 0.1; sway = n2; }
    else if (P.y < uWaterY + 0.18) { m = M_DIRT; alb = uDirtCol * 0.55; }
    else {
      // world-anchored flower patches
      vec2 fc = floor(P.xz * 5.0);
      float patchN = vnoise(P.xz * 0.25 + 3.1);
      float h = hash12(fc);
      if (h < uFlowerDensity * (smoothstep(0.55, 0.85, patchN) * 0.3 + vAux2 * 3.0) * smoothstep(0.3, 0.6, patchN)) {
        m = M_FLOWER; alb = mix(uFlowerA, uFlowerB, hash12(fc + 7.)); emit = alb * 0.35; sway = hash12(fc + 3.);
      }
    }
  } else if (m == M_WATER) {
    vec2 q = P.xz;
    float r1 = vnoise(q * 1.3 + vec2(uTime * 0.35, uTime * 0.2));
    float r2 = vnoise(q * 3.1 - vec2(uTime * 0.5, -uTime * 0.3));
    N = normalize(vec3((r1 - .5) * 0.9 + (r2 - .5) * 0.5, 1.0, (r2 - .5) * 0.9));
    alb = uWaterCol; spec = 1.0; wrap = 0.; rim = 0.;
    sway = fract(r1 * 2.0 + r2);
  } else if (m == M_LEAF) { wrap = 0.45; rim = 0.8; }
  else if (m == M_CLOUD) { wrap = 0.9; rim = 1.4; sway = vnoise(P.xz * 0.8 + uTime * 0.1); }
  else if (m == M_STONE || m == M_ROOF) { spec = 0.08; }
  else if (m == M_FLOWER) { sway = hash12(floor(P.xz * 14.) + floor(P.y * 14.)); emit = vCol * 0.1; wrap = 0.4; }
  else if (m == M_BRUSH) { wrap = 0.55; rim = 1.0; alb = vCol * (0.75 + 0.5 * hash12(floor(P.xz * 4.) + floor(P.y * 4.) * 7.)); }
  else if (m == M_SILK) {
    float fold = sin(dot(P.xz, vec2(1.0, 0.7)) * 9. + sin(P.y * 0.8) * 1.5);
    vec3 T = normalize(cross(N, vec3(0, 1, 0)) + 1e-4);
    N = normalize(N + T * fold * 0.45);
    wrap = 0.8; rim = 1.2; spec = 0.05;
  }
  else if (m == M_MARBLE) { spec = 0.12; wrap = 0.05; float v = fbm(P.xz * 0.6 + P.y); alb = vCol * (0.92 + 0.12 * v); }
  else if (m == M_PLANK) { wrap = 0.2; }

  // stroke direction for brush-like materials
  vec4 dirOut = vec4(0);
  if (uStrokes < 0.5) {}
  else if (m == M_ROOF && N.y < 0.97) {
    vec3 down = normalize(vec3(0, -1, 0) - N * dot(N, vec3(0, -1, 0)));
    vec3 across = normalize(cross(N, down));
    float row = fract(dot(P, across) * uTileFreq);
    dirOut = vec4(screenAngle(P, down), 1., step(row, 0.55), 0);
  } else if (m == M_GRASS) {
    // blades: world-anchored columns across the screen, bands along the view, so each blade
    // becomes a short vertical streak of strokes with its own lean and shade
    vec3 rgt = normalize(cross(uCamFwd, vec3(0, 1, 0))); vec2 fw = normalize(uCamFwd.xz + 1e-4);
    float u = dot(P.xz, rgt.xz) * 7.5, bc = floor(u);
    float v = dot(P.xz, fw) * (0.6 + 0.8 * hash12(vec2(bc, 9.7))) + hash12(vec2(bc, 3.1)) * 3.;
    vec2 id = vec2(bc, floor(v));
    float hb = hash12(id);
    float lean = (hash12(id + 1.7) - 0.5) * 0.45 + (sway - 0.5) * 0.35;
    vec3 up = normalize(rgt * lean + vec3(0, 1, 0));
    float shadeB = 0.55 + 0.9 * hash12(id + 4.2);
    alb *= shadeB; if (hash12(id + 8.8) > 0.88) alb = mix(alb, vec3(0.16, 0.17, 0.06), 0.7);
    dirOut = vec4(screenAngle(P, up), 1., step(hb, 0.5), 0);
  } else if (m == M_BRUSH) {
    vec3 cid = floor(P * 3.5);
    float a = hash12(cid.xz + cid.y * 13.1) * 6.2832;
    vec3 T = normalize(cross(N, vec3(0.3, 1, 0.1)));
    vec3 B = cross(N, T);
    vec3 d = normalize(T * cos(a) + B * sin(a) + vec3(0, 0.6, 0));
    float sw = sin(uTime * 1.3 + P.x * 0.5) * 0.1;
    dirOut = vec4(fract(screenAngle(P, d) + sw), 1., step(hash12(cid.xy + 5.3), 0.86), 0);
  } else if ((m == M_PLANK || m == M_SILK) && abs(N.y) < 0.6) {
    vec3 T = normalize(cross(N, vec3(0, 1, 0)));
    float col = fract(dot(P, T) * uTileFreq * (m == M_SILK ? 0.7 : 1.0));
    dirOut = vec4(screenAngle(P, vec3(0, 1, 0)), 1., step(col, m == M_SILK ? 0.7 : 0.5), 0);
  }

  vec3 c;
  bool emissive = (m == M_FIRE || m == M_SPARK || m == M_GLASS || m == M_PAPER || m == M_SHROOM || m == M_RUNE || m == M_GOLD);
  if (emissive) {
    float fl = (m == M_FIRE || m == M_PAPER || m == M_GLASS) ? flicker(P) : 0.85 + 0.15 * sin(uTime * 2. + P.x * 4.);
    emit = vCol * max(aux, 0.5) * fl;
    c = emit + shade(P, N, vCol * 0.2, 0.3, 0., 0., fogLight);
  } else if (m == M_GHOST) {
    float fr = pow(1. - clamp(dot(N, -uCamFwd), 0., 1.), 2.);
    float pulse = 0.85 + 0.15 * sin(uTime * 1.7 + P.y * 3.);
    emit = vCol * (0.35 + 1.1 * fr) * pulse;
    c = emit + shade(P, N, vCol * 0.35, 0.6, 0., 0.5, fogLight);
    sway = fr;
  } else {
    c = shade(P, N, alb, wrap, spec, rim, fogLight) + emit;
  }
  float fogAmt;
  c = applyFog(c, P, fogLight, fogAmt);
  if (uRays > 0.) {
    vec3 rd = normalize(P - uCamPos);
    float phase = 0.35 + 0.65 * pow(max(dot(rd, uMoonDir), 0.), 3.);
    c += uRayCol * shafts(P) * phase * uRays;
  }
  emit *= (1. - fogAmt * 0.6);
  float vd = dot(P - uCamPos, uCamFwd);
  oCol = vec4(tonemap(c), float(m) / 255.);
  oData = vec4(encDepth(vd), sway, fogAmt);
  // a: direct-sun visibility, so the composite can let shadows carry daytime pictures
  oEmit = vec4(tonemap(emit), shadowAt(P, N) * smoothstep(-0.05, 0.2, dot(N, uMoonDir)));
  // fine-detail flag: these cells get a half-size glyph grid in the composite
  bool fine = ((uFineAny >> m) & 1) == 1;
  if (!fine && ((uFineZoneMats >> m) & 1) == 1)
    for (int i = 0; i < 8; i++) { if (i >= uFineN) break; if (distance(P, uFineZ[i].xyz) < uFineZ[i].w) fine = true; }
  // 1 = the player (game), 0.75 = fine detail, 0 = plain
  dirOut.w = uHero > 0.5 ? 1. : (fine ? 0.75 : 0.);
  oDir = dirOut;
}`;

// Particles: sparks, embers, will-o-wisps, petals. Rendered as points into the same G-buffer.
const POINT_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aCol;
layout(location=2) in vec2 aSM; // size in G-buffer texels, material
uniform mat4 uVP; uniform vec3 uCamPos, uCamFwd;
out vec3 vCol; out vec3 vPos; flat out int vMat;
void main(){
  vPos = aPos; vCol = aCol; vMat = int(aSM.y + .5);
  gl_Position = uVP * vec4(aPos, 1.0);
  gl_PointSize = aSM.x;
}`;

const POINT_FS = `#version 300 es
precision highp float;
in vec3 vCol; in vec3 vPos; flat in int vMat;
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oData; layout(location=2) out vec4 oEmit; layout(location=3) out vec4 oDir;
${MAT_GLSL}
${LIGHT_UNIFORMS}
${GLSL_NOISE}
${LIGHT_FUNCS}
void main(){
  vec3 fl = vec3(0); float fa;
  vec3 c = applyFog(vCol, vPos, fl, fa);
  float vd = dot(vPos - uCamPos, uCamFwd);
  oCol = vec4(tonemap(c), float(vMat) / 255.);
  oData = vec4(encDepth(vd), hash12(gl_FragCoord.xy), 0.);
  oEmit = vec4(tonemap(vCol * (1. - fa * 0.5)), 1.);
  oDir = vec4(0);
}`;

const QUAD_VS = `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1,-1), vec2(3,-1), vec2(-1,3));
void main(){ gl_Position = vec4(P[gl_VertexID], 0., 1.); }`;

function compositeFS(tables) {
  return `#version 300 es
precision highp float;
uniform sampler2D uC, uD, uE, uS, uAtlas, uAtlasF;
uniform float uMarbleBg, uInk, uBgSharp, uPure, uPureGain, uPureDen, uPureCut, uInkPaper, uGlowBg, uGlowLod, uBloomBg, uLightKey, uShadowK;
uniform vec3 uGround, uWB;
uniform vec2 uRes, uCell, uGrid, uOff, uAtlasGrid;
uniform vec2 uCamCell;
uniform float uTime, uBgAmt, uFgGain, uGlow, uVignette, uRaw, uRampGamma, uRampScale, uVoidBg, uCloudBg;
uniform vec3 uVoidTop;
uniform float uSat, uRedKeep, uAOK;
vec3 sat(vec3 c, float s){ float red = smoothstep(0.06, 0.25, c.r - max(c.g, c.b)) * uRedKeep; return max(mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, mix(s, 1.5, red)), 0.); }
out vec4 o;
${MAT_GLSL}
${GLSL_NOISE}
${tables}
struct Cell { vec3 col; vec3 front; int mat; float depth; float sway; float fog; vec4 dir; float fine; float sun; };
float dec(vec4 d){ return d.r + d.g / 255.; }
Cell fetchCell(ivec2 ci){
  ivec2 g = ivec2(uGrid);
  ci = clamp(ci, ivec2(0), g - 1);
  ivec2 b = ivec2(ci.x * 2, (g.y - 1 - ci.y) * 2);
  Cell c; c.depth = 9.; c.col = vec3(0); c.fine = 0.;
  for (int i = 0; i < 4; i++) {
    ivec2 t = b + ivec2(i & 1, i >> 1);
    vec4 C = texelFetch(uC, t, 0), D = texelFetch(uD, t, 0);
    c.col += C.rgb; c.fine = max(c.fine, texelFetch(uS, t, 0).w);
    float d = dec(D);
    if (d < c.depth) { c.depth = d; c.front = C.rgb; c.mat = int(C.a * 255. + .5); c.sway = D.b; c.fog = D.a; c.dir = texelFetch(uS, t, 0); c.sun = texelFetch(uE, t, 0).a; }
  }
  c.col *= 0.25;
  return c;
}
// one G-buffer texel = one fine (half-size) cell
Cell fetchFine(ivec2 fi){
  ivec2 g = ivec2(uGrid) * 2;
  fi = clamp(fi, ivec2(0), g - 1);
  ivec2 t = ivec2(fi.x, g.y - 1 - fi.y);
  vec4 C = texelFetch(uC, t, 0), D = texelFetch(uD, t, 0);
  Cell c; c.col = C.rgb; c.front = C.rgb; c.mat = int(C.a * 255. + .5); c.depth = dec(D);
  c.sway = D.b; c.fog = D.a; c.dir = texelFetch(uS, t, 0); c.fine = 1.; c.sun = texelFetch(uE, t, 0).a;
  return c;
}
int pick(int set, float t){
  t = clamp(t, 0., 0.999);
  ${Object.keys(GLYPH_SETS).map((k, i) => `if (set == ${i}) return ${k}[int(t * float(${k}_N))];`).join('\n  ')}
  return G_SPACE;
}
${Object.keys(GLYPH_SETS).map((k, i) => `const int S_${k} = ${i};`).join('\n')}

float glyph(int g, vec2 lf, bool fine){
  int cols = int(uAtlasGrid.x);
  vec2 slot = vec2(float(g % cols), float(g / cols));
  vec2 cs = fine ? uCell * 0.5 : uCell;
  lf = clamp(lf, vec2(0.5) / cs, 1. - vec2(0.5) / cs);
  vec2 uv = (slot + lf) / uAtlasGrid;
  return fine ? texture(uAtlasF, uv).r : texture(uAtlas, uv).r;
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 q = p - uRes * 0.5 + uOff;
  vec2 c = q / uCell + uGrid * 0.5;
  ivec2 ci = ivec2(floor(c)); vec2 lf = fract(c);
  Cell C = fetchCell(ci);
  bool fine = C.fine > 0.5 && uRaw < 0.5;
  vec2 camC = uCamCell;
  if (fine) { ci = ivec2(floor(c * 2.)); lf = fract(c * 2.); C = fetchFine(ci); camC *= 2.; }
  vec3 col = mix(C.col, C.front, 0.6);
  col = sat(col, uSat);
  float lum = dot(col, vec3(0.3, 0.55, 0.15));
  float L = pow(clamp(lum, 0., 1.), uRampGamma) * uRampScale;
  if (uPure > 0.5 && uInk < 0.5) L = pow(clamp(L, 0., 1.), uPureDen);
  // ink mode: paper is the light, glyphs are ink laid down where the image is dark
  if (uInk > 0.5) L = (uPure > 0.5 ? 0.22 : 0.12) + 0.8 * pow(clamp(1. - lum, 0., 1.), uRampGamma) * uRampScale;
  vec2 wc = vec2(ci) + camC + (fine ? 517.3 : 0.);
  float h = hash12(wc), h2 = hash12(wc + 31.7);
  int m = C.mat;
  float t = lum;
  int g = G_SPACE;
  float bgK = uBgAmt, fgK = uFgGain;

  if (C.dir.y > 0.5 && m != M_FLOWER) {
    // brush strokes: the glyph follows the surface's stroke direction on screen
    float jit = (m == M_GRASS) ? (h - 0.5) * 0.05 : (m == M_BRUSH ? (h - 0.5) * 0.08 : 0.);
    float th = fract(C.dir.x + jit + 1.) * 3.14159265;
    int sg = (th < 0.52 || th > 2.62) ? G_DASH : (th < 1.31 ? G_SLASH : (th < 1.83 ? G_BAR : G_BSLASH));
    bool line = C.dir.z > 0.5;
    if (m == M_GRASS) {
      g = line && lum > 0.05 + 0.08 * h ? sg : (h2 < 0.12 ? G_DOT : G_SPACE);
      if (!line) bgK *= 0.55;
    } else if (m == M_ROOF) {
      g = line ? (L > 0.05 ? sg : G_DOT) : (L > 0.35 ? G_DOT : G_SPACE);
      if (!line) bgK *= 0.7;
    } else if (m == M_BRUSH) {
      g = line ? sg : G_SPACE;
      fgK *= 0.8 + 0.5 * h;
    } else if (m == M_SILK) {
      g = line ? (L > 0.2 ? sg : pick(S_MIST, L * 2.)) : pick(S_MIST, L);
      bgK = uMarbleBg;
    } else {
      g = line ? sg : pick(S_BARK, L * 0.7);
    }
  } else if (m == M_MARBLE) {
    g = pick(S_CLOUD, 0.05 + (1. - smoothstep(0.25, 0.9, lum)) * 0.55 + (h - .5) * 0.1);
    bgK = uMarbleBg; fgK = 1.1;
  } else if (m == M_SILK) {
    g = pick(S_MIST, L); bgK = uMarbleBg;
  } else if (m == M_GRASS) {
    float dens = smoothstep(0.03, 0.3, lum);
    if (h2 > dens + 0.12) g = pick(S_GRASS, h * 0.35);
    else {
      float s = (C.sway - 0.5) * 2.0 + (h - 0.5) * 0.7;
      if (s < -0.85) g = LEAN[1];
      else if (s > 0.85) g = LEAN[0];
      else g = pick(S_GRASS, 0.25 + L * 1.0 + (h - .5) * 0.4);
    }
  } else if (m == M_FLOWER) {
    g = FLOWERS[int(C.sway * float(FLOWERS_N - 1) + .5)];
    fgK *= 1.25;
  } else if (m == M_DIRT) {
    g = pick(S_DIRT, L * 1.05 + (h - .5) * 0.08);
  } else if (m == M_WATER) {
    float w = sin(wc.x * 0.55 + uTime * 1.2 + sin(wc.y * 1.1 + uTime * 0.7) * 1.5);
    if (lum > 0.42) g = GLINT[int(h * 2.99)];
    else if (h2 < 0.25 + 0.2 * w) g = pick(S_WATER, 0.2 + L * 1.05 + w * 0.2);
    else g = pick(S_WATER, L * 1.05 + 0.15 + w * 0.3);
  } else if (m == M_LILY) {
    g = LILY[int(h * 3.99)];
  } else if (m == M_BARK || m == M_WOOD) {
    g = pick(S_BARK, L * 1.05 + (h - .5) * 0.12);
  } else if (m == M_LEAF || m == M_MOSS) {
    g = pick(S_LEAF, L * 1.05 + (h - .5) * 0.08);
  } else if (m == M_STONE || m == M_ROOF) {
    g = pick(S_STONE, L * 1.05 + (h - .5) * 0.1);
  } else if (m == M_FIRE) {
    g = pick(S_FIRE, L * 1.05 + (h - .5) * 0.08); fgK *= 1.2;
  } else if (m == M_SPARK) {
    g = SPARK[int(clamp(L * 3.0, 0., 2.99))]; fgK *= 1.4;
  } else if (m == M_CLOTH || m == M_SKIN) {
    g = pick(S_CLOTH, L * 1.05 + (h - .5) * 0.08);
  } else if (m == M_FUR) {
    g = pick(S_FUR, L * 1.05 + (h - .5) * 0.08);
  } else if (m == M_METAL || m == M_GOLD) {
    g = pick(S_METAL, L * 1.05 + (h - .5) * 0.08);
  } else if (m == M_GLASS || m == M_PAPER) {
    g = pick(S_PAPER, 0.2 + L * 0.8 + (h - .5) * 0.1);
  } else if (m == M_SHROOM) {
    g = pick(S_SHROOM, L * 1.05);
  } else if (m == M_RUNE) {
    g = RUNES[int(h * float(RUNES_N) * 0.999)]; fgK *= 1.3;
  } else if (m == M_GHOST) {
    g = pick(S_GHOST, 0.15 + L * 1.05 + (h - .5) * 0.08);
    fgK *= 1.25; bgK *= 0.6;
  } else if (m == M_CLOUD) {
    g = pick(S_CLOUD, 0.1 + (C.sway - .3) * 0.7 + (1. - smoothstep(0.2, 0.8, lum)) * 0.4 + (h - .5) * 0.1);
    bgK = uCloudBg; fgK = 1.15;
  } else if (m == M_VOID) {
    float sky = pow(clamp(1. - p.y / uRes.y, 0., 1.), 1.6);
    col = mix(col, uVoidTop, sky);
    g = pick(S_MIST, L * 0.9 + (h - .5) * 0.08); bgK = uVoidBg; fgK *= 0.8;
  } else {
    g = pick(S_GEN, L * 1.05);
  }
  // fog dissolves glyphs into soft mist characters
  if (C.fog > 0.55 && m != M_SPARK && m != M_FIRE && m != M_FLOWER && h2 < (C.fog - 0.55) * 2.4)
    g = pick(S_MIST, L * 1.05 + (h - .5) * 0.08);

  // pure mode: true darkness is empty space, so shapes read by their silhouettes
  bool lit = (m == M_FIRE || m == M_SPARK || m == M_GLASS || m == M_PAPER || m == M_RUNE || m == M_GOLD || m == M_FLOWER || m == M_LILY || m == M_GHOST);
  if (uPure > 0.5 && uInk < 0.5) {
    if (!lit && lum < uPureCut * (0.5 + h2)) g = G_SPACE;
    if (lit) fgK *= 1.3;
    // in light, crowd the cells: bright stone, cloud and sky fill with glyphs by brightness
    if (m == M_MARBLE) g = pick(S_STONE, L * 0.8 + (h - .5) * 0.1);
    else if (m == M_CLOUD) g = pick(S_CLOUD, 0.05 + L * 0.9 + (h - .5) * 0.1);
    else if (m == M_SILK && C.dir.y < 0.5) g = pick(S_MIST, 0.3 + L * 0.7);
    if (lit && (m == M_PAPER || m == M_GLASS)) g = pick(S_CLOUD, 0.2 + L * 0.6 + (h - .5) * 0.1);
  }
  // eyes and nostrils: a crisp dark hole on light grounds is drawn as dense dark ink, on dark grounds left empty
  if (m == M_EYE) { g = (uInk > 0.5 || uLightKey > 0.5) ? pick(S_GEN, 0.95) : G_SPACE; }
  // daylight: cast shadows carry the picture. Shade thins out to sparse, cool, dim glyphs
  float shd = (uPure > 0.5 && uInk < 0.5 && !lit && m != M_VOID) ? (1. - C.sun) * uShadowK : 0.;
  // daylight ink: cells in cast shadow get the densest marks, so shade is drawn rather than lit
  if (uPure > 0.5 && uInk > 0.5 && !lit && m != M_VOID && m != M_EYE && C.sun < 0.5 && h2 < 0.85) g = pick(S_GEN, 0.55 + 0.35 * (1. - lum) + (h - .5) * 0.1);
  if (shd > 0. && h2 < shd * 0.6) g = (h < 0.25 ? G_DOT : G_SPACE);
  // occlusion halo: darken cells sitting just behind a nearer neighbour
  float ao = 0.;
  for (int k = 0; k < 4; k++) {
    ivec2 o2 = ivec2(k == 0 ? 1 : k == 1 ? -1 : 0, k == 2 ? 1 : k == 3 ? -1 : 0);
    Cell N; if (fine) N = fetchFine(ci + o2); else N = fetchCell(ci + o2);
    ao = max(ao, smoothstep(0.004, 0.03, C.depth - N.depth));
  }
  float shadeK = 1. - uAOK * ao;
  // ink on paper: silhouettes are drawn as a contour line so light forms still read
  bool edge = uInk > 0.5 && uPure > 0.5 && ao > 0.5 && m != M_VOID;
  if (edge) g = pick(S_GEN, 0.8 + h * 0.15);
  // white space: bright architecture, cloud and sky give way to bare paper
  if (uInk > 0.5 && uPure > 0.5 && (m == M_SKIN || m == M_FUR) && !edge) g = pick(S_CLOTH, 0.45 + 0.5 * (1. - lum) + (h - .5) * 0.1);
  bool paperMat = (m == M_MARBLE || m == M_CLOUD || m == M_VOID || m == M_STONE || m == M_SILK || m == M_ROOF);
  if (uInk > 0.5 && uPure > 0.5 && !edge && paperMat && lum > uInkPaper * (0.85 + 0.3 * h2)) g = (h2 < 0.06 ? G_DOT : G_SPACE);

  if (uRaw > 0.5) { o = vec4(col, 1.); return; }
  float a = glyph(g, lf, fine);
  vec3 fg = col * fgK * (1.0 + 0.8 * (1. - smoothstep(0., 0.4, lum)));
  if (uPure > 0.5 && uInk < 0.5) {
    fg = col * fgK * uPureGain * (0.55 + 0.45 * smoothstep(0.02, 0.35, lum));
    fg /= max(1., max(fg.r, max(fg.g, fg.b)) * 0.92);   // keep the hue instead of clipping to white
  }
  if (shd > 0.) { fg *= mix(1., 0.32, shd); fg *= mix(vec3(1.), vec3(0.72, 0.84, 1.15), shd); }
  else if (uPure > 0.5 && uShadowK > 0. && !lit) fg *= 1. + 0.18 * uShadowK * C.sun;
  if (uPure > 0.5 && uLightKey > 0.5) {
    // light key: the glow carries the broad light, each glyph carries the local detail, so it is
    // drawn a step brighter than the glow where the surface is brighter, and darker where it is darker
    vec3 gl0 = sat(textureLod(uC, vec2(c.x, uGrid.y - c.y) / uGrid, uGlowLod).rgb, uSat);
    float gL = dot(gl0, vec3(0.3, 0.55, 0.15));
    float d = lum - gL;
    vec3 cc = sat(col, uSat * 1.25);
    fg = d > 0. ? mix(cc, vec3(1., 0.98, 0.94), 0.25) * 1.12 : cc * mix(0.75, 0.35, smoothstep(0., 0.3, -d));
    if (lit) fg = cc * 1.25;
  }
  if (uInk > 0.5 && uPure < 0.5) { vec3 cc = sat(col, uSat * 2.2); fg = cc / max(max(cc.r, max(cc.g, cc.b)), 0.05) * mix(0.3, 0.78, smoothstep(0.05, 0.95, lum)); }
  if (uInk > 0.5 && uPure > 0.5) {
    // ink on paper: the glyph keeps the object's own colour, a step darker than it is lit, so values hold
    vec3 cc = sat(col / uWB, uSat * 2.0);
    fg = cc * 0.62; fg /= max(1., max(fg.r, max(fg.g, fg.b)) / 0.8);
    if (edge) fg *= 0.6;
  }
  vec2 suv = vec2(c.x, uGrid.y - c.y) / uGrid;
  vec3 sm = textureLod(uC, suv, 0.).rgb;
  sm = sat(sm, uSat);
  vec3 bg = mix(col, sm, 0.7 * (1. - uBgSharp)) * bgK;
  // pure glyph mode: no picture under the text, only a flat ground; every glyph carries its own colour
  if (uPure > 0.5) {
    // a little glow: only light, blurred far past any shape (several cells), never a readable picture
    vec3 lightBg = textureLod(uC, suv, uGlowLod).rgb * 0.6 + textureLod(uC, suv, uGlowLod + 1.5).rgb * 0.4;
    bg = uGround + sat(lightBg, uSat) * uGlowBg;
  }
  if (uInk > 0.5 && uPure < 0.5) { float pv = 1. - 0.06 * smoothstep(0.3, 0.9, length(vec2(c.x / uGrid.x, c.y / uGrid.y) - 0.5)); bg = mix(vec3(0.955, 0.93, 0.875), sat(col, uSat * 1.4) * 1.08, 0.3) * pv; }
  vec3 outc = uInk > 0.5 ? mix(bg, fg * shadeK, a) : mix(bg, fg, a) * shadeK;

  // bloom from emissive buffer
  vec2 uv = (vec2(c.x, uGrid.y - c.y)) / uGrid;
  vec3 glow = textureLod(uE, uv, 2.0).rgb * 0.18 + textureLod(uE, uv, 3.5).rgb * 0.22 + textureLod(uE, uv, 5.0).rgb * 0.3;
  outc += sat(glow, uSat) * uGlow * (uPure > 0.5 ? (uInk > 0.5 ? 0. : uBloomBg + (1. - uBloomBg) * a) : 1. - 0.5 * a);

  vec2 vq = p / uRes - 0.5;
  outc *= 1. - uVignette * smoothstep(0.25, 0.85, length(vq * vec2(1.0, 1.15)));
  o = vec4(outc, 1.);
}`;
}
