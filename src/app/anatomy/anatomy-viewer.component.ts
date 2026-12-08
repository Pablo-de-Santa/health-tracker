import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, NgZone, output, signal, untracked, viewChild } from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { gsap } from 'gsap';
import { UniButtonDirective, PositionAwareHoverDirective, SkeletonDirective } from 'uniflow-ui';
import { ProjectMotionDirective } from 'uniflow-ui/motion';
import { anatomyConnectorMotion, connectorRetractDuration } from './connector-motion';
import { anatomyParts, primaryPart } from './anatomy-catalog';
import { anatomyYaw } from './anatomy-views';
import { Language, SystemId, systems, copy } from '../results/health-data';
import { OverviewTest, overviewCapacity, overviewPages, routeTestConnectors } from '../results/overview-tests';
import { IconComponent } from '../shared/icon.component';
import { createBodyLighting } from './body-lighting';
import { CameraView, CameraStop, OrbitPose, ViewportRegion, cameraFromOrbit, sampleOrbit, advanceScroll, blendOrbit, fitOrbit, holdChapterPoses } from './camera-motion';

type BodyType = 'male' | 'female';
type PartBounds = { center: [number, number, number]; min: number[]; max: number[] };
type AnatomyManifest = { parts: Record<string, PartBounds & { system: string; label?: string; detail?: boolean }> };
const femaleReference = 'reference-female-';
type Mesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
type Label = { button: HTMLElement; dot: HTMLElement; connector: SVGPathElement; width: number; height: number };
const systemPart = Object.fromEntries(systems.map(system => [system.id, primaryPart(system.id)])) as Record<SystemId,string>;
const heartExterior = ['heart', 'left-ventricle', 'right-ventricle', 'heart-septum'];
const cameraKeys = ['x', 'y', 'z', 'tx', 'ty', 'tz'] as const;
const chapterTargets: Partial<Record<SystemId, readonly string[]>> = {
  cardio: heartExterior, metabolic: ['liver', 'pancreas'], hydration: ['left-kidney', 'right-kidney'],
  neural: ['brain'], digestive: ['liver', 'stomach', 'large-intestine'], endocrine: ['thyroid'],
  respiratory: ['left-lung', 'right-lung'], lymphatic: ['spleen', 'thymus'],
  urinary: ['left-kidney', 'right-kidney', 'bladder'],
};
const anchors: Partial<Record<SystemId, [number, number, number]>> = {
  skeletal: [.08, -.45, -.035], muscular: [-.17, .51, .02], digestive: [.04, .33, .04],
  endocrine: [0, .65, .017], respiratory: [.09, .51, .02], lymphatic: [.08, .37, -.036],
  urinary: [0, .03, .02], integumentary: [-.15, -.3, .04],
};

