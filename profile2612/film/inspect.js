import { T, gpu, scene, view } from './models/set.js';
import { ramp } from './edit.js';

// Keep the two moments on the GPU. Each plane samples its own part of a frame.
export function inspection() {
  const a=new T.WebGLRenderTarget(1,1), b=a.clone();
  const surface=new T.Scene();
  const lens=new T.PerspectiveCamera(2*Math.atan(.5)*180/Math.PI,1,.01,12);
  lens.position.z=1;
  const uniforms={
    early:{value:a.texture}, late:{value:b.texture},
    amount:{value:0}, split:{value:0}, triptych:{value:0}
  };
  const mat=new T.ShaderMaterial({
    uniforms, transparent:true,
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D early, late;
      uniform float amount, split, triptych;
      varying vec2 st;
      void main(){
        vec2 uv=st;
        float band=0.;
        if(triptych>.5) {
          band=floor(uv.y*3.);
          uv.y=.5+(fract(uv.y*3.)-.5)*.315;
        }
        bool tear=split>.0 && uv.y>.473 && (triptych<.5 || band==0.);
        vec4 pic=tear?texture2D(late,uv):texture2D(early,uv);
        bool region=uv.x>.35 && uv.x<.68 && uv.y>.421 && uv.y<.54;
        bool magenta=(uv.x>.46 && uv.y<.516 && uv.y>.458) || uv.x<.4;
        if(region && (triptych<.5 || band==1.)){
          vec3 shifted=magenta ? pic.bgr+pic.rgb*vec3(.81,0.,.2) : pic.brg;
          pic.rgb=mix(pic.rgb,shifted,amount);
        }
        vec2 edge=abs(uv-vec2(.515,.4805));
        if(triptych<.5 && amount>.45 && edge.x<.174 && edge.y<.067 &&
           (edge.x>.17 || edge.y>.064)) pic=vec4(1.,.9,.6,1.);
        if(triptych<.5 && split>.35 && abs(uv.y-.473)<.003 &&
           fract(uv.x*30.)<.65) pic=vec4(1.,.79,.4,1.);
        if(triptych>.5 && fract(st.y*3.)<.012) pic=vec4(1.,.68,.3,1.);
        gl_FragColor=pic;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const panels=[0,.473,1].slice(0,2).map((bottom,i)=>{
    const top=i?1:.473, h=top-bottom;
    const geo=new T.PlaneGeometry(1,h);
    geo.translate(0,(bottom+top-1)/2,0);
    const uv=geo.attributes.uv;
    for(let j=0;j<4;j++) uv.setY(j,bottom+uv.getY(j)*h);
    const part=new T.Mesh(geo,mat);
    surface.add(part);
    return part;
  });
  return (t,pose,fold)=>{
    const compare=t>=27 && t<29;
    const colour=ramp(13.17,14.13,t)*(1-ramp(18.4,19.1,t));
    const tear=ramp(21.35,22.22,t)*(1-ramp(25.82,26.6,t));
    const separate=ramp(22.36,23.6,t)*(1-ramp(25.06,26.16,t));
    uniforms.amount.value=compare?1:colour;
    uniforms.split.value=compare?1:tear;
    uniforms.triptych.value=Number(compare);
    a.setSize(Math.round(gpu.domElement.width*1.3),Math.round(gpu.domElement.height*1.3));
    b.setSize(a.width,a.height);
    const dx=compare?.43:.46*tear;
    pose(-dx);
    gpu.setRenderTarget(a);
    gpu.render(scene,view);
    if(dx) {
      pose(dx);
      gpu.setRenderTarget(b);
      gpu.render(scene,view);
    }
    gpu.setRenderTarget(null);
    for(const [i,part] of panels.entries()){
      const sign=i?1:-1;
      part.scale.setScalar(compare?.805:1);
      part.position.set(0,sign*(separate*.021+fold*.093),
        sign*separate*.062-.125*separate-.061*colour-fold*.15);
      part.rotation.set(sign*fold*.64,separate*.26*Math.sin(2*(t-23))-colour*.12,fold*.12);
    }
    gpu.render(surface,lens);
  };
}
