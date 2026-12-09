import { env } from 'cloudflare:workers';
import { handleRequest } from '../../../../rust/worker.mjs';
export const dynamic = 'force-dynamic';
const handle = (request: Request) => handleRequest(request, env);
export const GET = handle;
export const POST = handle;
export const OPTIONS = handle;