@Component({
  selector: 'app-anatomy-viewer',
  imports: [UniButtonDirective, PositionAwareHoverDirective, SkeletonDirective, ProjectMotionDirective, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="anatomy-viewport" [class.has-error]="failed()" [class.scene-ready]="ready()" [class.rotation-locked]="rotationLocked()" [class.chapter-preview]="storyChapter() > 0 && !inspectionActive()" [attr.data-ready]="ready()" [attr.data-body]="renderedBody()" [attr.data-focused]="focused()" [attr.data-focused-part]="focusedPart()" [attr.data-rotation-locked]="rotationLocked()">
      <div class="anatomy-stage"><canvas #canvas [attr.aria-label]="t('canvas')"></canvas></div>
      <div #inspectionRegion class="inspection-region" aria-hidden="true"></div>
      <div #labels class="anatomy-labels" [class.is-loaded]="ready()">
        <svg class="connectors" [uniAdvancedMotion]="connectorMotion" aria-hidden="true">
          @for (slot of slots; track slot) { <path pathLength="1" [attr.data-connector-slot]="slot" [class.available-connector]="!cards()[slot]?.owned" /> }
        </svg>
        @for (slot of slots; track slot) {
          @let card = cards()[slot];
          <span class="anchor-dot" [class.available-anchor]="!card?.owned" [hidden]="!card" [attr.data-dot-slot]="slot" [attr.data-dot]="card?.system" [style.--organ-color]="card?.color"></span>
          <button appPositionAwareHover class="organ-label" [class.available-label]="!card?.owned" [hidden]="!card"
            [attr.data-label-slot]="slot" [attr.data-organ]="card?.system" [attr.data-owned]="card?.owned"
            [style.--organ-color]="card?.color" (click)="card && select(card.system)">
            @if (card) {
              <span class="label-eyebrow">{{ card.systemName }}</span>
              <span class="label-title">{{ card.title }}</span>
              @if (card.result; as result) {
                <span class="label-value">{{ result.value }} <small>{{ result.unit }}</small></span>
                <span class="label-status" [class.flagged]="result.flagged"><i></i>{{ result.status }}</span>
              } @else {
                <span class="label-status">{{ t(card.owned ? 'pendingResult' : 'availableTest') }}</span>
              }
            }
          </button>
        }
        @if (pages().length > 1) {
          <div class="test-rotation">
            <button uniButton="custom" type="button" (click)="changePage(-1)" [attr.aria-label]="t('previousTests')"><app-icon class="previous" name="chevron"/></button>
            <span class="rotation-dots">
              @for (page of pages(); track $index) {
                <button type="button" class="rotation-dot" [attr.aria-current]="$index === activePage() ? 'page' : null"
                  [attr.aria-label]="t('testPage') + ' ' + ($index + 1)" (click)="showPage($index)"><span></span></button>
              }
            </span>
            <button uniButton="custom" type="button" (click)="changePage(1)" [attr.aria-label]="t('nextTests')"><app-icon name="chevron"/></button>
          </div>
        }
      </div>
      @if (ready() && (!rotationLocked() || inspectionActive())) {
        <div class="zoom-controls" [class.inspection-zoom]="inspectionActive()">
          <div class="zoom-buttons">
            <button uniButton="custom" type="button" class="zoom-reset" [class.shown]="zoomLevel() > 1" (click)="setZoom(1)"
              [disabled]="zoomLevel() <= 1" [attr.aria-hidden]="zoomLevel() <= 1 ? 'true' : null" [attr.aria-label]="t('resetZoom')"><app-icon name="rotate"/></button>
            <button uniButton="custom" type="button" (click)="adjustZoom(1)" [disabled]="zoomLevel() >= 2.6" [attr.aria-label]="t('zoomIn')"><app-icon name="plus"/></button>
            <button uniButton="custom" type="button" (click)="adjustZoom(-1)" [disabled]="zoomLevel() <= 1" [attr.aria-label]="t('zoomOut')"><app-icon name="minus"/></button>
          </div>
          @if (!inspectionActive()) { <span class="scroll-hint">{{ t('scroll') }}</span> }
        </div>
      }
      <div class="scene-loading" [class.handed-off]="ready() || failed()" [attr.aria-hidden]="ready() || failed()" role="status">
        <div class="body-placeholder" [style.mask-image]="'url(assets/anatomy/loading-' + bodyType() + '.svg)'" appSkeleton [skeletonActive]="!ready() && !failed()"></div>
        <div class="label-placeholder" appSkeleton [skeletonActive]="!ready() && !failed()"></div>
        <span>{{ t('loading') }}</span>
      </div>
      @if (failed()) { <div class="scene-error" role="status"><p>{{ t('unavailable') }}</p><span>{{ t('fallback') }}</span><button uniButton="outline" (click)="reload()">{{ t('retry') }}</button></div> }
    </div>
  `,
  styleUrl: './anatomy-viewer.component.scss',
})
export class AnatomyViewerComponent {
  readonly language = input<Language>('en');
  readonly tests = input<readonly OverviewTest[]>([]);
  readonly chapterSystems = input<readonly SystemId[]>([]);
  readonly chapterParts = input<Partial<Record<SystemId, string>>>({});
  readonly suspended = input(false);
  readonly bodyType = input<BodyType>('male');
  readonly heightCm = input<number | null>(null);
  readonly weightKg = input<number | null>(null);
  readonly organSelected = output<SystemId>();
  readonly structureSelected = output<{system:SystemId;part:string}>();
  readonly extensionLoading = signal(false);
  readonly catalogRevision = signal(0);
  readonly chapterChanged = output<number>();
  readonly scrollStarted = output<void>();
  readonly connectorMotion = anatomyConnectorMotion;
  readonly ready = signal(false);
  readonly failed = signal(false);
  readonly focused = signal<string>('overview');
  readonly focusedPart = signal<string | undefined>(undefined);
  readonly rotationLocked = signal(scrollY >= 1);
  readonly slots = Array.from({ length: overviewCapacity }, (_, index) => index);
  readonly pages = computed(() => overviewPages(this.tests()));
  readonly rotationPage = signal(0);
  readonly activePage = signal(0);
  readonly cards = signal<readonly OverviewTest[]>([]);
  readonly zoomLevel = signal(1);
  readonly inspectionActive = signal(false);
  readonly renderedBody = signal<BodyType>('male');
  readonly storyChapter = signal(0);
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly inspectionRegion = viewChild.required<ElementRef<HTMLElement>>('inspectionRegion');
  private readonly labelsRef = viewChild.required<ElementRef<HTMLElement>>('labels');
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private renderer?: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 0.01, 30);
  private readonly rig = new THREE.Group();
  private readonly meshes = new Map<string, Mesh>();
  private readonly levels = new Map<string, { high: Mesh; low?: Mesh }>();
  private pickables: Mesh[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly projected = new THREE.Vector3();
  private manifest?: AnatomyManifest;
  private extension?: Promise<void>;
  private ignoreScrollUntil = 0;
  private observer?: ResizeObserver;
  private focusTween?: gsap.core.Tween;
  private pageTween?: gsap.core.Timeline;
  private bodyTween?: gsap.core.Timeline;
  private renderedMeasurements = '';
  private zoomTween?: gsap.core.Tween;
  private zoom = { value: 1 };
  private resumeTween?: gsap.core.Tween;
  private rotationTween?: gsap.core.Tween;
  private resume = { progress: 1, from: this.overviewPose() };
  private readonly materialTweens: gsap.core.Tween[] = [];
  private lighting?: ReturnType<typeof createBodyLighting>;
  private stops: CameraStop[] = [];
  private sectionTops: number[] = [];
  private storySections: HTMLElement[] = [];
  private layoutFrame = 0;
  private viewportNeedsResize = false;
  private readonly nativeScrollEnd = 'onscrollend' in document;
  private touching = false;
  private snapTimer?: number;
  private labels: Label[] = [];
  private overviewHeading?: { right: number; bottom: number };
  private labelsNeedMeasure = true;
  private labelsVisible = 1;
  private lastLabelsVisible = -1;
  private width = innerWidth;
  private height = innerHeight;
  private scrollTarget = scrollY;
  private displayedScroll = scrollY;
  private chapter = 0;
  private storyActive = true;
  private inspecting = false;
  private dirty = true;
  private disposed = false;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private press = { x: 0, y: 0, yaw: 0, pitch: 0, active: false, dragging: false };
  private currentSystem: SystemId | 'overview' = 'overview';
  private currentPart?: string;
  private view: CameraView = this.overviewView();
  private readonly listeners: (() => void)[] = [];

  constructor() {
    effect(() => { this.cards(); this.suspended(); this.labelsNeedMeasure = true; this.dirty = true; });
    effect(() => { this.pages(); this.rotationPage(); this.ready(); this.suspended(); untracked(() => this.syncCards()); });
    effect(() => { this.tests(); untracked(() => this.setEmphasis(this.currentSystem, this.currentPart)); });
    effect(() => {
      this.chapterParts();
      untracked(() => {
        if (!this.manifest || this.inspecting || this.suspended()) return;
        const changed = this.storyPart(this.storySystem(this.chapter)) !== this.currentPart;
        this.cacheSections();
        if (changed) this.blendIntoStory();
        this.updateChapter();
      });
    });
    effect(() => {
      this.bodyType(); this.heightCm(); this.weightKg(); this.chapterSystems(); this.suspended();
      cancelAnimationFrame(this.layoutFrame);
      this.layoutFrame = requestAnimationFrame(() => {
        if (!this.manifest || this.suspended()) return;
        this.syncBody();
      });
    });
    afterNextRender(() => this.zone.runOutsideAngular(() => {
      void this.init();
      const timer = window.setInterval(() => {
        const interacting = this.labelsRef().nativeElement.querySelector('button:hover, button:focus');
        if (!this.reduced && this.pages().length > 1 && !interacting
          && this.ready() && !this.suspended() && !this.inspecting && scrollY < 1
          && !this.press.active && !this.rotationTween?.isActive() && !document.hidden) {
          this.zone.run(() => this.changePage(1));
        }
      }, 7000);
      this.listeners.push(() => clearInterval(timer));
    }));
    this.destroyRef.onDestroy(() => {
      this.disposed = true;
      clearTimeout(this.snapTimer);
      cancelAnimationFrame(this.layoutFrame);
      gsap.ticker.remove(this.tick);
      this.focusTween?.kill(); this.resumeTween?.kill(); this.rotationTween?.kill(); this.materialTweens.forEach(tween => tween.kill());
      this.pageTween?.kill(); this.zoomTween?.kill();
      this.bodyTween?.kill();
      this.observer?.disconnect(); this.listeners.forEach(remove => remove());
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      this.scene.traverse(object => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) geometries.add(mesh.geometry);
        if (mesh.material) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(material => materials.add(material));
      });
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose()); this.renderer?.dispose();
    });
  }

  t(key: string): string { return copy[this.language()][key] ?? key; }
  changePage(direction: number): void {
    const length = this.pages().length;
    this.showPage((this.rotationPage() + direction + length) % length);
  }
  showPage(next: number): void { if (this.ready()) this.rotationPage.set(next); }
  private syncCards(): void {
    if (this.disposed || this.pageTween || this.suspended()) return;
    const next = this.rotationPage() % this.pages().length;
    const current = this.cards(), destination = this.pages()[next];
    const slots = this.slots.filter(slot => JSON.stringify(current[slot]) !== JSON.stringify(destination[slot]));
    const differentSystems = slots.some(slot => current[slot]?.system !== destination[slot]?.system);
    const commit = () => {
      this.activePage.set(next); this.cards.set(destination);
      this.labelsNeedMeasure = true; this.dirty = true;
    };
    if (!slots.length) { this.activePage.set(next); return; }
    if (!this.ready() || this.reduced || this.inspecting || scrollY >= 1) { commit(); return; }
    if (differentSystems) {
      const before = new Map(this.labelRoutes(current).map(route => [route.slot, route]));
      for (const route of this.labelRoutes(destination)) {
        const old = before.get(route.slot);
        if (old && (old.x !== route.x || old.y !== route.y) && !slots.includes(route.slot)) slots.push(route.slot);
      }
    }
    const cards = slots.map(slot => this.labels[slot].button);
    const dots = slots.map(slot => this.labels[slot].dot);
    const pipes = differentSystems ? undefined : slots;
    cards.forEach(card => card.classList.add('is-swapping'));
    this.connectorVisibility(false, pipes);
    this.pageTween = gsap.timeline({ onComplete: () => {
      gsap.set([...cards, ...dots], { clearProps: 'opacity,filter,--swap-translate,--swap-underline' });
      cards.forEach(card => card.classList.remove('is-swapping'));
      this.pageTween = undefined;
      this.zone.run(() => this.syncCards());
    } })
      .to(cards, { '--swap-underline': 0, duration: .26, ease: 'sine.inOut' })
      .to(cards, { filter: 'blur(4px)', duration: .19, ease: 'sine.inOut' }, .12)
      .to([...cards, ...dots], { opacity: 0, duration: .19, ease: 'sine.inOut' }, .12)
      .set(cards, { '--swap-translate': '5px' })
      .call(() => this.zone.run(commit), [], Math.max(connectorRetractDuration + .02, .32))
      .call(() => {
        if (this.rotationTween?.isActive() || this.press.dragging) return;
        this.updateLabels(true);
        this.connectorVisibility(true, pipes);
      }, [], '+=0.06')
      .to(cards, { opacity: 1, filter: 'blur(0px)', '--swap-translate': '0px', duration: .35, ease: 'power2.out' }, '<')
      .to(dots, { opacity: 1, duration: .26 }, '<')
      .to(cards, { '--swap-underline': 1, duration: .4, ease: 'sine.inOut' }, '<.12');
  }
  select(id: SystemId): void { this.organSelected.emit(id); }
  reload(): void { location.reload(); }

  private overviewPose(yaw = 0): OrbitPose {
    const narrow = this.width < 760;
    const fit = Math.max(1, this.rig.scale.y * .96, this.rig.scale.x * .81);
    return { yaw, radius: (narrow ? 4.65 : 3.55) * fit, height: 0.02, tx: narrow ? 0 : -0.43 * fit, ty: narrow ? 0.27 : 0.095, tz: 0 };
  }
  private overviewView(): CameraView { return cameraFromOrbit(this.overviewPose()); }

  private async init(): Promise<void> {
    try {
      const canvas = this.canvasRef().nativeElement;
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.15;
      this.scene.add(new THREE.AmbientLight('#b1c2dd', 0.65));
      for (const [color, intensity, x, y, z] of [['#e6ecfa', 1.45, -2, 2, 3], ['#9b89c8', 2, 2, 1, -2], ['#75a3ad', 0.9, -2, -1, -2]] as const) {
        const light = new THREE.DirectionalLight(color, intensity); light.position.set(x, y, z); this.scene.add(light);
      }
      this.lighting = createBodyLighting(this.scene);
      this.lighting.aim(0, 0, 0);
      this.applyBodyProfile();
      canvas.style.touchAction = 'pan-y';
      this.observer = new ResizeObserver(entries => {
        // Reallocate the drawing buffer in the same tick that redraws it.
        if (entries.some(entry => entry.target === canvas)) this.viewportNeedsResize = true;
        this.labelsNeedMeasure = true;
        this.dirty = true;
      });
      this.observer.observe(canvas);
      this.resize();
      this.listen(window, 'scroll', this.onScroll, { passive: true });
      if (this.nativeScrollEnd) this.listen(document, 'scrollend', this.settleSection, { passive: true });
      this.listen(window, 'wheel', this.cancelSnapTimer, { passive: true });
      this.listen(canvas, 'wheel', this.pinchZoom, { passive: false });
      this.listen(window, 'touchstart', this.touchStart, { passive: true });
      this.listen(window, 'touchend', this.touchEnd, { passive: true });
      this.listen(window, 'touchcancel', this.touchEnd, { passive: true });
      this.listen(window, 'keydown', event => {
        if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes((event as KeyboardEvent).key)) this.cancelSnapTimer();
      });
      this.listen(document, 'visibilitychange', () => { this.dirty = true; });
      this.listen(canvas, 'pointerdown', this.pointerDown);
      this.listen(canvas, 'pointermove', this.pointerMove);
      this.listen(canvas, 'pointerup', this.pointerUp);
      this.listen(canvas, 'pointercancel', this.pointerCancel);
      const media = matchMedia('(prefers-reduced-motion: reduce)');
      const motionChanged = () => { this.reduced = media.matches; this.dirty = true; };
      media.addEventListener('change', motionChanged); this.listeners.push(() => media.removeEventListener('change', motionChanged));
      const [gltf, manifest] = await Promise.all([
        new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('assets/anatomy/body.glb'),
        fetch('assets/anatomy/manifest.json').then(response => { if (!response.ok) throw new Error('Anatomy manifest unavailable'); return response.json() as Promise<AnatomyManifest>; }),
      ]);
      if (this.disposed) { gltf.scene.traverse(object => (object as THREE.Mesh).geometry?.dispose()); return; }
      this.manifest = manifest;
      this.registerModel(gltf.scene);
      this.rig.add(gltf.scene); this.scene.add(this.rig); this.rig.updateMatrixWorld(true);
      this.applyBodyProfile();
      this.resize();
      this.cacheLabels(); this.cacheSections(); this.setEmphasis('overview'); this.onScroll();
      Object.assign(this.view, cameraFromOrbit(sampleOrbit(this.stops, this.scrollTarget))); this.applyView();
      await this.renderer.compileAsync(this.scene, this.camera);
      if (this.disposed) return;
      this.renderer.render(this.scene, this.camera);
      this.zone.run(() => this.ready.set(true));
      gsap.ticker.add(this.tick); this.dirty = true;
    } catch (error) { console.error('Anatomy scene:', error); this.zone.run(() => this.failed.set(true)); }
  }

  private registerModel(group: THREE.Group): void {
      const added = new Set<string>();
      group.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.computeVertexNormals();
        const name = object.userData['displayOf'] ?? object.name; added.add(name);
        const pair = this.levels.get(name) ?? { high: object as Mesh };
        if (object.userData['displayOf']) pair.low = object as Mesh; else pair.high = object as Mesh;
        this.levels.set(name, pair);
      });
      for (const [id, pair] of this.levels) {
        if (!added.has(id)) continue;
        const name = id.replace(femaleReference, '');
        const system = pair.high.userData['system'];
        const skeletal = system === 'skeletal';
        const surface = name.startsWith('body-');
        const vertexColors = pair.high.geometry.hasAttribute('color');
        const color = surface ? '#839bb9' : vertexColors ? '#ffffff' : skeletal ? '#c9bda6' : name === 'aorta' ? '#983d39' : '#849caf';
        const material = new THREE.MeshStandardMaterial({
          color, vertexColors, roughness: system === 'muscular' ? 0.91 : 0.76, metalness: surface ? 0.06 : 0,
          emissive: surface ? '#233143' : '#14141a', emissiveIntensity: 0.07,
          transparent: true, opacity: this.defaultOpacity(name), depthWrite: !surface, depthTest: true,
          side: surface ? THREE.FrontSide : THREE.DoubleSide, forceSinglePass: true,
        });
        if (surface) {
          material.opacity = 0;
          pair.high.visible = false;
          if (pair.low) pair.low.visible = false;
          // Draw the shell over the completed anatomy and lighting. Its nearest
          // surface receives the tint once, including where the two arms overlap.
          const depth = new THREE.Mesh(pair.high.geometry, new THREE.MeshBasicMaterial({
            colorWrite: false, depthWrite: true, transparent: true,
          }));
          depth.name = name + '-depth';
          depth.renderOrder = 5;
          pair.high.add(depth);
          material.onBeforeCompile = shader => {
            const surface = 'varying vec3 atlasBodyPoint;\nvarying float atlasSideView;\n';
            shader.vertexShader = surface + shader.vertexShader.replace('#include <begin_vertex>', `
              #include <begin_vertex>
              atlasBodyPoint = position;
              atlasSideView = abs(normalize(modelViewMatrix[0].xyz).z);
            `);
            shader.fragmentShader = surface + shader.fragmentShader.replace('#include <opaque_fragment>', `
              float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.5);
              float shoulder = smoothstep(.10, .182, abs(atlasBodyPoint.x))
                * smoothstep(.25, .42, atlasBodyPoint.y) * (1.0 - smoothstep(.58, .68, atlasBodyPoint.y));
              rim *= 1.0 - 0.8 * shoulder * smoothstep(.55, .9, atlasSideView);
              float hands = smoothstep(.19, .24, abs(atlasBodyPoint.x))
                * (1.0 - smoothstep(.025, .095, atlasBodyPoint.y)) * smoothstep(-.229, -.175, atlasBodyPoint.y);
              diffuseColor.a *= 0.32 + 2.15 * rim + 0.63 * hands;
              #include <opaque_fragment>
            `);
          };
        }
        for (const mesh of [pair.high, pair.low].filter(Boolean) as Mesh[]) {
          if (Array.isArray(mesh.material)) mesh.material.forEach(item => item.dispose()); else mesh.material.dispose();
          mesh.material = material; mesh.renderOrder = surface ? 6 : name === 'brain' || name === 'spinal-cord' ? -1 : skeletal ? 0 : 2; mesh.userData['anatomyId'] = name;
        }
        this.meshes.set(id, pair.high);
      }
  }

  private applyBodyProfile(): void {
    const female = this.bodyType() === 'female';
    const heightCm = this.heightCm(), weightKg = this.weightKg();
    const height = (heightCm ?? (female ? 165 : 180)) / 180;
    const relativeWeight = weightKg === null ? 1 : weightKg / (80 * height ** 2);
    const breadth = height * THREE.MathUtils.clamp(relativeWeight ** .22, .80, 1.34);
    this.renderedBody.set(this.bodyType());
    this.renderedMeasurements = JSON.stringify([heightCm, weightKg]);
    this.rig.scale.set(breadth, height, breadth);
    this.rig.updateMatrixWorld(true);
    this.setEmphasis(this.currentSystem, this.currentPart, true);
  }

  private syncBody(): void {
    if (this.bodyTween || this.disposed || this.suspended()) return;
    const changed = this.renderedBody() !== this.bodyType()
      || this.renderedMeasurements !== JSON.stringify([this.heightCm(), this.weightKg()]);
    const layout = () => {
      this.resize();
      if (!this.inspecting) this.updateChapter();
    };
    if (!changed || this.reduced || !this.ready()) {
      if (changed) this.applyBodyProfile();
      layout();
      return;
    }
    const canvas = this.canvasRef().nativeElement;
    canvas.classList.add('switching-body');
    this.connectorVisibility(false);
    this.bodyTween = gsap.timeline({ onComplete: () => {
      canvas.classList.remove('switching-body');
      gsap.set(canvas, { clearProps: 'opacity,filter' });
      this.bodyTween = undefined;
      if (!this.press.dragging && !this.rotationTween?.isActive()) this.connectorVisibility(true);
      this.syncBody();
    } })
      .to(canvas, { opacity: 0, filter: 'blur(5px)', duration: .23, ease: 'sine.inOut' })
      .call(() => { this.applyBodyProfile(); layout(); })
      .to(canvas, { opacity: 1, filter: 'blur(0px)', duration: .32, ease: 'sine.out' }, '+=.05');
  }

  private listen(target: EventTarget, type: string, listener: EventListener, options?: AddEventListenerOptions): void {
    target.addEventListener(type, listener, options); this.listeners.push(() => target.removeEventListener(type, listener, options));
  }
  structureOptions(system:SystemId): {value:string;label:string}[] {
    this.catalogRevision();
    const explicit=anatomyParts[system].map(part=>({value:part.id,label:part.label[this.language()]}));
    const details=Object.entries(this.manifest?.parts ?? {}).filter(([,part])=>part.system===system&&part.detail).map(([id,part])=>({value:id,label:part.label??id}));
    return [...explicit,...details].sort((a,b)=>a.label.localeCompare(b.label));
  }
  private ensureSystem(system:SystemId,part?:string): void {
    const needs=(system==='skeletal'&&!this.extension)||anatomyParts[system].some(item=>!this.levels.has(item.id)) || (part&&!this.levels.has(part));
    if(!needs)return;
    if(!this.extension){
      this.zone.run(()=>this.extensionLoading.set(true));
      this.extension=Promise.all([
        new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('assets/anatomy/systems.glb'),
        fetch('assets/anatomy/systems-manifest.json').then(response=>{if(!response.ok)throw new Error('Anatomy catalog unavailable');return response.json() as Promise<AnatomyManifest>;})
      ]).then(([gltf,manifest])=>{
        if(this.disposed)return;
        Object.assign(this.manifest!.parts,manifest.parts);
        this.registerModel(gltf.scene);this.rig.add(gltf.scene);this.rig.updateMatrixWorld(true);
        this.zone.run(()=>{this.extensionLoading.set(false);this.catalogRevision.update(value=>value+1);});
        if (this.inspecting) this.focus(this.currentSystem, this.currentPart);
        else {
          this.cacheSections();
          if (this.chapter) this.blendIntoStory();
          this.setEmphasis(this.currentSystem, this.currentPart);
        }
      }).catch(error=>{console.error('Anatomy systems:',error);this.extension=undefined;this.zone.run(()=>this.extensionLoading.set(false));});
    }
  }
  private resize = (): void => {
    if (!this.renderer) return;
    this.viewportNeedsResize = false;
    const bounds = this.canvasRef().nativeElement.getBoundingClientRect();
    const width = Math.max(1, Math.round(bounds.width)), height = Math.max(1, Math.round(bounds.height));
    const ratio = Math.min(devicePixelRatio, width < 760 ? 1.25 : 1.5);
    if (width !== this.width || height !== this.height || ratio !== this.renderer.getPixelRatio()
      || this.renderer.domElement.width !== Math.floor(width * ratio) || this.renderer.domElement.height !== Math.floor(height * ratio)) {
      this.renderer.setDrawingBufferSize(width, height, ratio);
    }
    this.width = width; this.height = height;
    this.lighting?.resize(this.renderer.domElement.height);
    this.camera.aspect = this.width / Math.max(1, this.height); this.camera.updateProjectionMatrix();
    this.labelsNeedMeasure = true; this.cacheSections(); this.dirty = true;
    const preview = this.camera.clone(); preview.clearViewOffset();
    const pose = this.overviewView();
    preview.position.set(pose.x, pose.y, pose.z); preview.lookAt(pose.tx, pose.ty, pose.tz); preview.updateMatrixWorld();
    const halfHeight = .9 * this.rig.scale.y;
    const upper = new THREE.Vector3(0, halfHeight, 0).project(preview);
    const lower = new THREE.Vector3(0, -halfHeight, 0).project(preview);
    const previewHeight = (upper.y - lower.y) * this.height / 2;
    const root=this.labelsRef().nativeElement.parentElement!;
    root.style.setProperty('--preview-x',`${(upper.x+1)*this.width/2}px`);
    root.style.setProperty('--preview-y',`${(1-(upper.y+lower.y)/2)*this.height/2}px`);
    root.style.setProperty('--preview-height', `${previewHeight}px`);
    root.style.setProperty('--preview-shape', String(this.rig.scale.x / this.rig.scale.y));
    root.style.setProperty('--chapter-stage', `${this.height * .39}px`);
    if (this.inspecting) this.focus(this.currentSystem, this.currentPart, !!this.bodyTween);
    this.applyZoom();
  };
  private cacheSections(): void {
    if (!this.manifest) return;
    this.storySections = Array.from(document.querySelectorAll<HTMLElement>('.story-section'));
    this.sectionTops = this.storySections.map(section => section.offsetTop);
    const desktop = this.width >= 760;
    const chapter = this.storySections.find(section => section.dataset['system']);
    let region = this.region(29, this.width - 31, 13, this.height * .39 - 17);
    if (desktop && chapter) {
      const copy = chapter.querySelector('.chapter-copy')!.getBoundingClientRect();
      const controls = chapter.querySelector('.chapter-controls')!.getBoundingClientRect();
      const tracker = document.querySelector('.chapter-navigation')!.getBoundingClientRect();
      const left = copy.right + 24, right = (controls.left > left + 180 ? controls.left : tracker.left) - 22;
      region = this.region(left, right, 30, this.height - 38);
      const viewport = this.labelsRef().nativeElement.parentElement!;
      viewport.style.setProperty('--chapter-left', `${left}px`);
      viewport.style.setProperty('--chapter-right', `${right}px`);
    }
    const stops = this.storySections.map((section, index) => {
      const system = section.dataset['system'] as SystemId | undefined;
      return { scroll: this.sectionTops[index], pose: this.chapterPose(section.id, system, region, desktop) };
    });
    this.stops = holdChapterPoses(stops, this.height * .52);
    this.scrollTarget = scrollY;
  }

  private chapterPose(id: string, system: SystemId | undefined, region: ViewportRegion, desktop: boolean): OrbitPose {
    const shell = 'body-' + this.renderedBody();
    if (id === 'overview' || (!system && desktop)) return this.overviewPose();
    const part = system ? this.storyPart(system) : undefined;
    const yaw = system ? anatomyYaw(system, part, part ? this.bounds(part)?.center : undefined) : 0;
    if (part?.startsWith('body-')) return this.fitParts([shell], region, yaw, false);
    if (part && this.bounds(part)) {
      return this.fitParts(part === 'heart' ? heartExterior : [part], region, yaw, false, (desktop ? .76 : .91) * this.rig.scale.y);
    }
    const parts = system ? chapterTargets[system] : undefined;
    if (!parts) return this.fitParts([shell], region, yaw, false);
    const known = parts.filter(part => this.bounds(part));
    if (known.length) return this.fitParts(known, region, yaw, false, 1.12 * this.rig.scale.y);
    const anchor = new THREE.Vector3(...(system && anchors[system] || [0, .45, 0])).multiply(this.rig.scale).toArray();
    return fitOrbit([anchor], region, yaw, THREE.MathUtils.degToRad(this.camera.fov), this.camera.aspect, 1.45 * this.rig.scale.y);
  }
  private onScroll = (): void => {
    if (this.suspended() || !this.manifest || performance.now()<this.ignoreScrollUntil) return;
    const locked = scrollY >= 1;
    if (this.zoomLevel() !== 1) this.setZoom(1);
    if (locked !== this.rotationLocked()) {
      this.zone.run(() => this.rotationLocked.set(locked));
      this.canvasRef().nativeElement.style.touchAction = 'pan-y';
      if (locked) {
        this.press.active = false; this.press.dragging = false;
        this.centerRotation();
        this.zone.run(() => this.scrollStarted.emit());
      }
    }
    const resuming = !this.storyActive;
    if (resuming) {
      this.resumeStory();
      this.zone.run(() => this.scrollStarted.emit());
    }
    this.scrollTarget = scrollY; this.focusTween?.kill(); this.focusTween = undefined;
    this.storyActive = true; this.dirty = true;
    this.scheduleSnapFallback();
    this.updateChapter();
  };
  private storySystem(chapter: number): SystemId | 'overview' {
    return this.storySections[chapter]?.dataset['system'] as SystemId | undefined ?? 'overview';
  }
  private storyPart(system: SystemId | 'overview'): string | undefined {
    return system === 'overview' ? undefined : this.chapterParts()[system] || undefined;
  }
  private updateChapter(resuming = false): void {
    let chapter = 0;
    this.sectionTops.forEach((top, index) => { if (this.scrollTarget >= top - this.height * 0.35) chapter = index; });
    const system = this.storySystem(chapter);
    const part = this.storyPart(system);
    if (chapter !== this.chapter || resuming || system !== this.currentSystem) {
      this.chapter = chapter;
      this.zone.run(() => { this.storyChapter.set(chapter); this.focused.set(system); this.chapterChanged.emit(chapter); });
      this.setEmphasis(system, part);
      if (system !== 'overview' && (part || !['cardio', 'metabolic', 'hydration'].includes(system))) this.ensureSystem(system, part);
    } else if (part !== this.currentPart) {
      this.setEmphasis(system, part);
      if (system !== 'overview' && part) this.ensureSystem(system, part);
    }
  }
  private cancelSnapTimer = (): void => { clearTimeout(this.snapTimer); };
  private touchStart = (): void => {
    this.touching = true;
    this.cancelSnapTimer();
  };
  private touchEnd = (event: Event): void => {
    this.touching = (event as TouchEvent).touches.length > 0;
    this.scheduleSnapFallback();
  };
  private scheduleSnapFallback(): void {
    this.cancelSnapTimer();
    if (!this.nativeScrollEnd && !this.touching) this.snapTimer = window.setTimeout(this.settleSection, 180);
  }
  private settleSection = (): void => {
    if (this.touching || this.suspended() || !this.storyActive || performance.now() < this.ignoreScrollUntil) return;
    const offset = scrollY;
    const target = this.sectionTops.find(top => Math.abs(offset - top) < 28);
    if (target !== undefined && Math.abs(target - offset) >= 1) {
      window.scrollTo({ top: target, behavior: this.reduced ? 'instant' : 'smooth' });
    }
  };
  freezeScroll(milliseconds=180): void { this.ignoreScrollUntil=performance.now()+milliseconds; }
  private connectorVisibility(visible: boolean, slots?: readonly number[]): void {
    this.labelsRef().nativeElement.querySelector('.connectors')?.dispatchEvent(new CustomEvent('atlas-connector-visibility', { detail: { visible, slots } }));
  }
  private pointerDown = (event: Event): void => {
    const pointer = event as PointerEvent;
    if (!this.ready() || this.suspended() || scrollY >= 1 || pointer.button !== 0) return;
    this.press = { x: pointer.clientX, y: pointer.clientY, yaw: this.rig.rotation.y, pitch: this.rig.rotation.x, active: true, dragging: false };
    if (pointer.pointerType === 'mouse') this.canvasRef().nativeElement.setPointerCapture(pointer.pointerId);
  };
  private pointerMove = (event: Event): void => {
    const pointer = event as PointerEvent;
    if (!this.press.active || this.suspended() || scrollY >= 1) return;
    const dx = pointer.clientX - this.press.x, dy = pointer.clientY - this.press.y;
    if (!this.press.dragging && Math.hypot(dx, dy) < 5) return;
    if (pointer.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx)) return;
    if (!this.press.dragging) {
      this.press.dragging = true; this.storyActive = false; this.focusTween?.kill(); this.resumeTween?.kill(); this.rotationTween?.kill();
      this.labelsRef().nativeElement.classList.add('is-rotating'); this.connectorVisibility(false);
    }
    this.rig.rotation.order = 'YXZ';
    this.rig.rotation.y = THREE.MathUtils.clamp(this.press.yaw + dx * 0.008, -Math.PI, Math.PI);
    this.rig.rotation.x = THREE.MathUtils.clamp(this.press.pitch + dy * 0.008, -Math.PI, Math.PI);
    this.rig.updateMatrixWorld(true); this.dirty = true;
  };
  private finishRotation(): void {
    if (!this.press.active) return;
    this.press.active = false;
    if (!this.press.dragging) return;
    this.centerRotation();
  }
  private pointerUp = (event: Event): void => {
    const dragged = this.press.dragging;
    this.finishRotation();
    if (!dragged) this.pick(event);
  };

  reset(): void {
    this.setZoom(1);
    this.resumeStory();
    this.centerRotation();
  }

  resumeStory(): void {
    if (!this.stops.length) return;
    if (this.inspecting) this.setZoom(1);
    this.inspecting = false;
    this.inspectionActive.set(false);
    this.storyActive = true;
    this.focusTween?.kill();
    this.scrollTarget = scrollY;
    this.blendIntoStory();
    this.updateChapter(true);
  }
  private blendIntoStory(): void {
    if (!this.stops.length) return;
    this.resumeTween?.kill();
    this.resume = { progress: 0, from: this.orbitFromView() };
    this.resumeTween = gsap.to(this.resume, {
      progress: 1, duration: this.reduced ? 0 : 0.45, ease: 'power2.out',
      onUpdate: () => { this.dirty = true; },
    });
  }
  adjustZoom(direction: number): void { this.setZoom(this.zoomLevel() * Math.pow(1.22, direction)); }
  setZoom(value: number): void {
    const level = THREE.MathUtils.clamp(value, 1, 2.6);
    if (level === this.zoomLevel()) return;
    this.zoomLevel.set(level);
    this.zoomTween?.kill();
    this.zoomTween = gsap.to(this.zoom, { value: level, duration: this.reduced ? 0 : .28, ease: 'power2.out',
      onUpdate: () => { this.applyZoom(); this.dirty = true; },
    });
  }
  private pinchZoom = (event: Event): void => {
    const wheel = event as WheelEvent;
    if (!wheel.ctrlKey || !this.ready() || this.suspended() || (!this.inspecting && this.rotationLocked())) return;
    wheel.preventDefault();
    this.zone.run(() => this.setZoom(this.zoomLevel() * Math.exp(-wheel.deltaY * .009)));
  };
  private applyZoom(): void {
    if (this.zoom.value <= 1.00001) {
      if (this.camera.view?.enabled) this.camera.clearViewOffset();
      return;
    }
    const scale = this.zoom.value;
    let x = this.width / 2;
    let y = this.height / 2;
    if (this.inspecting) {
      const region = this.inspectionRegion().nativeElement.getBoundingClientRect();
      const canvas = this.canvasRef().nativeElement.getBoundingClientRect();
      x = region.left - canvas.left + region.width / 2;
      y = region.top - canvas.top + region.height / 2;
    } else {
      const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      const overview = this.overviewPose();
      x -= overview.tx * this.height / (2 * tan * overview.radius);
      y += overview.ty * this.height / (2 * tan * overview.radius);
    }
    this.camera.setViewOffset(this.width * scale, this.height * scale, x * (scale - 1), y * (scale - 1), this.width, this.height);
  }
  private centerRotation(): void {
    this.rotationTween?.kill();
    this.labelsRef().nativeElement.classList.add('is-rotating'); this.connectorVisibility(false);
    this.rotationTween = gsap.to(this.rig.rotation, { x: 0, y: 0, z: 0, duration: this.reduced ? 0 : .4, ease: 'power2.out', onUpdate: () => { this.rig.updateMatrixWorld(true); this.dirty = true; }, onComplete: () => {
      this.press.dragging = false;
      this.cacheSections();
      if (this.inspecting) this.focus(this.currentSystem, this.currentPart);
      this.updateLabels(true);
      this.labelsRef().nativeElement.classList.remove('is-rotating'); this.connectorVisibility(true); this.dirty = true;
    } });
  }
  private pointerCancel = (): void => { this.finishRotation(); };
  private pick = (event: Event): void => {
    const pointer = event as PointerEvent;
    if (this.suspended() || Math.hypot(pointer.clientX - this.press.x, pointer.clientY - this.press.y) > 6) return;
    const bounds = this.canvasRef().nativeElement.getBoundingClientRect();
    this.pointer.set((pointer.clientX - bounds.left) / bounds.width * 2 - 1, -(pointer.clientY - bounds.top) / bounds.height * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables);
    let hit = hits.find(item => item.object.userData['system'] !== 'skeletal') ?? hits[0];
    if(hit&&['skeleton','muscles','peripheral-nerves','arteries','veins','lymph-nodes'].includes(hit.object.userData['anatomyId'])){
      const candidates = [...this.levels].filter(([id, { high }]) => {
        const name = high.userData['anatomyId'];
        return id === this.referenceId(name)
          && high.userData['system'] === hit!.object.userData['system'] && this.manifest?.parts[name]?.detail;
      }).map(([, pair]) => pair.high);
      const detailed=this.raycaster.intersectObjects(candidates)[0];
      if(detailed)hit=detailed;
    }
    const system = this.inspecting && this.currentSystem !== 'overview' && hit
      && anatomyParts[this.currentSystem].some(item => item.id === hit!.object.userData['anatomyId'])
      ? this.currentSystem : hit?.object.userData['system'];
    const part=hit?.object.userData['anatomyId'];
    if (systems.some(item => item.id === system)) this.zone.run(() => {
      if(part&&!['skeleton','muscles','peripheral-nerves','arteries','veins','lymph-nodes'].includes(part))this.structureSelected.emit({system:system as SystemId,part:part==='heart-septum'?'heart':part});
      else this.select(system as SystemId);
    });
  };

  private defaultOpacity(name: string): number {
    if (heartExterior.includes(name)) return 1;
    if (name.startsWith('body-')) return 0.13;
    if (this.isInternal(name)) return 0;
    if (name === 'skeleton') return 0.58;
    if (name === 'skeleton-joints') return 0.42;
    if (name.endsWith('lung')) return 0.035;
    if (name === 'brain' || name === 'spinal-cord') return 0.4;
    if (!['heart','left-ventricle','right-ventricle','liver','pancreas','left-kidney','right-kidney'].includes(name)) return 0;
    return 1;
  }
  private isInternal(name: string): boolean { return /-cortex$|-medulla$|-segments$|-internals$/.test(name)||!!this.manifest?.parts[name]?.detail; }
  private setEmphasis(system: SystemId | 'overview', part?: string, immediate = false): void {
    this.currentSystem = system; this.currentPart = part;
    this.zone.run(() => this.focusedPart.set(part));
    this.materialTweens.forEach(tween => tween.kill()); this.materialTweens.length = 0;
    this.pickables = [];
    this.setShellEmphasis(system, part, immediate);
    const ownedSystems = new Set(this.tests().filter(test => test.owned).map(test => test.system));
    for (const [id, pair] of this.levels) {
      const name = id.replace(femaleReference, '');
      if (name.startsWith('body-')) continue;
      const material = pair.high.material;
      if (id !== this.referenceId(name)) {
        pair.high.visible = false;
        if (pair.low) pair.low.visible = false;
        material.opacity = 0;
        continue;
      }
      const bone = pair.high.userData['system'] === 'skeletal';
      const heartAssembly = system === 'cardio' && (!part || part === 'heart') && heartExterior.includes(name);
      const selected = name === part || (part === 'heart' && heartAssembly);
      const extendedVessels = name === 'arteries' || name === 'veins';
      const active = (!extendedVessels || this.inspecting || selected)
        && (anatomyParts[system as SystemId]?.some(item => item.id === name) || selected || heartAssembly || (system === 'skeletal' && name === 'skeleton-joints'));
      const internal = this.isInternal(name);
      const high = active && (!part || selected);
      pair.high.visible = (high || !pair.low) && (!internal || selected);
      if (pair.low) pair.low.visible = !high && (!internal || selected);
      const overviewOpacity = this.defaultOpacity(name);
      const opacity = name === 'aorta' && part !== 'aorta' ? 0
        : system === 'overview' ? (bone || ownedSystems.has(pair.high.userData['system']) ? overviewOpacity : overviewOpacity * .2)
        : internal ? (selected ? 1 : 0)
        : active ? (part && !selected ? .025 : 1)
        : bone ? (this.inspecting ? (part ? .035 : .14) : part ? .15 : .33)
        : system !== 'skeletal' && this.defaultOpacity(name) > 0 ? .035 : 0;
      if (opacity===0) {pair.high.visible=false;if(pair.low)pair.low.visible=false;material.opacity=0;continue;}
      if (opacity > 0.08) this.pickables.push(pair.high.visible ? pair.high : pair.low!);
      // Keep dim bone context from occluding the target as the camera moves behind it.
      material.depthWrite = !bone || system === 'overview' || opacity >= 1;
      const setTransparency = () => {
        const transparent = material.opacity < 1;
        if (material.transparent !== transparent) {
          material.transparent = transparent;
          material.needsUpdate = true;
        }
        this.dirty = true;
      };
      this.materialTweens.push(gsap.to(material, { opacity, emissiveIntensity: active ? 0.12 : 0.04, duration: immediate || this.reduced ? 0 : 0.35, overwrite: true, onUpdate: setTransparency }));
    }
    this.dirty = true;
  }

  private setShellEmphasis(system: SystemId | 'overview', part: string | undefined, immediate: boolean): void {
    const active = 'body-' + this.renderedBody();
    for (const name of ['body-male', 'body-female']) {
      const pair = this.levels.get(name);
      if (!pair) continue;
      pair.high.visible = false;
      if (pair.low) pair.low.visible = false;
      if (name !== active) pair.high.material.opacity = 0;
    }
    const shell = this.levels.get(active)?.high;
    if (!shell) return;
    shell.visible = true;
    const overviewOpacity = active === 'body-female' ? .17 : .13;
    const opacity = system === 'overview' ? overviewOpacity : system === 'integumentary' ? .28 : part ? .025 : .085;
    if (immediate) shell.material.opacity = opacity;
    else this.materialTweens.push(gsap.to(shell.material, {
      opacity, duration: this.reduced ? 0 : .35, onUpdate: () => { this.dirty = true; },
    }));
  }

  private region(left: number, right: number, top: number, bottom: number): ViewportRegion {
    return { left: left * 2 / this.width - 1, right: right * 2 / this.width - 1, top: 1 - top * 2 / this.height, bottom: 1 - bottom * 2 / this.height };
  }

  private bounds(name: string): PartBounds | undefined {
    return this.manifest?.parts[this.referenceId(name)];
  }

  private referenceId(name: string): string {
    const female = femaleReference + name;
    return this.renderedBody() === 'female' && this.levels.has(female) ? female : name;
  }

  private fitParts(names: readonly string[], region: ViewportRegion, yaw: number, rotated: boolean, minRadius?: number): OrbitPose {
    const points: [number, number, number][] = [];
    for (const name of names) {
      const bounds = this.bounds(name);
      if (!bounds) continue;
      for (const x of [bounds.min[0], bounds.max[0]]) {
        for (const y of [bounds.min[1], bounds.max[1]]) {
          for (const z of [bounds.min[2], bounds.max[2]]) {
            const point = new THREE.Vector3(x, y, z);
            points.push((rotated ? point.applyMatrix4(this.rig.matrixWorld) : point.multiply(this.rig.scale)).toArray());
          }
        }
      }
    }
    return points.length ? fitOrbit(points, region, yaw, THREE.MathUtils.degToRad(this.camera.fov), this.camera.aspect, minRadius) : this.overviewPose();
  }

  focus(system: SystemId | 'overview', part?: string, immediate = false): void {
    if (!this.manifest) return;
    if (system === 'overview') { this.resumeStory(); return; }
    if (!this.inspecting || system !== this.currentSystem || part !== this.currentPart) this.setZoom(1);
    this.inspecting = true;
    this.inspectionActive.set(true);
    this.ensureSystem(system, part);
    this.storyActive = false; this.focusTween?.kill(); this.resumeTween?.kill();
    const canvas = this.canvasRef().nativeElement.getBoundingClientRect();
    const space = this.inspectionRegion().nativeElement.getBoundingClientRect();
    const fullBody = !part || system === 'integumentary';
    const shell = 'body-' + this.renderedBody();
    const names = system === 'integumentary' ? [shell] : part === 'heart' ? [...heartExterior] : part ? [part] : anatomyParts[system].map(item => item.id);
    if (fullBody && system !== 'integumentary') names.push('skeleton', shell);
    if (!names.some(name => this.manifest!.parts[name])) names.push('skeleton');
    const marginX = fullBody ? 4 : space.width * .12;
    const marginY = fullBody ? 4 : space.height * .12;
    const region = this.region(space.left - canvas.left + marginX, space.right - canvas.left - marginX, space.top - canvas.top + marginY, space.bottom - canvas.top - marginY);
    const from = this.orbitFromView();
    const yaw = anatomyYaw(system, part, part ? this.bounds(part)?.center : undefined) + this.rig.rotation.y;
    const to = this.fitParts(names, region, yaw, true, fullBody ? undefined : .42 * this.rig.scale.y);
    this.zone.run(() => this.focused.set(system)); this.setEmphasis(system, part);
    this.labelsVisible = 0;
    const transition = { progress: 0 };
    this.focusTween = gsap.to(transition, { progress: 1, duration: this.reduced || immediate ? 0 : 0.55, ease: 'power2.inOut', onUpdate: () => { Object.assign(this.view, cameraFromOrbit(blendOrbit(from, to, transition.progress))); this.applyView(); this.dirty = true; } });
    this.dirty = true;
  }
  private orbitFromView(view = this.view): OrbitPose { return { yaw: Math.atan2(view.x - view.tx, view.z - view.tz), radius: Math.hypot(view.x - view.tx, view.z - view.tz), height: view.y - view.ty, tx: view.tx, ty: view.ty, tz: view.tz }; }
  private applyView(): void {
    this.camera.position.set(this.view.x, this.view.y, this.view.z); this.camera.lookAt(this.view.tx, this.view.ty, this.view.tz); this.camera.updateMatrixWorld();
  }
  private tick = (_time: number, delta: number): void => {
    if (this.disposed || this.suspended() || document.hidden || !this.renderer) return;
    if (this.viewportNeedsResize) this.resize();
    if (this.storyActive && this.stops.length) {
      const previous = this.displayedScroll;
      this.displayedScroll = advanceScroll(previous, this.scrollTarget, delta, this.reduced);
      const sampled = sampleOrbit(this.stops, this.displayedScroll);
      const pose = this.resume.progress < 1 ? blendOrbit(this.resume.from, sampled, this.resume.progress) : sampled;
      const next = cameraFromOrbit(pose);
      const moving = previous !== this.displayedScroll || this.resume.progress < 1 || cameraKeys.some(key => Math.abs(next[key] - this.view[key]) > 0.00001);
      Object.assign(this.view, next);
      this.labelsVisible = Math.max(0, 1 - this.scrollTarget / (this.height * 0.4));
      if (moving) { this.applyView(); this.dirty = true; }
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.lighting?.aim(this.rig.rotation.y, this.rig.rotation.x, Math.min(4, this.displayedScroll / Math.max(1, this.height)), this.rig.scale.y);
    this.renderer.render(this.scene, this.camera);
    this.updateLabels();
  };

  private cacheLabels(): void {
    const root = this.labelsRef().nativeElement;
    this.labels = this.slots.map(slot => ({
      button: root.querySelector<HTMLElement>(`[data-label-slot="${slot}"]`)!,
      dot: root.querySelector<HTMLElement>(`[data-dot-slot="${slot}"]`)!,
      connector: root.querySelector<SVGPathElement>(`[data-connector-slot="${slot}"]`)!,
      width: 0,
      height: 0,
    }));
    for (const label of this.labels) this.observer?.observe(label.button);
    const heading = document.querySelector('#overview .overview-copy h1');
    if (heading) this.observer?.observe(heading);
  }
  private measureLabels(): void {
    for (const label of this.labels) {
      const bounds = label.button.getBoundingClientRect();
      if (bounds.width) { label.width = bounds.width; label.height = bounds.height; }
    }
    const copy = document.querySelector('#overview .overview-copy');
    const heading = copy?.querySelector('h1');
    if (copy && heading) {
      const canvas = this.canvasRef().nativeElement.getBoundingClientRect();
      this.overviewHeading = {
        right: copy.getBoundingClientRect().right - canvas.left,
        bottom: heading.getBoundingClientRect().bottom + scrollY - canvas.top,
      };
    }
    this.labelsNeedMeasure = false;
  }
  private updateLabels(force = false): void {
    const root = this.labelsRef().nativeElement;
    if (this.lastLabelsVisible !== this.labelsVisible) { root.style.opacity = String(this.labelsVisible); root.style.visibility = this.labelsVisible < 0.05 ? 'hidden' : 'visible'; this.lastLabelsVisible = this.labelsVisible; }
    if (this.labelsNeedMeasure) this.measureLabels();
    if (this.labelsVisible < 0.05) return;
    if ((this.press.dragging || this.rotationTween?.isActive()) && !force) return;
    for (const route of this.labelRoutes(this.cards())) {
      const label = this.labels[route.slot];
      label.button.style.transform = `translate(${route.x}px,${route.y}px)`;
      label.dot.style.transform = `translate(${route.dotX}px,${route.dotY}px)`;
      label.dot.style.visibility = route.showDot ? '' : 'hidden';
      if (route.path) label.connector.setAttribute('d', route.path);
      else label.connector.removeAttribute('d');
    }
    this.labels.forEach((label, slot) => { if (!this.cards()[slot]) label.connector.removeAttribute('d'); });
  }

  private labelRoutes(cards: readonly OverviewTest[]) {
    const anchorsOnScreen = [];
    for (const [slot, label] of this.labels.entries()) {
      const system = cards[slot]?.system;
      const anchor = system && (system === 'skeletal'
        ? this.bounds('bone-patellal')?.center ?? anchors.skeletal
        : anchors[system] ?? this.bounds(systemPart[system])?.center);
      if (!anchor) continue;
      this.projected.fromArray(anchor).applyMatrix4(this.rig.matrixWorld).project(this.camera);
      const x = (this.projected.x + 1) * this.width / 2, y = (1 - this.projected.y) * this.height / 2;
      anchorsOnScreen.push({ slot, x, y, width: label.width, height: label.height });
    }
    return routeTestConnectors(anchorsOnScreen, this.width, this.height, this.overviewHeading);
  }
}
