/**
 * Standalone Web-Standard Fetch API Handler for Cloudflare Pages Functions.
 * Connects directly to Supabase via src/db/supabaseManager.ts with ZERO
 * dependency on Vercel or Express.
 */
import {
  applyRuntimeEnv,
  ensureSupabaseReady,
  getSupabaseStatus,
  verifyLiveSupabaseConnection,
  diagnoseSupabase,
  validateSupabaseConnection,
  saveSupabaseConfig,
  disconnectSupabase,
  syncStoreToSupabase,
  refreshLocalMemoryFromSupabase,
  getBootstrapStoreData,
  getPublicBootstrapData,
  getAllProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  getAllLedger,
  addLedgerItems,
  getAllCashiers,
  createCashier,
  updateCashier,
  deleteCashier,
  unlockCashierAccount,
  isCashierLockableAccount,
  getAdminSettings,
  updateAdminSettings,
  getAllCategories,
  addCategory,
  renameCategory,
  getAllAuditLogs,
  addAuditLogEntry,
  getAllLoosePackets,
  saveLoosePacketRecord,
  updateLoosePacketStatus,
  deleteLoosePacketRecord,
  exportFullDatabaseBackup,
  exportFullDatabaseSql,
  createServerBackupSnapshot,
  listServerBackupSnapshots,
  deleteServerBackupSnapshot,
  restoreDatabaseFromBackup,
  verifyBackupRestorePassword,
  getDatabaseTablesOverview,
  getDatabaseTableRows,
  resetUserOrAdminPassword,
  getAllPurchaseTransactions,
  addPurchaseTransaction,
  getAllGstPayments,
  addGstPayment,
  deleteGstPayment,
  getAllAccountVouchers,
  addAccountVoucher,
  deleteAccountVoucher,
  pruneStoreToCategories,
  authenticateCashier,
  sanitizeCashierForClient,
  getNextInvoiceNumberFromStore,
  getAllPartyAccounts,
  upsertPartyAccount,
  deletePartyAccount,
  getAllReturnNotes,
  addReturnNote,
  deleteReturnNote,
  getAllFixedAssets,
  upsertFixedAsset,
  deleteFixedAsset,
  getAllDrawerClosings,
  addDrawerClosing,
  deleteDrawerClosing,
  verifySessionToken,
  verifyActiveMemberSession,
  isStrictlyAllowedViewerEmail,
  getPublicSupabaseAuthStatus,
  verifySupabaseGoogleAccessToken,
  UNAUTHORIZED_EXTERNAL_ACCESS_MESSAGE,
} from '../db/supabaseManager.ts';
import { getIstDateTimeStr } from '../utils/dateUtils.ts';

function isAllowedCorsOrigin(request: Request, origin: string): boolean {
  try {
    const reqUrl = new URL(request.url);
    const originUrl = new URL(origin);
    if (originUrl.origin === reqUrl.origin) return true;
    const host = originUrl.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.pages.dev') ||
      host.endsWith('.vercel.app') ||
      host.endsWith('.run.app')
    ) {
      return true;
    }
    const extraRaw =
      (typeof process !== 'undefined' && process.env?.ALLOWED_CORS_ORIGINS) || '';
    const allowedList = extraRaw
      .split(',')
      .map((s) => s.trim().replace(/\/$/, ''))
      .filter(Boolean);
    return allowedList.includes(originUrl.origin);
  } catch {
    return false;
  }
}

