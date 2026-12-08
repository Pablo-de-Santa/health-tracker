import * as THREE from 'three';

export function createBodyLighting(scene: THREE.Scene) {
  const color = new THREE.Color('#d3dfff');
  const lamp = new THREE.Group();
  lamp.position.set(.04, 1.21, .29);
  scene.add(lamp);

  const spotlight = new THREE.SpotLight(color, 1.05, 4, .57, .92, 2);
  spotlight.position.copy(lamp.position);
  scene.add(spotlight, spotlight.target);

  const length = 2.03;
  const viewportHeight = { value: 1 };
  for (const [radius, strength] of [[1.08, .092], [.73, .048]]) {
    const geometry = new THREE.CylinderGeometry(.19, radius, length, 40, 1, true);
    geometry.translate(0, -length / 2, 0);
    const material = new THREE.ShaderMaterial({
      uniforms: { tint: { value: color }, strength: { value: strength }, length: { value: length }, viewportHeight },
      vertexShader: `
        varying vec3 normalVs;
        varying vec3 viewDirection;
        varying float distanceAlongBeam;
        void main() {
          vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
          normalVs = normalize(normalMatrix * normal);
          viewDirection = -viewPosition.xyz;
          distanceAlongBeam = -position.y;
          gl_Position = projectionMatrix * viewPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 tint;
        uniform float strength;
        uniform float length;
        uniform float viewportHeight;
        varying vec3 normalVs;
        varying vec3 viewDirection;
        varying float distanceAlongBeam;
        void main() {
          float fraction = distanceAlongBeam / length;
          float edges = smoothstep(0.0, 0.87, abs(dot(normalize(normalVs), normalize(viewDirection))));
          float envelope = smoothstep(0.0, 0.2, fraction) * (1.0 - smoothstep(0.12, 1.0, fraction));
          float fadeAtFrame = smoothstep(0.0, viewportHeight * 0.08, viewportHeight - gl_FragCoord.y);
          gl_FragColor = vec4(tint, strength * envelope * edges * fadeAtFrame);
          #include <colorspace_fragment>
        }
      `,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    const beam = new THREE.Mesh(geometry, material);
    beam.renderOrder = 4;
    lamp.add(beam);
  }

  const down = new THREE.Vector3(0, -1, 0);
  const direction = new THREE.Vector3();
  return {
    resize(height: number) { viewportHeight.value = height; },
    aim(yaw: number, pitch: number, chapter: number, bodyHeight = 1) {
      lamp.position.y = 1.21 * bodyHeight;
      spotlight.position.y = lamp.position.y;
      spotlight.target.position.set(Math.sin(yaw) * .24 + chapter * .016, -.35, -.035 + Math.sin(pitch) * .24);
      lamp.quaternion.setFromUnitVectors(down, direction.subVectors(spotlight.target.position, lamp.position).normalize());
    },
  };
}
