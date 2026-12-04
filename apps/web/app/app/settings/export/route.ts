// "Download my data": fetches the export from the API with the user's own token and hands it to the
// browser as a file. The token never reaches page scripts.
import { cookies } from 'next/headers';
import { API_URL, COOKIE } from '@/lib/api';

export async function GET() {
  const token = (await cookies()).get(COOKIE.access)?.value;
  if (!token) return new Response('Sign in first.', { status: 401 });
  const r = await fetch(`${API_URL}/v1/me/export`, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!r.ok) return new Response(r.status === 429 ? 'You can download your data 3 times an hour. Try again later.' : 'Could not prepare your data. Try again.', { status: r.status });
  return new Response(r.body, { headers: {
    'content-type': 'application/json; charset=utf-8',
    'content-disposition': r.headers.get('content-disposition') ?? 'attachment; filename="interviewly-data.json"',
    'cache-control': 'no-store',
  } });
}
