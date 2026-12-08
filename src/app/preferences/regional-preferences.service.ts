import { computed, Injectable, signal } from '@angular/core';
export const supportedRegions = ['CA', 'US', 'GB', 'IE', 'UA', 'FR', 'DE', 'CN', 'IN', 'JP', 'IR', 'SA'] as const;
export interface RegionalPreferences { locale: string; region: string; timeZone: string; hourCycle: 'auto' | 'h12' | 'h23' }
@Injectable({ providedIn: 'root' })
export class RegionalPreferencesService {
  readonly preferences = signal<RegionalPreferences>(this.load());
  readonly locale = computed(() => this.preferences().locale);
  readonly formatLocale = computed(() => { const value = this.preferences(); return new Intl.Locale(value.locale, value.region === 'auto' ? {} : { region: value.region }).toString(); });
  update(patch: Partial<RegionalPreferences>): void {
    this.preferences.update(previous => ({ ...previous, ...patch }));
    try { localStorage.setItem('atlas-regional', JSON.stringify(this.preferences())); } catch { /* Session preferences still work. */ }
  }
  formatDateTime(date = new Date()): string {
    const value = this.preferences();
    return new Intl.DateTimeFormat(this.formatLocale(), { dateStyle: 'medium', timeStyle: 'short', timeZone: value.timeZone === 'auto' ? undefined : value.timeZone, ...(value.hourCycle === 'auto' ? {} : { hourCycle: value.hourCycle }) }).format(date);
  }
  formatNumber(value: number): string { return new Intl.NumberFormat(this.formatLocale()).format(value); }
  private load(): RegionalPreferences {
    const fallback: RegionalPreferences = { locale: 'en-CA', region: 'CA', timeZone: 'America/Edmonton', hourCycle: 'auto' };
    try {
      const saved = JSON.parse(localStorage.getItem('atlas-regional') ?? 'null');
      if (!saved || typeof saved !== 'object') return fallback;
      const locale = ['en-CA','fr-CA','en-US','en-GB','en-IE','fr-FR'].includes(saved.locale) ? saved.locale : fallback.locale;
      let zone = typeof saved.timeZone === 'string' ? saved.timeZone : fallback.timeZone;
      try { if (zone !== 'auto') new Intl.DateTimeFormat('en', { timeZone: zone }); } catch { zone = fallback.timeZone; }
      return { locale, region: saved.region === 'auto' || supportedRegions.includes(saved.region) ? saved.region : fallback.region, timeZone: zone, hourCycle: ['auto','h12','h23'].includes(saved.hourCycle) ? saved.hourCycle : 'auto' };
    } catch { return fallback; }
  }
}
