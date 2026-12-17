import { Component, DestroyRef, inject, signal, WritableSignal, PLATFORM_ID, Inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgParticlesService, NgxParticlesModule } from "@tsparticles/angular";
import { loadFull } from "tsparticles";
import { loadShadowEffect } from '@tsparticles/effect-shadow'; 
import { DataService } from '../services/data.service';
import { AsyncPipe, isPlatformBrowser } from '@angular/common';
import { LanguageSettingsComponent } from '../language-settings/language-settings.component';
import { LocalStorageService } from '../services/local-storage.service';
import { MatBadgeModule } from '@angular/material/badge';
import { AuthService } from '../services/auth.service';
import { TranslatePipe } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ComponentType } from '@angular/cdk/portal';

type StaticDialog = 'about' | 'help' | 'signup' | 'comment' | 'notes';
const dialogs: Record<StaticDialog, { load: () => Promise<ComponentType<unknown>>; panelClass: string }> = {
  about: { load: () => import('../about-dialog/about-dialog.component').then(m => m.AboutDialogComponent), panelClass: 'about-dialog' },
  help: { load: () => import('../help-dialog/help-dialog.component').then(m => m.HelpDialogComponent), panelClass: 'help-dialog' },
  signup: { load: () => import('../auth-dialog/auth-dialog.component').then(m => m.AuthDialogComponent), panelClass: 'signup-dialog' },
  comment: { load: () => import('../comment-dialog/comment-dialog.component').then(m => m.CommentDialogComponent), panelClass: 'comment-dialog' },
  notes: { load: () => import('../notes-dialog/notes-dialog.component').then(m => m.NotesDialogComponent), panelClass: 'notes-dialog' }
};

@Component({
  selector: 'background',
  imports: [RouterLink, RouterLinkActive, NgxParticlesModule, AsyncPipe, LanguageSettingsComponent, MatMenuModule, MatBadgeModule, TranslatePipe],
  templateUrl: './background.component.html',
  styleUrl: './background.component.css'
})

export class Background {

  readonly dialog = inject(MatDialog);
  readonly ds = inject(DataService);
  readonly ls = inject(LocalStorageService);
  readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly lightEffects = new WeakMap<HTMLElement, Animation[]>();
  private readonly bulbMotion = new WeakMap<HTMLElement, Animation>();
  private particleTimer?: ReturnType<typeof setTimeout>;
  private readonly ngParticlesService = inject(NgParticlesService);

  showParticles: WritableSignal<boolean> = signal(true);
  cycleElement!: string;
  currElement!: string;

  notesNotif: WritableSignal<boolean> = signal(false);
  pageNotFound: boolean = false;

  constructor(@Inject(PLATFORM_ID) private platformId: object) { }

  ngOnInit() {

    if (isPlatformBrowser(this.platformId)) {
      this.ngParticlesService.init(async engine => {
        await loadShadowEffect(engine);
        await loadFull(engine);
      });
      this.showParticles.set(this.ls.progress().particleSettings.enable);
      this.notesNotif.set(this.ls.progress().notesNotif);
    }

    let epoch = new Date(2025, 5, 25);
    epoch.setUTCHours(0, 0, 0, 0);
    let daysElapsed = Math.floor((Date.now() - epoch.valueOf()) / (1000 * 60 * 60 * 24));
    this.cycleElement = ["water", "earth", "fire", "air"][daysElapsed % 4];
    this.currElement = this.cycleElement;

    this.ds.pageNotFound$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((val) => {
      this.pageNotFound = val;
    });

  }

  protected nudgeLight(bulb: HTMLElement, sparks: HTMLElement, wire: HTMLElement) {
    this.lightEffects.get(wire)?.forEach(animation => animation.cancel());
    this.bulbMotion.get(bulb)?.cancel();

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const glow = bulb.animate([
        { filter: 'brightness(1.15)', offset: 0 },
        { filter: 'brightness(1.15)', offset: 0.75 },
        { filter: 'none' }
      ], 260);
      this.lightEffects.set(wire, [glow]);
      return;
    }

    const center = parseFloat(getComputedStyle(bulb).getPropertyValue('--x'));
    const radius = Math.min(13, center, 100 - center);
    const outline = getComputedStyle(wire).clipPath;
    const vertices = outline.slice('polygon('.length, -1).split(',').map(point => {
      const [x, ...vertical] = point.trim().split(' ');
      const distance = (parseFloat(x) - center) / radius;
      const weight = Math.max(0, 1 - distance ** 2) ** 2;
      return { x, y: vertical.join(' '), weight };
    });

