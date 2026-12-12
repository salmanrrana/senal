// SEÑAL — WebGL2 renderer. One fullscreen quad, one fragment shader,
// six interfering gratings posterized into screenprint inks.

const VERT = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform vec2  u_res;
uniform float u_time;
uniform vec2  u_focus;      // tracked face / object, 0..1
uniform float u_proximity;  // 0 = far, 1 = face fills frame -> trip depth
uniform float u_dayness;    // 0 night ground .. 1 day ground
uniform float u_geoPhase;   // lat/lon fold, 0 if not granted
uniform float u_strain;     // machine struggling -> heavier lines
uniform vec2  u_tilt;       // gyroscope, radians-ish
uniform float u_warp;
uniform float u_bands;
uniform float u_grain;
uniform float u_kaleido;    // seeded petal count for the chrysanthemum fold
uniform float u_hue;        // seeded hue-crawl speed
uniform vec3  u_ink0;
uniform vec3  u_ink1;
uniform vec3  u_ink2;
uniform vec3  u_groundNight;
uniform vec3  u_groundDay;

// per-grating: freq, angle, phase, kind (0 linear, 1 radial, 2 rings)
uniform vec4 u_g[6];

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

// iq cosine palette — the rainbow crawl. Phase vector comes from the inks
// so even the hallucination stays seeded to this device.
vec3 acid(float h, vec3 phase) {
  return 0.5 + 0.5 * cos(6.28318 * (h + phase));
}

// Work in a single mirrored petal. The six waves share its moving origin.
float grating(vec2 p, vec4 g, float t) {
  if (g.w < 0.5) {
    return sin(dot(p, vec2(cos(g.y), sin(g.y))) * g.x + g.z + t);
  }
  if (g.w < 1.5) return sin(length(p) * g.x + g.z - t * 1.4);
  return sin(max(abs(p.x), abs(p.y)) * g.x + g.z + t * 0.7);
}

float field(vec2 p, float t) {
  float a = grating(p, u_g[0], t);
  float b = grating(p, u_g[1], t * 1.03);
  float c = grating(p, u_g[2], t * 0.85);
  float d = grating(p, u_g[3], t);
  float e = grating(p, u_g[4], t * 0.92);
  float f = grating(p, u_g[5], t * 0.78);
  return mix(a * b + c * 0.6, d * f + e * 0.5, 0.45 + 0.25 * sin(t * 0.21));
}

// Integrate narrow strokes over the pixel so they fade into the distance.
float contour(float phase, float width, float aa) {
  float d = abs(fract(phase + 0.5) - 0.5);
  return smoothstep(-aa, aa, d + width) - smoothstep(-aa, aa, d - width);
}

