// The sky's two WebGL drawings: the stars, a point a game, and the aurora, which is bright over the years many games
// came out. Each hands back a function that draws it once; null where the browser has no WebGL.
const START = { premultipliedAlpha: true, antialias: false, powerPreference: "low-power" };

function program(gl, vertex, fragment) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(p, shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p);
  const at = {};
  for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
    const { name } = gl.getActiveUniform(p, i);
    at[name] = gl.getUniformLocation(p, name);
  }
  return { p, at };
}

// A star is larger and whiter the better known its game is; one the filters put out stays as a speck. `few`: how alone
// the stars left are (0 the whole sky, 1 a handful), which makes them larger.
const STAR = `attribute vec2 star;attribute vec2 lit;uniform vec2 window,res;uniform vec4 box;uniform float dpr,mixed,seen,zoom,size,few,dense;uniform mediump float dawn;
varying float a;varying vec3 c;
void main(){float q=star.y/100.,h=pow(max(q,0.),.85),k=mix(lit.x,lit.y,mixed);
float x=box.x+(star.x-window.x)/(window.y-window.x)*(box.y-box.x),y=box.z-h*(box.z-box.w);
float edge=smoothstep(box.y+30.,box.y+2.,x)*smoothstep(box.x-30.,box.x-2.,x);
float s=(1.1+7.*pow(q,2.3))*(.72+.28*k)*min(zoom,1.7)*size*(1.+few*1.1*(1.-smoothstep(.0,.5,q)));
a=(k*min(1.,(mix(.1,.45,few)+1.05*pow(q,1.25))*zoom*mix(dense,1.,max(few,smoothstep(.45,.7,q))))+(1.-k)*.055)*edge*smoothstep(star.x-500.,star.x,seen);
c=mix(mix(vec3(.62,.80,1.),vec3(1.),smoothstep(.1,.6,q)),mix(vec3(.17,.29,.52),vec3(.05,.10,.20),smoothstep(.1,.6,q)),dawn);
gl_Position=vec4(x/res.x*2.-1.,1.-y/res.y*2.,0.,1.);gl_PointSize=max(3.,s*3.*dpr);}`;
const STAR_LIGHT = `precision mediump float;varying float a;varying vec3 c;uniform float dawn;
void main(){float d=length(gl_PointCoord-.5)*2.;float v=min(1.,(smoothstep(.42,.26,d)+exp(-d*d*6.)*(1.-smoothstep(.8,1.,d))*mix(.38,.12,dawn))*a);gl_FragColor=vec4(c*v,v);}`;

export function starDrawing(canvas, days, heights) {
  const gl = canvas.getContext("webgl", START), made = gl && program(gl, STAR, STAR_LIGHT);
  if (!made) return null;
  const n = days.length, where = new Float32Array(n * 2), light = new Uint8Array(n * 2);
  for (let i = 0; i < n; i++) { where[i * 2] = days[i]; where[i * 2 + 1] = heights[i]; }
  const bind = (data, name, type, use) => {
    const buffer = gl.createBuffer(), at = gl.getAttribLocation(made.p, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, use);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, type, type === gl.UNSIGNED_BYTE, 0, 0);
    return buffer;
  };
  bind(where, "star", gl.FLOAT, gl.STATIC_DRAW);
  const lights = bind(light, "lit", gl.UNSIGNED_BYTE, gl.DYNAMIC_DRAW), U = made.at;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return {
    // The stars lit from now on, and those that were: `mixed` goes from the ones to the others.
    light(was, now) {
      for (let i = 0; i < n; i++) { light[i * 2] = was && was[i] ? 255 : 0; light[i * 2 + 1] = now[i] ? 255 : 0; }
      gl.bindBuffer(gl.ARRAY_BUFFER, lights);
      gl.bufferData(gl.ARRAY_BUFFER, light, gl.DYNAMIC_DRAW);
    },
    draw(o) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U.window, o.from, o.to);
      gl.uniform2f(U.res, o.w, o.h);
      gl.uniform4f(U.box, o.box.left, o.box.right, o.box.base, o.box.top);
      for (const k of ["dpr", "mixed", "seen", "zoom", "dawn", "size", "few", "dense"]) gl.uniform1f(U[k], o[k]);
      gl.drawArrays(gl.POINTS, 0, n);
    },
  };
}

// Two curtains, one behind the other; `h` holds how many games came out, by date.
const CURTAIN = `precision highp float;uniform vec2 res,window,span;uniform vec4 box;uniform float t,dawn;uniform sampler2D h;
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(fract(sin(i*127.1)*43758.5),fract(sin((i+1.)*127.1)*43758.5),f);}
void main(){vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);float d=window.x+(p.x-box.x)/(box.y-box.x)*(window.y-window.x),u=(d-span.x)/(span.y-span.x);
float k=(u>0.&&u<1.)?texture2D(h,vec2(u,.5)).a:0.;vec3 o=vec3(0.);float al=0.,sp=box.z-box.w;
for(int i=0;i<2;i++){float f=float(i),w=p.x/res.x*3.+f*7.,foot=box.z-sp*(.16+.16*f+.10*(n1(w+t*.05)-.5)+.05*sin(w*2.+t*.13));
float tall=sp*(.12+.85*k)*(1.-.25*f),e=foot-p.y,ray=.45+.55*n1(p.x/res.x*46.+f*20.+n1(w*3.+t*.1)*5.);ray*=.7+.3*n1(p.x/res.x*140.+t*.2);
float g=smoothstep(-sp*.035,sp*.03,e)*exp(-max(e,0.)/tall*2.4)*ray*k*(1.-.45*f);
vec3 c=mix(vec3(.10,.96,.76),vec3(.30,.55,1.),clamp(e/tall*.9,0.,1.));c=mix(c,vec3(.54,.36,1.),clamp(e/tall-.55,0.,1.));
o+=mix(c,vec3(1.,.97,.95),dawn)*g;al+=g;}
float s=mix(.62,.75,dawn);gl_FragColor=vec4(o*s,min(al*s,1.)*mix(.15,1.,dawn));}`;

export function auroraDrawing(canvas, bins) {
  const gl = canvas.getContext("webgl", START), made = gl && program(gl, "attribute vec2 q;void main(){gl_Position=vec4(q,0.,1.);}", CURTAIN);
  if (!made) return null;
  const U = made.at, at = gl.getAttribLocation(made.p, "q"), row = new Uint8Array(bins);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return (o) => {
    const scale = canvas.width / o.w;
    for (let i = 0; i < bins; i++) row[i] = o.first + (i / bins) * (o.last - o.first) < o.seen ? o.many[i] * 255 : 0;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, bins, 1, 0, gl.ALPHA, gl.UNSIGNED_BYTE, row);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform2f(U.window, o.from, o.to);
    gl.uniform2f(U.span, o.first, o.last);
    gl.uniform4f(U.box, o.box.left * scale, o.box.right * scale, o.shore * scale, o.ceiling * scale);
    gl.uniform1f(U.t, o.time);
    gl.uniform1f(U.dawn, o.dawn);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
