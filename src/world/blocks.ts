/**
 * Pictures pressed into blocks of four by four dots, a quarter of their size, as the graphics card itself does it: one dot drawn here is
 * one block of 128 bits. Every kind of block is drawn over the same field with its error as depth, so the truest one stays.
 * BC7 for colours and plain numbers, BC5 for normals. The layout of the bits is laid down in the Khronos Data Format Specification.
 */

/** Which dots of a block belong to the second of its two parts, and the dot of that part whose number is a bit shorter. Read back from the card. */
const PARTS = [
  52428, 34952, 61166, 60616, 51328, 65260, 65224, 60544, 51200, 65516, 65152, 59392, 65512, 65280, 65520, 61440, 63248, 142, 28928, 2254, 140, 29456, 12544, 36046, 2188, 12560, 26214, 13932, 6120, 4080, 29070, 14748,
  43690, 61680, 23130, 13260, 15420, 21930, 38550, 42330, 29646, 5064, 12876, 15324, 27030, 49980, 39270, 1632, 626, 1252, 20032, 10016, 51510, 37740, 14790, 25500, 37686, 40134, 33150, 59160, 52464, 4044, 30532, 60962,
];
const LAST = [
  15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 2, 8, 2, 2, 8, 8, 15, 2, 8, 2, 2, 8, 8, 2, 2, 15, 15, 6, 8, 2, 8, 15, 15, 2, 8, 2, 2, 2, 15, 15, 6, 6, 2, 6, 8, 15, 15, 2, 2, 15, 15, 15, 15, 15, 2, 2, 15,
];
/** Both in one number each. */
const SPLIT = new Uint32Array(64).map((_, i) => PARTS[i] | (LAST[i] << 16));

const VERT = `#version 300 es
void main(){ gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;

const HEAD = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tPic; uniform int uLod; uniform ivec2 uSize; uniform bool uGamma;
// The blocks of one size follow each other row by row, whatever the width of the field they are drawn on: how wide that is, where this
// size begins, and how many blocks to a row it has.
uniform int uWide, uFrom, uRow;
// Always one. A loop that ends at a multiple of it is not written out in full by the compiler, which would take ten seconds.
uniform int uIt;
layout(location = 0) out uvec4 oBlock;
// The block is put together in four loose numbers. Some drivers go wrong for a while when one of a vector is picked by a sum.
vec4 px[16]; uint bits[4]; int at = 0;
void put(uint v, int n){
  int w = at >> 5, s = at & 31;
  bits[w] |= v << s;
  if (s + n > 32) bits[w + 1] |= v >> (32 - s);
  at += n;
}
ivec2 corner(){ int i = (int(gl_FragCoord.y) - uFrom) * uWide + int(gl_FragCoord.x); return ivec2(i % uRow, i / uRow) * 4; }
// The dots of this block, 0 to 255. Colours are pressed as they are stored, not as light.
void take(){
  for (int i = 0; i < 4; i++) bits[i] = 0u;
  ivec2 b = corner();
  for (int i = 0; i < 16; i++) {
    vec4 c = texelFetch(tPic, min(b + ivec2(i & 3, i >> 2), uSize - 1), uLod);
    if (uGamma) c.rgb = mix(c.rgb * 12.92, 1.055 * pow(max(c.rgb, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c.rgb));
    px[i] = floor(c * 255.0 + 0.5);
  }
}
void done(float err){ oBlock = uvec4(bits[0], bits[1], bits[2], bits[3]); gl_FragDepth = err * 2e-7; }
// How far off the first try was. Most blocks of a painted sheet are plain, and one line does them justice.
uniform sampler2D tErr;
bool fine(){ return texelFetch(tErr, ivec2(gl_FragCoord.xy), 0).r < 64.0 * 2e-7; }
float sq(vec4 v){ return dot(v, v); }
float sq(vec3 v){ return dot(v, v); }
// The k-th of n steps from a to b, as the card works it out.
float part(int k, float n){ return floor(float(k) * 64.0 / n + 0.5); }
`;

