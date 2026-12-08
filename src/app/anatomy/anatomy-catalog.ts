import type { Language, SystemId } from '../results/health-data';
export type AnatomyPart = { id: string; label: Record<Language,string> };
const part = (id:string,en:string,fr=en):AnatomyPart => ({ id,label:{en,fr} });
export const anatomyParts: Record<SystemId, readonly AnatomyPart[]> = {
  cardio: [part('heart','Heart','Cœur'),part('left-ventricle','Left ventricle','Ventricule gauche'),part('right-ventricle','Right ventricle','Ventricule droit'),part('heart-internals','Valves & septum','Valves et septum'),part('aorta','Aorta','Aorte'),part('arteries','Arteries','Artères'),part('veins','Veins','Veines')],
  metabolic:[part('liver','Liver','Foie'),part('liver-segments','Liver segments','Segments hépatiques'),part('pancreas','Pancreas','Pancréas')],
  hydration:[part('left-kidney','Left kidney','Rein gauche'),part('right-kidney','Right kidney','Rein droit'),part('left-kidney-cortex','Kidney cortex','Cortex rénal'),part('left-kidney-medulla','Kidney medulla','Médulla rénale')],
  skeletal:[part('skeleton','Bones & joints','Os et articulations')],
  muscular:[part('muscles','Muscles','Muscles')],
  digestive:[part('liver','Liver','Foie'),part('stomach','Stomach','Estomac'),part('esophagus','Esophagus','Œsophage'),part('small-intestine','Small intestine','Intestin grêle'),part('large-intestine','Large intestine','Gros intestin'),part('gallbladder','Gallbladder','Vésicule biliaire'),part('pancreas','Pancreas','Pancréas')],
  endocrine:[part('thyroid','Thyroid','Thyroïde'),part('left-adrenal','Left adrenal gland','Surrénale gauche'),part('right-adrenal','Right adrenal gland','Surrénale droite'),part('pituitary','Pituitary gland','Hypophyse'),part('pineal','Pineal gland','Glande pinéale'),part('pancreas','Pancreas','Pancréas')],
  neural:[part('brain','Brain','Cerveau'),part('spinal-cord','Spinal cord','Moelle épinière'),part('peripheral-nerves','Peripheral nerves','Nerfs périphériques')],
  respiratory:[part('left-lung','Left lung','Poumon gauche'),part('right-lung','Right lung','Poumon droit'),part('trachea','Trachea','Trachée'),part('larynx','Epiglottis','Épiglotte')],
  lymphatic:[part('spleen','Spleen','Rate'),part('thymus','Thymus'),part('lymph-nodes','Lymph nodes','Ganglions lymphatiques')],
  urinary:[part('left-kidney','Left kidney','Rein gauche'),part('right-kidney','Right kidney','Rein droit'),part('left-ureter','Left ureter','Uretère gauche'),part('right-ureter','Right ureter','Uretère droit'),part('bladder','Bladder','Vessie')],
  'female-reproductive':[part('uterus','Uterus','Utérus'),part('left-ovary','Left ovary','Ovaire gauche'),part('right-ovary','Right ovary','Ovaire droit'),part('left-fallopian-tube','Left fallopian tube','Trompe gauche'),part('right-fallopian-tube','Right fallopian tube','Trompe droite')],
  'male-reproductive':[part('prostate','Prostate'),part('seminal-vesicles','Seminal vesicles','Vésicules séminales'),part('vas-deferens','Vas deferens','Canaux déférents')],
  integumentary:[part('body-male','Male body','Corps masculin'),part('body-female','Female body','Corps féminin')],
};
export function primaryPart(system:SystemId,sex:'male'|'female'='male'):string { return system==='integumentary'?'body-'+sex:anatomyParts[system][0].id; }

const chapterShortcuts: Partial<Record<SystemId, readonly AnatomyPart[]>> = {
  skeletal: [
    part('bone-frontal-bone', 'Frontal bone', 'Os frontal'),
    part('bone-femurl', 'Left femur', 'Fémur gauche'),
    part('bone-tibiar', 'Right tibia', 'Tibia droit'),
    part('bone-sacrum', 'Sacrum'),
  ],
  muscular: [
    part('muscle-acromial-part-of-deltoid-muscler', 'Right deltoid', 'Deltoïde droit'),
    part('muscle-long-head-of-biceps-brachiil', 'Left biceps', 'Biceps gauche'),
    part('muscle-rectus-abdominis-muscler', 'Right rectus abdominis', 'Muscle droit de l’abdomen'),
  ],
};

export function chapterStructures(system: SystemId): readonly AnatomyPart[] {
  return chapterShortcuts[system] ?? anatomyParts[system];
}
