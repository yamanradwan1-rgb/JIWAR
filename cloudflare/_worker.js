export default {
  async fetch(request, env) {
    const headers = {'Cache-Control':'private, no-store', 'X-Robots-Tag':'noindex, nofollow, noarchive'};
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', {status:405, headers});
    // Removed from the client-facing build, including direct legacy links.
    let pathname;
    try { pathname = decodeURIComponent(new URL(request.url).pathname); }
    catch { return new Response('Not found', {status:404, headers}); }
    if (/^\/(?:admin|hq)(?:\/|$)/i.test(pathname) || /^\/assets\/admin-/i.test(pathname)) {
      return new Response('Not found', {status:404, headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
    }
    const safeHeaders = new Headers(request.headers);safeHeaders.delete('Authorization');
    const response = await env.ASSETS.fetch(new Request(request,{headers:safeHeaders}));
    const out = new Response(response.body, response);
    for (const [key,value] of Object.entries(headers)) out.headers.set(key,value);
    return out;
  }
};