/** One line through all four numbers with sixteen steps on it. */
const ONE = /* glsl */ `${HEAD}
void main(){
  take();
  vec4 m = vec4(0.0); for (int i = 0; i < 16; i++) m += px[i]; m /= 16.0;
  mat4 C = mat4(0.0); for (int i = 0; i < 16; i++) { vec4 d = px[i] - m; C += outerProduct(d, d); }
  vec4 dg = vec4(C[0][0], C[1][1], C[2][2], C[3][3]);
  float top = max(max(dg.x, dg.y), max(dg.z, dg.w));
  vec4 ax = dg.x == top ? C[0] : dg.y == top ? C[1] : dg.z == top ? C[2] : C[3];
  for (int i = 0; i < 6; i++) { ax = C * ax; ax /= max(max(max(abs(ax.x), abs(ax.y)), max(abs(ax.z), abs(ax.w))), 1e-9); }
  ax /= max(length(ax), 1e-9);
  float lo = 0.0, hi = 0.0; for (int i = 0; i < 16; i++) { float t = dot(px[i] - m, ax); lo = min(lo, t); hi = max(hi, t); }
  vec4 A = clamp(m + ax * lo, 0.0, 255.0), B = clamp(m + ax * hi, 0.0, 255.0);
  float best = 1e30; vec4 qa, qb; uvec2 ix = uvec2(0u); float pa = 0.0, pb = 0.0;
  for (int r = 0; r < 4 * uIt; r++) {
    vec4 a0 = clamp(floor(A * 0.5 + 0.5), 0.0, 127.0), a1 = clamp(floor(A * 0.5), 0.0, 127.0), b0 = clamp(floor(B * 0.5 + 0.5), 0.0, 127.0), b1 = clamp(floor(B * 0.5), 0.0, 127.0);
    float p = sq(a1 * 2.0 + 1.0 - A) < sq(a0 * 2.0 - A) ? 1.0 : 0.0, q = sq(b1 * 2.0 + 1.0 - B) < sq(b0 * 2.0 - B) ? 1.0 : 0.0;
    a0 = p > 0.5 ? a1 : a0; b0 = q > 0.5 ? b1 : b0;
    vec4 a = a0 * 2.0 + p, b = b0 * 2.0 + q, d = b - a; float dd = max(sq(d), 1e-6), err = 0.0; uvec2 n = uvec2(0u);
    float s0 = 0.0, s1 = 0.0, s2 = 0.0; vec4 X = vec4(0.0), Y = vec4(0.0);
    for (int i = 0; i < 16; i++) {
      int k = int(clamp(dot(px[i] - a, d) / dd, 0.0, 1.0) * 15.0 + 0.5); float w = part(k, 15.0);
      err += sq(px[i] - floor((a * (64.0 - w) + b * w + 32.0) / 64.0));
      if (i < 8) n.x |= uint(k) << (4 * i); else n.y |= uint(k) << (4 * i - 32);
      w /= 64.0; s0 += (1.0 - w) * (1.0 - w); s1 += w * (1.0 - w); s2 += w * w; X += (1.0 - w) * px[i]; Y += w * px[i];
    }
    if (err < best) { best = err; qa = a0; qb = b0; pa = p; pb = q; ix = n; }
    float det = s0 * s2 - s1 * s1; if (det < 1e-4) break;
    A = clamp((s2 * X - s1 * Y) / det, 0.0, 255.0); B = clamp((s0 * Y - s1 * X) / det, 0.0, 255.0);
  }
  if ((ix.x & 8u) != 0u) { vec4 v = qa; qa = qb; qb = v; float u = pa; pa = pb; pb = u; ix = ~ix; }
  put(64u, 7);
  for (int c = 0; c < 4; c++) { put(uint(qa[c]), 7); put(uint(qb[c]), 7); }
  put(uint(pa), 1); put(uint(pb), 1);
  put(ix.x & 7u, 3); put(ix.x >> 4, 28); put(ix.y, 32);
  done(best);
}`;

