import { HttpClient } from '@angular/common/http';
import { effect, inject, Injectable, signal } from '@angular/core';
import { finalize, shareReplay, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface Player {
  username: string;
  element: string | null;
  bio: string | null;
  following: boolean;
}

export interface PlayerPage {
  players: Player[];
  hasMore: boolean;
}

@Injectable({ providedIn: 'root' })
export class PlayersService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${environment.apiUrl}/users`;
  readonly following = signal<Record<string, boolean>>({});
  readonly followingCount = signal<number | null>(null);
  private readonly pending = signal<Partial<Record<string, boolean>>>({});

  constructor() {
    effect(onCleanup => {
      const loggedIn = this.auth.isLoggedIn();
      this.following.set({});
      this.followingCount.set(null);
      this.pending.set({});
      if (!loggedIn) return;
      const request = this.http.get<{ count: number }>(`${this.url}/me/following/count`, { withCredentials: true })
        .subscribe({ next: data => this.followingCount.set(data.count), error: () => {} });
      onCleanup(() => request.unsubscribe());
    });
  }

  search(search: string, offset: number) {
    return this.http.get<PlayerPage>(this.url, { params: { search, offset }, withCredentials: true });
  }

  getFollowing(offset: number) {
    return this.http.get<PlayerPage>(`${this.url}/me/following`, { params: { offset }, withCredentials: true });
  }

  remember(players: Player[]) {
    this.following.update(current => ({ ...current, ...Object.fromEntries(players.map(player => [player.username, player.following])) }));
  }

  status(username: string): boolean | undefined {
    const pending = this.pending()[username];
    if (typeof pending === 'boolean') return pending;

    const states = this.following();
    return Object.hasOwn(states, username) ? states[username] : undefined;
  }

  isUpdating(username: string): boolean {
    return typeof this.pending()[username] === 'boolean';
  }

  getStatus(username: string) {
    return this.http.get<{ following: boolean }>(`${this.url}/${encodeURIComponent(username)}/follow`, { withCredentials: true })
      .pipe(tap(data => this.following.update(current => ({ ...current, [username]: data.following }))));
  }

  setFollowing(username: string, following: boolean) {
    const account = this.auth.user;
    const previous = this.status(username);
    this.pending.update(current => ({ ...current, [username]: following }));
    const url = `${this.url}/${encodeURIComponent(username)}/follow`;
    return (following
      ? this.http.put<{ following: boolean }>(url, {}, { withCredentials: true })
      : this.http.delete<{ following: boolean }>(url, { withCredentials: true })).pipe(tap(data => {
        if (!this.auth.isLoggedIn() || this.auth.user !== account) return;
        this.following.update(current => ({ ...current, [username]: data.following }));
        if (previous !== data.following) {
          this.followingCount.update(count => count === null ? null : Math.max(0, count + (data.following ? 1 : -1)));
        }
      }), finalize(() => {
        if (this.auth.user !== account) return;
        this.pending.update(current => {
          const next = { ...current };
          delete next[username];
          return next;
        });
      }),
      // Complete the account update even if its button disappears or the user navigates.
      shareReplay({ bufferSize: 1, refCount: false }));
  }
}
