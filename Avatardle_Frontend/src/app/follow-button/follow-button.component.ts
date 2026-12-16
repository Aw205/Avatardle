import { Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../services/auth.service';
import { PlayersService } from '../services/players.service';
import { AuthDialogComponent } from '../auth-dialog/auth-dialog.component';

@Component({
  selector: 'app-follow-button',
  imports: [TranslatePipe],
  template: `
    @if (!isSelf()) {
      <button type="button" class="modal-button follow-button"
        [disabled]="loading() || statusError()" [attr.aria-disabled]="pending() ? true : null"
        [attr.aria-pressed]="following()"
        [attr.aria-label]="(following() ? 'players.unfollowPlayer' : 'players.followPlayer') | translate: {name: username()}"
        (click)="toggle()">
        <span aria-hidden="true">{{ following() ? '✓' : '+' }}</span>
        {{ (loading() ? 'players.pleaseWait' : following() ? 'players.following' : 'players.follow') | translate }}
      </button>
      @if (error()) {
        <p class="follow-error" role="alert">{{'players.followError' | translate}}
          @if (statusError()) {
            <button type="button" class="retry" (click)="retry.update(increment)">{{'players.retry' | translate}}</button>
          }
        </p>
      }
    }
  `,
  styleUrls: ['../shared/dialog-buttons.css', './follow-button.component.css']
})
export class FollowButtonComponent {
  readonly username = input.required<string>();
  readonly auth = inject(AuthService);
  readonly players = inject(PlayersService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly statusError = signal(false);
  readonly retry = signal(0);
  readonly increment = (value: number) => value + 1;
  readonly isSelf = computed(() => this.auth.isLoggedIn() && this.auth.user === this.username());
  readonly following = computed(() => this.players.status(this.username()) === true);
  readonly pending = computed(() => this.players.isUpdating(this.username()));

  constructor() {
    effect(onCleanup => {
      const name = this.username();
      const loggedIn = this.auth.isLoggedIn();
      this.retry();
      this.error.set(false);
      this.statusError.set(false);
      this.loading.set(false);
      if (!loggedIn || this.isSelf() || untracked(() => this.players.status(name)) !== undefined) return;
      this.loading.set(true);
      const request = this.players.getStatus(name).subscribe({
        next: () => this.loading.set(false),
        error: () => {
          this.loading.set(false);
          this.error.set(true);
          this.statusError.set(true);
        }
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  toggle() {
    if (!this.auth.isLoggedIn()) {
      this.dialog.open(AuthDialogComponent, { panelClass: 'signup-dialog', autoFocus: false })
        .componentInstance.activeTabIndex.set(1);
      return;
    }
    const name = this.username();
    if (this.pending() || this.loading() || this.statusError()) return;
    this.error.set(false);
    this.players.setFollowing(name, !this.following()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      error: () => {
        if (this.username() === name) this.error.set(true);
      }
    });
  }
}
