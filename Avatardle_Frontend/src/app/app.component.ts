import { afterNextRender, Component, signal } from '@angular/core';
import { RouterOutlet,RouterLink } from '@angular/router';
import { Background } from './background/background.component';
import { TranslatePipe } from "@ngx-translate/core";

@Component({
  selector: 'app-root',
  imports: [RouterOutlet,RouterLink, Background,TranslatePipe],
  host: { '[class.christmas-theme]': 'christmasTheme()' },
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {
  protected readonly christmasTheme = signal(false);

  constructor() {
    // Use the player's local month after hydration, including on prerendered pages.
    afterNextRender(() => this.christmasTheme.set(new Date().getMonth() === 11));
  }
}
