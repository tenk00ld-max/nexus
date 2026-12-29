export const VERTEX = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`

/**
 * Light paths around a Schwarzschild black hole of radius 1, one ray per pixel.
 * Each step bends the ray by a = -1.5 h² p / r⁵, which is the exact photon orbit equation,
 * so the ring and the disk folded over the top are results, not drawings.
 */
export const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 size, center, tilt;
uniform float time, zoom, stars, roll, flare;
uniform vec3 accent, glow, hot, ground;
uniform sampler2D wall;
uniform vec4 frame; // the canvas inside the window: left, bottom, width, height
uniform float lens, light;
const float IN = 2.7, OUT = 9.5;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float gas(float r, float a, float t){
  a -= t * 2.6 / pow(r, 1.5);
  vec2 q = vec2(cos(a), sin(a));
  float n = noise(vec2(r * 3.2, 0.) + q * 2.2 + 7.) * .55 + noise(vec2(r * 9., 3.) + q * 3.5) * .3 + noise(vec2(r * 24., 9.) + q * 5.) * .15;
  return n;
}
// Inner gas turns faster than outer gas. Two layers that restart in turn keep it from winding up for ever.
float flow(float r, float a){
  float T = 26., x = fract(time / T), y = fract(time / T + .5);
  return mix(gas(r, a, (x - .5) * T), gas(r, a + 2., (y - .5) * T), abs(2. * x - 1.));
}
vec4 disk(vec3 hit, vec3 dir){
  float r = length(hit.xz);
  if (r < IN || r > OUT) return vec4(0.);
  float k = (r - IN) / (OUT - IN), n = flow(r, atan(hit.z, hit.x));
  float edge = smoothstep(0., .05, k) * pow(1. - k, 1.6);
  float light = (1. + flare) * edge * (.25 + 1.5 * n * n + .35 * smoothstep(.55, .9, n));
  vec3 v = normalize(vec3(-hit.z, 0., hit.x));
  float beam = 1. / (1. + .52 / sqrt(r / IN) * dot(v, dir));
  light *= .3 + .7 * pow(beam, 1.9);
  float heat = clamp(light * 1.25 * (1. - k * .6), 0., 1.6);
  vec3 c = mix(accent * .55, accent, smoothstep(0., .45, heat));
  c = mix(c, glow, smoothstep(.4, .9, heat)); c = mix(c, hot, smoothstep(.85, 1.6, heat));
  return vec4(c * light * 1.5, clamp(edge * (.45 + n) * 1.25, 0., 1.));
}
const float F = 1.35, EDGE = 2.598076; // focal length, and the closest pass that still escapes
// Where a ray lands on the picture. Angles, not a flat screen, so light turned right back still finds a place.
vec2 lands(vec3 d, vec3 f, vec3 s, vec3 u){ vec2 q = vec2(dot(d, s), dot(d, u)); float l = length(q); return l < 1e-5 ? vec2(0.) : q / l * atan(l, dot(d, f)) * F; }
vec3 picture(vec2 at){
  vec2 g = frame.xy + at / size * frame.zw; g = 1. - abs(mod(g, 2.) - 1.); // past an edge the picture folds back
  return mix(ground, texture2D(wall, g).rgb, light);
}
void main(){
  vec2 uv = (gl_FragCoord.xy - size * center) / min(size.x, size.y) / zoom;
  float cr = cos(roll), sr = sin(roll); uv = mat2(cr, -sr, sr, cr) * uv;
  float a = tilt.x, b = tilt.y, D = 17.;
  vec3 eye = D * vec3(cos(a) * sin(b), sin(a), cos(a) * cos(b));
  vec3 f = normalize(-eye), s = normalize(cross(f, vec3(0., 1., 0.))), u = cross(s, f);
  vec3 dir = normalize(f * 1.35 + s * uv.x + u * uv.y), p = eye;
  vec3 first = dir, h3 = cross(p, dir); float h2 = dot(h3, h3), near = 99.;
  float px = D / F / min(size.x, size.y) / zoom, clear = smoothstep(-.2 * px, 1.6 * px, sqrt(h2) - EDGE); // a smooth rim, one pixel wide
  vec3 col = vec3(0.); float alpha = 0.; bool fell = false; int crossed = 0;
  for (int i = 0; i < 170; i++) {
    float r = length(p); near = min(near, r);
    if (r < 1.01) { fell = true; break; }
    if (r > 24. && dot(p, dir) > 0.) break;
    float dt = clamp(.13 * (r - .6), .045, 1.1);
    if (r < 11.) dt = min(dt, max(abs(p.y) * .7, .09));
    dir += -1.5 * h2 * p / (r*r*r*r*r) * dt;
    vec3 q = p + dir * dt;
    if (p.y * q.y < 0. && crossed < 2) {
      crossed++;
      vec4 d = disk(mix(p, q, p.y / (p.y - q.y)), normalize(dir));
      col += (1. - alpha) * d.rgb * (d.a > 0. ? 1. : 0.); alpha += (1. - alpha) * d.a;
      if (alpha > .985) break;
    }
    p = q;
  }
  float halo = 0., cover = 0.;
  if (!fell) {
    halo = (.055 + .06 * flare) * exp(-max(length(uv) - .17, 0.) * 5.5);
    col += accent * halo * (1. - alpha);
    col += glow * .5 * exp(-max(near - 1.5, 0.) * 16.) * (1. - alpha) * clear;
    if (stars > 0.) {
      vec3 d = normalize(dir); vec2 g = vec2(atan(d.x, d.z) * 46., asin(clamp(d.y, -1., 1.)) * 46.), c = floor(g);
      float w = hash(c); vec2 o = fract(g) - .2 - .6 * vec2(hash(c + 3.), hash(c + 8.));
      if (w > .86) col += (1. - alpha) * stars * vec3(.96) * smoothstep(.075, 0., length(o)) * (w - .86) * 6.;
    }
  }
  col = col / (1. + .22 * col);
  col += (hash(gl_FragCoord.xy + fract(time)) - .5) / 255.;
  cover = fell ? 1. : clamp(max(alpha, max(col.r, max(col.g, col.b))), 1. - clear, 1.);
  if (lens > 0.) {
    // Full strength around the hole, nothing at the border of the canvas: there the page's own picture takes over.
    vec2 mid = gl_FragCoord.xy - size * center, half_ = size * min(center, 1. - center); float far = length(mid / half_), hold = 1. - smoothstep(.5, .96, far), veil = 1. - smoothstep(.9, 1., far);
    vec3 back = vec3(0.);
    if (!fell) {
      vec2 bend = lands(normalize(dir), f, s, u) - lands(first, f, s, u);
      float turn = .55 * exp(-max(length(uv) - .2, 0.) * 5.) * (1. + .12 * sin(time * .35)); // space dragged round with the spin
      vec2 to = uv + bend; to = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * to; bend = (to - uv) * hold;
      float split = .035 * hold; mat2 turnBack = mat2(cr, sr, -sr, cr); float px1 = min(size.x, size.y) * zoom;
      vec3 a0 = picture(size * center + turnBack * (uv + bend * (1. - split)) * px1), a1 = picture(size * center + turnBack * (uv + bend) * px1), a2 = picture(size * center + turnBack * (uv + bend * (1. + split)) * px1);
      back = vec3(a0.r, a1.g, a2.b);
      float r = length(uv);
      back *= mix(1., mix(.16, 1., smoothstep(.16, .72, r)), hold); // the hole drinks the light around it
      back += back * 1.5 * exp(-pow((r - .47) / .05, 2.)) * hold; // bent light piles up in a ring
    }
    col += (1. - alpha) * back * veil * clear; cover = 1. - (1. - cover) * (1. - veil);
  }
  gl_FragColor = vec4(max(col, 0.), cover);
}`