void main() {
  float t = u_time;
  float trip = u_proximity;
  vec2 p = (v_uv - u_focus) * 2.0 * u_res / min(u_res.x, u_res.y);
  p += u_tilt * 0.5;
  float r = length(p);
  float depth = log(1.0 + r * 3.5);
  float flow = depth * (6.0 + 1.5 * trip) - t * 0.65;

  // Curl the mirror axes at different rates down the tunnel. Whole turns
  // of the petal wave meet at the seam, even for odd petal counts.
  float angle = atan(p.y, p.x + 1e-6) + u_warp + u_geoPhase + 0.09 * t;
  angle += 0.48 * depth + 0.16 * sin(flow * 0.7 + t * 0.28);
  float petal = cos(angle * u_kaleido);
  float curl = cos(flow + petal * 2.2);
  float lobe = petal + 0.42 * curl + 0.18 * cos(petal * 4.0 - flow);

  // Pull the gratings through the petals. Log spacing makes each new
  // generation open wider as it travels out from the eye.
  float spread = smoothstep(0.0, 0.68, depth);
  vec2 sheet = vec2(depth * 0.76 + 0.16 * sin(t * 0.4), lobe * spread * 0.24);
  sheet.x += spread * (0.13 + 0.05 * trip) * lobe;
  sheet.y += 0.08 * sin(sheet.x * 6.0 + t * 0.4);
  float wave = field(sheet, t);
  float phase = flow * 0.58 + spread * (lobe * 0.85 + wave * 0.48);
  float aa = max(fwidth(phase) * 0.5, 0.0001);
  float band = fract(phase);
  float steps = mix(floor(band * u_bands) / (u_bands - 1.0), band, smoothstep(0.02, 0.1, aa));

  // Dye the relief with the device's inks. An iridescent second pass
  // separates neighboring petals even when the inks have similar hues.
  float h = depth * 0.44 + spread * petal * 0.13 + t * u_hue * 0.12;
  vec3 dye = acid(h + steps * 0.32, vec3(0.0, 0.67, 0.33) + u_ink0 * 0.07);
  vec3 ink = mix(u_ink0, u_ink1, smoothstep(0.35 - aa, 0.35 + aa, band));
  ink = mix(ink, u_ink2, smoothstep(0.72 - aa, 0.72 + aa, band));
  vec3 col = mix(ink, dye, 0.58);
  col = clamp((col - 0.5) * 1.6 + 0.5, 0.0, 1.0);

  // Deep violet cuts, a ridge of hot foil and a finer echo line.
  vec3 ground = mix(u_groundNight, u_groundDay, u_dayness);
  float shade = smoothstep(0.0, 0.55, band) * (1.0 - smoothstep(0.78, 1.0, band));
  col = mix(u_groundNight, col, 0.18 + shade * 0.82);
  col = mix(col, ground, contour(phase, 0.086 + u_strain * 0.025, aa));
  col = mix(col, dye, contour(phase - 0.16, 0.024, aa));
  col = mix(col, u_groundDay, contour(phase - 0.71, 0.027, aa) * 0.95);
  col = mix(col, u_groundNight, contour(phase - 0.61, 0.014, aa) * 0.88);
  col = mix(col, mix(ground, dye, 0.55), smoothstep(0.14, 0.48, aa));

  col *= 1.0 - 0.24 * smoothstep(1.0, 2.5, r);
  col += (hash(gl_FragCoord.xy) - 0.5) * u_grain;
  outColor = vec4(col, 1.0);
}`;

// ---- The pure-moiré shader: what the physics actually looks like. ----
// Three PAIRS of fine line gratings (one ink each). Within a pair the two
// gratings disagree by ~1.5% in frequency and a hair of angle, and the
// second grating samples space at a slightly DIFFERENT point of the liquid
// warp field. Moiré amplifies that tiny disagreement ~30× into huge slow
// rolling fringes. The lines are real; the blooms are interference.
const FRAG_MOIRE = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform vec2  u_res;
uniform float u_time;
uniform vec2  u_focus;
uniform float u_proximity;
uniform float u_dayness;
uniform float u_geoPhase;
uniform float u_strain;
uniform vec2  u_tilt;
uniform float u_warp;
uniform float u_grain;
uniform float u_hue;
uniform vec3  u_ink0;
uniform vec3  u_ink1;
uniform vec3  u_ink2;
uniform vec3  u_groundNight;
uniform vec3  u_groundDay;
uniform vec4  u_g[6];

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

vec3 hueShift(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float ca = cos(a), sa = sin(a);
  return c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca);
}

// Anti-aliased line coverage for a phase measured in cycles.
// duty < 0.5 = thin ink lines on ground, like a printed grating.
float lineCov(float phase, float duty) {
  float d = abs(fract(phase) - 0.5) * 2.0;   // 1 at cycle edge, 0 at line center
  float aa = fwidth(phase) * 1.6 + 1e-4;
  // When lines get too fine for the screen, fade coverage toward the duty
  // average instead of aliasing into garbage.
  float cov = smoothstep(duty + aa, duty - aa, d);
  float tooFine = smoothstep(0.35, 0.9, aa);
  return mix(cov, duty, tooFine);
}

void main() {
  float aspect = u_res.x / u_res.y;
  vec2 p = (v_uv * 2.0 - 1.0) * vec2(aspect, 1.0);
  float t = u_time;
  float trip = 0.4 + u_proximity * 0.6;

  // Gyro + geo still bend the sheet, gently.
  p += u_tilt * 0.4;
  float fold = (u_warp + u_geoPhase) * 0.4;
  p = vec2(p.x * cos(fold) - p.y * sin(fold), p.x * sin(fold) + p.y * cos(fold));

  // Slight breath — the paper flexes, the lines survive.
  p *= 1.0 + 0.025 * sin(t * 0.43);

  // Liquid field, used two ways: a whisper of shared warp (alive), and a
  // DIFFERENTIAL offset between pair members (the moiré driver — a 2px
  // disagreement becomes a giant rolling wave in the fringes).
  vec2 w = vec2(
    sin(p.y * 2.1 + t * 0.50) + sin(p.y * 4.3 - t * 0.27),
    sin(p.x * 2.5 - t * 0.43) + sin(p.x * 3.7 + t * 0.31)
  );
  p += w * 0.012;
  vec2 dp = w * (0.006 + 0.014 * trip);   // lean in -> fringes roll harder

  vec2 fc = (u_focus * 2.0 - 1.0) * vec2(aspect, 1.0);
  vec3 ground = mix(u_groundNight, u_groundDay, u_dayness);
  vec3 col = ground;
  float duty = 0.5 + u_strain * 0.08;     // struggling machine inks heavier

  // ---------- PAIR A: gpu × cores — linear, the master grating ----------
  // F is cycles per unit; the screen is ~3.2 units wide, so keep F in the
  // 35-60 range for 110-190 visible lines — fine, but resolvable.
  {
    float F = 28.0 + u_g[0].x * 0.9;
    vec2 dir0 = vec2(cos(u_g[0].y), sin(u_g[0].y));
    float dAng = 0.035 + 0.025 * sin(t * 0.11);
    vec2 dir1 = vec2(cos(u_g[0].y + dAng), sin(u_g[0].y + dAng));
    float ph0 = dot(p, dir0) * F + u_g[0].z + t * 0.06;
    float ph1 = dot(p + dp, dir1) * F * (1.015 + 0.008 * sin(t * 0.07)) + u_g[1].z - t * 0.05;
    float cov = max(lineCov(ph0, duty), lineCov(ph1, duty));
    vec3 ink = hueShift(u_ink0, sin(t * u_hue * 0.4) * 0.25);
    col = mix(col, ink, cov * 0.95);
    // beat envelope — where the two gratings agree, the ground clears;
    // where they disagree, ink mass doubles. Deepen, don't bleach.
    float env = 0.5 + 0.5 * cos((ph0 - ph1) * 6.28318 * 0.02);
    col = mix(col, ink * 0.55, (1.0 - env) * (1.0 - env) * 0.4);
  }

  // ---------- PAIR B: ram × net — radial rings around the face ----------
  {
    float F = 22.0 + u_g[2].x * 0.8;
    float r0 = length(p - fc);
    float r1 = length(p + dp - fc);
    float ph0 = r0 * F + u_g[2].z - t * 0.12;
    float ph1 = r1 * F * (1.018 + 0.006 * sin(t * 0.09 + 2.0)) + u_g[3].z + t * 0.10;
    float cov = max(lineCov(ph0, duty), lineCov(ph1, duty));
    vec3 ink = hueShift(u_ink1, sin(t * u_hue * 0.4 + 2.1) * 0.25);
    col = mix(col, ink, cov * 0.8);
    float env = 0.5 + 0.5 * cos((ph0 - ph1) * 6.28318 * 0.02);
    col = mix(col, ink * 0.55, (1.0 - env) * (1.0 - env) * 0.32);
  }

  // ---------- PAIR C: screen × load — second linear family ----------
  {
    float F = 25.0 + u_g[4].x * 0.7;
    float baseAng = u_g[4].y + 1.1;
    vec2 dir0 = vec2(cos(baseAng), sin(baseAng));
    float dAng = -0.03 + 0.02 * sin(t * 0.13 + 4.0);
    vec2 dir1 = vec2(cos(baseAng + dAng), sin(baseAng + dAng));
    float ph0 = dot(p, dir0) * F + u_g[4].z - t * 0.04;
    float ph1 = dot(p - dp, dir1) * F * 1.012 + u_g[5].z + t * 0.05;
    float cov = max(lineCov(ph0, duty), lineCov(ph1, duty));
    vec3 ink = hueShift(u_ink2, sin(t * u_hue * 0.4 + 4.2) * 0.25);
    col = mix(col, ink, cov * 0.65);
    float env = 0.5 + 0.5 * cos((ph0 - ph1) * 6.28318 * 0.02);
    col = mix(col, ink * 0.55, (1.0 - env) * (1.0 - env) * 0.26);
  }

  // Print grain + focus vignette.
  float g1 = hash(gl_FragCoord.xy + fract(t) * 100.0);
  col += (g1 - 0.5) * u_grain * 0.7;
  vec2 fv = v_uv - u_focus;
  col *= 1.0 - dot(fv, fv) * 0.18;

  outColor = vec4(col, 1.0);
}`;