/** Two parts, each with a line of its own: of three numbers with eight steps, or of all four with four steps. */
const TWO = (all4: boolean) => /* glsl */ `${HEAD}
${all4 ? '#define CLEAR' : ''}
uniform uint uSplit[64];
#ifdef CLEAR
#define V vec4
#define W(p) (p)
const float N = 3.0, TOP = 31.0; const int IB = 2, EB = 5;
#else
#define V vec3
#define W(p) (p).rgb
const float N = 7.0, TOP = 63.0; const int IB = 3, EB = 6;
#endif
struct Line { V a; V b; float p; float q; float err; };
// Ends as they are kept, and as the card fills them up to eight bits.
V keep(V v, float p){
#ifdef CLEAR
  return clamp(floor((v * 63.0 / 255.0 - p) * 0.5 + 0.5), 0.0, TOP);
#else
  return clamp(floor((v * 127.0 / 255.0 - p) * 0.5 + 0.5), 0.0, TOP);
#endif
}
V full(V q, float p){
  V v = q * 2.0 + p;
#ifdef CLEAR
  return v * 4.0 + floor(v / 16.0);
#else
  return v * 2.0 + floor(v / 64.0);
#endif
}
Line fit(uint mask){
  V m = V(0.0); float n = 0.0;
  for (int i = 0; i < 16; i++) { float o = float((mask >> i) & 1u); m += W(px[i]) * o; n += o; }
  m /= n;
  V ax = V(0.0); float far = -1.0;
  for (int i = 0; i < 16; i++) if (((mask >> i) & 1u) == 1u) { V d = W(px[i]) - m; float l = sq(d); if (l > far) { far = l; ax = d; } }
  for (int r = 0; r < 4; r++) {
    V s = V(0.0); for (int i = 0; i < 16; i++) { V d = W(px[i]) - m; s += d * dot(d, ax) * float((mask >> i) & 1u); }
    ax = s / max(length(s), 1e-9);
  }
  float lo = 0.0, hi = 0.0;
  for (int i = 0; i < 16; i++) { float t = dot(W(px[i]) - m, ax) * float((mask >> i) & 1u); lo = min(lo, t); hi = max(hi, t); }
  V A = clamp(m + ax * lo, 0.0, 255.0), B = clamp(m + ax * hi, 0.0, 255.0);
  Line best = Line(V(0.0), V(0.0), 0.0, 0.0, 1e30);
  for (int r = 0; r < 3 * uIt; r++) {
    V a0 = keep(A, 0.0), a1 = keep(A, 1.0), b0 = keep(B, 0.0), b1 = keep(B, 1.0);
    float ea0 = sq(full(a0, 0.0) - A), ea1 = sq(full(a1, 1.0) - A), eb0 = sq(full(b0, 0.0) - B), eb1 = sq(full(b1, 1.0) - B);
#ifdef CLEAR
    float p = ea1 < ea0 ? 1.0 : 0.0, q = eb1 < eb0 ? 1.0 : 0.0;
#else
    float p = ea1 + eb1 < ea0 + eb0 ? 1.0 : 0.0, q = p;
#endif
    if (p > 0.5) a0 = a1; if (q > 0.5) b0 = b1;
    V a = full(a0, p), b = full(b0, q), d = b - a; float dd = max(sq(d), 1e-6), err = 0.0, s0 = 0.0, s1 = 0.0, s2 = 0.0; V X = V(0.0), Y = V(0.0);
    for (int i = 0; i < 16; i++) {
      V c = W(px[i]); float o = float((mask >> i) & 1u), w = part(int(clamp(dot(c - a, d) / dd, 0.0, 1.0) * N + 0.5), N);
      err += o * sq(c - floor((a * (64.0 - w) + b * w + 32.0) / 64.0));
      w /= 64.0; s0 += o * (1.0 - w) * (1.0 - w); s1 += o * w * (1.0 - w); s2 += o * w * w; X += o * (1.0 - w) * c; Y += o * w * c;
    }
    if (err < best.err) best = Line(a0, b0, p, q, err);
    float det = s0 * s2 - s1 * s1; if (det < 1e-4) break;
    A = clamp((s2 * X - s1 * Y) / det, 0.0, 255.0); B = clamp((s0 * Y - s1 * X) / det, 0.0, 255.0);
  }
  return best;
}
// Takes one bit out of a row of them, and closes the gap.
uvec2 cut(uvec2 v, int at){
  if (at > 31) { uint m = (1u << (at - 32)) - 1u; return uvec2(v.x, (v.y & m) | ((v.y >> 1) & ~m)); }
  uint m = (1u << at) - 1u;
  return uvec2((v.x & m) | ((v.x >> 1) & ~m & 0x7fffffffu) | (v.y << 31), v.y >> 1);
}
void main(){
  if (fine()) { discard; return; }
  take();
  // Which split leaves the least beside the two lines: for each part, what its spread has left once its longest way is taken out.
  V S = V(0.0), Q = V(0.0); vec3 X = vec3(0.0); float flat3 = 0.0;
  V v0 = W(px[0]), v[16]; V sqv[16]; vec3 xv[16];
  for (int i = 0; i < 16; i++) { V d = W(px[i]) - v0; v[i] = d; sqv[i] = d * d; xv[i] = d.xyz * d.yzx; S += d; Q += sqv[i]; X += xv[i]; }
  // The first half of the splits holds nearly all that are ever any good.
  float least = 1e30; int kb = 0;
  for (int k = 0; k < 32 * uIt; k++) {
    uint mk = uSplit[k]; V s = V(0.0), q = V(0.0); vec3 x = vec3(0.0); float n = 0.0;
    for (int i = 0; i < 16; i++) { float o = float((mk >> i) & 1u); s += v[i] * o; q += sqv[i] * o; x += xv[i] * o; n += o; }
    float left = 0.0;
    for (int h = 0; h < 2 * uIt; h++) {
      V ms = h == 0 ? s : S - s, mq = h == 0 ? q : Q - q; vec3 mx = h == 0 ? x : X - x; float c = h == 0 ? n : 16.0 - n;
      V dg = max(mq - ms * ms / c, 0.0); vec3 of = mx - ms.xyz * ms.yzx / c;
      vec3 a = dg.x >= dg.y && dg.x >= dg.z ? vec3(dg.x, of.x, of.z) : dg.y >= dg.z ? vec3(of.x, dg.y, of.y) : vec3(of.z, of.y, dg.z);
      for (int r = 0; r < 3; r++) { a = vec3(dg.x * a.x + of.x * a.y + of.z * a.z, of.x * a.x + dg.y * a.y + of.y * a.z, of.z * a.x + of.y * a.y + dg.z * a.z); a /= max(max(abs(a.x), max(abs(a.y), abs(a.z))), 1e-9); }
      vec3 g = vec3(dg.x * a.x + of.x * a.y + of.z * a.z, of.x * a.x + dg.y * a.y + of.y * a.z, of.z * a.x + of.y * a.y + dg.z * a.z);
      left += dg.x + dg.y + dg.z - dot(a, g) / max(dot(a, a), 1e-9);
#ifdef CLEAR
      left += dg.w;
#endif
    }
    if (left < least) { least = left; kb = k; }
  }
  uint mk = uSplit[kb]; int last = int(mk >> 16); mk &= 65535u;
  Line l0, l1;
  for (int r = 0; r < 2 * uIt; r++) { Line q = fit(r == 0 ? mk ^ 65535u : mk); if (r == 0) l0 = q; else l1 = q; }
  float best = l0.err + l1.err;
#ifndef CLEAR
  for (int i = 0; i < 16; i++) best += (255.0 - px[i].a) * (255.0 - px[i].a);
#endif
  V a0 = full(l0.a, l0.p), d0 = full(l0.b, l0.q) - a0, a1 = full(l1.a, l1.p), d1 = full(l1.b, l1.q) - a1; uvec2 ix = uvec2(0u), all0 = uvec2(0u), all1 = uvec2(0u);
  for (int i = 0; i < 16; i++) {
    bool two = ((mk >> i) & 1u) == 1u; V a = two ? a1 : a0, d = two ? d1 : d0;
    uint k = uint(clamp(dot(W(px[i]) - a, d) / max(sq(d), 1e-6), 0.0, 1.0) * N + 0.5), m = uint(N); int z = i * IB;
    if (z < 32) { ix.x |= k << z; if (two) all1.x |= m << z; else all0.x |= m << z; if (z + IB > 32) { ix.y |= k >> (32 - z); if (two) all1.y |= m >> (32 - z); else all0.y |= m >> (32 - z); } }
    else { ix.y |= k << (z - 32); if (two) all1.y |= m << (z - 32); else all0.y |= m << (z - 32); }
  }
  // The first dot of each part has its top bit left out: it has to be nothing, or the line is turned round.
  int top0 = IB - 1, top1 = last * IB + IB - 1;
  if (((ix.x >> top0) & 1u) == 1u) { ix ^= all0; l0 = Line(l0.b, l0.a, l0.q, l0.p, 0.0); }
  if ((((top1 < 32 ? ix.x : ix.y) >> (top1 & 31)) & 1u) == 1u) { ix ^= all1; l1 = Line(l1.b, l1.a, l1.q, l1.p, 0.0); }
  ix = cut(cut(ix, top1), top0);
#ifdef CLEAR
  put(128u, 8); put(uint(kb), 6);
  for (int c = 0; c < 4; c++) { put(uint(l0.a[c]), EB); put(uint(l0.b[c]), EB); put(uint(l1.a[c]), EB); put(uint(l1.b[c]), EB); }
#else
  put(2u, 2); put(uint(kb), 6);
  for (int c = 0; c < 3; c++) { put(uint(l0.a[c]), EB); put(uint(l0.b[c]), EB); put(uint(l1.a[c]), EB); put(uint(l1.b[c]), EB); }
#endif
#ifdef CLEAR
  put(uint(l0.p), 1); put(uint(l0.q), 1); put(uint(l1.p), 1); put(uint(l1.q), 1);
#else
  put(uint(l0.p), 1); put(uint(l1.p), 1);
#endif
  put(IB == 3 ? ix.x : ix.x & 0x3fffffffu, IB == 3 ? 32 : 30); if (IB == 3) put(ix.y & 0x3fffu, 14);
  done(best);
}`;

