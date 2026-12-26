import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { upstream } from '@/lib/server';
async function portal(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const key = (await ctx.params).path.join('/');
  const error = (message: string, status: number) => Response.json({ error: message }, { status });
  const post = request.method === 'POST';
  if (
    !/^(?:[a-z-]+|(?:pdf|versions)\/[a-f0-9-]+|account\/(?:register|forgot|verify|reset|waitlist|config))$/.test(key) ||
    key === 'account'
  )
    return error('Unknown route.', 404);
  if (
    post &&
    (request.headers.get('origin') !== new URL(process.env.NEXTAUTH_URL!).origin ||
      !request.headers.get('content-type')?.startsWith('application/json'))
  )
    return error('Check the site address and refresh.', 403);
  if (Number(request.headers.get('content-length')) > 7600000) return error('File too large.', 413);
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  const sid = typeof token?.sid === 'string' ? token.sid : '';
  if (!sid && !key.startsWith('account/')) return error('Please sign in.', 401);
  try {
    let body: string|undefined;
    if(post){
      const stream=request.body?.getReader();
      if(!stream)return error('A JSON request is required.',400);
      const chunks:Uint8Array[]=[];
      let size=0;
      while(true){
        const {value,done}=await stream.read();
        if(done)break;
        size+=value.byteLength;
        if(size>(key==='parse'?7600000:200000)){
          await stream.cancel();
          return error('Request too large.',413);
        }
        chunks.push(value);
      }
      body=Buffer.concat(chunks).toString('utf8');
    }
    const r = await upstream(key, sid, body);
    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    for (const k of ['content-type', 'content-disposition','x-request-id'])
      if (r.headers.has(k)) headers.set(k, r.headers.get(k)!);
    return new Response(r.body, { headers, status: r.status });
  } catch {
    return error('Cannot reach the application service. Please retry.', 503);
  }
}
export { portal as GET, portal as POST };