export class Renderer {
  constructor(canvas, mode = "trip") {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
    if (!gl) throw new Error("webgl2-unavailable");
    this.gl = gl;

    const frag = mode === "moire" ? FRAG_MOIRE : FRAG;
    const prog = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, frag],
    ]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error("shader: " + gl.getShaderInfoLog(sh));
      }
      gl.attachShader(prog, sh);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error("link: " + gl.getProgramInfoLog(prog));
    }
    gl.useProgram(prog);
    this.prog = prog;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const loc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.u = {};
    for (const name of [
      "u_res",
      "u_time",
      "u_focus",
      "u_proximity",
      "u_dayness",
      "u_geoPhase",
      "u_strain",
      "u_tilt",
      "u_warp",
      "u_bands",
      "u_grain",
      "u_kaleido",
      "u_hue",
      "u_ink0",
      "u_ink1",
      "u_ink2",
      "u_groundNight",
      "u_groundDay",
      "u_g",
    ]) {
      this.u[name] = gl.getUniformLocation(prog, name);
    }
  }

  setGenome(g) {
    const gl = this.gl;
    gl.uniform3fv(this.u.u_ink0, g.inks[0].rgb);
    gl.uniform3fv(this.u.u_ink1, g.inks[1].rgb);
    gl.uniform3fv(this.u.u_ink2, g.inks[2].rgb);
    gl.uniform3fv(this.u.u_groundNight, [0.055, 0.031, 0.102]);
    gl.uniform3fv(this.u.u_groundDay, [0.965, 0.937, 0.878]);
    gl.uniform1f(this.u.u_warp, g.warp);
    gl.uniform1f(this.u.u_bands, g.bands);
    gl.uniform1f(this.u.u_grain, g.grainAmp);
    gl.uniform1f(this.u.u_kaleido, g.kaleido);
    gl.uniform1f(this.u.u_hue, g.hueSpeed);
    const packed = new Float32Array(24);
    g.gratings.forEach((gr, i) => {
      packed.set([gr.freq * 0.28, gr.angle, gr.phase, gr.kind], i * 4);
    });
    gl.uniform4fv(this.u.u_g, packed);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(this.canvas.clientWidth * dpr);
    const h = Math.round(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }
  }

  draw(state) {
    const gl = this.gl;
    this.resize();
    gl.uniform2f(this.u.u_res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.u.u_time, state.t);
    gl.uniform2f(this.u.u_focus, state.focus[0], 1.0 - state.focus[1]);
    gl.uniform1f(this.u.u_proximity, state.proximity);
    gl.uniform1f(this.u.u_dayness, state.dayness);
    gl.uniform1f(this.u.u_geoPhase, state.geoPhase);
    gl.uniform1f(this.u.u_strain, state.strain);
    gl.uniform2f(this.u.u_tilt, state.tilt[0], state.tilt[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
