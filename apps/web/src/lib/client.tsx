'use client';
import { createContext, useContext } from 'react';
import type { State, Doc, Job } from './types';
export async function request<T>(path: string, data?: unknown): Promise<T> {
  const r = await fetch(
    '/api/portal/' + path,
    data === undefined
      ? { cache: 'no-store' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) },
  );
  if (!r.ok) {
    if (r.status === 401 && path === 'state') location.replace('/login');
    const err = await r.json().catch(() => null);
    throw Error(
      err?.error ||
        (r.status === 429
          ? 'Too many requests. Please wait a minute.'
          : 'Cannot complete this action. Try again.'),
    );
  }
  return r.json();
}
export type Ctx = {
  s: State;
  go: (href: string) => void;
  mutate: <T = void>(path: string, b?: unknown, message?: string) => Promise<T>;
  selected: string[];
  select: (ids: string[]) => void;
  prepare: (ids: string[]) => void;
  edit: (doc: Partial<Doc>) => void;
  preview: (job: Job) => void;
  busy: boolean;
  logout: () => void;
  refresh: () => void;
};
export const AppContext = createContext<Ctx | null>(null);
export function useWorkspace() {
  return useContext(AppContext)!;
}
