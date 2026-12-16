import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { MatDialog } from '@angular/material/dialog';
import { switchMap, timer } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { Player, PlayersService } from '../services/players.service';
import { FollowButtonComponent } from '../follow-button/follow-button.component';
import { AuthDialogComponent } from '../auth-dialog/auth-dialog.component';

@Component({
  selector: 'app-players',
  imports: [RouterLink, TranslatePipe, FollowButtonComponent],
  templateUrl: './players.component.html',
  styleUrl: './players.component.css'
})
export class PlayersComponent {
  readonly auth = inject(AuthService);
  readonly players = inject(PlayersService);
  private readonly dialog = inject(MatDialog);
  readonly query = signal('');
  readonly view = signal<'following' | 'search'>('following');
  readonly offset = signal(0);
  readonly results = signal<Player[]>([]);
  readonly hasMore = signal(false);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly retry = signal(0);
  readonly searchTerm = computed(() => this.query().trim());
  readonly shownPlayers = computed(() => this.view() === 'following'
    // Keep the row available to show an error if an unfollow fails.
    ? this.results().filter(player => this.players.isUpdating(player.username) || this.players.status(player.username) !== false)
    : this.results());

  constructor() {
    effect(onCleanup => {
      const loggedIn = this.auth.isLoggedIn();
      const view = this.view();
      const search = this.searchTerm();
      const offset = this.offset();
      this.retry();
      this.results.set([]);
      this.hasMore.set(false);
      this.error.set(false);
      this.loading.set(false);
      if ((view === 'following' && !loggedIn) || (view === 'search' && search.length < 2)) return;
      this.loading.set(true);
      const request = timer(view === 'search' ? 300 : 0).pipe(
        switchMap(() => view === 'following' ? this.players.getFollowing(offset) : this.players.search(search, offset))
      ).subscribe({
        next: page => {
          untracked(() => this.players.remember(page.players));
          this.results.set(page.players);
          this.hasMore.set(page.hasMore);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        }
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  search(event: Event) {
    this.query.set((event.target as HTMLInputElement).value);
    this.view.set(this.query().trim() ? 'search' : 'following');
    this.offset.set(0);
  }

  selectView(view: 'following' | 'search') {
    this.view.set(view);
    this.query.set('');
    this.offset.set(0);
  }

  changePage(direction: number) {
    this.offset.update(offset => Math.max(0, offset + direction * 30));
  }

  reload() { this.retry.update(value => value + 1); }

  signIn() {
    this.dialog.open(AuthDialogComponent, { panelClass: 'signup-dialog', autoFocus: false })
      .componentInstance.activeTabIndex.set(1);
  }

  elementImage(element: string | null) {
    const name = element?.toLowerCase() ?? '';
    return ['air', 'water', 'earth', 'fire'].includes(name) ? `images/elements/${name}.svg` : null;
  }
}