/** One of the four numbers goes its own way, apart from the other three. */
const APART = /* glsl */ `${HEAD}
void main(){
  if (fine()) { discard; return; }
  take();
  float best = 1e30;
  for (int rot = 0; rot < 4 * uIt; rot++) {
    vec3 c[16]; float s[16]; vec3 m = vec3(0.0); float lo = 255.0, hi = 0.0;
    for (int i = 0; i < 16; i++) { vec4 p = px[i]; if (rot == 1) p = p.agbr; else if (rot == 2) p = p.rabg; else if (rot == 3) p = p.rgab; c[i] = p.rgb; s[i] = p.a; m += p.rgb; lo = min(lo, p.a); hi = max(hi, p.a); }
    m /= 16.0;
    // The lone one: four steps between its ends, the ends drawn in once to where they serve all best.
    float a = lo, b = hi, es = 1e30, ka = lo, kb = hi; uint is = 0u;
    for (int r = 0; r < 3 * uIt; r++) {
      float qa = floor(a + 0.5), qb = floor(b + 0.5), d = qb - qa, err = 0.0, s0 = 0.0, s1 = 0.0, s2 = 0.0, X = 0.0, Y = 0.0; uint n = 0u;
      for (int i = 0; i < 16; i++) { int k = d == 0.0 ? 0 : int(clamp((s[i] - qa) / d, 0.0, 1.0) * 3.0 + 0.5); float w = part(k, 3.0), e = s[i] - floor((qa * (64.0 - w) + qb * w + 32.0) / 64.0); err += e * e; n |= uint(k) << (2 * i); w /= 64.0; s0 += (1.0 - w) * (1.0 - w); s1 += w * (1.0 - w); s2 += w * w; X += (1.0 - w) * s[i]; Y += w * s[i]; }
      if (err < es) { es = err; ka = qa; kb = qb; is = n; }
      float det = s0 * s2 - s1 * s1; if (det < 1e-4) break;
      a = clamp((s2 * X - s1 * Y) / det, 0.0, 255.0); b = clamp((s0 * Y - s1 * X) / det, 0.0, 255.0);
    }
    if (es >= best) continue;
    vec3 ax = vec3(0.0); float far = -1.0; for (int i = 0; i < 16; i++) { vec3 d = c[i] - m; float l = sq(d); if (l > far) { far = l; ax = d; } }
    for (int r = 0; r < 4; r++) { vec3 g = vec3(0.0); for (int i = 0; i < 16; i++) { vec3 d = c[i] - m; g += d * dot(d, ax); } ax = g / max(length(g), 1e-9); }
    float t0 = 0.0, t1 = 0.0; for (int i = 0; i < 16; i++) { float t = dot(c[i] - m, ax); t0 = min(t0, t); t1 = max(t1, t); }
    vec3 A = clamp(m + ax * t0, 0.0, 255.0), B = clamp(m + ax * t1, 0.0, 255.0), la, lb; float ec = 1e30; uint ic = 0u;
    for (int r = 0; r < 3 * uIt; r++) {
      vec3 qa = floor(A * 127.0 / 255.0 + 0.5), qb = floor(B * 127.0 / 255.0 + 0.5), va = qa * 2.0 + floor(qa / 64.0), vb = qb * 2.0 + floor(qb / 64.0), d = vb - va, X = vec3(0.0), Y = vec3(0.0); float dd = max(sq(d), 1e-6), err = 0.0, s0 = 0.0, s1 = 0.0, s2 = 0.0; uint n = 0u;
      for (int i = 0; i < 16; i++) { int k = int(clamp(dot(c[i] - va, d) / dd, 0.0, 1.0) * 3.0 + 0.5); float w = part(k, 3.0); err += sq(c[i] - floor((va * (64.0 - w) + vb * w + 32.0) / 64.0)); n |= uint(k) << (2 * i); w /= 64.0; s0 += (1.0 - w) * (1.0 - w); s1 += w * (1.0 - w); s2 += w * w; X += (1.0 - w) * c[i]; Y += w * c[i]; }
      if (err < ec) { ec = err; la = qa; lb = qb; ic = n; }
      float det = s0 * s2 - s1 * s1; if (det < 1e-4) break;
      A = clamp((s2 * X - s1 * Y) / det, 0.0, 255.0); B = clamp((s0 * Y - s1 * X) / det, 0.0, 255.0);
    }
    if (ec + es >= best) continue;
    best = ec + es; for (int i = 0; i < 4; i++) bits[i] = 0u; at = 0;
    if ((ic & 2u) != 0u) { vec3 v = la; la = lb; lb = v; ic = ~ic; }
    if ((is & 2u) != 0u) { float v = ka; ka = kb; kb = v; is = ~is; }
    put(32u, 6); put(uint(rot), 2);
    for (int j = 0; j < 3; j++) { put(uint(la[j]), 7); put(uint(lb[j]), 7); }
    put(uint(ka), 8); put(uint(kb), 8);
    put(ic & 1u, 1); put(ic >> 2, 30); put(is & 1u, 1); put(is >> 2, 30);
  }
  done(best);
}`;

