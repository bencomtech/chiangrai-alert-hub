import PublicDashboard from '@/components/PublicDashboard';
import { getCurrentUser } from '@/lib/server/session';

export default async function Home({ searchParams }: PageProps<'/'>) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  return <PublicDashboard user={user} autoOpen={params.report === '1'} />;
}
