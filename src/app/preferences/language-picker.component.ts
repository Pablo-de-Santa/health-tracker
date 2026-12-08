import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Signal, signal, viewChild } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { CheckboxComponent, ExpandablePanelComponent, PageTransitionDirective, SearchableSelectComponent, UniButtonDirective, UiMotionService } from 'uniflow-ui';
import { AmbientSpaceComponent, CountryGlobeComponent, defaultEarthPickerLabels, earthAssets, EarthPickerLabels, FlagChoiceComponent, ImmersivePickerComponent, SelectionPromptComponent } from 'uniflow-ui/geography';
import { Language } from '../results/health-data';
import { pickerCopy } from './picker-copy';
import { RegionalPreferencesService, supportedRegions } from './regional-preferences.service';

interface PickerData { language: Signal<Language>; setLanguage: (language: Language) => Promise<void> | void }
const languages = [
  { id: 'en-CA', name: 'English · Canada', pack: 'en' as Language, region: 'CA' },
  { id: 'fr-CA', name: 'Français · Canada', pack: 'fr' as Language, region: 'CA' },
  { id: 'en-US', name: 'English · United States', pack: 'en' as Language, region: 'US' },
  { id: 'en-GB', name: 'English · United Kingdom', pack: 'en' as Language, region: 'GB' },
  { id: 'en-IE', name: 'English · Ireland', pack: 'en' as Language, region: 'IE' },
  { id: 'fr-FR', name: 'Français · France', pack: 'fr' as Language, region: 'FR' },
];

