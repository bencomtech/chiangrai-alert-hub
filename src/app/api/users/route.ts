import { NextResponse } from 'next/server';
import { apiUser, handle } from '@/lib/server/guard';
import { listUsers } from '@/lib/server/users';

export const GET = handle(async () => {
  await apiUser(['admin']);
  return NextResponse.json({ users: await listUsers() });
});