/** Two numbers, each on a line of eight steps of its own: a normal, whose third number follows from the other two. */
const LEAN = /* glsl */ `${HEAD}
uvec2 line(float s[16]){
  float lo = 255.0, hi = 0.0; for (int i = 0; i < 16; i++) { lo = min(lo, s[i]); hi = max(hi, s[i]); }
  float A = hi, B = lo, best = 1e30; uvec2 o = uvec2(0u);
  for (int r = 0; r < 5 * uIt; r++) {
    float a = clamp(floor(A + 0.5), 1.0, 255.0), b = clamp(floor(B + 0.5), 0.0, 254.0); if (a <= b) { if (r > 0) break; if (b > 253.0) b = a - 1.0; else a = b + 1.0; }
    float err = 0.0, s0 = 0.0, s1 = 0.0, s2 = 0.0, X = 0.0, Y = 0.0; uvec2 n = uvec2(uint(a) | (uint(b) << 8), 0u);
    for (int i = 0; i < 16; i++) {
      int k = int(clamp((a - s[i]) / (a - b), 0.0, 1.0) * 7.0 + 0.5); float w = float(k) / 7.0, e = s[i] - mix(a, b, w); err += e * e;
      uint c = k == 0 ? 0u : k == 7 ? 1u : uint(k + 1); int z = 16 + 3 * i; if (z < 32) { n.x |= c << z; if (z > 29) n.y |= c >> (32 - z); } else n.y |= c << (z - 32);
      s0 += (1.0 - w) * (1.0 - w); s1 += w * (1.0 - w); s2 += w * w; X += (1.0 - w) * s[i]; Y += w * s[i];
    }
    if (err < best) { best = err; o = n; }
    float det = s0 * s2 - s1 * s1; if (det < 1e-4) break;
    A = clamp((s2 * X - s1 * Y) / det, 0.0, 255.0); B = clamp((s0 * Y - s1 * X) / det, 0.0, 255.0);
  }
  return o;
}
void main(){
  ivec2 b = corner(); float x[16], y[16];
  for (int i = 0; i < 16; i++) {
    // Smaller sizes are averages and shorter than they should be. At full length the third number comes out right again.
    vec3 n = texelFetch(tPic, min(b + ivec2(i & 3, i >> 2), uSize - 1), uLod).xyz * 2.0 - 1.0;
    n /= max(length(n), 1e-4); x[i] = (n.x * 0.5 + 0.5) * 255.0; y[i] = (n.y * 0.5 + 0.5) * 255.0;
  }
  oBlock = uvec4(line(x), line(y)); gl_FragDepth = 0.0;
}`;

