import { pageUser } from '@/lib/server/guard';

export default async function Layout({ children }: LayoutProps<'/officer'>) {
  await pageUser(['officer', 'admin']);
  return children;
}
