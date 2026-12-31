import * as T from 'three'
import { geo, type Vec } from './engine.ts'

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
  ['asia', 72, 0, 112, 28],
  ['basewest', 93, -12, 108, 1],
  ['baseeast', 108, -12, 144, 42],
  ['baseuk', -12, 45, 12, 60],
]
export function image(url: string) {
  return new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = () => fail(Error('Unable to load ' + url))
    img.src = url
  })
}
const fragment = `
uniform sampler2D earth,region,countries;
uniform vec2 size;
uniform vec3 front,east,north;
uniform float radius,focus,weight,tint,midY;
uniform vec4 bounds;
uniform int style;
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
 vec2 tile=(ll-bounds.xy)/(bounds.zw-bounds.xy);
 vec2 edges=min(tile,1.-tile);
 float blend=smoothstep(0.,.1,min(edges.x,edges.y))*weight;
 vec3 fine=texture2D(region,clamp(tile,0.,1.)).rgb;
 float sea=smoothstep(.03,.18,fine.b-fine.g);
 if(bounds.z-bounds.x<14.)fine=mix(fine,mix(c,vec3(.055,.19,.34),.54),max(sea,1.-smoothstep(.035,.17,fine.g)));
 c=mix(c,fine,blend);
 vec3 land=texture2D(countries,uv).rgb;
 bool inside=land.r>.001;
 if(style==1)c=inside?mix(vec3(.74,.81,.67),vec3(.91,.88,.72),land.g):vec3(.22,.53,.68);
 if(style==2)c=inside?mix(vec3(.11,.21,.32),vec3(.23,.34,.47),land.g):vec3(.026,.078,.152);
 if(style!=0)c=mix(c,vec3(.47,.62,.74),land.b*.67);
 else c=c*1.14+vec3(.01,.022,.045);
 if(abs(land.r*255.-focus)<.48)c=mix(c,vec3(.28,.68,1.),tint);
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
  tiles = new Map<string, Promise<T.Texture>>()
  world!: T.Texture
  mask!: T.Texture
  active = ''
  dirty = () => {}
  plane = new T.PlaneGeometry(2, 2)
  material = new T.ShaderMaterial({
    uniforms: {
      earth: { value: null },
      region: { value: null },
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
    const [world, data] = await Promise.all([
      image('/maps/world.jpg'),
      fetch('/countries.json').then((r) => r.json()),
    ])
    this.world = this.texture(world)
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
    const max = Math.min(this.renderer.capabilities.maxTextureSize, img.width === 7200 ? 7200 : 3200)
    if (Math.max(img.width, img.height) > max) {
      const c = document.createElement('canvas'),
        ratio = max / Math.max(img.width, img.height)
      c.width = Math.round(img.width * ratio)
      c.height = Math.round(img.height * ratio)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      source = c
    }
    const tex = new T.Texture(source)
    tex.needsUpdate = true
    return tex
  }
  async prepare(front: Vec, r: number, theme: string, wait: boolean) {
    const { lat, lon } = geo(front)
    const entry =
      theme === 'Satellite' && r > 4
        ? maps.find(
            ([key, x, y, X, Y]) =>
              lon > x &&
              lon < X &&
              lat > y &&
              lat < Y &&
              (r > 9 || key === 'asia' || key.startsWith('base')),
          )
        : null
    const key = entry?.[0] || ''
    const u = this.material.uniforms
    if (this.active !== key) {
      this.active = key
      u.weight.value = 0
      u.region.value = this.world
    }
    if (!entry) return
    const [, x, y, X, Y] = entry
    const apply = (tex: T.Texture) => {
      if (this.active !== key) return
      u.region.value = tex
      u.bounds.value.set(x, y, X, Y)
      u.weight.value = Math.min(1, (r - 4) / 5)
    }
    if (u.region.value !== this.world) {
      u.weight.value = Math.min(1, (r - 4) / 5)
      return
    }
    if (!this.tiles.has(key)) {
      if (this.tiles.size >= 3) {
        const [old, promise] = this.tiles.entries().next().value!
        this.tiles.delete(old)
        promise.then((tex) => tex.dispose())
      }
      this.tiles.set(
        key,
        image('/maps/' + key + '.jpg').then((img) => this.texture(img)),
      )
    }
    const pending = this.tiles.get(key)!
    if (wait) apply(await pending)
    else
      pending.then((tex) => {
        apply(tex)
        this.dirty()
      })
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
