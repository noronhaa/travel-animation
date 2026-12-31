import grid from './mapIndex.json'
import * as T from 'three'
import { geo, smooth, type Vec } from './engine.ts'

export const flagURL = (code: string) => '/flags/' + (code || 'xx').toLowerCase() + '.svg'
const maps: [string, number, number, number, number][] = [
  ['bali', 114, -10, 117, -7],
  ['thai', 97, 6.5, 100, 9.5],
  ['northvn', 104, 19, 108, 22],
  ['centralvn', 106, 14, 110, 17.5],
  ['java', 105, -9, 112, -5],
  ['sumatra', 97, 1, 101, 5],
  ['malay', 99, 1, 105, 7],
  ['japan', 134, 33, 141, 38],
  ['visayas', 122, 8, 127, 12],
  ['palawan', 118, 10, 121, 13],
  ['seoul', 125, 36, 129, 39],
  ['hcm', 107, 10, 111, 14],
  ['london', -2, 50, 2, 53],
  ['north', 97.5, 17, 102.5, 21.5],
  ['south', 102, 8, 109, 15],
]
const tiles = new Set(grid.tiles)
const layers = '/maps/layers-v1/'
const slots = ['sw', 'se', 'nw', 'ne'] as const
export function image(url: string) {
  return new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = () => fail(Error('Unable to load ' + url))
    img.src = url
  })
}
const fragment = `
uniform sampler2D earth,region,countries,coverage,sw,se,nw,ne;
uniform vec4 available;
uniform vec2 origin,maskCell,center;
uniform float baseWeight,blueWater;
const float span=${grid.span.toFixed(1)};
const float side=${(grid.span * grid.scale).toFixed(1)};
uniform vec2 size;
uniform vec3 front,east,north;
uniform float radius,focus,weight,tint,midY;
uniform vec4 bounds;
uniform int style;
// Interpolate coverage, never country IDs. This keeps the animated tint
// smooth along coastlines when a single mask pixel spans several screen pixels.
float isFocus(vec2 uv){
 return 1.-step(.48,abs(texture2D(countries,uv).r*255.-focus));
}
float highlighted(vec2 uv){
 vec2 pixels=vec2(textureSize(countries,0));
 vec2 pos=uv*pixels-.5;
 vec2 base=(floor(pos)+.5)/pixels;
 vec2 f=fract(pos);
 vec2 stepUV=1./pixels;
 return mix(mix(isFocus(base),isFocus(base+vec2(stepUV.x,0.)),f.x),
            mix(isFocus(base+vec2(0.,stepUV.y)),isFocus(base+stepUV),f.x),f.y);
}
void main(){
 vec2 p=(gl_FragCoord.xy-vec2(size.x*.5,size.y*midY))/radius;
 float d=dot(p,p);
 if(d>1.){
  vec3 sky=vec3(.023,.041,.075)+vec3(.065,.18,.32)*exp((1.-d)*7.);
  gl_FragColor=vec4(sky,1.);return;
 }
 float z=sqrt(1.-d);
 vec3 v=front*z+east*p.x+north*p.y;
 vec2 ll=vec2(degrees(atan(v.x,v.z)),degrees(asin(clamp(v.y,-1.,1.))));
 vec2 uv=(ll+vec2(180.,90.))/vec2(360.,180.);
 vec3 c=texture2D(earth,uv).rgb;
 // Sample the four nearest regional cells beneath the detailed imagery.
 vec2 delta=abs(ll-center);
 float mid=baseWeight*(1.-smoothstep(.38*span,.5*span,max(delta.x,delta.y)));
 vec2 dx=dFdx(ll)/span,dy=dFdy(ll)/span;
 if(mid>0.){
   vec2 offset=(ll-origin)/span;
   vec2 cell=step(vec2(0.),offset);
   vec2 st=((offset+1.-cell)*side+1.)/(side+2.);
   vec3 regional;
   if(cell.y<.5){
     if(cell.x<.5){regional=textureGrad(sw,st,dx,dy).rgb;mid*=available.x;}
     else{regional=textureGrad(se,st,dx,dy).rgb;mid*=available.y;}
   }else{
     if(cell.x<.5){regional=textureGrad(nw,st,dx,dy).rgb;mid*=available.z;}
     else{regional=textureGrad(ne,st,dx,dy).rgb;mid*=available.w;}
   }
   c=mix(c,regional,mid);
 }
 if(weight>0.){
   vec2 tile=(ll-bounds.xy)/(bounds.zw-bounds.xy);
   vec2 edges=min(ll-bounds.xy,bounds.zw-ll);
   float blend=smoothstep(0.,.34,min(edges.x,edges.y))*weight;
   vec3 fine=texture2D(region,tile).rgb;
   vec2 maskUV=(maskCell+clamp(tile,.002,.998))/vec2(5.,3.);
   blend*=texture2D(coverage,maskUV).r;
   if(blueWater>.5){
     fine=mix(fine,vec3(.063,.227,.4),.62*smoothstep(.016,.078,fine.b-fine.g));
   }else{
     blend*=min(smoothstep(.071,.196,fine.g),smoothstep(-.125,.042,fine.g-fine.b));
   }
   c=mix(c,fine,blend);
 }
 vec3 land=texture2D(countries,uv).rgb;
 bool inside=land.r>.001;
 if(style==1)c=inside?mix(vec3(.74,.81,.67),vec3(.91,.88,.72),land.g):vec3(.22,.53,.68);
 if(style==2)c=inside?mix(vec3(.11,.21,.32),vec3(.23,.34,.47),land.g):vec3(.026,.078,.152);
 if(style!=0)c=mix(c,vec3(.47,.62,.74),land.b*.67);
 else c=c*1.14+vec3(.01,.022,.045);
 if(tint>0.)c=mix(c,vec3(.28,.68,1.),tint*highlighted(uv));
 float light=.74+.27*z+.09*p.y-.065*p.x;
 c=mix(c*light,vec3(.44,.72,1.),pow(1.-z,3.3)*.94);
 gl_FragColor=vec4(c,1.);
}`
export class Atlas {
  renderer = new T.WebGLRenderer({
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
  scene = new T.Scene()
  camera = new T.Camera()
  codes = new Map<string, number>()
  private loaded = new Map<string, T.Texture>()
  private pending = new Map<string, Promise<void>>()
  private wanted = new Set<string>()
  private failed = new Map<string, number>()
  world!: T.Texture
  mask!: T.Texture
  dirty = () => {}
  plane = new T.PlaneGeometry(2, 2)
  material = new T.ShaderMaterial({
    uniforms: {
      earth: { value: null },
      region: { value: null },
      coverage: { value: null },
      sw: { value: null as T.Texture | null },
      se: { value: null as T.Texture | null },
      nw: { value: null as T.Texture | null },
      ne: { value: null as T.Texture | null },
      available: { value: new T.Vector4(0, 0, 0, 0) },
      origin: { value: new T.Vector2() },
      center: { value: new T.Vector2() },
      maskCell: { value: new T.Vector2() },
      baseWeight: { value: 0 },
      blueWater: { value: 0 },
      countries: { value: null },
      size: { value: new T.Vector2() },
      front: { value: new T.Vector3() },
      east: { value: new T.Vector3() },
      north: { value: new T.Vector3() },
      radius: { value: 1 },
      midY: { value: 0.5 },
      weight: { value: 0 },
      focus: { value: -1 },
      tint: { value: 0 },
      style: { value: 0 },
      bounds: { value: new T.Vector4(0, 0, 1, 1) },
    },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: fragment,
  })
  async init() {
    const [world, data, coverage] = await Promise.all([
      image('/maps/world.jpg'),
      fetch('/countries.json').then((r) => r.json()),
      image(layers + 'coverage.png'),
    ])
    this.world = this.texture(world)
    this.material.uniforms.coverage.value = this.texture(coverage)
    const canvas = document.createElement('canvas')
    canvas.width = 4096
    canvas.height = 2048
    const c = canvas.getContext('2d')!
    c.fillStyle = 'black'
    c.fillRect(0, 0, 4096, 2048)
    let id = 0
    for (const f of data.features) {
      const code = f.properties.ISO_A2 === '-99' ? f.properties.ISO_A2_EH : f.properties.ISO_A2
      id++
      this.codes.set(code, id)
      const g = f.geometry
      for (const poly of g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]) {
        c.beginPath()
        for (const ring of poly) {
          for (const [lon, lat] of ring) c.lineTo(((lon + 180) * 4096) / 360, ((90 - lat) * 2048) / 180)
          c.closePath()
        }
        c.fillStyle = 'rgb(' + id + ',' + ((id * 71) % 220) + ',0)'
        c.fill('evenodd')
        c.strokeStyle = 'rgb(' + id + ',135,255)'
        c.lineWidth = 1.1
        c.stroke()
      }
    }
    this.mask = new T.CanvasTexture(canvas)
    this.mask.minFilter = this.mask.magFilter = T.NearestFilter
    this.mask.generateMipmaps = false
    this.material.uniforms.earth.value = this.world
    this.material.uniforms.region.value = this.world
    this.material.uniforms.countries.value = this.mask
    const mesh = new T.Mesh(this.plane, this.material)
    mesh.frustumCulled = false
    this.scene.add(mesh)
  }
  texture(img: HTMLImageElement) {
    let source: HTMLImageElement | HTMLCanvasElement = img
    const touch = matchMedia('(pointer: coarse)').matches
    const max = Math.min(
      this.renderer.capabilities.maxTextureSize,
      touch && img.width !== 7200 ? 4096 : 8192,
    )
    // Keep resized canvases within the 16 megapixel budget on touch devices.
    const ratio = Math.min(
      1,
      max / Math.max(img.width, img.height),
      touch && img.width !== 7200 ? Math.sqrt(16000000 / (img.width * img.height)) : 1,
    )
    if (ratio < 1) {
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * ratio)
      c.height = Math.round(img.height * ratio)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      source = c
    }
    const tex = new T.Texture(source)
    tex.needsUpdate = true
    return tex
  }
  private load(key: string) {
    const existing = this.pending.get(key)
    if (existing) return existing
    const pending = image(key)
      .then((img) => {
        if (this.wanted.has(key)) {
          this.loaded.set(key, this.texture(img))
          this.dirty()
        }
      })
      .catch(() => {
        // Keep drawing the lower layers if an optional tile is unavailable.
        this.failed.set(key, Date.now() + 30000)
      })
      .finally(() => this.pending.delete(key))
    this.pending.set(key, pending)
    return pending
  }
  async prepare(front: Vec, r: number, theme: string, wait: boolean) {
    const { lat, lon } = geo(front)
    const u = this.material.uniforms
    const enabled = theme === 'Satellite' && r > 2
    const x = Math.round(lon / grid.span) * grid.span
    const y = Math.round(lat / grid.span) * grid.span
    const cells = slots.map((_, i) => {
      const key = (i % 2 ? x : x - grid.span) + '_' + (i < 2 ? y - grid.span : y)
      return enabled && tiles.has(key) ? layers + key + '.jpg' : ''
    })
    const area =
      enabled && r > 7.5
        ? maps.find(([, w, s, e, n]) => lon > w && lon < e && lat > s && lat < n)
        : undefined
    const detail = area ? '/maps/' + area[0] + '.jpg' : ''
    const needed = new Set([...cells, detail].filter(Boolean))
    this.wanted = needed
    // Retain only four regional cells and one high-resolution image.
    for (const [key, tex] of this.loaded) {
      if (!needed.has(key)) {
        this.loaded.delete(key)
        tex.dispose()
      }
    }
    const loading = []
    for (const key of needed) {
      if (!this.loaded.has(key) && (this.failed.get(key) ?? 0) < Date.now()) loading.push(this.load(key))
    }
    if (wait && loading.length) await Promise.all(loading)
    u.origin.value.set(x, y)
    u.center.value.set(lon, lat)
    u.baseWeight.value = smooth((r - 2) / 3)
    slots.forEach((slot, i) => {
      const tex = this.loaded.get(cells[i])
      u[slot].value = tex ?? this.world
      u.available.value.setComponent(i, tex ? 1 : 0)
    })
    const tex = this.loaded.get(detail)
    u.weight.value = 0
    u.region.value = tex ?? this.world
    if (area && tex) {
      const [key, w, s, e, n] = area
      const i = grid.masks.indexOf(key)
      u.maskCell.value.set(i % 5, 2 - Math.floor(i / 5))
      u.bounds.value.set(w, s, e, n)
      u.blueWater.value = ['bali', 'thai', 'visayas', 'palawan'].includes(key) ? 1 : 0
      const edge = Math.min(lon - w, e - lon, lat - s, n - lat)
      const density = (tex.image as HTMLImageElement).width / (e - w)
      u.weight.value = smooth((r - 7.5) / Math.min(15, density / 64)) * smooth(edge / 0.48)
    }
  }
  draw(
    w: number,
    h: number,
    front: Vec,
    east: Vec,
    north: Vec,
    R: number,
    cy: number,
    theme: string,
    code: string,
    tint: number,
  ) {
    const u = this.material.uniforms
    const el = this.renderer.domElement
    if (el.width !== w || el.height !== h) this.renderer.setSize(w, h, false)
    u.size.value.set(w, h)
    u.front.value.set(...front)
    u.east.value.set(...east)
    u.north.value.set(...north)
    u.midY.value = 1 - cy / h
    u.radius.value = R
    u.focus.value = this.codes.get(code) ?? -2
    u.tint.value = tint
    u.style.value = theme === 'Satellite' ? 0 : theme === 'Atlas' ? 1 : 2
    this.renderer.render(this.scene, this.camera)
    return el
  }
}
