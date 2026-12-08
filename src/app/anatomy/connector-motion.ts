import { gsap } from 'gsap';
import { ProjectMotionRecipe, scrollSequenceTiming } from 'uniflow-ui/motion';

export const connectorRetractDuration = .28;

/** UniFlow's normalized pipe drawing, connected to the anatomy's rotation lifecycle. */
export const anatomyConnectorMotion: ProjectMotionRecipe = ({ root, motionEnabled }) => {
  const paths = root.querySelectorAll<SVGPathElement>('path');
  const duration = motionEnabled ? scrollSequenceTiming.connector : 0;
  gsap.set(paths, { strokeDasharray: 1, strokeDashoffset: 1 });
  let tween: gsap.core.Tween | undefined;
  const animate = (visible: boolean, slots?: readonly number[]) => {
    const targets = slots ? Array.from(paths).filter(path => slots.includes(Number(path.dataset['connectorSlot']))) : Array.from(paths);
    gsap.killTweensOf(targets);
    const seconds = visible ? duration * (slots ? .7 : 1) : motionEnabled ? connectorRetractDuration : 0;
    tween = gsap.to(targets, { strokeDashoffset: visible ? 0 : 1, duration: seconds, ease: 'sine.inOut', autoRound: false });
  };
  const visibility = (event: Event) => {
    const { visible, slots } = (event as CustomEvent<{ visible: boolean; slots?: readonly number[] }>).detail;
    animate(visible, slots);
  };
  root.addEventListener('atlas-connector-visibility', visibility);
  animate(true);
  return {
    refresh: () => {},
    prepareLeave: async () => { animate(false); await tween; },
    dispose: () => { gsap.killTweensOf(paths); root.removeEventListener('atlas-connector-visibility', visibility); },
  };
};
