import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  {
    path: '',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'classic',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'quote',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'picture',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'music',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'leaderboard',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'players',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'profile',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'complete-profile',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'users/:username',
    renderMode: RenderMode.Client
  },
  {
    path: 'privacy',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'terms',
    renderMode: RenderMode.Prerender
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender
  }
];
