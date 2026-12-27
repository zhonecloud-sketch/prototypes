import * as T from '../../lib/three/build/three.module.js'

// Use the scene's depth for selective focus and the stadium backdrop.
// Sample at the current presentation time so paused frames and seeks agree.
export function lens(renderer,camera){
  const target=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
    samples:2, colorSpace:T.SRGBColorSpace
  })
  const screen=new T.Scene(),quadCamera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms={
    picture:{value:target.texture},depth:{value:target.depthTexture},
    crowdOnly:{value:false},toWorld:{value:new T.Matrix4()},
    plane:{value:0},nearZ:{value:camera.near},farZ:{value:camera.far},
    pixel:{value:new T.Vector2()},strength:{value:0}
  }
  const filter=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 st;
      uniform sampler2D picture,depth;
      uniform float nearZ,farZ,plane,strength;
      uniform vec2 pixel;
      uniform bool crowdOnly;
      uniform mat4 toWorld;
      float defocus(vec2 uv){
        float z=texture2D(depth,uv).r;
        if(crowdOnly){
          // Distance from the rounded seating bowl in stadium.ring().
          // Exclude the pitch, goal, players and pitch-side boards.
          vec4 world=toWorld*vec4(vec3(uv,z)*2.-1.,1.);
          vec3 p=world.xyz/world.w;
          vec2 d=max(abs(p.xz-vec2(52.5,0.))-vec2(47.5,29.),0.);
          return smoothstep(10.,11.,length(d))*smoothstep(.9,1.16,p.y);
        }
        float dist=(nearZ*farZ)/(farZ-z*(farZ-nearZ));
        return abs(1.-plane/dist);
      }
      void main(){
        float blur=smoothstep(.047,.49,defocus(st));
        vec3 c=texture2D(picture,st).rgb;
        float n=1.;
        if(blur>.017){
          vec2 r=pixel*strength*blur;
          vec2 dir=vec2(1.,0.);
          for(int i=0;i<24;i++){
            dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
            vec2 sampleAt=st+r*dir*sqrt((float(i)+.5)/24.);
            float w=smoothstep(.015,.165,defocus(sampleAt));
            c+=w*texture2D(picture,sampleAt).rgb;n+=w;
          }
        }
        gl_FragColor=vec4(c/n,1.);
        #include <colorspace_fragment>
      }`
  })
  screen.add(new T.Mesh(new T.PlaneGeometry(2,2),filter))
  const size=new T.Vector2()
  return (scene,distance,strength)=>{
    renderer.getDrawingBufferSize(size)
    target.setSize(size.x,size.y)
    uniforms.pixel.value.set(1/size.x,1/size.y)
    uniforms.crowdOnly.value=distance===null
    uniforms.plane.value=distance??0
    uniforms.strength.value=strength*size.y/720
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    if(distance===null)uniforms.toWorld.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
    renderer.setRenderTarget(null)
    renderer.render(screen,quadCamera)
  }
}

// During a replay dissolve, render the outgoing and incoming field times
// independently. This keeps the transition reversible under the scrubber.
export function dissolve(renderer){
  const old=new T.WebGLRenderTarget(1,1,{samples:2,colorSpace:T.SRGBColorSpace})
  const size=new T.Vector2()
  const screen=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const picture=new T.MeshBasicMaterial({map:old.texture,transparent:true,depthTest:false,depthWrite:false})
  screen.add(new T.Mesh(new T.PlaneGeometry(2,2),picture))
  return (opacity,before,after)=>{
    renderer.getDrawingBufferSize(size)
    old.setSize(size.x,size.y)
    renderer.setRenderTarget(old)
    before()
    renderer.setRenderTarget(null)
    after()
    picture.opacity=opacity
    renderer.autoClear=false
    renderer.render(screen,camera)
    renderer.autoClear=true
  }
}
