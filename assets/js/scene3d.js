(() => {
  "use strict";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const palette = new Map();
  const color = (hex) => {
    if (!palette.has(hex)) {
      palette.set(hex, [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255));
    }
    return palette.get(hex);
  };
  const sub = (a, b) => a.map((value, index) => value - b[index]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a.reduce((total, value, index) => total + value * b[index], 0);
  const unit = (v) => {
    const length = Math.hypot(...v) || 1;
    return v.map((coordinate) => coordinate / length);
  };
  const limit = (value, low, high) => Math.max(low, Math.min(high, value));
  const TAU = 2 * Math.PI;
  const mix = (a, b, t) => a + (b-a)*t;
  const smooth = t => t*t*(3-2*t);
  const mill = {x:-4.18,z:-2.69,base:.47,axleHeight:3.41,axleDepth:.74};
  const cabins = [
    {id:"B-04",name:"小满",x:2.83,z:.68,scale:1,roof:"#b67a55",wall:"#e6ce9a"},
    {id:"B-09",name:"橘子",x:4.66,z:-2.3,scale:.76,roof:"#577770",wall:"#dedab0"},
    {id:"A-02",name:"栗子",x:-4.92,z:.56,scale:.73,roof:"#a36c55",wall:"#e6d4ab"},
    {id:"A-08",name:"山竹",x:1.02,z:-3.21,scale:.69,roof:"#be9557",wall:"#e2d2a4"}
  ];
  const plotGroups = {
    A:[[-5.8,1],[-4.92,.56],[-4.9,2.2],[-4.3,1.4],[-4.2,2.9],[-3.95,.7],[-3.5,2], [1.02,-3.21],[-3.3,3],[-2.95,1.45],[-2.65,2.55],[-2.3,3.65]],
    B:[[-5.6,-2.2],[-5.2,-1.1],[-3.3,-1.5],[2.83,.68],[-2.4,-3.6],[-1.25,-3.4],[-1,-2.35],[.3,-2.55],[4.66,-2.3],[.45,-1.35],[1.4,-1.9],[2.25,-2.58]],
    C:[[1.25,3.2],[1.55,4.15],[2.55,4.4],[2.5,3.35],[3.06,2.58],[3.61,3.42],[4.34,2.2],[4.43,3],[5.12,1.45],[5.55,.25],[5.8,-.8],[6.24,-1.77]]
  };
  const plotColors = {A:"#d8c396",B:"#e6a35f",C:"#8bcbbf"};

  class Mesh {
    constructor() { this.vertices = []; }

    triangle(a, b, c, paint, glow = 0, normals) {
      const normal = unit(cross(sub(b, a), sub(c, a)));
      [a, b, c].forEach((point, i) => this.vertices.push(...point, ...(normals?.[i] || normal), ...color(paint), glow));
    }

    quad(a, b, c, d, paint, glow) {
      this.triangle(a, b, c, paint, glow);
      this.triangle(a, c, d, paint, glow);
    }

    box(x, y, z, width, height, depth, paint, angle = 0, glow = 0) {
      const transform = (a, b, c) => [x + a * Math.cos(angle) + c * Math.sin(angle), y + b, z + c * Math.cos(angle) - a * Math.sin(angle)];
      const w = width / 2, h = height / 2, d = depth / 2;
      const points = [[-w,-h,-d],[w,-h,-d],[w,h,-d],[-w,h,-d],[-w,-h,d],[w,-h,d],[w,h,d],[-w,h,d]].map((p) => transform(...p));
      [[4,5,6,7],[1,0,3,2],[0,4,7,3],[5,1,2,6],[7,6,2,3],[0,1,5,4]].forEach((face) => this.quad(...face.map(i => points[i]), paint, glow));
    }

    rings(x, z, levels, sides, aspect = 1, wobble = 0) {
      const ring = (radius, y, i) => {
        const angle = (i + .5) * TAU / sides;
        const r = radius * (1 + wobble * Math.sin(i * 2.73));
        return [x + Math.cos(angle) * r, y, z + Math.sin(angle) * r * aspect];
      };
      for (let level = 1; level < levels.length; level++) {
        const [y0, r0] = levels[level - 1], [y1, r1, paint] = levels[level];
        for (let i = 0; i < sides; i++) {
          this.quad(ring(r0, y0, i), ring(r1, y1, i), ring(r1, y1, (i + 1) % sides), ring(r0, y0, (i + 1) % sides), paint);
        }
      }
    }

    oval(x, y, z, sx, sy, sz, paint, tilt = 0, smooth = true, glow = 0) {
      const point = (i, j) => {
        const polar = Math.PI * i / 8, theta = TAU * (j % 12) / 12;
        const a = Math.sin(polar) * Math.cos(theta), b = Math.cos(polar), c = Math.sin(polar) * Math.sin(theta);
        const rotate = (v, w) => [v * Math.cos(tilt) - w * Math.sin(tilt), v * Math.sin(tilt) + w * Math.cos(tilt)];
        const world = rotate(a * sx, b * sy), normal = rotate(a / sx, b / sy);
        return [[x + world[0], y + world[1], z + c * sz], unit([...normal, c / sz])];
      };
      const face = (...vertices) => this.triangle(...vertices.map(v => v[0]), paint, glow, smooth ? vertices.map(v => v[1]) : undefined);
      for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 12; j++) {
          const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1);
          if (i < 7) face(a, c, b);
          if (i > 0) face(a, d, c);
        }
      }
    }

    strip(points, width, paint, y, glow = 0) {
      const sides = points.map(([x,z],i) => {
        const before = points[Math.max(0,i-1)], after = points[Math.min(points.length-1,i+1)];
        const direction = unit([after[0]-before[0], after[1]-before[1]]);
        const dx = width*direction[1], dz = -width*direction[0];
        return [[x-dx,y,z-dz],[x+dx,y,z+dz]];
      });
      for (let i = 1; i < points.length; i++) {
        this.quad(sides[i-1][0],sides[i][0],sides[i][1],sides[i-1][1],paint,glow);
      }
    }
  }

  const worlds = {park:"world",model:"model-world",yard:"yard-world"};
  const scenes = new Map();
  window.windmillScenes = {
    get(mode) {
      if (scenes.has(mode)) return scenes.get(mode);
      const canvas = document.getElementById(worlds[mode]);
      const stage = canvas.closest(".stage");
      try {
        const gl = canvas.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:false});
        if (!gl) throw new Error("WebGL unavailable");
        scenes.set(mode,init(gl,canvas,mode));
      } catch (error) {
        console.warn(error.message);
        canvas.hidden = true;
        stage.querySelector(".fallback").hidden = false;
        stage.querySelectorAll(".scene-controls button,.scene-controls input,.scene-controls select").forEach(control => { control.disabled = true; });
        scenes.set(mode,null);
      }
      return scenes.get(mode);
    }
  };

  function init(gl,canvas,mode) {
    const isPark = mode === "park";
    const hero = canvas.closest(".hero");
    const hotspot = canvas.closest(".stage").querySelector(".hotspot");
    const state = {mode,light:[0,0,-.45,.86,.25,0],species:"dog",coat:"#bd804e",material:"color",px:0,pz:.4,target:[0,.4],action:"",actionAt:0,billboard:false};
    const vertex = `
      attribute vec3 position, normal, paint;
      attribute float glow;
      uniform vec3 right, up, front, center, offset;
      uniform vec2 size, rotation, spin, shift;
      varying vec3 n, c, world;
      varying float emission;
      void main() {
        vec3 local = vec3(position.x * spin.x - position.y * spin.y, position.x * spin.y + position.y * spin.x, position.z);
        vec3 p = vec3(local.x * rotation.x + local.z * rotation.y, local.y, local.z * rotation.x - local.x * rotation.y) + offset - center;
        gl_Position = vec4(dot(p,right)/size.x + shift.x, dot(p,up)/size.y + shift.y, -dot(p,front)/36.0, 1.);
        vec3 localNormal = vec3(normal.x * spin.x - normal.y * spin.y, normal.x * spin.y + normal.y * spin.x, normal.z);
        n = vec3(localNormal.x * rotation.x + localNormal.z * rotation.y, localNormal.y, localNormal.z * rotation.x - localNormal.x * rotation.y);
        c = paint; emission = glow; world = p + center;
      }`;
    const fragment = `
      precision mediump float;
      varying vec3 n, c, world;
      varying float emission;
      uniform vec2 sky, finish;
      uniform vec3 sun;
      uniform float haze, mapping;
      uniform float clock, isPark;
      uniform vec3 ripple;
      uniform vec4 lamp;
      float pool(vec2 point, float size){
        vec2 d = world.xz - point;
        return exp(-dot(d,d)*size);
      }
      float castShadow(vec2 base, float height, float radius) {
        vec2 direction = -normalize(sun.xz);
        vec2 delta = world.xz-base;
        float span = height * clamp(length(sun.xz)/max(.26,sun.y),.15,2.25);
        float along = clamp(dot(delta,direction),0.,span);
        float d = length(delta-direction*along);
        return (1.-smoothstep(radius*.45,radius,d))*(1.-along/(span+.1)*.56);
      }
      void main(){
        vec3 norm = normalize(n);
        float daylight = max(0., dot(norm, normalize(sun)));
        float sunset = daylight;
        float moon = max(0., dot(norm, normalize(vec3(.54,.83,-.18))));
        float grain = fract(sin(dot(floor(world*58.),vec3(12.9,32.7,78.2)))*4375.4);
        vec3 day = c * (.72 + .34*daylight) + vec3(.020,.025,.016);
        vec3 dusk = c * (.56 + .32*sunset)*vec3(1.13,.92,.82) + vec3(.042,.030,.032);
        vec3 night = c * (vec3(.20,.36,.49) + .38*moon) + vec3(.022,.042,.064);
        vec3 shade = mix(mix(day,dusk,sky.x),night,sky.y) + (grain-.5)*.035;
        float luma = dot(shade,vec3(.24,.64,.12));
        vec3 plaster = vec3(1.,.951,.849)*(.13+.96*luma);
        vec3 bronze = vec3(.92,.60,.29)*(.19+1.21*luma);
        shade += finish.x*(plaster-shade)+finish.y*(bronze-shade);
        shade = mix(shade, floor(shade*6.0+.5)/6.0, .18);
        if (isPark>.5 && world.y<.075 && world.y>-.02 && emission==0.) {
          float shadow = max(castShadow(vec2(-4.18,-2.69),3.8,.73),castShadow(vec2(2.83,.68),1.9,.88));
          shadow = max(shadow,max(castShadow(vec2(6.05,.62),2.05,.83),castShadow(vec2(-2.15,3.72),2.2,.71)));
          shade *= 1.-shadow*(.27-.18*sky.y)*(1.-mapping*.38);
        }
        float darkness = sky.y + sky.x*(1.-sky.y)*.78;
        vec4 windows = smoothstep(vec4(.15,.28,.36,.46),vec4(.58,.70,.82,.95),vec4(darkness));
        float highlight = pool(lamp.xz,1.25)*lamp.w;
        vec4 grounds = vec4(pool(vec2(3.21,1.68),1.23),pool(vec2(4.94,-1.48),1.70),pool(vec2(-4.62,1.33),1.62),pool(vec2(1.32,-2.54),1.62));
        float nearby = dot(grounds,windows);
        shade += vec3(.46,.24,.064)*(nearby*.76+highlight)*isPark*(.29+.71*max(norm.y,0.));
        if (emission > 0.) {
          float house = dot(grounds,windows)/max(.1,dot(grounds,vec4(1.)));
          float glows = clamp(.10+max(darkness*.46,house*.92)+highlight,0.,1.);
          shade = mix(shade,vec3(1.,.74,.34),emission*glows);
        }
        if (emission < 0.) {
          float flow = sin(world.z*18. + sin(world.x*5.)*2.1 - clock*1.5);
          float glint = pow(max(0.,flow),11.)*(.35+.65*sin(world.x*2.2)*sin(world.x*2.2));
          float ring = abs(length(world.xz-ripple.xy)-ripple.z);
          float rippleLight = (1.-smoothstep(.018,.11,ring))*(1.-smoothstep(.52,1.42,ripple.z));
          shade = mix(shade,vec3(.18,.47,.66),.24+.19*sky.y);
          shade += vec3(.50,.77,.79)*(glint*(.20+.19*sun.y)+rippleLight*.52);
          shade += vec3(.47,.23,.065)*darkness*pool(vec2(2.,2.63),1.15)*max(0.,flow);
        }
        float mist = smoothstep(.4,6.7,-world.z)*(.064+sky.y*.07+haze*.34)*isPark;
        shade = mix(shade,mix(vec3(.58,.63,.43),vec3(.20,.33,.42),sky.y),mist);
        shade = mix(shade,c*.82+vec3(.06,.072,.041),mapping*.76);
        gl_FragColor = vec4(shade,1.);
      }`;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    const uniforms = Object.fromEntries(["right","up","front","center","offset","size","rotation","spin","shift","sky","finish","sun","haze","mapping","clock","ripple","lamp","isPark"].map(name => [name,gl.getUniformLocation(program,name)]));
    const attributes = ["position", "normal", "paint", "glow"].map(name => gl.getAttribLocation(program, name));
    const save = (mesh) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.vertices), gl.STATIC_DRAW);
      return {buffer, count: mesh.vertices.length / 10};
    };
    const draw = (shape, offset = [0,0,0], angle = 0, spin = 0) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, shape.buffer);
      attributes.forEach((attribute, index) => {
        gl.enableVertexAttribArray(attribute);
        gl.vertexAttribPointer(attribute, index === 3 ? 1 : 3, gl.FLOAT, false, 40, index * 12);
      });
      gl.uniform3fv(uniforms.offset, offset);
      gl.uniform2f(uniforms.rotation, Math.cos(angle), Math.sin(angle));
      gl.uniform2f(uniforms.spin, Math.cos(spin), Math.sin(spin));
      gl.drawArrays(gl.TRIANGLES, 0, shape.count);
    };

    const park = isPark ? save(buildPark()) : null;
    const yard = mode === "yard" ? save(buildYard()) : null;
    const podium = mode === "model" ? save(buildPodium()) : null;
    const doors = isPark ? cabins.map(home => save(buildDoor(home.scale))) : [];
    const vanes = isPark ? save(buildVanes()) : null;
    const plotPositions = Object.fromEntries(Object.entries(plotGroups).flatMap(([zone,points]) => points.map(([x,z],i) => {
      const id = zone+"-"+String(i+1).padStart(2,"0");
      const house = cabins.find(home=>home.id===id);
      return [id,[x,house ? 2.31*house.scale : .085,z]];
    })));
    const plotShapes = isPark ? Object.entries(plotColors).map(([zone,paint]) => {
      const mesh = new Mesh();
      for (const [id,[x,y,z]] of Object.entries(plotPositions)) {
        if (id.startsWith(zone)) addPlotPin(mesh,x,y,z,paint,false);
      }
      return save(mesh);
    }) : [];
    const selectedPin = new Mesh();
    if (isPark) addPlotPin(selectedPin,0,0,0,"#fff0bd",true);
    const selectedPlotShape = isPark ? save(selectedPin) : null;
    const ball = new Mesh();
    ball.oval(0, .17, 0, .17, .17, .17, "#e0a260");
    const ballShape = save(ball);
    const bowl = new Mesh();
    bowl.rings(0,0,[[.02,.20],[.11,.25,"#bb7754"],[.12,.19,"#e1a579"],[.087,0,"#875c40"]],16);
    for (const [x,z] of [[-.08,-.05],[.06,.07],[.035,-.086],[-.086,.072]]) {
      bowl.oval(x,.102,z,.039,.033,.038,"#76543a");
    }
    const bowlShape = save(bowl);
    const shadow = new Mesh();
    shadow.oval(0,.020,0,.50,.006,.64,"#718556");
    const petShadow = save(shadow);
    const heart = new Mesh();
    heart.oval(-.08,.08,0,.12,.12,.07,"#f5af93");
    heart.oval(.08,.08,0,.12,.12,.07,"#f5af93");
    heart.oval(0,-.045,0,.135,.13,.066,"#f5af93");
    const heartShape = save(heart);
    const views = {park:[.62,.47,1.00,0,.82,0],model:[.40,.26,1.02,0,1.03,0],yard:[.58,.36,1.05,0,.85,0]};
    let view = views[mode].slice();
    let camera, flight, entry, hoverHome, overBridge = false, rippleAt = -Infinity;
    let fadeLamp = 0, lampHome = cabins[0], lighting = state.light.slice(), clockReady = false, composition = 0;
    let mapProgress = 0, selectedPlot = "B-04", mapOccluded = false;
    let pet, petKey, hoverPart, hoverTurn = 0, gaze = 0, petRoot, petPose = "stand";
    const cam = {right:[1,0,0],up:[0,1,0],front:[0,0,1],center:[0,0,0],size:[1,1],shift:[0,0],w:1,h:1};
    const finishes = {color:[0,0],plaster:[1,0],bronze:[0,1]};
    let finish=[0,0];
    let visible = true, frame = 0, lastTime = performance.now(), heading = .25;
    const reactions = new Set(["head","belly","paw","tail"]);
    const partAreas = {head:[0,1.33,.70,.37],belly:[0,.66,-.12,.34],paw:[.24,.21,.46,.28],tail:[.18,.77,-.88,.24]};

    function travel(next, duration, done) {
      if (motion.matches) {
        view = next.slice();
        flight = undefined;
        if (done) done();
      } else {
        flight = {from:view.slice(), to:next.slice(), start:performance.now(), duration, done};
      }
      invalidate();
    }

    function invalidate() {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(render);
    }

    function makeCamera(w, h) {
      const p = entry ? 0 : mapProgress;
      const [baseYaw,basePitch,baseZoom,x,y,z] = view;
      const wide = w > 900;
      const yaw = mix(baseYaw,0,p), pitch = mix(basePitch,1.50,p), zoom = mix(baseZoom,wide ? .65 : .86,p);
      const front = [Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
      const right = unit(cross([0,1,0],front)), up = cross(front,right);
      const span = {park:9.02,model:3.22,yard:5.57}[state.mode];
      const width = span / zoom * Math.max(wide ? 1 : .82, w/h/1.52);
      const shift = !isPark ? [0,-.03] : wide ? [mix(mix(.245,.19,composition),-.40,p),-.04] : [0,mix(mix(-.33,-.1,composition),.49,p)];
      return {w,h,yaw,front,right,up,center:[x,y,z],width,height:width*h/w,shift};
    }

    function project(point) {
      const {w,h,right,up,center,width,height,shift} = camera;
      const relative = sub(point,center);
      return [(dot(relative,right)/width+shift[0]+1)*.5*w,(1-dot(relative,up)/height-shift[1])*.5*h];
    }

    function pointerRay(x,y) {
      const {w,h,right,up,front,center,width,height,shift} = camera;
      const side = (x/w*2-1-shift[0])*width;
      const vertical = (1-y/h*2-shift[1])*height;
      const at = center.map((value,i) => value + right[i]*side + up[i]*vertical + front[i]*36);
      return {at, direction:front.map(v=>-v)};
    }

    function hitsBox(ray, lower, upper) {
      let near = 0, far = Infinity;
      for (let i = 0; i < 3; i++) {
        const direction = ray.direction[i], origin = ray.at[i];
        if (Math.abs(direction) < .00001) {
          if (origin < lower[i] || origin > upper[i]) return Infinity;
          continue;
        }
        const start = (lower[i]-origin)/direction, end = (upper[i]-origin)/direction;
        near = Math.max(near,Math.min(start,end));
        far = Math.min(far,Math.max(start,end));
        if (near > far) return Infinity;
      }
      return near;
    }

    function pickCabin(ray) {
      let closest, distance = Infinity;
      for (const home of cabins) {
        const {x,z,scale:s} = home;
        const hit = hitsBox(ray,[x-.99*s,0,z-.89*s],[x+.99*s,2.18*s,z+.98*s]);
        if (hit < distance) { closest = home; distance = hit; }
      }
      return closest;
    }

    function floorPoint(ray) {
      const along = -ray.at[1]/ray.direction[1];
      return [ray.at[0]+along*ray.direction[0],ray.at[2]+along*ray.direction[2]];
    }

    function positionHotspot(w,h) {
      const home = hoverHome || cabins[0];
      const [x,y] = project([home.x,2.2*home.scale,home.z+.55*home.scale]);
      if (hotspot.dataset.home !== home.id) {
        hotspot.dataset.home = home.id;
        hotspot.querySelector("span").textContent = home.id+" · "+home.name;
        hotspot.setAttribute("aria-label","打开 "+home.id+" "+home.name+"的小屋");
      }
      hotspot.style.left = x+"px";
      hotspot.style.top = y+"px";
      hotspot.toggleAttribute("data-active",Boolean(hoverHome));
      hotspot.hidden = Boolean(entry) || mapProgress>.25 || x < 60 || x > w-60 || y < 72 || y > h-57;
    }

    function render(now) {
      frame = 0;
      if (gl.isContextLost()) return;
      const dt = limit((now - lastTime) / 1000, 0, .05);
      lastTime = now;
      if (flight) {
        const t = motion.matches ? 1 : limit((now-flight.start)/flight.duration,0,1);
        view = flight.from.map((value,i) => mix(value,flight.to[i],smooth(t)));
        if (t === 1) {
          const done = flight.done;
          flight = undefined;
          if (done) done();
        }
      }
      const approach = entry ? limit((now-entry.start-280)/650,0,1) : 0;
      const lampTarget = entry?.home || hoverHome;
      if (lampTarget) lampHome = lampTarget;
      const easing = motion.matches ? 1 : 1-Math.exp(-dt*7);
      composition = mix(composition,entry ? 1 : 0,easing);
      lighting = lighting.map((value,i)=>mix(value,state.light[i],easing));
      const finishTarget = finishes[state.material];
      finish = finish.map((value,i)=>mix(value,finishTarget[i],easing));
      fadeLamp = mix(fadeLamp,lampTarget ? .72 : 0,easing);
      gaze = mix(gaze,hoverPart === "head" ? hoverTurn : 0,easing);
      const w = canvas.clientWidth, h = canvas.clientHeight, scale = Math.min(devicePixelRatio || 1, 1.75);
      if (!w || !h) return;
      if (canvas.width !== Math.round(w*scale) || canvas.height !== Math.round(h*scale)) {
        canvas.width = Math.round(w*scale);
        canvas.height = Math.round(h*scale);
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      camera = makeCamera(w,h);
      const {front,right,up,center,width,height,shift,yaw} = camera;
      gl.uniform3fv(uniforms.front,front);
      gl.uniform3fv(uniforms.right,right);
      gl.uniform3fv(uniforms.up,up);
      gl.uniform3fv(uniforms.center,center);
      gl.uniform2f(uniforms.size,width,height);
      gl.uniform2fv(uniforms.shift,shift);
      gl.uniform2f(uniforms.sky,lighting[0],lighting[1]);
      gl.uniform2f(uniforms.finish,0,0);
      gl.uniform3f(uniforms.sun,lighting[2],lighting[3],lighting[4]);
      gl.uniform1f(uniforms.haze,lighting[5]);
      gl.uniform1f(uniforms.mapping,mapProgress);
      gl.uniform1f(uniforms.isPark,state.mode === "park" ? 1 : 0);
      gl.uniform1f(uniforms.clock,motion.matches ? 0 : (now % 600000)/1000);
      cam.right=right; cam.up=up; cam.front=front; cam.center=center;
      cam.size=[width,height]; cam.shift=shift; cam.w=w; cam.h=h;
      if (state.mode === "park") {
        gl.uniform4f(uniforms.lamp,lampHome.x,1,lampHome.z+.84*lampHome.scale,fadeLamp);
        const ripple = overBridge && motion.matches ? .59 : Math.min(1.5,(now-rippleAt)/840);
        gl.uniform3f(uniforms.ripple,-.23,1.53,ripple);
        draw(park);
        draw(vanes, [mill.x,mill.base+mill.axleHeight,mill.z+mill.axleDepth], 0, motion.matches ? .39 : now * .00049);
        cabins.forEach((home,i) => {
          const open = entry?.home === home ? (motion.matches ? 1 : smooth(approach)) : 0;
          draw(doors[i],[home.x-.52*home.scale,0,home.z+.80*home.scale],-open*1.27);
        });
        if (mapProgress>.43) drawMap();
        positionHotspot(w,h);
      } else {
        gl.uniform4f(uniforms.lamp,0,0,0,0);
        const poses = {sit:"sit",sleep:"sleep",feed:"feed"};
        petPose = state.mode === "yard" ? (poses[state.action] || "stand") : "stand";
        const key = [state.species,state.coat,petPose].join("/");
        if (key !== petKey) {
          if (pet) Object.values(pet.parts).forEach(shape=>gl.deleteBuffer(shape.buffer));
          const {parts,pivots} = buildPet(state.species,state.coat,petPose);
          pet = {parts:Object.fromEntries(Object.entries(parts).map(([name,mesh])=>[name,save(mesh)])),pivots};
          petKey = key;
        }
        if (state.mode === "model") {
          draw(podium);
          petRoot = [0,.37,0];
          if (!state.billboard) drawPet(petRoot,.10,now);
        } else {
          draw(yard);
          const dx = state.target[0]-state.px, dz = state.target[1]-state.pz, distance = Math.hypot(dx,dz);
          if (distance > .02) {
            const fraction = motion.matches ? 1 : Math.min(1, dt*2.7/distance);
            state.px += dx*fraction;
            state.pz += dz*fraction;
            heading = Math.atan2(dx,dz);
          }
          const jump = distance > .13 && !motion.matches ? Math.abs(Math.sin(now/80))*.09 : 0;
          petRoot = [state.px,jump,state.pz];
          if (!state.billboard) {
            draw(petShadow,[state.px,0,state.pz],heading);
            drawPet(petRoot,heading,now);
          }
          if (state.action === "ball") draw(ballShape,[state.target[0]+.46,0,state.target[1]]);
          if (state.action === "feed") draw(bowlShape,[state.px+Math.sin(heading)*.99,0,state.pz+Math.cos(heading)*.99]);
          if (state.action === "head" && now-state.actionAt < 1050) draw(heartShape,[state.px,1.73+(motion.matches ? 0 : (now-state.actionAt)/2800),state.pz],yaw);
        }
      }
      const moving = state.mode === "yard" && Math.hypot(state.target[0]-state.px,state.target[1]-state.pz) > .02;
      const changing = lighting.some((value,i)=>Math.abs(value-state.light[i])>.002) || finish.some((value,i)=>Math.abs(value-finishTarget[i])>.002) || Math.abs(gaze-(hoverPart==="head" ? hoverTurn : 0))>.002;
      if (!motion.matches && (state.mode === "park" || moving || changing || flight || (reactions.has(state.action) && now-state.actionAt < 1100))) {
        if (!frame) frame = requestAnimationFrame(render);
      }
    }

    function drawMap() {
      plotShapes.forEach((shape,i)=>{ if (mapProgress>.46+i*.11) draw(shape); });
      if (mapProgress>.7) draw(selectedPlotShape,plotPositions[selectedPlot]);
    }

    const rotatePoint = ([x,y,z], angle) => [x*Math.cos(angle)+z*Math.sin(angle),y,z*Math.cos(angle)-x*Math.sin(angle)];
    const worldPoint = (point, origin, angle) => rotatePoint(point,angle).map((value,i)=>value+origin[i]);

    function drawPet(origin, angle, now) {
      gl.uniform2fv(uniforms.finish,finish);
      const active = state.mode === "yard" && reactions.has(state.action);
      const t = active ? limit((now-state.actionAt)/1000,0,1) : 1;
      const amount = motion.matches ? (t < 1 ? .72 : 0) : Math.sin(t*Math.PI);
      const headTurn = gaze + (state.action === "tail" ? -.61*amount : 0);
      const rock = state.action === "belly" ? Math.sin(t*18)*amount*.15 : 0;
      const piv = pet.pivots;
      draw(pet.parts.body,origin,angle,rock);
      const skull = worldPoint(piv.head,origin,angle);
      const nod = state.action === "head" ? amount*.15 : 0;
      draw(pet.parts.head,skull,angle+headTurn,nod+rock);
      const closed = petPose === "sleep" || (active && state.action === "head" && t < .72 && (motion.matches || t > .14));
      draw(closed ? pet.parts.closed : pet.parts.eyes,skull,angle+headTurn,nod+rock);
      const paw = worldPoint(piv.paw,origin,angle);
      if (state.action === "paw") paw[1] += amount*.14;
      draw(pet.parts.paw,paw,angle,state.action === "paw" ? amount*-.64 : rock);
      const tail = worldPoint(piv.tail,origin,angle);
      draw(pet.parts.tail,tail,angle+(state.action === "tail" ? .74*amount*Math.cos(t*15) : 0));
      gl.uniform2f(uniforms.finish,0,0);
    }

    new ResizeObserver(invalidate).observe(canvas);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) invalidate();
      else if (frame) { cancelAnimationFrame(frame); frame = 0; }
    }).observe(canvas);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && frame) { cancelAnimationFrame(frame); frame = 0; }
      else invalidate();
    });
    motion.addEventListener("change", invalidate);
    const pointers = new Map();
    let dragDistance = 0;
    const pinchDistance = () => {
      const [a, b] = pointers.values();
      return Math.hypot(a[0]-b[0], a[1]-b[1]);
    };
    function localPointer(e) {
      const box = canvas.getBoundingClientRect();
      return [e.clientX-box.left,e.clientY-box.top];
    }
    function pickPart(x,y) {
      if (!petRoot || state.mode !== "yard") return;
      let selected, best = Infinity;
      for (const [name,[px,py,pz,radius]] of Object.entries(partAreas)) {
        const height = name === "head" ? pet.pivots.head[1]+.03 : py;
        const center = worldPoint([px,height,pz],petRoot,heading);
        const [left,top] = project(center);
        const span = Math.max(10,radius*camera.w/(2*camera.width));
        const distance = Math.hypot(left-x,top-y)/span;
        if (distance < 1 && distance < best) { selected = name; best = distance; }
      }
      return selected;
    }
    function bridgeHit(ray) {
      return hitsBox(ray,[-1.54,.05,.33],[.60,.78,2.53]) < Infinity;
    }
    function hover(e) {
      if (!camera || entry || mapOccluded || e.pointerType === "touch") return;
      const [x,y] = localPointer(e);
      const ray = pointerRay(x,y);
      if (state.mode === "park") {
        hoverHome = pickCabin(ray);
        const crossed = !hoverHome && bridgeHit(ray);
        if (crossed && !overBridge) rippleAt = performance.now();
        overBridge = crossed;
        canvas.dataset.target = hoverHome?.id || (crossed ? "bridge" : "");
      } else {
        hoverPart = pickPart(x,y);
        if (hoverPart === "head") {
          const [left] = project(worldPoint(pet.pivots.head,petRoot,heading));
          hoverTurn = limit((x-left)/38,-1,1)*.36 + .15;
        }
        canvas.dataset.target = hoverPart || "";
      }
      canvas.classList.toggle("is-target",Boolean(canvas.dataset.target));
      invalidate();
    }
    function clearHover() {
      hoverHome = undefined;
      hoverPart = undefined;
      overBridge = false;
      canvas.dataset.target = "";
      canvas.classList.remove("is-target");
      invalidate();
    }
    function zoom(ratio) {
      if (entry) return;
      flight = undefined;
      view[2] = limit(view[2]*ratio,.59,2.4);
      invalidate();
    }
    const rotate = (x, y) => {
      if (entry) return;
      flight = undefined;
      view[0] += x;
      view[1] = limit(view[1]+y,.13,1.24);
      invalidate();
    };
    canvas.addEventListener("pointerdown", e => {
      if (!pointers.size) dragDistance = 0;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,[e.clientX,e.clientY]);
      if (pointers.size > 1) dragDistance = 10;
    });
    canvas.addEventListener("pointermove", e => {
      const previous = pointers.get(e.pointerId);
      if (!previous) { hover(e); return; }
      const dx = e.clientX-previous[0], dy = e.clientY-previous[1];
      const before = pointers.size === 2 ? pinchDistance() : 0;
      pointers.set(e.pointerId,[e.clientX,e.clientY]);
      if (before > 2) zoom(pinchDistance()/before);
      else if (pointers.size === 1) rotate(-dx*.008,dy*.007);
      dragDistance += Math.hypot(dx,dy);
    });
    canvas.addEventListener("pointerleave", e => { if (!hotspot?.contains(e.relatedTarget)) clearHover(); });
    function showHotspotHover() {
      hoverHome = cabins.find(home=>home.id === hotspot.dataset.home);
      invalidate();
    }
    hotspot?.addEventListener("pointerenter",showHotspotHover);
    hotspot?.addEventListener("focus",showHotspotHover);
    hotspot?.addEventListener("pointerleave",clearHover);
    hotspot?.addEventListener("blur",clearHover);
    canvas.addEventListener("pointercancel", e => pointers.delete(e.pointerId));
    canvas.addEventListener("lostpointercapture", e => pointers.delete(e.pointerId));
    canvas.addEventListener("pointerup", e => {
      const isClick = pointers.has(e.pointerId) && dragDistance < 5;
      pointers.delete(e.pointerId);
      if (!isClick || !camera || entry || mapOccluded) return;
      const [x,y] = localPointer(e);
      const ray = pointerRay(x,y);
      if (state.mode === "park") {
        const home = pickCabin(ray);
        if (home) canvas.dispatchEvent(new CustomEvent("visit-home",{detail:home.id}));
        else if (bridgeHit(ray)) { overBridge = true; rippleAt = performance.now(); invalidate(); }
      } else if (state.mode === "yard") {
        const part = pickPart(x,y);
        if (part) { act(part); return; }
        const [groundX,groundZ] = floorPoint(ray);
        state.target = [limit(groundX,-2.8,2.8),limit(groundZ,-1.45,2.5)];
        state.action = "walk";
        invalidate();
      }
    });
    canvas.addEventListener("wheel", e => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoom(Math.exp(-limit(e.deltaY,-150,150)*.0017));
    }, {passive:false});
    canvas.addEventListener("keydown", e => {
      const angles = {ArrowLeft:[.16,0],ArrowRight:[-.16,0],ArrowUp:[0,.12],ArrowDown:[0,-.12]};
      if (angles[e.key]) { e.preventDefault(); rotate(...angles[e.key]); }
      if (e.key === "+" || e.key === "=") zoom(1.13);
      if (e.key === "-") zoom(.89);
      if (e.key === "Home" && !entry) { e.preventDefault(); travel(views[state.mode],380); }
    });

    function act(action) {
      const targets = {come:[0,2.45],ball:[2.35,-1.15]};
      if (action === "sleep" && state.action === "sleep") action = "wake";
      state.target = targets[action] || [state.px,state.pz];
      state.action = action;
      state.actionAt = performance.now();
      if (motion.matches && reactions.has(action)) setTimeout(invalidate,1100);
      canvas.dispatchEvent(new CustomEvent("pet-reaction",{detail:action}));
      invalidate();
    }
    const api = {
      light(values) {
        state.light = values;
        if (!clockReady) { lighting = values.slice(); clockReady = true; }
        invalidate();
      },
      atlas(progress) {
        mapProgress = progress;
        if ((progress>.25) !== mapOccluded) {
          mapOccluded = progress>.25;
          if (mapOccluded) clearHover();
        }
        invalidate();
      },
      selectPlot(id) { selectedPlot = id; invalidate(); },
      enter(id, done) {
        const home = cabins.find(place=>place.id===id);
        if (!home || entry) return;
        entry = {home,start:performance.now(),returnView:view.slice()};
        hero.classList.add("is-entering");
        const targetYaw = .31 + Math.round((view[0]-.31)/TAU)*TAU;
        const next = [targetYaw,.25,2.85,home.x-.18,home.scale*.92,home.z+.61*home.scale];
        travel(next,1120,done);
      },
      leave() {
        if (!entry) return;
        const {returnView} = entry;
        entry = undefined;
        hero.classList.remove("is-entering");
        clearHover();
        travel(returnView,560);
      },
      configure(name, value) { state[name] = value; invalidate(); },
      /* 2.5D：把世界坐标投影到画布像素，供 2D 立绘定位 */
      project(x, y, z) {
        const p = [x-cam.center[0], y-cam.center[1], z-cam.center[2]];
        const dot = (a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
        const ndcX = dot(p,cam.right)/cam.size[0] + cam.shift[0];
        const ndcY = dot(p,cam.up)/cam.size[1] + cam.shift[1];
        const depth = -dot(p,cam.front)/36;
        const scaleY = (1/cam.size[1])*cam.h*0.5;
        return {
          x: (ndcX*0.5+0.5)*cam.w,
          y: (1-(ndcY*0.5+0.5))*cam.h,
          pxPerUnit: scaleY,
          depth
        };
      },
      pet() {
        return { x: state.px, z: state.pz, heading, action: state.action, mode: state.mode };
      },
      billboard(on) { state.billboard = on !== false; invalidate(); return api; },
      act
    };
    if (!motion.matches) {
      view = {park:[.97,.63,.85,-.75,1.17,-.49],model:[1.18,.31,.87,0,1.03,0],yard:[.74,.63,.91,0,.97,0]}[mode];
      travel(views[mode],isPark ? 1350 : 980);
    }
    invalidate();
    return api;
  }

  function buildPark() {
    const land = new Mesh();
    land.rings(0,0,[[-1.22,4.7],[-1.13,7.28,"#605142"],[-.63,7.81,"#806447"],[-.22,8.05,"#a08555"],[0,8.14,"#526b43"],[.01,0,"#779252"]],30,.69,.032);
    const stream = [[-7.68,-1.15],[-5.6,-1.55],[-3.6,-.8],[-1.94,.54],[-.58,1.41],[.82,2.0],[2.2,2.55],[3.68,3],[4.72,3.94]];
    land.strip(stream,.77,"#617e5d",.025);
    land.strip(stream,.53,"#639a9a",.035,-1);
    land.strip(stream.map(([x,z])=>[x+.23,z]),.065,"#81aea6",.04,-1);
    land.strip([[.01,1.04],[.70,.51],[1.53,.79],[2.19,1.98],[2.54,1.62]],.29,"#c5aa72",.042);
    land.strip([[1.42,4.95],[.68,4.35],[-.44,3.64],[-.97,2.38],[-1.87,2.15],[-2.72,1.26],[-2.62,.63],[-2.39,.06],[-2.52,-.63],[-3.18,-1.25],[-4.19,-1.28]],.28,"#cdb378",.043);
    for (let i = 0; i < 12; i++) {
      const along = (i/11-.5)*1.94;
      const x = -.46+along*.55, z = 1.51-along*.835;
      const y = .13+Math.sin(i/11*Math.PI)*.32;
      land.box(x,y,z,.92,.09,.17,i%2 ? "#bc965f" : "#ae8054",-.58);
      for (const side of [-1,1]) {
        if (i % 3 === 0 || i === 11) land.box(x+side*.38,y+.16,z+side*.25,.073,.41,.085,"#73533d");
        if (i < 11) land.box(x+.046+side*.38,y+.315,z-.07+side*.25,.069,.066,.19,"#9b754d",-.58);
      }
    }
    cabins.forEach(({x,z,scale,roof,wall}) => cabin(land,x,z,scale,roof,wall));
    buildWindmill(land);
    const trees = [[-6.47,-1.9,.98],[-5.9,-2.85,1.03],[-5.05,-3.84,.61],[-1.4,-4.28,.83],[-.3,-4.51,.93],[2.9,-3.71,1.05],[3.79,-3.72,.89],[5.8,-2.78,.96],[6.62,-1.45,1.0],[6.05,.62,1.26],[6.43,1.45,.84],[5.26,2.78,.91],[4.55,3.65,.74],[-2.15,3.72,1.08],[-3.42,3.7,.88],[-5.54,2.31,.98],[-5.90,1.7,.73]];
    trees.forEach(([x,z,s],i)=>tree(land,x,z,s,i%3 === 0));
    fence(land,3.02,2.03,5,.4);
    fence(land,-6.05,1.79,4,.38);
    bench(land,2.25,3.47);
    [[.79,.61],[1.47,1.24],[2.25,1.75],[-1.43,2.18],[-2.81,1.73]].forEach(([x,z]) => {
      land.box(x,.22,z,.077,.44,.07,"#625542");
      land.box(x,.47,z,.13,.13,.13,"#b19a60",0,.84);
      land.box(x,.55,z,.17,.035,.17,"#726049");
    });
    decorate(land,164,7.65,5.05,(x,z)=>Math.abs(x)<1.4 || (x>1.65&&x<4.2&&Math.abs(z-.94)<1.3) || stream.some(([sx,sz])=>Math.hypot(x-sx,z-sz)<.7));
    return land;
  }

  function buildWindmill(mesh) {
    const {x,z,base,axleHeight,axleDepth}=mill;
    mesh.rings(x,z,[[.012,1.81],[.18,1.58,"#687e49"],[base,1.00,"#8ea464"],[base+.008,0,"#91a669"]],20,.83,.04);
    const atHeight = levels => levels.map(([y,...details])=>[y+base,...details]);
    mesh.rings(x,z,atHeight([[0,.91],[.20,.89,"#b9ae8d"],[2.67,.55,"#e2d9b3"],[2.80,.61,"#947450"],[3.53,.62,"#6d5947"],[3.97,0,"#8b624b"]]),14);
    mesh.rings(x,z,atHeight([[2.57,.73],[2.66,.72,"#866746"],[2.70,.55,"#c7ae76"]]),14);
    mesh.box(x,base+.49,z+.87,.37,.96,.06,"#735843");
    mesh.box(x,base+1.66,z+.755,.21,.35,.075,"#e7b35e",0,.73);
    mesh.oval(x,base+axleHeight,z+(axleDepth+.52)/2,.17,.17,(axleDepth-.52)/2+.06,"#8a6246");
    for (let i=0;i<4;i++) mesh.box(x,base-.06*i,z+.90+.12*i,.55,.095,.17,"#baa780");
  }

  function addPlotPin(mesh,x,y,z,paint,selected) {
    const radius = selected ? .283 : .169;
    mesh.rings(x,z,[[y,radius],[y+.105,radius,"#30483a"],[y+.12,radius*.83,paint],[y+.125,0,paint]],8);
    if (selected) mesh.oval(x,y+.16,z,.082,.058,.082,"#fff7dd",0,true,.45);
  }

  function cabin(mesh,x,z,s,roof,wall) {
    const point = (a,b,c)=>[x+a*s,b*s,z+c*s];
    mesh.box(...point(0,.105,0),2*s,.21*s,1.73*s,"#a29874");
    mesh.box(...point(0,.76,0),1.72*s,1.35*s,1.47*s,wall);
    mesh.triangle(point(-.86,1.43,.737),point(.86,1.43,.737),point(0,2.14,.737),wall);
    mesh.triangle(point(.86,1.43,-.737),point(-.86,1.43,-.737),point(0,2.14,-.737),wall);
    mesh.quad(point(-1.01,1.30,-.9),point(-1.01,1.30,.9),point(0,2.18,.9),point(0,2.18,-.9),roof);
    mesh.quad(point(0,2.18,-.9),point(0,2.18,.9),point(1.01,1.30,.9),point(1.01,1.30,-.9),roof);
    for (const side of [-1,1]) {
      for (let row = 1; row < 5; row++) {
        const fraction = row/5;
        mesh.box(...point(side*fraction,2.182-.87*fraction,0),.025*s,.026*s,1.8*s,roof);
      }
    }
    mesh.box(...point(0,2.17,0),.075*s,.07*s,1.88*s,"#85634c");
    mesh.box(...point(.48,1.96,-.42),.23*s,.53*s,.25*s,"#a89175");
    mesh.box(...point(.48,2.23,-.42),.29*s,.08*s,.3*s,"#ddd1ad");
    mesh.box(...point(-.29,.57,.754),.53*s,1.0*s,.065*s,"#866447");
    mesh.box(...point(-.29,.56,.797),.44*s,.90*s,.020*s,"#372d26",0,.46);
    mesh.box(...point(-.29,.13,.973),.56*s,.12*s,.45*s,"#bda97c");
    mesh.box(...point(.43,.83,.764),.53*s,.55*s,.058*s,"#98764b");
    mesh.box(...point(.43,.83,.802),.42*s,.44*s,.032*s,"#b79c66",0,.96);
    mesh.box(...point(.43,.83,.826),.035*s,.44*s,.03*s,"#937047");
    mesh.box(...point(.43,.83,.826),.43*s,.035*s,.03*s,"#937047");
    mesh.box(...point(.869,.84,-.08),.05*s,.51*s,.49*s,"#8e744d");
    mesh.box(...point(.897,.84,-.08),.03*s,.41*s,.39*s,"#b39a65",0,.90);
    mesh.box(...point(.914,.84,-.08),.017*s,.41*s,.032*s,"#8e744d");
  }

  function buildDoor(s) {
    const mesh = new Mesh();
    mesh.box(.23*s,.57*s,.030*s,.45*s,.91*s,.056*s,"#795537");
    for (const x of [.10,.20,.30,.40]) mesh.box(x*s,.57*s,.060*s,.009*s,.86*s,.009*s,"#6b4c35");
    mesh.box(.36*s,.53*s,.071*s,.052*s,.052*s,.044*s,"#d8ac68",0,.17);
    return mesh;
  }

  function tree(mesh,x,z,s,pine) {
    mesh.oval(x,.043,z,.64*s,.04,.49*s,"#5c7948");
    mesh.rings(x,z,[[0,.126*s],[1.3*s,.048*s,"#82694c"]],7);
    if (pine) {
      for (let i = 0; i < 3; i++) {
        const y = (.49+i*.55)*s, r = (.64-i*.115)*s;
        mesh.rings(x,z,[[y,r*.71],[y+.13*s,r,["#567b58","#6d8b61","#8d9c66"][i]],[y+.96*s,0,["#779a70","#8ea36d","#a6ad73"][i]]],8);
      }
    } else {
      mesh.oval(x-.22*s,1.40*s,z,.66*s,.64*s,.61*s,"#799451",.11,false);
      mesh.oval(x+.29*s,1.44*s,z-.15*s,.62*s,.61*s,.54*s,"#8ca25e",-.16,false);
      mesh.oval(x,1.86*s,z+.08*s,.61*s,.57*s,.56*s,"#9dad67",0,false);
    }
  }

  function fence(mesh,x,z,count,step) {
    for (let i=0;i<count;i++) mesh.box(x+i*step,.23,z,.083,.46,.093,"#e2cea3");
    for (const height of [.14,.32]) mesh.box(x+(count-1)*step/2,height,z-.035,(count-1)*step,.067,.06,"#c6b28a");
  }

  function bench(mesh,x,z) {
    for(const side of [-1,1]) {
      mesh.box(x+side*.39,.18,z,.09,.35,.34,"#775b47");
      mesh.box(x+side*.39,.42,z-.22,.085,.84,.08,"#775b47");
    }
    mesh.box(x,.37,z,1.03,.09,.48,"#ac8358");
    mesh.box(x,.64,z-.24,1.03,.23,.07,"#c49b68");
  }

  function decorate(mesh,count,rx,rz,skip) {
    let seed = 187;
    const random = () => { seed = (Math.imul(seed,1664525)+1013904223) >>> 0; return seed/2**32; };
    for (let i=0;i<count;i++) {
      const x = (random()*2-1)*rx, z = (random()*2-1)*rz;
      if ((x/rx)**2+(z/rz)**2>.98 || skip(x,z)) continue;
      const shade = ["#9aab65","#657e47","#87a05d","#bac281"][i%4];
      const r = .15+random()*.29;
      mesh.quad([x-r,.021,z],[x,.022,z+r*.6],[x+r,.021,z],[x,.022,z-r*.6],shade);
      if (i%3 === 0) {
        for (let j=0;j<3;j++) {
          const a = x+j*.11;
          const h = .14+random()*.14;
          mesh.triangle([a-.035,.025,z],[a+.035,.025,z],[a+.12,h,z-.08],"#718e50");
          mesh.oval(a+.105,h,z-.077,.052,.039,.052,i%2 ? "#e6d899" : "#cc916e");
        }
      }
    }
  }

  function buildVanes() {
    const mesh = new Mesh();
    mesh.oval(0,0,.10,.22,.22,.16,"#8a6246");
    for (let i=0;i<4;i++) {
      const a = i*Math.PI/2;
      const p = (x,y,z) => [x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a),z];
      mesh.quad(p(-.055,.05,0.06),p(.055,.05,.06),p(.055,1.51,.06),p(-.055,1.51,.06),"#c5b38b");
      mesh.quad(p(.04,.31,.07),p(.42,.53,.07),p(.39,1.37,.07),p(.04,1.51,.07),"#eee0b9");
      for (let j=0;j<5;j++) {
        const y = .52+j*.19;
        mesh.quad(p(.04,y,.079),p(.39,y,.079),p(.39,y+.024,.079),p(.04,y+.024,.079),"#b7a47e");
      }
    }
    return mesh;
  }

  function buildYard() {
    const mesh = new Mesh();
    mesh.rings(0,0,[[-.64,3.32],[-.47,4.1,"#796448"],[0,4.53,"#627f45"],[.012,0,"#8fa66a"]],25,.78,.03);
    tree(mesh,-2.61,-1.31,.93,false);
    tree(mesh,2.55,-1.73,.69,true);
    fence(mesh,-.9,-2.08,7,.46);
    bench(mesh,2.1,-.87);
    mesh.oval(-2.0,.025,1.42,.74,.036,.59,"#b1b689");
    mesh.oval(-2.0,.06,1.42,.63,.029,.50,"#82a9a1");
    decorate(mesh,52,3.9,2.96,(x,z)=>Math.abs(x)<1.5 || Math.hypot(x+2,z-1.42)<.88);
    return mesh;
  }

  function buildPodium() {
    const mesh = new Mesh();
    mesh.rings(0,0,[[-.35,1.34],[-.24,1.53,"#b09d73"],[.19,1.53,"#d5c5a2"],[.24,1.56,"#eee0bd"],[.29,1.52,"#bcb18f"],[.30,0,"#e8dabb"]],40);
    mesh.oval(0,.31,0,.85,.018,.83,"#c6bb98");
    return mesh;
  }

  function buildPet(species,coat,pose) {
    const parts = Object.fromEntries(["body","head","eyes","closed","paw","tail"].map(name=>[name,new Mesh()]));
    const {body,head,eyes,closed,paw,tail} = parts;
    const paint = coat, light = "#edcf9b", dark = "#2c2725", collar = "#4c7869";
    const dog = species === "dog", rabbit = species === "rabbit";
    const poses = {
      stand: {headY:1.32,headZ:.51,bodyY:.67,bodyHeight:.42,pawY:.315},
      sit: {headY:1.14,headZ:.30,bodyY:.51,bodyHeight:.42,pawY:.315},
      feed: {headY:.63,headZ:.62,bodyY:.55,bodyHeight:.36,pawY:.265},
      sleep: {headY:.39,headZ:.62,bodyY:.32,bodyHeight:.30,pawY:.125}
    };
    const {headY,headZ,bodyY,bodyHeight,pawY} = poses[pose];
    const sleeping = pose === "sleep";
    body.oval(0,bodyY,-.13,.40,bodyHeight,dog ? .72 : .62,paint);
    body.oval(0,Math.max(.19,headY-.39),headZ-.09,.29,.23,.285,collar);
    head.oval(0,0,0,.39,.39,.37,paint);
    head.oval(0,-.14,.28,dog ? .30 : .24,dog ? .17 : .13,dog ? .24 : .16,light);
    head.oval(0,-.10,dog ? .496 : .409,.128,.072,.064,dark);
    for (const side of [-1,1]) {
      eyes.oval(side*.187,.045,.318,.069,.086,.049,dark);
      eyes.oval(side*.187+.016,.066,.354,.022,.024,.015,"#fbefd5");
      closed.oval(side*.187,.035,.323,.069,.019,.043,dark,side*.12);
      const frontLeg = side === 1 ? paw : body;
      const legOrigin = side === 1 ? [.282,pawY*1.65,.38] : [0,0,0];
      const leg = (x,y,z) => sub([x,y,z],legOrigin);
      frontLeg.oval(...leg(side*.282,pawY,.38),.131,pawY*.95,.15,paint,side*.09);
      frontLeg.oval(...leg(side*.282,.112,.435),.145,.111,.184,light);
      body.oval(side*.30,sleeping ? .15 : bodyY*.40,-.56,.17,sleeping ? .12 : .25,.211,paint,side*.12);
      body.oval(side*.30,.092,-.46,.176,.093,.21,light);
      if (dog) head.oval(side*.363,.01,-.058,.16,.315,.177,paint,side*.36);
      else {
        const length = rabbit ? .39 : .218;
        head.oval(side*.232,.27+length*.42,-.054,.145,length,.138,paint,-side*.26);
        head.oval(side*.27,.31+length*.42,.038,.078,length*.69,.055,light,-side*.26);
      }
    }
    body.oval(0,Math.max(.11,headY-.42),headZ+.152,.086,.09,.044,"#d8ab64");
    if (rabbit) tail.oval(0,-.13,-.19,.227,.19,.195,light);
    else {
      tail.oval(.07,.02,-.23,.123,.13,.31,paint);
      tail.oval(.16,.15,-.44,.118,.22,.135,paint,-.47);
      tail.oval(.22,.26,-.48,.105,.119,.107,light);
    }
    return {parts,pivots:{head:[0,headY,headZ],paw:[.282,pawY*1.65,.38],tail:[0,bodyY,-.56]}};
  }
})();
