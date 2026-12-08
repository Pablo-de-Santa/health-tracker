import type { SystemId } from '../results/health-data';

const systemAngles: Partial<Record<SystemId, number>> = {
  cardio: -8, metabolic: -18, hydration: 166, neural: 20, digestive: -12, endocrine: 12,
  respiratory: -8, lymphatic: 112, urinary: 153,
};

// Positive angles face the subject's left side. Negative angles face the right.
const structureAngles: Record<string, number> = {
  heart: -8, 'left-ventricle': 45, 'right-ventricle': -30, 'heart-internals': 32,
  aorta: 146, arteries: 0, veins: 18,
  'left-kidney': 144, 'right-kidney': -144, 'left-kidney-cortex': 141, 'left-kidney-medulla': 123,
  'right-kidney-cortex': -141, 'right-kidney-medulla': -123,
  'left-adrenal': 140, 'right-adrenal': -140, 'left-ureter': 125, 'right-ureter': -125, bladder: 10,
  brain: 29, 'spinal-cord': 174, 'peripheral-nerves': 35, pituitary: 64, pineal: 119,
  liver: -25, 'liver-segments': -40, pancreas: 66, stomach: 38, esophagus: -125, gallbladder: -47,
  'small-intestine': 6, 'large-intestine': 12, thyroid: 8,
  'left-lung': 36, 'right-lung': -36, trachea: 12, larynx: -24,
  spleen: 123, thymus: 9, 'lymph-nodes': 30,
  'bone-sacrum': 172, 'bone-femurl': 24, 'bone-tibiar': -23, 'bone-frontal-bone': 0,
};

export function anatomyYaw(system: SystemId, part?: string, center?: readonly [number, number, number]): number {
  const degrees = Math.PI / 180;
  if (!part) return (systemAngles[system] ?? 0) * degrees;
  const preferred = structureAngles[part];
  if (preferred !== undefined) return preferred * degrees;
  if (!center || part.startsWith('body-')) return 0;
  const [x, , z] = center;
  if (Math.abs(x) > .125) return Math.sign(x) * (z < -.015 ? 102 : 65) * degrees;
  if (z < -.055) return (x < 0 ? -162 : 162) * degrees;
  return (systemAngles[system] ?? 0) * degrees;
}
