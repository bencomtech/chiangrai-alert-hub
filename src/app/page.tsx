import { redirect } from 'next/navigation';
import PublicDashboard from '@/components/PublicDashboard';
import { getCurrentUser } from '@/lib/server/session';

export default async function Home({ searchParams }: PageProps<'/'>) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  const report = params.report === '1';
  if (report && !user) redirect('/login?next=%2F%3Freport%3D1');
  return <PublicDashboard user={user} autoOpen={report} />;
}
