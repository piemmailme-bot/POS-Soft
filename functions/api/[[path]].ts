/**
 * Standalone Cloudflare Pages Function for all /api/* routes.
 * Connects directly to Supabase — zero dependency on Vercel or external backends.
 *
 * Required Cloudflare Pages Environment Variables:
 * - SUPABASE_URL
 * - SUPABASE_ANON_KEY
 * Optional:
 * - SESSION_SECRET
 * - ALLOWED_LOGIN_EMAILS
 */
import { handleCloudflareApi } from '../../src/server/handleCloudflareApi.ts';

interface CloudflarePagesContext {
  request: Request;
  env: Record<string, unknown>;
}

export const onRequest = async (context: CloudflarePagesContext): Promise<Response> => {
  return handleCloudflareApi(context.request, context.env);
};
