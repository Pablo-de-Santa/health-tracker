import {
  ChangeDetectionStrategy, Component, computed, HostListener, inject, signal, TemplateRef, viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AnatomyViewerComponent } from './anatomy/anatomy-viewer.component';
import { IconComponent } from './shared/icon.component';
import { LanguageDialogShellComponent } from './preferences/language-dialog-shell.component';
import { MatDialog, MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { ContentTransitionComponent, PageTransitionDirective, SkeletonDirective, InputComponent, SearchableSelectComponent, UniButtonDirective, UniLinkDirective, PositionAwareHoverDirective } from 'uniflow-ui';
import { anatomyParts as structureParts, chapterStructures } from './anatomy/anatomy-catalog';
import { RegionalPreferencesService } from './preferences/regional-preferences.service';
import { type OverviewTest } from './results/overview-tests';
import {
  anatomySystems, availableTests, Biomarker, biomarkers, copy, formatValue, Language,
  resultPosition, referencePositions, resultsFor, statusFor, SystemId, systems, testDates, trendGeometry,
} from './results/health-data';

type Overlay = 'language' | 'profile' | 'history' | 'plan' | 'credits' | 'anatomy' | null;
type Profile = { name: string; age: number | null; sex: string; activity: string; body: 'male' | 'female'; tests: 'alex' | 'purchases'; heightCm: number | null; weightKg: number | null };
const measurementRanges = { heightCm: [100, 250], weightKg: [20, 350] } as const;
const chapterCopy: Partial<Record<SystemId, readonly [string, string, string]>> = {
  cardio: ['cardioTitle', 'cardioIntro', 'cardioBody'],
  metabolic: ['metabolicTitle', 'metabolicIntro', 'metabolicBody'],
  hydration: ['hydrationTitle', 'hydrationIntro', 'hydrationBody'],
};
const preferredMarkers: Partial<Record<SystemId, string>> = { cardio: 'total', metabolic: 'hba1c', hydration: 'chloride' };

@Component({
  selector: 'app-root',
  imports: [FormsModule, AnatomyViewerComponent, IconComponent, ContentTransitionComponent, PageTransitionDirective, SkeletonDirective, InputComponent, SearchableSelectComponent, UniButtonDirective, UniLinkDirective, PositionAwareHoverDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  readonly language = signal<Language>(this.read('atlas-language') === 'fr' ? 'fr' : 'en');
  readonly dateIndex = signal(0);
  readonly activeChapter = signal(0);
  readonly overlay = signal<Overlay>(null);
  readonly selectedSystem = signal<SystemId | null>(null);
  readonly selectedPart = signal('');
  readonly selectedMetric = signal('total');
  readonly chapterParts = signal<Partial<Record<SystemId, string>>>({});
  readonly cardioMetric = signal('total');
  readonly toast = signal('');
  readonly profile = signal<Profile>(this.loadProfile());
  readonly plan = signal<string[]>(this.loadPlan());
  readonly purchases = signal<string[]>(this.loadTestIds('atlas-purchases'));
  readonly systemList = systems;
  readonly anatomySystems = anatomySystems;
  readonly catalog = availableTests;
  readonly markerCount = biomarkers.length;
  readonly sections = computed(() => systems.flatMap(system => {
    const marker = this.primaryResult(system.id);
    const test = availableTests.find(test => test.system === system.id);
    return marker && test ? [{ id: system.id, system, marker, test, copy: chapterCopy[system.id], parts: chapterStructures(system.id) }] : [];
  }));
  readonly chapterSystems = computed(() => this.sections().map(section => section.id));
  readonly anatomyBody = computed(() => {
    const system = this.selectedSystem();
    const part = system ? this.selectedPart() : this.chapterSystems()[this.activeChapter() - 1] === 'integumentary' ? this.chapterParts().integumentary : '';
    if (part === 'body-female' || system === 'female-reproductive') return 'female';
    if (part === 'body-male' || system === 'male-reproductive') return 'male';
    return this.profile().body;
  });
  readonly firstResult = computed(() => this.sections()[0]?.id ?? 'discover');
  readonly selected = computed(() => systems.find(item => item.id === this.selectedSystem()));
  readonly selectedResults = computed(() => this.selectedSystem() ? this.results(this.selectedSystem()!) : []);
  readonly cardioResult = computed(() => this.results('cardio').find(marker => marker.id === this.cardioMetric()));
  readonly currentMetric = computed(() => this.selectedResults().find(item => item.id === this.selectedMetric()) ?? this.selectedResults()[0]);
  readonly selectedTests = computed(() => availableTests.filter(test => test.system === this.selectedSystem()));
  readonly overviewTests = computed<OverviewTest[]>(() => systems.flatMap(system => {
    const test = availableTests.find(item => item.system === system.id);
    if (!test) return [];
    const marker = this.primaryResult(system.id);
    return [{
      system: system.id, systemName: system.label[this.language()], color: system.color,
      title: marker ? this.metricName(marker) : test.title[this.language()],
      owned: this.profile().tests === 'alex' || this.purchases().includes(test.id),
      result: marker ? { value: this.value(marker), unit: marker.unit, status: this.status(marker), flagged: this.statusId(marker) !== 'within' } : undefined,
    }];
  }));
  readonly plannedTests = computed(() => availableTests.filter(test => this.plan().includes(test.id)));
  readonly userInitial = computed(() => (this.profile().name.trim() || 'A')[0].toUpperCase());
  readonly inspectorView = computed(() => ({ system: this.selected(), part: this.selectedPart(), metric: this.currentMetric(), results: this.selectedResults(), tests:this.selectedTests(), date: this.dateIndex() }));
  readonly dialogRef = viewChild.required<TemplateRef<unknown>>('dialog');
  readonly viewer = viewChild.required(AnatomyViewerComponent);
  readonly regional = inject(RegionalPreferencesService);
  private readonly dialogs = inject(MatDialog);
  private modal?: MatDialogRef<unknown>;
  private pendingOverlay?: Exclude<Overlay, null>;
  private pendingNavigation?: string;
  private toastTimer?: number;
  private modalScroll = 0;
  private modalTrigger?: HTMLElement;
  private previousScrollBehavior = '';
  profileDraft: Profile = { ...this.profile() };

  constructor() { history.scrollRestoration = 'manual'; window.scrollTo({top:0,left:0,behavior:'instant'}); document.documentElement.lang = this.language(); }
  t(key: string): string { return copy[this.language()][key] ?? key; }
  value(marker: Biomarker, previous = false): string { return formatValue(marker, previous ? 1 : this.dateIndex()); }
  status(marker: Biomarker): string { return this.t(statusFor(marker, marker.values[this.dateIndex() === 1 ? 1 : 0])); }
  statusId(marker: Biomarker): string { return statusFor(marker, marker.values[this.dateIndex() === 1 ? 1 : 0]); }
  position(marker: Biomarker): number { return resultPosition(marker, marker.values[this.dateIndex() === 1 ? 1 : 0]); }
  reference(marker: Biomarker) { return referencePositions(marker); }
  trend(marker: Biomarker) { return trendGeometry(marker); }
  date(index = this.dateIndex()): string {
    return new Intl.DateTimeFormat(this.regional.formatLocale(), { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(testDates[index === 1 ? 1 : 0] + 'T12:00:00Z'));
  }
  shortDate(index: number): string {
    return new Intl.DateTimeFormat(this.regional.formatLocale(), { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(testDates[index === 1 ? 1 : 0] + 'T12:00:00Z'));
  }
  metricName(marker: Biomarker): string {
    if (this.language() !== 'fr') return marker.name;
    return ({ total: 'Cholestérol total', ldl: 'Cholestérol LDL', hdl: 'Cholestérol HDL', triglycerides: 'Triglycérides', hba1c: 'HbA1c', chloride: 'Chlorure', 'vitamin-d':'25-OH Vitamine D',ck:'Créatine kinase',b12:'Vitamine B12',spo2:'Saturation en oxygène',wbc:'Globules blancs',creatinine:'Créatinine',zinc:'Zinc sérique' } as Record<string, string>)[marker.id] ?? marker.name;
  }
  results(system: SystemId): readonly Biomarker[] { return this.profile().tests === 'alex' ? resultsFor(system) : []; }
  private primaryResult(system: SystemId): Biomarker | undefined {
    const results = this.results(system);
    const preferred = preferredMarkers[system];
    return results.find(result => result.id === preferred) ?? results[0];
  }
  testState(system: SystemId): string {
    const test = this.overviewTests().find(item => item.system === system);
    return this.t(!test ? 'anatomyOnly' : test.result ? 'existing' : test.owned ? 'pendingResult' : 'availableTest');
  }
  purchaseTest(id: string): void {
    if (!availableTests.some(test => test.id === id) || this.purchases().includes(id)) return;
    this.purchases.update(ids => [...ids, id]);
    this.write('atlas-purchases', JSON.stringify(this.purchases()));
    if (this.plan().includes(id)) this.toggleTest(id);
    this.notify(this.t('purchased'));
  }
  anatomyParts(system: SystemId): { id: string; label: string }[] { return structureParts[system].map(part => ({ id: part.id, label: part.label[this.language()] })); }
  structureOptions(system: SystemId) { return [{ value: '', label: this.t('wholeSystem') }, ...this.viewer().structureOptions(system)]; }
  openAtlasSystem(system: SystemId): void {
    if (!this.selectedSystem() && this.chapterSystems().includes(system)) this.scrollTo(system);
    else this.selectSystem(system);
  }
  selectChapterPart(system: SystemId, part: string): void {
    if ((this.chapterParts()[system] ?? '') !== part) this.chapterParts.update(parts => ({ ...parts, [system]: part }));
    const section = document.getElementById(system);
    const previewHidden = innerWidth < 760 && (section?.getBoundingClientRect().top ?? 0) < -innerHeight * .15;
    if (this.chapterSystems()[this.activeChapter() - 1] !== system || previewHidden) this.scrollTo(system);
  }
  measurement(result: Biomarker, date: number): string { return formatValue(result, date); }
  assessment(result: Biomarker, date: number): string { return this.t(statusFor(result,result.values[date === 1 ? 1 : 0])); }
  assessmentId(result: Biomarker, date: number): string { return statusFor(result,result.values[date === 1 ? 1 : 0]); }
  chooseAnatomy(id: SystemId): void { this.close(); this.selectSystem(id); }
  navigateFromDialog(id:string):void { this.pendingNavigation=id;this.close(); }
  selectStructure(selection: { system: SystemId; part: string }): void {
    if (!this.selectedSystem() && this.chapterSystems().includes(selection.system)) {
      this.selectChapterPart(selection.system, selection.part);
      return;
    }
    this.selectSystem(selection.system);
    this.focusPart(selection.part);
  }

  selectSystem(id: SystemId): void {
    this.selectedSystem.set(id);
    this.selectedPart.set('');
    this.selectedMetric.set(this.primaryResult(id)?.id ?? '');
    this.viewer().focus(id);
  }
  closeInspector(): void {
    this.selectedSystem.set(null);
    this.selectedPart.set('');
    this.viewer().resumeStory();
  }
  focusPart(part: string): void { this.selectedPart.set(part); this.viewer().focus(this.selectedSystem()!, part || undefined); }
  scrollTo(id: string): void {
    if (this.selectedSystem()) this.closeInspector();
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  reset(): void { this.selectedSystem.set(null); this.scrollTo('overview'); this.viewer().reset(); }
  onChapter(index: number): void { this.activeChapter.set(index); this.selectedSystem.set(null); }

  open(kind: Exclude<Overlay, null>): void {
    if (this.modal?.getState() === MatDialogState.CLOSING) { this.pendingOverlay = kind; return; }
    if (this.overlay()) return;
    this.modalScroll = scrollY;
    this.modalTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    this.previousScrollBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';
    this.viewer().freezeScroll();
    if (kind === 'profile') this.profileDraft = { ...this.profile() };
    this.overlay.set(kind);
    if (kind === 'language') { this.openLanguage(); return; }
    const ref = this.dialogs.open(this.dialogRef(), { width: kind === 'anatomy' ? '700px' : '480px', maxWidth: 'calc(100vw - 24px)', maxHeight: '91dvh', panelClass: 'atlas-modal', backdropClass: 'atlas-modal-backdrop', ariaLabel: this.t(kind), autoFocus: 'dialog', restoreFocus: false });
    this.modal = ref;
    this.watchModal(ref);
  }
  private openLanguage(): void {
      const ref = this.dialogs.open(LanguageDialogShellComponent, { width: '100vw', maxWidth: '100vw', height: '100dvh', maxHeight: '100dvh', panelClass: 'uni-immersive-picker-dialog', backdropClass: 'uni-immersive-picker-backdrop', autoFocus: 'dialog', restoreFocus: false, ariaLabel: this.t('languages'), data: { language: this.language, setLanguage: (language: Language) => this.setLanguage(language) } });
      this.modal = ref;
      this.watchModal(ref);
  }
  close(): void { this.modal?.close(); }
  private watchModal(ref: MatDialogRef<unknown>): void {
    ref.afterClosed().subscribe(() => {
      if (this.modal !== ref) return;
      this.modal = undefined; this.overlay.set(null);
      this.viewer().freezeScroll();
      window.scrollTo({ top: this.modalScroll, behavior: 'instant' });
      this.modalTrigger?.focus({ preventScroll: true });
      const originalScrollBehavior=this.previousScrollBehavior;
      requestAnimationFrame(() => { if(!this.modal)document.documentElement.style.scrollBehavior = originalScrollBehavior; });
      const pending = this.pendingOverlay; this.pendingOverlay = undefined;
      if (pending) { document.documentElement.style.scrollBehavior=originalScrollBehavior;this.open(pending); }
      const destination=this.pendingNavigation;this.pendingNavigation=undefined;
      if(destination)requestAnimationFrame(()=>{this.viewer().freezeScroll(0);this.scrollTo(destination);});
    });
  }
  updateAge(value: string): void { this.profileDraft.age = value.trim() ? Number(value) : null; }
  validAge(): boolean { const age = this.profileDraft.age; return age === null || Number.isInteger(age) && age >= 1 && age <= 120; }
  updateMeasurement(key: keyof typeof measurementRanges, value: string): void {
    const text = value.trim();
    this.profileDraft[key] = text ? Number(text.replace(',', '.')) : null;
  }
  validMeasurement(key: keyof typeof measurementRanges, value = this.profileDraft[key]): boolean {
    const [min, max] = measurementRanges[key];
    return value === null || typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
  }
  sexOptions() { return [{ value: '', label: this.t('unspecified') }, { value: 'female', label: this.t('female') }, { value: 'male', label: this.t('male') }]; }
  activityOptions() { return ['light', 'moderate', 'active'].map(value => ({ value, label: this.t(value) })); }
  bodyOptions() { return ['male', 'female'].map(value => ({ value, label: this.t(value) })); }
  testProfileOptions() { return [{value: 'alex', label: this.t('alexResults')}, {value: 'purchases', label: this.t('myPurchases')}]; }
  @HostListener('window:keydown.escape') escape(): void { if (this.selectedSystem() && !this.overlay()) this.closeInspector(); }

  async setLanguage(language: Language): Promise<void> {
    this.language.set(language);
    document.documentElement.lang = language;
    this.write('atlas-language', language);
  }
  chooseDate(index: number): void { this.dateIndex.set(index); this.close(); }
  saveProfile(): void {
    this.profile.set({ ...this.profileDraft, name: this.profileDraft.name.trim().slice(0, 40) || 'Alex' });
    this.write('atlas-profile', JSON.stringify(this.profile())); this.close(); this.notify(this.t('saved'));
  }
  toggleTest(id: string): void {
    const included = this.plan().includes(id);
    this.plan.update(plan => included ? plan.filter(item => item !== id) : [...plan, id]);
    this.write('atlas-plan', JSON.stringify(this.plan()));
    if (!included) this.notify(this.t('added'));
  }
  clearPlan(): void { this.plan.set([]); this.write('atlas-plan', '[]'); }
  notify(message: string): void {
    clearTimeout(this.toastTimer); this.toast.set(message);
    this.toastTimer = window.setTimeout(() => this.toast.set(''), 3200);
  }
  private read(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
  private write(key: string, value: string): void { try { localStorage.setItem(key, value); } catch { /* Session state remains usable. */ } }
  private loadProfile(): Profile {
    const fallback: Profile = { name: 'Alex', age: 34, sex: '', activity: 'moderate', body: 'male', tests: 'alex', heightCm: null, weightKg: null };
    try {
      const saved = JSON.parse(this.read('atlas-profile') ?? 'null');
      if (!saved || typeof saved.name !== 'string') return fallback;
      return {
        name: saved.name.slice(0, 40),
        age: typeof saved.age === 'number' && saved.age > 0 && saved.age <= 120 ? saved.age : null,
        sex: ['male', 'female'].includes(saved.sex) ? saved.sex : '',
        activity: ['light', 'moderate', 'active'].includes(saved.activity) ? saved.activity : 'moderate',
        body: saved.body === 'female' ? 'female' : 'male',
        tests: saved.tests === 'purchases' ? 'purchases' : 'alex',
        heightCm: typeof saved.heightCm === 'number' && this.validMeasurement('heightCm', saved.heightCm) ? saved.heightCm : null,
        weightKg: typeof saved.weightKg === 'number' && this.validMeasurement('weightKg', saved.weightKg) ? saved.weightKg : null,
      };
    } catch { return fallback; }
  }
  private loadPlan(): string[] { return this.loadTestIds('atlas-plan'); }
  private loadTestIds(key: string): string[] {
    try {
      const saved = JSON.parse(this.read(key) ?? '[]');
      return Array.isArray(saved) ? [...new Set(saved.filter(id => availableTests.some(test => test.id === id)))] : [];
    } catch { return []; }
  }
}