function buildBaseHeaders(request: Request): Headers {
  const headers = new Headers({
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, Cache-Control, Pragma, X-Restore-Password',
  });
  const origin = request.headers.get('origin');
  if (origin && isAllowedCorsOrigin(request, origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  }
  return headers;
}

function jsonResponse(
  request: Request,
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  const headers = buildBaseHeaders(request);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function textResponse(
  request: Request,
  body: string,
  status = 200,
  contentType = 'text/plain; charset=utf-8',
  extraHeaders?: Record<string, string>
): Response {
  const headers = buildBaseHeaders(request);
  headers.set('Content-Type', contentType);
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(body, { status, headers });
}

function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization');
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

async function readJsonBody(request: Request): Promise<any> {
  try {
    const text = await request.text();
    if (!text) return {};
    return JSON.parse(text);
  } catch {
    return {};
  }
}

async function requireMember(request: Request): Promise<
  | { ok: true; session: NonNullable<Awaited<ReturnType<typeof verifyActiveMemberSession>>['session']> }
  | { ok: false; response: Response }
> {
  try {
    const token = extractBearerToken(request);
    const check = await verifyActiveMemberSession(token);
    if (!check.valid || !check.session) {
      return {
        ok: false,
        response: jsonResponse(
          request,
          {
            success: false,
            forceLogout: true,
            error: check.reason || UNAUTHORIZED_EXTERNAL_ACCESS_MESSAGE,
          },
          401
        ),
      };
    }
    return { ok: true, session: check.session };
  } catch {
    return {
      ok: false,
      response: jsonResponse(
        request,
        {
          success: false,
          forceLogout: true,
          error: 'Session verification failed. Please sign in again.',
        },
        401
      ),
    };
  }
}

async function requireAdmin(request: Request): Promise<
  | { ok: true; session: NonNullable<Awaited<ReturnType<typeof verifyActiveMemberSession>>['session']> }
  | { ok: false; response: Response }
> {
  const member = await requireMember(request);
  if (!member.ok) return member;
  const isAdmin =
    member.session.role === 'System Admin' ||
    String(member.session.loginId || '').toLowerCase() === 'admin';
  if (!isAdmin) {
    return {
      ok: false,
      response: jsonResponse(
        request,
        { success: false, error: 'Forbidden: Administrator privileges required.' },
        403
      ),
    };
  }
  return member;
}

async function requireCloudActive(request: Request): Promise<Response | null> {
  const status = await verifyLiveSupabaseConnection();
  if (!status.connected) {
    return jsonResponse(
      request,
      {
        success: false,
        cloudOffline: true,
        error:
          'Cloud Storage is NOT Active. No transaction is allowed until live Cloud Database connection is restored.',
      },
      503
    );
  }
  return null;
}

export async function handleCloudflareApi(
  request: Request,
  env?: Record<string, unknown>
): Promise<Response> {
  // Inject Cloudflare Pages environment variables into process.env on every request
  applyRuntimeEnv(env);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildBaseHeaders(request) });
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/api';
  const method = request.method.toUpperCase();

  // Root health endpoints (fast, no warm-up wait)
  if (method === 'GET' && (path === '/api' || path === '/api/health' || path === '/api/status')) {
    return jsonResponse(request, {
      status: 'ok',
      runtime: 'cloudflare-pages',
      message: 'Deganga CADPFSCS POS Standalone Cloudflare API is active',
      cloudConnected: getSupabaseStatus().connected,
    });
  }

  // Ensure Supabase warm-up has completed before API routes execute
  await ensureSupabaseReady(8000);

  // ==========================================
  // AUTHENTICATION ROUTES
  // ==========================================
  if (method === 'GET' && path === '/api/auth/supabase-public-config') {
    return jsonResponse(request, await getPublicSupabaseAuthStatus());
  }

  if (method === 'POST' && path === '/api/auth/verify-google') {
    try {
      const body = await readJsonBody(request);
      const verified = await verifySupabaseGoogleAccessToken(body?.supabaseAccessToken);
      if (!verified.valid) {
        return jsonResponse(
          request,
          { authorized: false, message: verified.reason },
          verified.statusCode
        );
      }
      if (!isStrictlyAllowedViewerEmail(verified.email)) {
        return jsonResponse(
          request,
          {
            authorized: false,
            unauthorizedEmail: true,
            email: verified.email,
            message: UNAUTHORIZED_EXTERNAL_ACCESS_MESSAGE,
          },
          403
        );
      }
      return jsonResponse(request, {
        authorized: true,
        email: verified.email,
        name: verified.name || null,
        picture: verified.picture || null,
      });
    } catch (error: any) {
      return jsonResponse(
        request,
        {
          authorized: false,
          message: error?.message || 'Could not verify Google Sign-In right now. Please try again.',
        },
        500
      );
    }
  }

  if (method === 'POST' && path === '/api/auth/login') {
    try {
      const body = await readJsonBody(request);
      const { supabaseAccessToken, loginId, password, counter, mode } = body || {};
      const verifiedGoogle = await verifySupabaseGoogleAccessToken(supabaseAccessToken);
      if (!verifiedGoogle.valid) {
        return jsonResponse(
          request,
          {
            success: false,
            statusCode: verifiedGoogle.statusCode,
            requiresGoogleSignIn: true,
            message: verifiedGoogle.reason,
          },
          verifiedGoogle.statusCode
        );
      }
      if (!isStrictlyAllowedViewerEmail(verifiedGoogle.email)) {
        return jsonResponse(
          request,
          {
            success: false,
            statusCode: 403,
            unauthorizedEmail: true,
            email: verifiedGoogle.email,
            message: UNAUTHORIZED_EXTERNAL_ACCESS_MESSAGE,
          },
          403
        );
      }

      const result = await authenticateCashier({
        email: verifiedGoogle.email,
        loginId,
        password,
        counter,
        mode,
      });
      if (result.success && result.cashier) {
        await addAuditLogEntry({
          id: `audit-login-${Date.now()}`,
          timestamp: getIstDateTimeStr(),
          action: 'MEMBER_LOGIN',
          performedBy: `${result.cashier.name} (${result.cashier.email || result.cashier.loginId})`,
          details: `Signed in via Supabase-verified Google Account "${result.cashier.email}" as ${result.cashier.role} on ${result.cashier.assignedCounter}.`,
        });
      }
      return jsonResponse(request, result, result.statusCode);
    } catch (error: any) {
      return jsonResponse(
        request,
        { success: false, message: error?.message || 'Authentication failed' },
        500
      );
    }
  }

  if (method === 'POST' && path === '/api/auth/logout') {
    try {
      const token = extractBearerToken(request);
      const decoded = verifySessionToken(token);
      if (decoded?.email) {
        await addAuditLogEntry({
          id: `audit-logout-${Date.now()}`,
          timestamp: getIstDateTimeStr(),
          action: 'MEMBER_LOGOUT',
          performedBy: `${decoded.name} (${decoded.email})`,
          details: 'Signed out of POS session cleanly.',
        });
      }
    } catch {
      // ignore logout audit error
    }
    return jsonResponse(request, { success: true });
  }

  if (method === 'GET' && path === '/api/auth/session') {
    try {
      const token = extractBearerToken(request);
      const check = await verifyActiveMemberSession(token);
      if (!check.valid || !check.session) {
        return jsonResponse(
          request,
          {
            valid: false,
            forceLogout: true,
            error: check.reason || UNAUTHORIZED_EXTERNAL_ACCESS_MESSAGE,
          },
          401
        );
      }
      const session = check.session;
      const allCashiers = await getAllCashiers();
      const matched = allCashiers.find((c) => c.id === session.id);

      if (matched && matched.isActive === false) {
        return jsonResponse(
          request,
          {
            valid: false,
            forceLogout: true,
            error: 'This account has been deactivated by the Administrator.',
          },
          401
        );
      }
      if (matched && isCashierLockableAccount(matched) && matched.isLocked) {
        return jsonResponse(
          request,
          {
            valid: false,
            forceLogout: true,
            error:
              'Account locked after 3 wrong password attempts. Only System Administrator can unlock this account.',
          },
          401
        );
      }

      const safeUser = sanitizeCashierForClient({
        id: matched?.id || session.id,
        loginId: matched?.loginId || session.loginId,
        passwordHash: '********',
        name: matched?.name || session.name,
        staffCode: matched?.staffCode || session.staffCode,
        role: matched?.role || session.role,
        assignedCounter: matched?.assignedCounter || 'COUNTER-01 (KOL-NORTH)',
        email: session.email,
        isDeveloper: false,
        isActive: matched ? matched.isActive !== false : true,
        failedLoginAttempts: matched?.failedLoginAttempts || 0,
        isLocked: Boolean(matched?.isLocked),
        lockedAt: matched?.lockedAt,
        lastLogin: matched?.lastLogin,
      });

      return jsonResponse(request, { valid: true, cashier: safeUser });
    } catch {
      return jsonResponse(
        request,
        { valid: false, forceLogout: true, error: 'Session validation error.' },
        401
      );
    }
  }

  if (method === 'POST' && path === '/api/auth/reset-password') {
    const cloudErr = await requireCloudActive(request);
    if (cloudErr) return cloudErr;
    try {
      const { loginId, currentPassword, newPassword, accountType } = await readJsonBody(request);
      const result = await resetUserOrAdminPassword({
        loginId,
        currentPassword,
        newPassword,
        accountType,
      });
      return jsonResponse(
        request,
        {
          success: result.success,
          message: result.message,
          accountLocked: result.accountLocked,
          updatedCashier: result.updatedCashier,
        },
        result.statusCode
      );
    } catch (error: any) {
      return jsonResponse(
        request,
        { success: false, message: error?.message || 'Failed to reset password' },
        500
      );
    }
  }

  // ==========================================
  // SUPABASE STATUS & CONFIG ROUTES
  // ==========================================
  if (method === 'GET' && path === '/api/supabase/status') {
    const reconnect = url.searchParams.get('reconnect') === '1';
    const status = await verifyLiveSupabaseConnection({ reconnect });
    return jsonResponse(request, status);
  }

  if (method === 'POST' && path === '/api/supabase/validate') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const { url: sbUrl, key } = await readJsonBody(request);
    return jsonResponse(request, await validateSupabaseConnection(sbUrl, key));
  }

  if (method === 'POST' && path === '/api/supabase/config') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const { url: sbUrl, key } = await readJsonBody(request);
    return jsonResponse(request, { success: await saveSupabaseConfig(sbUrl, key) });
  }

  if (method === 'POST' && path === '/api/supabase/disconnect') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    return jsonResponse(request, { success: await disconnectSupabase() });
  }

  if (method === 'POST' && path === '/api/supabase/sync') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    return jsonResponse(request, await syncStoreToSupabase());
  }

  if (method === 'GET' && path === '/api/supabase/refresh') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    await refreshLocalMemoryFromSupabase({ force: true });
    return jsonResponse(request, { success: true });
  }

  if (method === 'GET' && path === '/api/public-bootstrap') {
    try {
      const payload = await getPublicBootstrapData();
      return jsonResponse(request, payload);
    } catch (error) {
      console.error('Error in /api/public-bootstrap:', error);
      return jsonResponse(request, { error: 'Failed to load public bootstrap data' }, 500);
    }
  }

  if (method === 'GET' && path === '/api/bootstrap') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    try {
      const forceRefresh =
        url.searchParams.get('sync') === '1' || url.searchParams.get('force') === '1';
      const payload = await getBootstrapStoreData({ forceRefresh });
      return jsonResponse(request, payload);
    } catch (error) {
      console.error('Error in /api/bootstrap:', error);
      return jsonResponse(request, { error: 'Failed to load workspace bootstrap data' }, 500);
    }
  }

  if (method === 'GET' && path === '/api/supabase/diagnose') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    return jsonResponse(request, await diagnoseSupabase());
  }

  // ==========================================
  // BACKUP & RESTORE ROUTES
  // ==========================================
  if (method === 'GET' && path === '/api/backup/export') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    try {
      const data = await exportFullDatabaseBackup();
      const extra: Record<string, string> = {};
      if (url.searchParams.get('download') === '1') {
        const stamp = getIstDateTimeStr().replace(/[: ]/g, '-');
        extra['Content-Disposition'] = `attachment; filename="Deganga_CADPFSCS_DB_Backup_${stamp}.json"`;
      }
      return jsonResponse(request, data, 200, extra);
    } catch {
      return jsonResponse(request, { error: 'Database export failed' }, 500);
    }
  }

  if (method === 'GET' && path === '/api/backup/export-sql') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    try {
      const sql = await exportFullDatabaseSql();
      const stamp = getIstDateTimeStr().replace(/[: ]/g, '-');
      return textResponse(request, sql, 200, 'application/sql; charset=utf-8', {
        'Content-Disposition': `attachment; filename="Deganga_CADPFSCS_DB_Backup_${stamp}.sql"`,
      });
    } catch {
      return jsonResponse(request, { error: 'SQL backup export failed' }, 500);
    }
  }

  if (method === 'GET' && path === '/api/backup/snapshots') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    try {
      const [live, snapshots] = await Promise.all([
        exportFullDatabaseBackup(),
        Promise.resolve(listServerBackupSnapshots()),
      ]);
      return jsonResponse(request, { source: live.source, counts: live.counts, snapshots });
    } catch {
      return jsonResponse(request, { error: 'Failed to load backup status' }, 500);
    }
  }

  if (method === 'POST' && path === '/api/backup/snapshot') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    try {
      const snapshot = await createServerBackupSnapshot();
      return jsonResponse(request, { success: true, snapshot }, 201);
    } catch (e: any) {
      return jsonResponse(
        request,
        { success: false, error: e?.message || 'Failed to create snapshot' },
        500
      );
    }
  }

  const snapshotMatch = path.match(/^\/api\/backup\/snapshots\/([^/]+)$/);
  if (snapshotMatch) {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const filename = decodeURIComponent(snapshotMatch[1]);
    if (method === 'DELETE') {
      const deleted = deleteServerBackupSnapshot(filename);
      if (!deleted) return jsonResponse(request, { success: false, error: 'Snapshot not found' }, 404);
      return jsonResponse(request, { success: true });
    }
    return jsonResponse(request, { error: 'Snapshot not found' }, 404);
  }

  if (method === 'POST' && path === '/api/backup/verify-restore-password') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const body = await readJsonBody(request);
    const password =
      typeof body?.password === 'string'
        ? body.password
        : String(request.headers.get('x-restore-password') || '');
    if (!verifyBackupRestorePassword(password)) {
      return jsonResponse(
        request,
        {
          success: false,
          error: 'Incorrect restore password. Backup upload remains locked.',
        },
        403
      );
    }
    return jsonResponse(request, { success: true });
  }

  if (method === 'POST' && path === '/api/backup/restore') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const cloudErr = await requireCloudActive(request);
    if (cloudErr) return cloudErr;
    try {
      const payload = await readJsonBody(request);
      const restorePassword =
        request.headers.get('x-restore-password') ||
        (typeof payload?.restorePassword === 'string' ? payload.restorePassword : '');
      if (!verifyBackupRestorePassword(restorePassword)) {
        return jsonResponse(
          request,
          {
            success: false,
            message: 'Valid restore password is required to upload and restore a database backup.',
          },
          403
        );
      }
      if (payload?.snapshotFilename) {
        return jsonResponse(
          request,
          {
            success: false,
            message: 'Local server snapshot files are disabled. All data is stored directly in Cloud Database.',
          },
          400
        );
      }
      const result = await restoreDatabaseFromBackup(payload);
      return jsonResponse(request, result, result.success ? 200 : 400);
    } catch (e: any) {
      return jsonResponse(request, { success: false, message: e?.message || 'Restore failed' }, 500);
    }
  }

  // ==========================================
  // ADMIN DB TABLES & CATEGORIES PRUNE
  // ==========================================
  if (method === 'GET' && path === '/api/admin/db-tables') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    try {
      return jsonResponse(request, await getDatabaseTablesOverview());
    } catch (e: any) {
      return jsonResponse(request, { error: e?.message || 'Failed to load database tables' }, 500);
    }
  }

  const dbTableMatch = path.match(/^\/api\/admin\/db-tables\/(.+)$/);
  if (method === 'GET' && dbTableMatch) {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    try {
      const tableName = decodeURIComponent(dbTableMatch[1]);
      const result = await getDatabaseTableRows(tableName);
      if (!result) {
        return jsonResponse(request, { error: `Table "${tableName}" is not permitted` }, 400);
      }
      if (result.error) return jsonResponse(request, result, 500);
      return jsonResponse(request, result);
    } catch (e: any) {
      return jsonResponse(request, { error: e?.message || 'Failed to load table rows' }, 500);
    }
  }

  if (method === 'POST' && path === '/api/admin/prune-categories') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const cloudErr = await requireCloudActive(request);
    if (cloudErr) return cloudErr;
    try {
      const body = await readJsonBody(request);
      const allowedCategories = Array.isArray(body?.allowedCategories)
        ? body.allowedCategories
        : ['Fertilizer', 'Pestiside'];
      return jsonResponse(request, await pruneStoreToCategories(allowedCategories));
    } catch (e: any) {
      return jsonResponse(
        request,
        { success: false, error: e?.message || 'Failed to prune categories' },
        500
      );
    }
  }

  // ==========================================
  // USER GUIDE DOWNLOAD (Lightweight edge-safe)
  // ==========================================
  if (method === 'GET' && path === '/api/user-guide/download') {
    const guideText = [
      'DEGANGA CADPFSCS LTD — SMART POS & ACCOUNTS USER GUIDE',
      '======================================================',
      '1. Sign In: Click "Continue with Google" with an authorized email, then enter Cashier/Admin ID & PIN.',
      '2. Smart POS & Billing: Scan product QR/Barcode or click items to add to cart; press F9 or Pay to settle Cash/UPI/Split/Credit.',
      '3. Inventory & Purchases: Add new products, restock existing items, record supplier bills, commission, and generate 5-per-line barcodes.',
      '4. Cash Drawer Guard & Z-Report: Cash payouts display live Cash Available in Drawer and prompt to add extra cash when needed, reported separately in Z-Report.',
      '5. Final Accounts & GST: Live Trading A/c, P&L, 2-Column Cash Book, Balance Sheet, Trial Balance, Fixed Assets, and GSTR-3B analysis.',
      'Support: 7602496460',
    ].join('\r\n');
    return textResponse(request, guideText, 200, 'text/plain; charset=utf-8', {
      'Content-Disposition': 'attachment; filename="Deganga_CADPFSCS_User_Guide.txt"',
    });
  }

  // ==========================================
  // PUBLIC READS (CASHIERS & SETTINGS)
  // ==========================================
  if (method === 'GET' && path === '/api/cashiers') {
    try {
      const data = await getAllCashiers();
      return jsonResponse(
        request,
        data
          .filter((c) => c.role !== 'Developer')
          .map((c) => {
            const safe = sanitizeCashierForClient(c);
            delete safe.email;
            delete safe.isDeveloper;
            return safe;
          })
      );
    } catch {
      return jsonResponse(request, { error: 'Failed to fetch cashiers' }, 500);
    }
  }

  if (method === 'GET' && path === '/api/settings') {
    try {
      return jsonResponse(request, await getAdminSettings());
    } catch {
      return jsonResponse(request, { error: 'Failed to fetch settings' }, 500);
    }
  }

  if (method === 'PUT' && path === '/api/settings') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const cloudErr = await requireCloudActive(request);
    if (cloudErr) return cloudErr;
    try {
      await updateAdminSettings(await readJsonBody(request));
      return jsonResponse(request, { success: true });
    } catch {
      return jsonResponse(request, { error: 'Failed to update settings' }, 500);
    }
  }

  if (method === 'POST' && path === '/api/cashiers') {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const cloudErr = await requireCloudActive(request);
    if (cloudErr) return cloudErr;
    try {
      const payload = { ...(await readJsonBody(request)) };
      if (payload.role === 'Developer') payload.role = 'POS Cashier';
      return jsonResponse(request, await createCashier(payload), 201);
    } catch {
      return jsonResponse(request, { error: 'Failed to create cashier' }, 500);
    }
  }

  const cashierUnlockMatch = path.match(/^\/api\/cashiers\/([^/]+)\/unlock$/);
  if (method === 'POST' && cashierUnlockMatch) {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const cloudErr = await requireCloudActive(request);
    if (cloudErr) return cloudErr;
    try {
      const id = decodeURIComponent(cashierUnlockMatch[1]);
      const unlockedBy = `${auth.session.name} (${auth.session.staffCode || auth.session.loginId})`;
      const result = await unlockCashierAccount(id, unlockedBy);
      return jsonResponse(request, result, result.statusCode);
    } catch {
      return jsonResponse(request, { success: false, message: 'Failed to unlock cashier account' }, 500);
    }
  }

  const cashierIdMatch = path.match(/^\/api\/cashiers\/([^/]+)$/);
  if (cashierIdMatch) {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const cloudErr = await requireCloudActive(request);
    if (cloudErr) return cloudErr;
    const id = decodeURIComponent(cashierIdMatch[1]);
    if (method === 'PUT') {
      try {
        const all = await getAllCashiers();
        const target = all.find((c) => c.id === id);
        if (target?.role === 'Developer') {
          return jsonResponse(
            request,
            { error: 'Developer account is managed exclusively via Developer Tab.' },
            403
          );
        }
        const updates = { ...(await readJsonBody(request)) };
        if (updates.role === 'Developer') delete updates.role;
        await updateCashier(id, updates);
        return jsonResponse(request, { success: true });
      } catch {
        return jsonResponse(request, { error: 'Failed to update cashier' }, 500);
      }
    }
    if (method === 'DELETE') {
      try {
        const all = await getAllCashiers();
        const target = all.find((c) => c.id === id);
        if (target?.role === 'Developer') {
          return jsonResponse(
            request,
            { error: 'Developer account cannot be removed from Admin Center.' },
            403
          );
        }
        await deleteCashier(id);
        return jsonResponse(request, { success: true });
      } catch {
        return jsonResponse(request, { error: 'Failed to delete cashier' }, 500);
      }
    }
  }

  // ==========================================
  // PRODUCTS ROUTES
  // ==========================================
  if (path === '/api/products') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    if (method === 'GET') {
      try {
        return jsonResponse(request, await getAllProducts());
      } catch {
        return jsonResponse(request, { error: 'Failed to fetch products' }, 500);
      }
    }
    if (method === 'POST') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        return jsonResponse(request, await createProduct(await readJsonBody(request)), 201);
      } catch {
        return jsonResponse(request, { error: 'Failed to create product' }, 500);
      }
    }
  }

  const productIdMatch = path.match(/^\/api\/products\/([^/]+)$/);
  if (productIdMatch) {
    const id = parseInt(decodeURIComponent(productIdMatch[1]), 10);
    if (method === 'PUT') {
      const auth = await requireMember(request);
      if (!auth.ok) return auth.response;
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        const result = await updateProduct(id, await readJsonBody(request));
        return jsonResponse(request, result, result.success ? 200 : 400);
      } catch (error: any) {
        return jsonResponse(
          request,
          { success: false, error: error?.message || 'Failed to update product' },
          500
        );
      }
    }
    if (method === 'DELETE') {
      const auth = await requireAdmin(request);
      if (!auth.ok) return auth.response;
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        await deleteProduct(id);
        return jsonResponse(request, { success: true });
      } catch {
        return jsonResponse(request, { error: 'Failed to delete product' }, 500);
      }
    }
  }

  // ==========================================
  // LEDGER ROUTES
  // ==========================================
  if (method === 'GET' && path === '/api/ledger/next-invoice') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    try {
      return jsonResponse(request, { invoiceNo: await getNextInvoiceNumberFromStore() });
    } catch {
      return jsonResponse(request, { error: 'Failed to generate next invoice number' }, 500);
    }
  }

  if (path === '/api/ledger') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    if (method === 'GET') {
      try {
        return jsonResponse(request, await getAllLedger());
      } catch {
        return jsonResponse(request, { error: 'Failed to fetch ledger' }, 500);
      }
    }
    if (method === 'POST') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        const result = await addLedgerItems(await readJsonBody(request));
        return jsonResponse(request, result, result.success ? 201 : 400);
      } catch (error: any) {
        return jsonResponse(
          request,
          { success: false, error: error?.message || 'Failed to record transaction' },
          500
        );
      }
    }
  }

  // ==========================================
  // PURCHASES ROUTES
  // ==========================================
  if (path === '/api/purchases') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    if (method === 'GET') {
      try {
        return jsonResponse(request, await getAllPurchaseTransactions());
      } catch {
        return jsonResponse(request, { error: 'Failed to fetch purchase transactions' }, 500);
      }
    }
    if (method === 'POST') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        const body = await readJsonBody(request);
        const { productName, addedQuantity, entryType } = body || {};
        const qty = Number(addedQuantity ?? 0);
        const invalidQty = entryType === 'NEW_PRODUCT' ? qty < 0 : qty <= 0;
        if (!productName || !Number.isFinite(qty) || invalidQty) {
          return jsonResponse(
            request,
            { success: false, error: 'Product name and valid added quantity are required.' },
            400
          );
        }
        return jsonResponse(request, await addPurchaseTransaction(body), 201);
      } catch (error: any) {
        return jsonResponse(
          request,
          { success: false, error: error?.message || 'Failed to record purchase transaction' },
          500
        );
      }
    }
  }

  // ==========================================
  // GST PAYMENTS ROUTES
  // ==========================================
  if (path === '/api/gst-payments') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    if (method === 'GET') {
      try {
        return jsonResponse(request, await getAllGstPayments());
      } catch {
        return jsonResponse(request, { error: 'Failed to fetch govt GST payments' }, 500);
      }
    }
    if (method === 'POST') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        const body = await readJsonBody(request);
        const total =
          Number(body?.cgstPaid || 0) +
          Number(body?.sgstPaid || 0) +
          Number(body?.interestOrFee || 0);
        if (!Number.isFinite(total) || total <= 0) {
          return jsonResponse(
            request,
            {
              success: false,
              error: 'Valid CGST, SGST, or fee payment amount greater than 0 is required.',
            },
            400
          );
        }
        return jsonResponse(request, await addGstPayment(body), 201);
      } catch (error: any) {
        return jsonResponse(
          request,
          { success: false, error: error?.message || 'Failed to save govt GST payment' },
          500
        );
      }
    }
  }

  const gstIdMatch = path.match(/^\/api\/gst-payments\/([^/]+)$/);
  if (method === 'DELETE' && gstIdMatch) {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const offline = await requireCloudActive(request);
    if (offline) return offline;
    try {
      await deleteGstPayment(decodeURIComponent(gstIdMatch[1]));
      return jsonResponse(request, { success: true });
    } catch {
      return jsonResponse(request, { error: 'Failed to delete govt GST payment' }, 500);
    }
  }

  // ==========================================
  // ACCOUNT VOUCHERS ROUTES
  // ==========================================
  if (path === '/api/account-vouchers') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    if (method === 'GET') {
      try {
        return jsonResponse(request, await getAllAccountVouchers());
      } catch {
        return jsonResponse(request, { error: 'Failed to fetch account vouchers' }, 500);
      }
    }
    if (method === 'POST') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        const body = await readJsonBody(request);
        const numAmt = Number(body?.amount ?? 0);
        if (!body?.ledgerHead || !String(body.ledgerHead).trim() || !Number.isFinite(numAmt) || numAmt <= 0) {
          return jsonResponse(
            request,
            { success: false, error: 'Valid ledger head and voucher amount greater than 0 are required.' },
            400
          );
        }
        return jsonResponse(request, await addAccountVoucher(body), 201);
      } catch (error: any) {
        return jsonResponse(
          request,
          { success: false, error: error?.message || 'Failed to save account voucher' },
          500
        );
      }
    }
  }

  const voucherIdMatch = path.match(/^\/api\/account-vouchers\/([^/]+)$/);
  if (method === 'DELETE' && voucherIdMatch) {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const offline = await requireCloudActive(request);
    if (offline) return offline;
    try {
      await deleteAccountVoucher(decodeURIComponent(voucherIdMatch[1]));
      return jsonResponse(request, { success: true });
    } catch {
      return jsonResponse(request, { error: 'Failed to delete account voucher' }, 500);
    }
  }

  // ==========================================
  // PARTIES ROUTES
  // ==========================================
  if (path === '/api/parties') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    if (method === 'GET') {
      try {
        return jsonResponse(request, await getAllPartyAccounts());
      } catch {
        return jsonResponse(request, { error: 'Failed to fetch party accounts' }, 500);
      }
    }
    if (method === 'POST') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        const body = await readJsonBody(request);
        if (!body?.name || !String(body.name).trim()) {
          return jsonResponse(request, { success: false, error: 'Party / Company name is required.' }, 400);
        }
        return jsonResponse(request, await upsertPartyAccount(body), 201);
      } catch (error: any) {
        return jsonResponse(
          request,
          { success: false, error: error?.message || 'Failed to save party account' },
          Number(error?.statusCode) || 500
        );
      }
    }
  }

  const partyIdMatch = path.match(/^\/api\/parties\/([^/]+)$/);
  if (method === 'DELETE' && partyIdMatch) {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const offline = await requireCloudActive(request);
    if (offline) return offline;
    try {
      await deletePartyAccount(decodeURIComponent(partyIdMatch[1]));
      return jsonResponse(request, { success: true });
    } catch (error: any) {
      return jsonResponse(
        request,
        { success: false, error: error?.message || 'Failed to delete party account' },
        Number(error?.statusCode) || 500
      );
    }
  }

  // ==========================================
  // RETURN NOTES ROUTES
  // ==========================================
  if (path === '/api/return-notes') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    if (method === 'GET') {
      try {
        return jsonResponse(request, await getAllReturnNotes());
      } catch {
        return jsonResponse(request, { error: 'Failed to fetch return notes' }, 500);
      }
    }
    if (method === 'POST') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        const body = await readJsonBody(request);
        if (Number(body?.quantity || 0) <= 0 || Number(body?.totalAmount || 0) <= 0) {
          return jsonResponse(
            request,
            { success: false, error: 'Quantity and amount must be greater than 0.' },
            400
          );
        }
        return jsonResponse(request, await addReturnNote(body), 201);
      } catch (error: any) {
        return jsonResponse(
          request,
          { success: false, error: error?.message || 'Failed to save return note' },
          500
        );
      }
    }
  }

  const returnIdMatch = path.match(/^\/api\/return-notes\/([^/]+)$/);
  if (method === 'DELETE' && returnIdMatch) {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const offline = await requireCloudActive(request);
    if (offline) return offline;
    try {
      await deleteReturnNote(decodeURIComponent(returnIdMatch[1]));
      return jsonResponse(request, { success: true });
    } catch {
      return jsonResponse(request, { error: 'Failed to delete return note' }, 500);
    }
  }

  // ==========================================
  // FIXED ASSETS ROUTES
  // ==========================================
  if (path === '/api/fixed-assets') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    if (method === 'GET') {
      try {
        return jsonResponse(request, await getAllFixedAssets());
      } catch {
        return jsonResponse(request, { error: 'Failed to fetch fixed assets' }, 500);
      }
    }
    if (method === 'POST') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        const body = await readJsonBody(request);
        const cost = Number(body?.costValue ?? body?.purchaseCost ?? 0);
        if (!body?.assetName || cost <= 0) {
          return jsonResponse(
            request,
            { success: false, error: 'Asset name and cost value are required.' },
            400
          );
        }
        return jsonResponse(request, await upsertFixedAsset(body), 201);
      } catch (error: any) {
        return jsonResponse(
          request,
          { success: false, error: error?.message || 'Failed to save fixed asset' },
          500
        );
      }
    }
  }

  const assetIdMatch = path.match(/^\/api\/fixed-assets\/([^/]+)$/);
  if (assetIdMatch) {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    const offline = await requireCloudActive(request);
    if (offline) return offline;
    const id = decodeURIComponent(assetIdMatch[1]);
    if (method === 'PUT') {
      try {
        const body = await readJsonBody(request);
        const cost = Number(body?.costValue ?? body?.purchaseCost ?? 0);
        if (!body?.assetName || cost <= 0) {
          return jsonResponse(
            request,
            { success: false, error: 'Asset name and cost value are required.' },
            400
          );
        }
        return jsonResponse(request, await upsertFixedAsset({ ...body, id }));
      } catch (error: any) {
        return jsonResponse(
          request,
          { success: false, error: error?.message || 'Failed to update fixed asset' },
          500
        );
      }
    }
    if (method === 'DELETE') {
      try {
        await deleteFixedAsset(id);
        return jsonResponse(request, { success: true });
      } catch {
        return jsonResponse(request, { error: 'Failed to delete fixed asset' }, 500);
      }
    }
  }

  // ==========================================
  // DRAWER CLOSINGS (Z-REPORT) ROUTES
  // ==========================================
  if (path === '/api/drawer-closings') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    if (method === 'GET') {
      try {
        return jsonResponse(request, await getAllDrawerClosings());
      } catch {
        return jsonResponse(request, { error: 'Failed to fetch drawer closings' }, 500);
      }
    }
    if (method === 'POST') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        return jsonResponse(request, await addDrawerClosing(await readJsonBody(request)), 201);
      } catch (error: any) {
        return jsonResponse(
          request,
          { success: false, error: error?.message || 'Failed to save drawer closing' },
          500
        );
      }
    }
  }

  const drawerIdMatch = path.match(/^\/api\/drawer-closings\/([^/]+)$/);
  if (method === 'DELETE' && drawerIdMatch) {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;
    const offline = await requireCloudActive(request);
    if (offline) return offline;
    try {
      await deleteDrawerClosing(decodeURIComponent(drawerIdMatch[1]));
      return jsonResponse(request, { success: true });
    } catch {
      return jsonResponse(request, { error: 'Failed to delete drawer closing' }, 500);
    }
  }

  // ==========================================
  // CATEGORIES, AUDIT LOGS & LOOSE PACKETS
  // ==========================================
  if (path === '/api/categories') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    if (method === 'GET') {
      try {
        return jsonResponse(request, await getAllCategories());
      } catch {
        return jsonResponse(request, { error: 'Failed to fetch categories' }, 500);
      }
    }
    if (method === 'POST') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        const body = await readJsonBody(request);
        await addCategory(body?.name);
        return jsonResponse(request, { success: true }, 201);
      } catch {
        return jsonResponse(request, { error: 'Failed to add category' }, 500);
      }
    }
    if (method === 'PUT') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        const body = await readJsonBody(request);
        await renameCategory(body?.oldName, body?.newName);
        return jsonResponse(request, { success: true });
      } catch {
        return jsonResponse(request, { error: 'Failed to rename category' }, 500);
      }
    }
  }

  if (path === '/api/audit-logs') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    if (method === 'GET') {
      try {
        return jsonResponse(request, await getAllAuditLogs());
      } catch {
        return jsonResponse(request, { error: 'Failed to fetch audit logs' }, 500);
      }
    }
    if (method === 'POST') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        await addAuditLogEntry(await readJsonBody(request));
        return jsonResponse(request, { success: true }, 201);
      } catch {
        return jsonResponse(request, { error: 'Failed to save audit log' }, 500);
      }
    }
  }

  if (path === '/api/loose-packets') {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    if (method === 'GET') {
      try {
        return jsonResponse(request, await getAllLoosePackets());
      } catch {
        return jsonResponse(request, { error: 'Failed to fetch loose packets' }, 500);
      }
    }
    if (method === 'POST') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        const body = await readJsonBody(request);
        const packets = Array.isArray(body) ? body : [body];
        const errors: unknown[] = [];
        for (const pk of packets) {
          const result = await saveLoosePacketRecord(pk);
          if (!result.success) errors.push(result.error);
        }
        if (errors.length > 0) {
          return jsonResponse(
            request,
            { success: false, error: 'Failed to save some loose packets', errors },
            400
          );
        }
        return jsonResponse(request, { success: true }, 201);
      } catch {
        return jsonResponse(request, { error: 'Failed to save loose packet' }, 500);
      }
    }
  }

  const looseIdMatch = path.match(/^\/api\/loose-packets\/([^/]+)$/);
  if (looseIdMatch) {
    const auth = await requireMember(request);
    if (!auth.ok) return auth.response;
    const param = decodeURIComponent(looseIdMatch[1]);
    if (method === 'PUT') {
      const offline = await requireCloudActive(request);
      if (offline) return offline;
      try {
        const { status, soldAtInvoiceNo, soldDate } = await readJsonBody(request);
        await updateLoosePacketStatus(param, status, soldAtInvoiceNo, soldDate);
        return jsonResponse(request, { success: true });
      } catch {
        return jsonResponse(request, { error: 'Failed to update loose packet' }, 500);
      }
    }
    if (method === 'DELETE') {
      try {
        await deleteLoosePacketRecord(param);
        return jsonResponse(request, { success: true });
      } catch {
        return jsonResponse(request, { error: 'Failed to delete loose packet' }, 500);
      }
    }
  }

  return jsonResponse(request, { success: false, error: 'API endpoint not found' }, 404);
}
