import * as THREE from 'three'

type FramedMaterialOptions = {
  map: THREE.Texture
  photoWidth: number
  photoHeight: number
  frame: number
  shadow: number
}

/**
 * Material foto dengan frame kertas + bayangan lembut.
 *
 * Semua efek digambar di fragment shader, jadi tetap satu plane, satu texture,
 * dan satu draw call per foto. Tidak ada mesh tambahan untuk frame.
 */
export function createFramedPhotoMaterial({
  map,
  photoWidth,
  photoHeight,
  frame,
  shadow,
}: FramedMaterialOptions) {
  const planeWidth = photoWidth + (frame + shadow) * 2
  const planeHeight = photoHeight + (frame + shadow) * 2
  const radius = frame * 0.35
  const shadowBlur = shadow * 0.6
  const shadowOffset = new THREE.Vector2(shadow * 0.2, -shadow * 0.3)

  const material = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  })

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPhotoSize = { value: new THREE.Vector2(photoWidth, photoHeight) }
    shader.uniforms.uPlaneSize = { value: new THREE.Vector2(planeWidth, planeHeight) }
    shader.uniforms.uPaper = { value: new THREE.Color('#fffdf8') }
    shader.uniforms.uShadowColor = { value: new THREE.Color('#2a211a') }
    shader.uniforms.uShadowPadding = { value: shadow }
    shader.uniforms.uShadowOffset = { value: shadowOffset }
    shader.uniforms.uShadowBlur = { value: shadowBlur }
    shader.uniforms.uShadowAlpha = { value: 0.22 }
    shader.uniforms.uRadius = { value: radius }
    shader.uniforms.uFrame = { value: frame }

    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        /* glsl */ `
        uniform vec2 uPhotoSize;
        uniform vec2 uPlaneSize;
        uniform vec3 uPaper;
        uniform vec3 uShadowColor;
        uniform float uShadowPadding;
        uniform vec2 uShadowOffset;
        uniform float uShadowBlur;
        uniform float uShadowAlpha;
        uniform float uRadius;
        uniform float uFrame;

        float sdRoundBox(vec2 p, vec2 b, float r) {
          vec2 q = abs(p) - b + r;
          return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
        }

        float paperNoise(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {`
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 p = (vMapUv - 0.5) * uPlaneSize;
        vec2 photoHalf = uPhotoSize * 0.5;
        vec2 printHalf = uPlaneSize * 0.5 - uShadowPadding;

        float printSdf = sdRoundBox(p, printHalf, uRadius);
        float photoSdf = sdRoundBox(p, photoHalf, 0.0);

        vec2 photoUv = (p + photoHalf) / uPhotoSize;
        vec4 photo = texture2D(map, clamp(photoUv, 0.0, 1.0));

        float aaPrint = max(fwidth(printSdf), 0.001);
        float aaPhoto = max(fwidth(photoSdf), 0.001);
        float printMask = 1.0 - smoothstep(-aaPrint, aaPrint, printSdf);
        float photoMask = 1.0 - smoothstep(-aaPhoto, aaPhoto, photoSdf);

        // Bayangan lembut di luar kertas.
        float shadowSdf = sdRoundBox(p - uShadowOffset, printHalf, uRadius);
        float shadowMask = (1.0 - smoothstep(0.0, uShadowBlur, shadowSdf)) * uShadowAlpha;

        // Kertas hangat + grain tipis supaya tidak terlihat seperti bidang datar.
        float grain = paperNoise(vMapUv * 220.0) - 0.5;
        float paperShade = 0.985 + 0.025 * (1.0 - vMapUv.y) + grain * 0.018;
        vec3 frameColor = uPaper * paperShade;

        // Bayangan halus di kertas, tepat di luar tepi foto.
        float photoEdge = abs(photoSdf);
        frameColor *= 1.0 - 0.14 * (1.0 - smoothstep(0.0, uFrame * 0.85, photoEdge));

        // Garis tepi luar kertas.
        float outerEdge = abs(printSdf);
        frameColor *= 1.0 - 0.09 * (1.0 - smoothstep(0.0, 0.08, outerEdge));

        // Inner shadow tipis di dalam foto.
        float photoEdgeDist = min(photoHalf.x - abs(p.x), photoHalf.y - abs(p.y));
        float innerShade = 1.0 - 0.18 * (1.0 - smoothstep(0.0, uFrame * 1.1, photoEdgeDist));
        photo.rgb *= innerShade;

        vec3 printColor = mix(frameColor, photo.rgb, photoMask);

        float outAlpha = printMask + shadowMask * (1.0 - printMask);
        vec3 outColor = (printColor * printMask + uShadowColor * shadowMask * (1.0 - printMask)) / max(outAlpha, 0.0001);

        diffuseColor.rgb = outColor;
        diffuseColor.a *= outAlpha;
        `
      )
  }

  material.customProgramCacheKey = () => 'xiirpl2-framed-photo-v1'

  return { material, planeWidth, planeHeight }
}
