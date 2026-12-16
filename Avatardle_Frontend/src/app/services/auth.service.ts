import { HttpClient } from '@angular/common/http';
import { inject, PLATFORM_ID, Service, signal, WritableSignal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { environment } from '../../environments/environment';
import { Router } from '@angular/router';
import { tap } from 'rxjs';

interface AccountIdentity {
  user_id: number | string;
  username: string;
}

@Service()
export class AuthService {

  private router = inject(Router);
  private http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  isLoggedIn: WritableSignal<boolean> = signal(false);
  user: string = "";
  private userId: string | null = null;

  constructor() { }

  initialize() {
    // Session cookies belong to the browser; static rendering should not wait on the API.
    if (!isPlatformBrowser(this.platformId)) return;

    this.getMe().subscribe({
      next: data => this.setAccount(data),
      error: (err) => {

      }
    });
  }

  private setAccount(account: AccountIdentity) {
    this.user = account.username;
    this.userId = account.user_id == null ? null : String(account.user_id);
    this.isLoggedIn.set(true);
  }

  ownsProfile(userId: number | string): boolean {
    return this.isLoggedIn() && this.userId === String(userId);
  }

  signup(username: string, password: string) {
    return this.http.post(`${environment.apiUrl}/auth/signup`, { username: username, password: password });
  }

  discordSignup(username: string, discord_id: string) {
    return this.http.post<AccountIdentity>(`${environment.apiUrl}/auth/discord/signup`, { username, discord_id }, { withCredentials: true })
      .pipe(tap(account => this.setAccount(account)));
  }

  login(username: string, password: string) {
    return this.http.post<AccountIdentity>(`${environment.apiUrl}/auth/login`, { username, password }, { withCredentials: true })
      .pipe(tap(account => this.setAccount(account)));
  }

  logout() {
    this.http.post(`${environment.apiUrl}/auth/logout`, {}, { withCredentials: true }).subscribe((data) => {
      this.user = '';
      this.userId = null;
      this.isLoggedIn.set(false);
      this.router.navigateByUrl('/');
    });
  }

  getMe() {
    return this.http.get<any>(`${environment.apiUrl}/auth/me`, { withCredentials: true });
  }

}
