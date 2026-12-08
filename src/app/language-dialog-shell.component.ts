import { ChangeDetectionStrategy, Component } from '@angular/core';
import { SkeletonDirective } from 'uniflow-ui';
import { LanguagePickerComponent } from './language-picker.component';

@Component({
  selector: 'app-language-dialog-shell',
  imports: [SkeletonDirective, LanguagePickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @defer (on immediate) {
      <app-language-picker />
    } @placeholder (minimum 120ms) {
      <div class="picker-loading" role="status" aria-label="Loading language picker">
        <div class="search" appSkeleton></div><div class="actions" appSkeleton></div>
        <div class="globe" appSkeleton></div><div class="caption" appSkeleton></div>
      </div>
    }
  `,
  styles: `
    :host { display:block; height:100%; background:#080b12; }
    app-language-picker { display:block; height:100%; animation: handoff .35s ease both; }
    .picker-loading { position:relative; width:100%; height:100%; overflow:hidden; }
    .picker-loading>div { position:absolute !important; background:#141b2b; border:1px solid #202b3d; }
    .search { top:28px; left:50%; transform:translateX(-50%); width:min(400px,50vw); height:48px; border-radius:10px; }
    .actions { right:28px; top:28px; width:90px; height:44px; border-radius:8px; }
    .globe { top:50%; left:50%; transform:translate(-50%,-50%); width:min(70vh,78vw); aspect-ratio:1; border-radius:50%; }
    .caption { bottom:8%; left:50%; transform:translateX(-50%); width:220px; height:22px; border-radius:5px; }
    @keyframes handoff { from { opacity:0; } to { opacity:1; } }
    @media(prefers-reduced-motion:reduce) { app-language-picker { animation:none; } }
  `,
})
export class LanguageDialogShellComponent {}