/** A picture turned over or made smaller. */
const LAY = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tPic; uniform int uEvery; uniform bool uTurn; uniform ivec2 uSize;
layout(location = 0) out vec4 oDot;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); if (uTurn) p.y = uSize.y - 1 - p.y;
  vec4 s = vec4(0.0); for (int y = 0; y < uEvery; y++) for (int x = 0; x < uEvery; x++) s += texelFetch(tPic, p * uEvery + ivec2(x, y), 0);
  oDot = s / float(uEvery * uEvery);
}`;

/** What a picture holds: colour, colour whose fourth number counts as well, plain numbers, or normals. */
export type Holds = 'paint' | 'clear' | 'plain' | 'lean';
const coloured = (h: Holds) => h === 'paint' || h === 'clear';
export interface Wish {
  holds: Holds;
  /** Turned over, so that its first row lies at the bottom. */
  turn?: boolean;
  /** How many times smaller. */
  every?: number;
  /** How sharp it stays when seen at a slant. */
  sharp?: number;
}

const KINDS = { one: ONE, two: TWO(false), two4: TWO(true), apart: APART, lean: LEAN, lay: LAY };
type Kind = keyof typeof KINDS;
/** What is tried on the blocks that one line does not serve. The others are hardly ever better for solid colours, and cost five times as much. */
const MORE = (h: Holds): Kind[] => (h === 'paint' ? ['two'] : ['two', 'two4', 'apart']);
/** Blocks pressed in one go during play, about a millisecond of a middling card. */
const GO = 1 << 18;
/** Dots handed over in one go during play. A picture of 64 MB would hold up the page for a twelfth of a second. */
const STRIP = 1 << 20;
const side = (n: number, l: number) => Math.max(1, n >> l);
const blocks = (n: number) => (n + 3) >> 2;

/** Works in between the frames of the game, on the game's own context, so nothing ever leaves the card. */
export class Press {
  private made = new Map<Kind, WebGLProgram>();
  private bare: WebGLVertexArrayObject;
  private bptc: EXT_texture_compression_bptc;
  private rgtc: EXT_texture_compression_rgtc;
  /** `clean` puts the game's own idea of the state of the context right again. */
  constructor(private gl: WebGL2RenderingContext, private clean: () => void) {
    const [a, b] = [gl.getExtension('EXT_texture_compression_bptc'), gl.getExtension('EXT_texture_compression_rgtc')];
    if (!a || !b) throw new Error('this card reads no such blocks');
    [this.bptc, this.rgtc, this.bare] = [a, b, gl.createVertexArray()];
    for (const [k, src] of Object.entries(KINDS) as [Kind, string][]) {
      const p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, src]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, text);
        gl.compileShader(s);
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      this.made.set(k, p);
    }
    this.ready = this.prepare();
  }
  /** Settled once all programs are ready and have shown that they work. */
  readonly ready: Promise<void>;
  /** The programs are made beside the game, which would stand still if it asked for one too early. */
  private async prepare() {
    const { gl } = this;
    const ext = gl.getExtension('KHR_parallel_shader_compile');
    while (ext && [...this.made.values()].some((p) => !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR)) && !gl.isContextLost()) await new Promise((r) => setTimeout(r, 15));
    for (const [k, p] of this.made) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${k}: ${gl.getProgramInfoLog(p)} ${(gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s)).join(' ')}`);
    for (const holds of ['clear', 'lean'] as const) {
      const off = await this.proof(holds);
      if (!(off < 30)) throw new Error(`this card presses ${holds} badly: ${off.toFixed(0)}`);
    }
  }
  /** How far off a small picture is after it was pressed, as the mean of the squares: waves broken by hard edges, and a cut-out outline. */
  private async proof(holds: Holds) {
    const { gl } = this;
    const n = 64;
    const dots = new ImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const [x, y] = [i % n, Math.floor(i / n)];
      const flip = (x * 3 + y * 5) % 47 < 20 ? -1 : 1;
      const [a, b] = [0.6 * flip * Math.sin(x * 0.11 + 1), 0.6 * Math.cos(y * 0.13 + x * 0.05)];
      dots.data.set([a, b, Math.sqrt(1 - a * a - b * b)].map((v) => Math.round((v * 0.5 + 0.5) * 255)), i * 4);
      dots.data[i * 4 + 3] = x < n / 2 ? 255 : (x * 5 + y * 2) % 31 < 14 ? 0 : 200 + (y % 50);
    }
    const t = await this.press(await createImageBitmap(dots, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), { holds });
    const got = new Uint8Array(n * n * 4);
    this.turn(() => {
      const o = this.field(coloured(holds) ? gl.SRGB8_ALPHA8 : gl.RGBA8, n, n);
      const f = this.onto([gl.COLOR_ATTACHMENT0, o]);
      gl.bindTexture(gl.TEXTURE_2D, t);
      this.use('lay', { tPic: 0, uEvery: 1, uTurn: false, uSize: [n, n] });
      gl.viewport(0, 0, n, n);
      this.draw();
      gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, got);
      gl.deleteFramebuffer(f);
      gl.deleteTexture(o);
      gl.deleteTexture(t);
    });
    const parts = holds === 'lean' ? 2 : 4;
    let sum = 0;
    for (let i = 0; i < got.length; i++) if (i % 4 < parts) sum += (got[i] - dots.data[i]) ** 2;
    return sum / (n * n * parts);
  }

  private use(k: Kind, set: Record<string, number | boolean | [number, number]>) {
    const { gl } = this;
    const p = this.made.get(k)!;
    gl.useProgram(p);
    for (const [name, v] of Object.entries(set)) {
      const at = gl.getUniformLocation(p, name);
      if (Array.isArray(v)) gl.uniform2i(at, v[0], v[1]);
      else gl.uniform1i(at, +v);
    }
    const s = gl.getUniformLocation(p, 'uSplit');
    if (s) gl.uniform1uiv(s, SPLIT);
  }
  private field(format: number, w: number, h: number, mips = 1) {
    const { gl } = this;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, mips, format, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.NEAREST_MIPMAP_NEAREST : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  }
  private onto(...to: [number, WebGLTexture][]) {
    const { gl } = this;
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    for (const [spot, t] of to) gl.framebufferTexture2D(gl.FRAMEBUFFER, spot, gl.TEXTURE_2D, t, 0);
    return f;
  }
  private draw() {
    this.gl.bindVertexArray(this.bare);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }
  /** One stretch of work, with the context to itself. */
  private turn(f: () => void) {
    const { gl } = this;
    const was = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null;
    this.clean();
    gl.colorMask(true, true, true, true);
    try {
      f();
    } finally {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindVertexArray(was);
      this.clean();
    }
  }

  /** Waits until the card has done all it was asked so far. A page that asks for more while the card is behind has to stand still. */
  private async settled() {
    const { gl } = this;
    const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
    gl.flush();
    while (gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED && !gl.isContextLost()) await new Promise((r) => setTimeout(r, 4));
    gl.deleteSync(mark);
  }

  /** The picture with all its smaller sizes, in the raw: `t` once all `steps` are taken. Each hands over so many rows. */
  private lay(pic: ImageBitmap, { holds, turn = false, every = 1 }: Wish, rows: number) {
    const { gl } = this;
    const [w, h] = [pic.width / every, pic.height / every];
    const mips = Math.floor(Math.log2(Math.max(w, h))) + 1;
    const format = coloured(holds) ? gl.SRGB8_ALPHA8 : gl.RGBA8;
    const plain = !turn && every === 1;
    const out = { t: null as unknown as WebGLTexture, w, h, mips, steps: [] as (() => void)[] };
    for (let y = 0; y < pic.height; y += rows)
      out.steps.push(() => {
        if (y) gl.bindTexture(gl.TEXTURE_2D, out.t);
        else out.t = this.field(format, pic.width, pic.height, plain ? mips : 1);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, pic.width, Math.min(rows, pic.height - y), gl.RGBA, gl.UNSIGNED_BYTE, pic);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      });
    out.steps.push(() => {
      pic.close();
      const from = out.t;
      if (!plain) {
        out.t = this.field(format, w, h, mips);
        const f = this.onto([gl.COLOR_ATTACHMENT0, out.t]);
        gl.bindTexture(gl.TEXTURE_2D, from);
        this.use('lay', { tPic: 0, uEvery: every, uTurn: turn, uSize: [w, h] });
        gl.viewport(0, 0, w, h);
        this.draw();
        gl.deleteFramebuffer(f);
        gl.deleteTexture(from);
      }
      gl.bindTexture(gl.TEXTURE_2D, out.t);
      gl.generateMipmap(gl.TEXTURE_2D);
    });
    return out;
  }

  /** A picture of a single dot. */
  blank(dot: [number, number, number, number], holds: Holds) {
    const { gl } = this;
    let t!: WebGLTexture;
    this.turn(() => {
      t = this.field(coloured(holds) ? gl.SRGB8_ALPHA8 : gl.RGBA8, 1, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(dot));
    });
    return t;
  }
  /** An empty book for square pictures of one size. */
  book(size: number, wish: Wish, pages: number) {
    let t!: WebGLTexture;
    this.turn(() => (t = this.room(size, size, wish, pages)));
    return t;
  }
  private room(w: number, h: number, { holds, sharp = 1 }: Wish, deep = 0): WebGLTexture {
    const { gl, bptc, rgtc } = this;
    const [t, kind] = [gl.createTexture(), deep ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D];
    const format = this.format(holds);
    const mips = Math.floor(Math.log2(Math.max(w, h))) + 1;
    gl.bindTexture(kind, t);
    if (deep) gl.texStorage3D(kind, mips, format, w, h, deep);
    else gl.texStorage2D(kind, mips, format, w, h);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ext && sharp > 1) gl.texParameterf(kind, ext.TEXTURE_MAX_ANISOTROPY_EXT, sharp);
    gl.bindTexture(kind, null);
    return t;
  }
  private format(holds: Holds) {
    return holds === 'lean' ? this.rgtc.COMPRESSED_RED_GREEN_RGTC2_EXT : coloured(holds) ? this.bptc.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT : this.bptc.COMPRESSED_RGBA_BPTC_UNORM_EXT;
  }

  /**
   * Presses a picture into a texture of its own, or onto a page of a book. With `soft` it is done a piece at a time, so that a game being
   * played keeps its pace. `free` is called when the card has all its orders and the next picture may begin.
   */
  async press(pic: ImageBitmap, wish: Wish, soft = false, book?: { t: WebGLTexture; page: number }, free?: () => void): Promise<WebGLTexture> {
    const { gl } = this;
    const raw = this.lay(pic, wish, soft ? Math.max(1, Math.floor(STRIP / pic.width)) : pic.height);
    const { w, h, mips } = raw;
    const wide = blocks(w);
    let high = 0;
    const sizes = Array.from({ length: mips }, (_, l) => {
      const [sw, sh] = [side(w, l), side(h, l)];
      const [cw, ch] = [blocks(sw), blocks(sh)];
      const s = { l, w: sw, h: sh, row: cw, n: cw * ch, from: high, rows: Math.ceil((cw * ch) / wide) };
      high += s.rows;
      return s;
    });
    let out!: WebGLTexture, depth!: WebGLTexture, err!: WebGLTexture, f!: WebGLFramebuffer, copy!: WebGLFramebuffer;
    const store = gl.createBuffer();
    const steps = raw.steps;
    steps.push(() => {
      out = this.field(gl.RGBA32UI, wide, high);
      depth = this.field(gl.DEPTH_COMPONENT32F, wide, high);
      err = this.field(gl.DEPTH_COMPONENT32F, wide, high);
      copy = this.onto([gl.DEPTH_ATTACHMENT, err]);
      f = this.onto([gl.COLOR_ATTACHMENT0, out], [gl.DEPTH_ATTACHMENT, depth]);
      gl.clearBufferfv(gl.DEPTH, 0, [1]);
    });
    /** Draws one kind of block over every size. */
    const over = (k: Kind) => {
      const go = soft ? Math.max(1, Math.floor(GO / wide)) : high;
      for (let y = 0; y < high; y += go)
        steps.push(() => {
          gl.bindFramebuffer(gl.FRAMEBUFFER, f);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, err);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, raw.t);
          gl.viewport(0, 0, wide, high);
          gl.enable(gl.DEPTH_TEST);
          gl.depthMask(true);
          gl.depthFunc(gl.LESS);
          gl.enable(gl.SCISSOR_TEST);
          for (const s of sizes) {
            const [a, b] = [Math.max(y, s.from), Math.min(y + go, s.from + s.rows)];
            if (a >= b) continue;
            this.use(k, { tPic: 0, tErr: 1, uIt: 1, uLod: s.l, uSize: [s.w, s.h], uWide: wide, uFrom: s.from, uRow: s.row, uGamma: coloured(wish.holds) });
            gl.scissor(0, a, wide, b - a);
            this.draw();
          }
        });
    };
    if (wish.holds === 'lean') over('lean');
    else {
      over('one');
      steps.push(() => {
        gl.disable(gl.SCISSOR_TEST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copy);
        gl.blitFramebuffer(0, 0, wide, high, 0, 0, wide, high, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      });
      MORE(wish.holds).forEach(over);
    }
    // What was drawn as dots is read again as blocks.
    steps.push(() => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, store);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, wide * high * 16, gl.STREAM_COPY);
      gl.readPixels(0, 0, wide, high, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0);
      for (const q of [raw.t, out, depth, err]) gl.deleteTexture(q);
      gl.deleteFramebuffer(f);
      gl.deleteFramebuffer(copy);
    });
    let to = book?.t;
    const last = () => {
      to ??= this.room(w, h, wish);
      const kind = book ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
      gl.bindTexture(kind, to);
      gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, store);
      for (const s of sizes) {
        if (book) gl.compressedTexSubImage3D(kind, s.l, 0, 0, book.page, s.w, s.h, 1, this.format(wish.holds), s.n * 16, s.from * wide * 16);
        else gl.compressedTexSubImage2D(kind, s.l, 0, 0, s.w, s.h, this.format(wish.holds), s.n * 16, s.from * wide * 16);
      }
      gl.bindTexture(kind, null);
      gl.deleteBuffer(store);
    };
    if (soft) {
      // One piece for every 8 ms gone by, so that it takes no longer where the frames are slow.
      while (steps.length) {
        const was = performance.now();
        await this.settled();
        const now = steps.splice(0, Math.min(8, Math.max(1, Math.round((performance.now() - was) / 8))));
        this.turn(() => now.forEach((s) => s()));
      }
      free?.();
      // The card would stand still if it were asked for the blocks before they are finished.
      await this.settled();
      this.turn(last);
    } else this.turn(() => [...steps, last].forEach((s) => s()));
    return to!;
  }
}
