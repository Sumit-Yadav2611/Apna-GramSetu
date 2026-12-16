// Vercel rewrites /api/:path* to /api/index?__gs_path=:path*.
// Accept runtimes which retain the original URL, or which expose the rewrite target.
export function restoreApiUrl(raw){
 const url=new URL(raw,'http://local.invalid');
 const routed=url.pathname==='/api/index'||url.pathname==='/api/index.js';
 let path=routed?url.searchParams.get('__gs_path'):url.pathname.slice(5);
 if(!url.pathname.startsWith('/api/')||!path||!path.split('/').every(p=>p!=='.'&&p!=='..'&&/^[A-Za-z0-9_.-]+$/.test(p)))throw Error('Invalid API path');
 url.searchParams.delete('__gs_path');
 return '/api/'+path+(url.searchParams.size?'?'+url.searchParams.toString():'');
}
