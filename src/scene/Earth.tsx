import { useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';

// The light follows the camera so the near side stays legible at every longitude.
// This is illustrative lighting, not the astronomical time of day.
const vertexShader = `
varying vec2 coord;
varying vec3 normalView;
varying vec3 toViewer;
void main(){
  coord=uv;
  vec4 pos=modelViewMatrix*vec4(position,1.);
  normalView=normalMatrix*normal;
  toViewer=-pos.xyz;
  gl_Position=projectionMatrix*pos;
}`;
const fragmentShader = `
uniform sampler2D daylight;
uniform sampler2D lights;
varying vec2 coord;
varying vec3 normalView;
varying vec3 toViewer;
void main(){
  vec3 n=normalize(normalView);
  vec3 v=normalize(toViewer);
  float sun=dot(n,normalize(vec3(-0.92,0.44,-0.23)));
  float day=smoothstep(-0.17,0.34,sun);
  vec3 ground=texture2D(daylight,coord).rgb;
  vec3 cities=texture2D(lights,coord).rgb;
  vec3 night=vec3(.009,.033,.085)+ground*vec3(.09,.16,.24)+cities*vec3(1.42,1.16,.83);
  vec3 lit=ground*vec3(.82,.94,1.05)*(.68+.41*max(0.,sun))+vec3(.01,.05,.11);
  vec3 col=mix(night,lit,day);
  float edge=1.-clamp(dot(v,n),0.,1.);
  col+=vec3(.09,.38,.83)*pow(edge,2.5)+vec3(.42,.73,1.)*pow(edge,10.);
  gl_FragColor=vec4(pow(col,vec3(1.52)),1.);
}`;
export function EarthGlobe() {
  const [daylight, lights] = useLoader(THREE.TextureLoader, [
    './earth-blue-marble.jpg',
    './earth-night.jpg',
  ]);
  const uniforms = useMemo(
    () => ({ daylight: { value: daylight }, lights: { value: lights } }),
    [daylight, lights],
  );
  return (
    <group>
      <mesh>
        <sphereGeometry args={[1, 144, 96]} />
        <shaderMaterial
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          uniforms={uniforms}
        />
      </mesh>
      <mesh scale={1.06}>
        <sphereGeometry args={[1, 128, 80]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.BackSide}
          vertexShader={vertexShader}
          fragmentShader={`
varying vec3 normalView;
varying vec3 toViewer;
void main(){
float distanceFromEdge=abs(dot(normalize(normalView),normalize(toViewer)));
gl_FragColor=vec4(.09,.43,1.,.45*pow(smoothstep(0.,.34,distanceFromEdge),4.));
}`}
        />
      </mesh>
    </group>
  );
}