const earthAssetUrl = (path: string) => new URL(path.replace(/^\//, ''), document.baseURI).href;

@Component({
  selector: 'app-language-picker',
  imports: [AmbientSpaceComponent, CountryGlobeComponent, ImmersivePickerComponent, SelectionPromptComponent, FlagChoiceComponent, CheckboxComponent, ExpandablePanelComponent, PageTransitionDirective, SearchableSelectComponent, UniButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './language-picker.component.html',
  styleUrl: './language-picker.component.scss',
})
export class LanguagePickerComponent {
  private readonly data = inject<PickerData>(MAT_DIALOG_DATA);
  readonly language = this.data.language;
  readonly regional = inject(RegionalPreferencesService);
  private readonly dialog = inject(MatDialogRef<LanguagePickerComponent>);
  private readonly motion = inject(UiMotionService);
  private readonly destroy = inject(DestroyRef);
  private readonly languageSelect = viewChild<SearchableSelectComponent>('languageSelect');
  private readonly pickerElement = viewChild<unknown, ElementRef<HTMLElement>>('picker', { read: ElementRef });
  readonly menuOpen = signal(false);
  readonly scenePaused = signal(false);
  readonly languagePending = signal(false);
  readonly countryFilter = signal('');
  readonly proposedLanguage = signal(this.regional.locale());
  readonly globeFocus = signal(languages.find(language => language.id === this.regional.locale())?.region ?? 'CA');
  readonly zoomHintVisible = signal(false);
  readonly reduced = signal(matchMedia('(prefers-reduced-motion: reduce)').matches);
  readonly motionAllowed = computed(() => this.motion.contentTransitions() && !this.reduced());
  readonly assets = {
    day: earthAssetUrl(earthAssets.day),
    night: earthAssetUrl(earthAssets.night),
    clouds: earthAssetUrl(earthAssets.clouds),
    countries: earthAssetUrl(earthAssets.countries),
    flags: earthAssetUrl(earthAssets.flags ?? 'assets/uniflow-ui/earth/flags/'),
  };
  readonly choices = languages;
  readonly countries = computed(() => { const names = new Intl.DisplayNames([this.language()], { type: 'region' }); return supportedRegions.map(code => ({ code, label: names.of(code) ?? code })); });
  readonly searchOptions = computed(() => {
    const regions = new Intl.DisplayNames([this.language()], { type: 'region' });
    const names = new Intl.DisplayNames([this.language()], { type: 'language' });
    return languages.map(language => ({ value: language.id, label: names.of(language.pack) ?? language.name, meta: regions.of(language.region) ?? language.region, searchTerms: [language.id, language.name, language.region, language.pack === 'en' ? 'English' : 'French Français', language.region === 'GB' ? 'UK Britain' : ''] }));
  });
  readonly examples = computed(() => this.language() === 'fr' ? ['Anglais', 'Français', 'Canada'] : ['English', 'French', 'Canada']);
  readonly countryLanguages = computed(() => languages.filter(language => language.region === this.countryFilter()).map(language => ({ value: language.id, label: language.name })));
  readonly labels = computed(() => Object.fromEntries(Object.keys(defaultEarthPickerLabels).map(key => [key, this.t('language.globe.' + key)])) as unknown as EarthPickerLabels);
  readonly regions = computed(() => [{ value: 'auto', label: this.t('regional.region.auto') }, ...this.countries().map(country => ({ value: country.code, label: country.label }))]);
  readonly timeZones = computed(() => [{ value: 'auto', label: this.t('regional.zone.auto') }, ...this.zones.map(value => ({ value, label: value }))]);
  readonly hourCycles = computed(() => ['auto', 'h12', 'h23'].map(value => ({ value, label: this.t('regional.hours.' + value) })));
  readonly sample = computed(() => { this.language(); this.regional.preferences(); return this.regional.formatDateTime(); });
  private readonly zones = [...new Set(['UTC', 'America/Edmonton', 'America/Toronto', 'America/Vancouver', 'America/New_York', 'Europe/London', 'Europe/Paris', ...Intl.supportedValuesOf('timeZone')])];
  private selectionRequest = 0;

  constructor() {
    afterNextRender(() => {
      const media = matchMedia('(prefers-reduced-motion: reduce)'); const update = () => this.reduced.set(media.matches);
      media.addEventListener('change', update); this.destroy.onDestroy(() => media.removeEventListener('change', update));
      let show = true; try { show = !localStorage.getItem('atlas-globe-hint'); localStorage.setItem('atlas-globe-hint', 'seen'); } catch { /* The selector works without storage. */ }
      this.zoomHintVisible.set(show);
      const timer = setTimeout(() => this.zoomHintVisible.set(false), 5000); this.destroy.onDestroy(() => clearTimeout(timer));
    });
  }
  t(key: string): string { return pickerCopy[this.language()][key] ?? pickerCopy['en'][key] ?? key; }
  async focusLanguage(): Promise<void> {
    if (!this.languagePending()) return;
    const host = this.pickerElement()?.nativeElement;
    await Promise.allSettled((host?.getAnimations({ subtree: true }) ?? []).filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).map(animation => animation.finished));
    if (!this.destroy.destroyed && this.menuOpen() && this.languagePending()) this.languageSelect()?.focus();
  }
  chooseCountry(country: string): void {
    if (country === 'all') { this.countryFilter.set(''); this.languagePending.set(false); return; }
    if (!supportedRegions.includes(country as typeof supportedRegions[number])) return;
    this.countryFilter.set(country); this.globeFocus.set(country);
    this.regional.update({ region: country });
    const choices = languages.filter(language => language.region === country);
    this.proposedLanguage.set(choices.find(language => language.id === this.regional.locale())?.id ?? choices.find(language => language.pack === this.language())?.id ?? choices[0]?.id ?? '');
    this.languagePending.set(choices.length > 1);
    if (choices.length === 1) { void this.select(choices[0].id); this.menuOpen.set(false); } else this.menuOpen.set(true);
  }
  async select(id: string): Promise<void> {
    const choice = languages.find(language => language.id === id); if (!choice) return;
    const request = ++this.selectionRequest;
    this.globeFocus.set(choice.region); this.countryFilter.set(choice.region); this.proposedLanguage.set(id);
    this.regional.update({ locale: choice.id, region: choice.region });
    await this.data.setLanguage(choice.pack);
    if (request === this.selectionRequest && !this.destroy.destroyed) this.languagePending.set(false);
  }
  countryName(): string { return this.countries().find(country => country.code === this.countryFilter())?.label ?? ''; }
  setRegion(region: string): void { this.regional.update({ region }); }
  setZone(timeZone: string): void { this.regional.update({ timeZone }); }
  setHours(hourCycle: string): void { if (hourCycle === 'auto' || hourCycle === 'h12' || hourCycle === 'h23') this.regional.update({ hourCycle }); }
  close(): void { this.dialog.close(); }
}
