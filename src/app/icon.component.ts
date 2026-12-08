import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    @switch (name()) {
      @case ('globe') { <circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="3.8" ry="8.5"/><path d="M4 9h16M4 15h16"/> }
      @case ('history') { <path d="M4.5 8a8 8 0 1 1-.2 7M3.5 4v5h5M12 7v5l3 2"/> }
      @case ('plus') { <path d="M12 5v14M5 12h14"/> }
      @case ('minus') { <path d="M5 12h14"/> }
      @case ('close') { <path d="m6 6 12 12M18 6 6 18"/> }
      @case ('chevron') { <path d="m8 5 7 7-7 7"/> }
      @case ('down') { <path d="m7 10 5 5 5-5"/> }
      @case ('rotate') { <path d="M7 7a7 7 0 1 1-2 7M3 4v5h5"/> }
      @case ('check') { <path d="m5 12 4 4L19 6"/> }
      @case ('activity') { <path d="M3 12h5l3-8 4 16 3-8h3"/> }
      @case ('bag') { <path d="M5 8h14l1 12H4L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/> }
      @case ('person') { <circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/> }
      @case ('spark') { <path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/> }
      @case ('layers') { <path d="m3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 18l9 5 9-5"/> }
      @case ('info') { <circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/> }
    }
  </svg>`,
  styles: `:host{display:inline-flex;width:20px;height:20px;flex-shrink:0}svg{width:100%;height:100%}`,
})
export class IconComponent { readonly name = input('activity'); }
