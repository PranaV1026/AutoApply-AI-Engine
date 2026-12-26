import Landing from '@/components/Landing';
import { demo } from '@/lib/server';
export const dynamic = 'force-dynamic';
export default function Page() {
  return <Landing demo={demo} />;
}
 