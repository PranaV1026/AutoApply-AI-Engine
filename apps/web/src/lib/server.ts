import 'server-only';
import type { NextAuthOptions } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
export const demo = process.env.DEMO_MODE === 'true';
export const google = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export async function upstream(action: string, sid: string, body?: string) {
  const secret = process.env.INTERNAL_TOKEN;
  if (!secret) throw Error('Missing service credentials');
  return fetch((process.env.GATEWAY_URL || 'http://127.0.0.1:8080') + '/api/workspace/' + action, {
    cache: 'no-store',
    method: body === undefined ? 'GET' : 'POST',
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(90000),
    headers: { 'Content-Type': 'application/json', 'x-internal-token': secret, 'x-portal-session': sid },
  });
}
export const auth: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  pages: { signIn: '/login', error: '/login' },
  session: { strategy: 'jwt', maxAge: 30 * 86400 },
  providers: [
    Credentials({
      name: 'Email',
      credentials: { email: {}, password: {}, guest: {}, remember: {} },
      async authorize(fields) {
        const r = await upstream(
          'account/' + (fields?.guest === 'true' ? 'guest' : 'login'),
          '',
          JSON.stringify(fields),
        );
        return r.ok ? await r.json() : null;
      },
    }),
    ...(google
      ? [
          Google({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          }),
        ]
      : []),
  ],
  callbacks: {
    async jwt({ token, user, account, profile }) {
      if (account?.provider === 'google') {
        if (!(profile as { email_verified?: boolean })?.email_verified)
          throw Error('Email verification required');
        const response = await upstream(
          'account/google',
          '',
          JSON.stringify({ email: user.email, name: user.name, subject: account.providerAccountId }),
        );
        if (!response.ok) throw Error('Account unavailable');
        token.sid = (await response.json()).sid;
      } else if (user) token.sid = (user as { sid?: string }).sid;
      return token;
    },
  },
  events: {
    async signOut(msg) {
      if ('token' in msg && typeof msg.token?.sid === 'string')
        await upstream('logout', msg.token.sid, '{}').catch(() => undefined);
    },
  },
};