    // The socket follows the same interpolation as the cable edge under it.
    const nextVertex = vertices.findIndex(vertex => parseFloat(vertex.x) >= center);
    const [left, right] = vertices.slice(nextVertex - 1, nextVertex + 1);
    const fraction = (center - parseFloat(left.x)) / (parseFloat(right.x) - parseFloat(left.x));
    const socketWeight = left.weight + (right.weight - left.weight) * fraction;
    const motion = [
      { drop: 0, angle: 0 }, { drop: 2.2, angle: -12 }, { drop: -0.7, angle: 8 },
      { drop: 0.35, angle: -4 }, { drop: 0, angle: 0 }
    ];
    const timing = { duration: 440, easing: 'ease-out' };
    const tug = wire.animate(motion.map(({ drop }) => {
      const points = vertices.map(({ x, y, weight }) => `${x} calc(${y} + ${(drop * weight).toFixed(2)}px)`);
      return { clipPath: `polygon(${points.join(', ')})` };
    }), timing);
    const wiggle = bulb.animate(motion.map(({ drop, angle }) => ({
      translate: `0 ${(drop * socketWeight).toFixed(2)}px`, rotate: `${angle}deg`
    })), timing);
    wiggle.id = 'christmas-bulb-wiggle';
    this.bulbMotion.set(bulb, wiggle);
    const burst = sparks.animate([
      { scale: '0.35', opacity: 0 },
      { scale: '0.85', opacity: 0.8, offset: 0.23 },
      { scale: '1.4', opacity: 0 }
    ], { duration: 360, easing: 'ease-out' });
    this.lightEffects.set(wire, [tug, wiggle, burst, ...this.swayAdjacentLights(bulb)]);
  }

  private swayAdjacentLights(bulb: HTMLElement): Animation[] {
    const strand = bulb.closest('.page-lights');
    if (!strand) return [];

    const lights = this.visibleLights(strand);
    const clicked = lights.findIndex(light => light === bulb.parentElement);
    const swag = bulb.closest('.page-light-swag');
    const sways: Animation[] = [];
    for (const direction of [-1, 1]) {
      const neighbor = lights[clicked + direction]?.querySelector<HTMLElement>('.page-light-bulb');
      if (!neighbor) continue;

      const current = this.bulbMotion.get(neighbor);
      if (current?.id === 'christmas-bulb-wiggle' && current.playState === 'running') continue;
      current?.cancel();

      const acrossClip = neighbor.closest('.page-light-swag') !== swag;
      const angle = direction * (acrossClip ? 1.75 : 3);
      const sway = neighbor.animate([
        { rotate: '0deg' }, { rotate: `${angle}deg` }, { rotate: `${-angle / 3}deg` }, { rotate: '0deg' }
      ], { delay: acrossClip ? 110 : 65, duration: 320, easing: 'ease-out' });
      this.bulbMotion.set(neighbor, sway);
      sways.push(sway);
    }
    return sways;
  }

  private visibleLights(strand: Element): HTMLButtonElement[] {
    return Array.from(strand.querySelectorAll<HTMLButtonElement>('.page-light-trigger'))
      .filter(light => light.getClientRects().length > 0);
  }

  protected moveLightFocus(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;

    const lights = this.visibleLights(event.currentTarget as HTMLElement);
    const current = lights.findIndex(light => light === event.target);
    if (current < 0) return;

    event.preventDefault();
    const step = event.key === 'ArrowLeft' ? -1 : 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? lights.length - 1
      : (current + step + lights.length) % lights.length;
    lights[next].focus();
  }

  async openDialog(name: StaticDialog | 'particle-setting') {
    if (name === 'particle-setting') {
      await this.openParticleSettings();
      return;
    }
    if (name === 'notes') {
      this.notesNotif.set(false);
      this.ls.patch(['notesNotif'], false);
    }
    const { load, panelClass } = dialogs[name];
    const component = await load();
    if (!this.destroyRef.destroyed) this.dialog.open(component, { panelClass, autoFocus: false });
  }

  private async openParticleSettings() {
    const { ParticleSettingsComponent } = await import('../particle-settings/particle-settings.component');
    if (this.destroyRef.destroyed) return;
    const dialogRef = this.dialog.open(ParticleSettingsComponent, {
      panelClass: 'particles-dialog', autoFocus: false,
      data: { cycleElement: this.cycleElement, currElement: this.currElement }
    });
    dialogRef.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const { selected, enableParticles } = dialogRef.componentInstance;
      const enabled = enableParticles();
      clearTimeout(this.particleTimer);
      this.showParticles.set(enabled);
      this.ls.patch(['particleSettings', 'enable'], enabled);
      if (selected === this.currElement) return;

      if (enabled) {
        this.showParticles.set(false);
        this.particleTimer = setTimeout(() => {
          this.currElement = selected;
          this.showParticles.set(true);
        });
      } else {
        this.currElement = selected;
      }
    });
  }

  ngOnDestroy() {
    clearTimeout(this.particleTimer);
  }
}
