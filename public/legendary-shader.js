// Port of the Godot legendary_portrait shader. One shared WebGL2 canvas,
// one existing portrait and no mesh, external texture, video or library.
const vertex = `#version 300 es
out vec2 UV;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  UV = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;
const fragment = `#version 300 es
precision highp float;
in vec2 UV;
out vec4 pixel;
uniform sampler2D portrait;
uniform vec4 crop, eyes;
uniform vec3 hue;
uniform vec2 source, target;
uniform float seconds, aspect, bend;
uniform int effect;

float glow(vec2 v, float scale) {
	return 1.0 / (1.0 + scale * dot(v, v));
}

float glint(vec2 v) {
	vec2 q = abs(v);
	return glow(v, 21000.0) + 0.52 * exp(-q.x * 21.0 - q.y * 390.0)
		+ 0.35 * exp(-q.y * 42.0 - q.x * 420.0);
}

void main() {
	vec2 uv = UV;
	float t = seconds;
	float wave = sin(1.82 * t);
	float charge = smoothstep(0.0, 1.0, 0.5 - 0.5 * cos(2.12 * t));
	float strike = charge * charge * charge;
	float reveal = 1.0 - smoothstep(0.0, 0.75, t);
	vec2 ratio = vec2(aspect * crop.w / crop.z, 1.0);

	// Slow dolly, a separate chest/shoulder lift, and wind at the outer edges.
	// The eyes and the magic follow the deformed UV, not a fixed overlay.
	vec2 p = (uv - 0.5) * (0.976 - 0.022 * wave - 0.085 * reveal) + 0.5;
	p += vec2(0.006 * sin(1.46*t), 0.005 * wave);
	float side = smoothstep(0.12, 0.48, abs(p.x - 0.5));
	p.x += side * sin(12.0*p.y + 2.8*t) * (0.011 + 0.009 * strike);
	p.y += 0.010 * wave * (1.0 - side) * (1.0 - smoothstep(0.42, 0.94, p.y));
	p = crop.xy + p * crop.zw;
	vec2 hand = (p - source) * ratio;
	float reach = 1.0 - smoothstep(0.0, 0.32, length(hand));
	p += reach * (vec2(0.018 * sin(t*2.12), 0.035 * strike) - 0.115 * strike * (p - source));
	p = clamp(p, vec2(0.001), vec2(0.999));
	vec3 rgb = texture(portrait, p).rgb;
	vec2 a = (p - source) * ratio;
	vec2 b = (p - target) * ratio;
	float r = length(a);
	float light = (0.17 + 0.48 * charge) * glow(a, 57.0);
	float hot = 0.0;

	if (effect == 1) { // Curve of a dagger, sword or spear, from guard to point.
		vec2 blade = (target - source) * ratio;
		float u = clamp(dot(a, blade) / max(dot(blade,blade), 0.0001), 0.0, 1.0);
		vec2 edge = a - blade * u - vec2(-blade.y,blade.x) * (bend * u * (1.0-u));
		float runner = smoothstep(0.12, 0.88, charge);
		light += (0.26 + 0.72*charge) * glow(edge, 870.0);
		hot += glint(edge + blade*(u-runner)) * 1.6;
		hot += (0.24 + 0.6*strike) * glow(edge, 28000.0);
	} else if (effect == 2) { // Arcs spreading from a charged weapon.
		vec2 q = a * 8.0;
		float jitter = sin(q.x*18.0+t*13.0) * sin(q.y*14.0-t*9.0);
		float ring = abs(r - 0.115 - 0.021*jitter - 0.014*sin(q.y*7.0 + 3.0*t));
		light += (0.19+strike) * exp(-32.0*ring);
		hot += strike * exp(-210.0*ring) + charge * glint(a);
		light += glow(b, 150.0) * (0.22 + 0.7*strike);
		// Forked discharge in the sky above the hammer.
		if (source.y < 0.20) {
			float arch = a.y + 0.036 * sin(a.x*15.0) + 0.018 * sin(a.x*62.0 + t*7.0);
			float jag = 0.009*sin(a.x*156.0 - t*8.0) + 0.004*sin(a.x*407.0);
			float bolt = abs(arch+jag);
			float fork = abs(arch-jag + max(0.0,a.x-0.18)*0.58);
			float trail = (1.0-smoothstep(0.16,0.54,a.x)) * strike;
			light += trail * exp(-52.0*min(bolt,fork));
			hot += trail * exp(-376.0*min(bolt,fork));
		}
	} else if (effect == 3) { // Twin spell foci: curling spirits and frost.
		vec2 q = a / max(0.001, r);
		float shape = q.x*q.x - q.y*q.y;
		float curl = shape*cos(36.0*r - 3.0*t) + 2.0*q.x*q.y*sin(36.0*r - 3.0*t);
		light += (0.35 + 0.7*charge) * smoothstep(0.48,1.0,curl) * glow(a, 70.0);
		light += glow(b, 110.0) * (0.27 + 0.75*charge);
		hot += glint(a) + charge*glint(b);
	} else { // Radiant shield, starlight, solar magic.
		vec2 ray = abs(a);
		light += (0.14 + 0.78 * charge) * glow(b, 100.0);
		hot += (0.42 + 1.75 * charge) * glint(a) + (1.24-charge) * glint(b);
		hot += strike * exp(-abs(ray.x-ray.y)*195.0 - r*17.0);
	}

	if (eyes.x > 0.0) {
		vec2 e1 = (p - eyes.xy) * ratio * vec2(0.85,1.7);
		vec2 e2 = (p - eyes.zw) * ratio * vec2(0.85,1.7);
		light += (glow(e1, 5400.0) + glow(e2, 5400.0)) * (0.08 + 0.97*charge);
		hot += (glint(e1)+glint(e2)) * strike * 0.85;
	}
	float response = max(0.0, dot(rgb, normalize(hue)) - 0.52);
	vec3 bloom = hue * (light + 0.23*charge*response) + mix(hue,vec3(1.0),0.62)*hot;
	rgb += bloom * (1.0 - 0.73*rgb);
	float sweep = uv.x + uv.y*0.4 + 1.9*reveal - 1.68;
	rgb += vec3(0.48,0.33,0.18)*reveal * exp(-60.0*sweep*sweep);
	vec2 d = min(uv, 1.0-uv);
	rgb *= 0.73 + 0.27 * smoothstep(0.0,0.16,min(d.x,d.y));
	rgb = mix(rgb, vec3(0.018,0.027,0.057), smoothstep(0.715,0.98,uv.y)*0.96);
	pixel = vec4(rgb, 1.0);
}
`;

// Reuse one program and one texture across bids and rounds. The ordinary
// <img> stays behind the transparent-on-loss canvas, including on award clones.
function createPlayer() {
  const canvas = document.createElement('canvas');
  canvas.className = 'legend-motion';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', {antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    throw new Error('Legendary portrait program unavailable');
  }
  gl.useProgram(program);
  const loc = name => gl.getUniformLocation(program,name);
  const time = loc('seconds'), aspect = loc('aspect'), crop = loc('crop');
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  let lastSource = '', animation = 0;
  canvas.addEventListener('webglcontextlost',()=>{
    cancelAnimationFrame(animation);
    canvas.remove();
    player = undefined;
  });

  return function play(image, profile, since) {
    cancelAnimationFrame(animation);
    canvas.remove();
    if (gl.isContextLost()) return;
    const [tint,kind,a,b,eyes,curve,focus] = profile;
    if (image.src !== lastSource) {
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      if (gl.getError() !== gl.NO_ERROR) return;
      lastSource = image.src;
    }
    gl.uniform1i(loc('effect'),kind);
    gl.uniform3fv(loc('hue'),tint.slice(1).match(/../g).map(x=>parseInt(x,16)/255));
    gl.uniform2fv(loc('source'),a);
    gl.uniform2fv(loc('target'),b);
    gl.uniform4fv(loc('eyes'),eyes);
    gl.uniform1f(loc('bend'),curve);
    image.after(canvas);
    const tempo = [0.85,1.08,1.18,0.96][kind];
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let lastFrame = -Infinity, lastWidth = 0, lastHeight = 0;
    function draw(now) {
      if (!canvas.isConnected || !image.isConnected || motion.matches || gl.isContextLost()) {
        canvas.remove();
        return;
      }
      animation = requestAnimationFrame(draw);
      if (document.hidden || now-lastFrame < 32) return;
      lastFrame = now;
      const {width,height,top,bottom} = canvas.getBoundingClientRect();
      if (!height || !width || bottom < 0 || top > innerHeight) return;
      // Ignore the perspective transform of the existing deal animation.
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (w !== lastWidth || h !== lastHeight) {
        const scale = Math.min(devicePixelRatio || 1, 2.5, 840/h);
        canvas.width = Math.round(w*scale);
        canvas.height = Math.round(h*scale);
        gl.viewport(0,0,canvas.width,canvas.height);
        const ratio = (w/h)/(image.naturalWidth/image.naturalHeight);
        const span = Math.min(1,ratio);
        gl.uniform1f(aspect,w/h);
        gl.uniform4f(crop,Math.min(1-span,Math.max(0,focus-span/2)),0,span,Math.min(1,1/ratio));
        lastWidth = w;
        lastHeight = h;
      }
      gl.uniform1f(time,Math.max(now-since,0)*tempo/1000);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    draw(performance.now());
  };
}

let player;
export function animatePortrait(image, profile, since) {
  if (!image.isConnected || !image.naturalWidth || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    if (player === undefined) player = createPlayer();
    player?.(image,profile,since);
  } catch {
    // Disabled GPUs and unavailable cross-origin textures keep the framed image.
    player = null;
  }
}
