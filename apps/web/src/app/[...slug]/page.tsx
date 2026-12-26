import { notFound, redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { demo, google } from '@/lib/server';
import AuthForm from '@/components/AuthForm';
import Workspace from '@/components/Workspace';
const publicPaths = ['login', 'register', 'verify-email', 'forgot-password', 'reset-password'];
const protectedPaths = [
  'dashboard',
  'today',
  'onboarding',
  'jobs',
  'saved',
  'companies',
  'inbox',
  'copilot',
  'applications',
  'applications/review',
  'resumes',
  'cover-letters',
  'matcher',
  'automation',
  'interviews',
  'analytics',
  'notifications',
  'settings',
  'feedback',
  'assistant',
  'outreach',
  'help',
  'admin',
];
export default async function Page({ params }: { params: Promise<{ slug: string[] }> }) {
  const path = (await params).slug.join('/');
  if (publicPaths.includes(path)) return <AuthForm mode={path} demo={demo} google={google} />;
  if (!protectedPaths.includes(path)) notFound();
  const token = await getToken({
    req: new NextRequest(process.env.NEXTAUTH_URL || 'http://localhost:3001', {
      headers: await headers(),
    }),
    secret: process.env.NEXTAUTH_SECRET,
  });
  if (!token?.sid) redirect('/login');
  return <Workspace path={path} />;
}
