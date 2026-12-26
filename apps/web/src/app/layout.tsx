import '@fontsource-variable/inter';
import './globals.css';
import type { Metadata } from 'next';
import { Toaster } from 'sonner';
export const metadata: Metadata = {
  title: 'AutoApply AI · Career Operating System',
  description: 'Discover relevant jobs, tailor résumés, send application emails, and track interviews from one intelligent workspace.',
  manifest: '/manifest.json',
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster richColors position="bottom-right" />
      </body>
    </html>
  );
}
