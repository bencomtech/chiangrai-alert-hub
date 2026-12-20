import { pageUser } from '@/lib/server/guard';

export default async function Layout({ children }: LayoutProps<'/war-room'>) {
  await pageUser(['admin']);
  return children;
}
