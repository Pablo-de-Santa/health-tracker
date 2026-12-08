import { Color, Float32BufferAttribute } from 'three';

const fallbackTissue = {
  skeletal: '#c9bda6', cardio: '#a34443', digestive: '#aa6750', endocrine: '#a76b65',
  respiratory: '#d8a7a1', lymphatic: '#8c7670', urinary: '#b9937d',
  'male-reproductive': '#a9776d', 'female-reproductive': '#ad796b', neural: '#dcc394',
};

export function withTissueColors(geometry, object, system, fromGlb = false) {
  const materials = Array.isArray(object.material) ? object.material : [object.material];
  const shade = material => {
    if (fromGlb && material?.color) return material.color.clone();
    if (system === 'muscular') {
      if (/tendon|fascia|ligament|retinaculum|aponeurosis/i.test(material?.name)) return new Color('#c6b59a');
      const shades = ['#a05843', '#a7614b', '#944b3b', '#ad6a53', '#9e5749'];
      const seed = Array.from(object.name.replace(/[lr]$/, '')).reduce((hash, c) => (hash * 31 + c.charCodeAt(0)) >>> 0, 0);
      return new Color(shades[seed % shades.length]);
    }
    if (system === 'cardio' && /vein/i.test(material?.name)) return new Color('#687c9c');
    if (/gallbladder/i.test(object.name)) return new Color('#737b49');
    return new Color(fallbackTissue[system] ?? '#b58978');
  };
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  const base = shade(materials[0]);
  for (let i = 0; i < colors.length; i += 3) base.toArray(colors, i);
  for (const { start, count, materialIndex } of object.geometry.groups) {
    const color = shade(materials[materialIndex]);
    for (let i = start; i < start + count; i++) color.toArray(colors, (geometry.index ? geometry.index.getX(i) : i) * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
}
