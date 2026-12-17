import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME, parseSessionCookie } from './lib/auth';

const PUBLIC_API_EXACT = new Set([
  '/api/login',
  '/api/logout',
  '/api/register',
  '/api/onboard',
  '/api/health',
  '/api/retention',
]);

const PUBLIC_API_PREFIXES = ['/api/auth/'];

function isPublicApiRequest(req: NextRequest, pathname: string): boolean {
  if (PUBLIC_API_EXACT.has(pathname)) return true;
  if (PUBLIC_API_PREFIXES.some(prefix => pathname.startsWith(prefix))) return true;
  // Public read-only access to property Terms & Policies for login/onboarding/portal
  if (pathname === '/api/policies' && req.method === 'GET') return true;
  // Cron endpoint authenticates via Bearer CRON_SECRET header (or staff session)
  if (pathname.startsWith('/api/cron/') && req.headers.get('authorization')?.startsWith('Bearer ')) {
    return true;
  }
  return false;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isSameOriginMutation(req: NextRequest): boolean {
  const host = req.headers.get('host') || req.nextUrl.host;
  const origin = req.headers.get('origin');
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  const referer = req.headers.get('referer');
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }
  return true;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  
  const rawCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await parseSessionCookie(rawCookie);

  // Centralized deny-by-default & CSRF protection for all /api/* routes
  if (pathname.startsWith('/api/')) {
    const isCronBearer = pathname.startsWith('/api/cron/') && req.headers.get('authorization')?.startsWith('Bearer ');
    if (MUTATING_METHODS.has(req.method) && !isCronBearer && !isSameOriginMutation(req)) {
      return NextResponse.json(
        { error: 'Forbidden: Cross-site request blocked (CSRF)' },
        { status: 403 }
      );
    }

    if (!isPublicApiRequest(req, pathname) && !session) {
      return NextResponse.json(
        { error: 'Unauthorized: Authentication required' },
        { status: 401 }
      );
    }
    return NextResponse.next();
  }

  // Protect Admin & Staff Dashboard routes (/dashboard/*)
  if (pathname.startsWith('/dashboard')) {
    const isStaffRole = session && ['admin', 'super_admin', 'operations', 'finance', 'staff'].includes(session.role);
    if (!isStaffRole) {
      const loginUrl = new URL('/staff-login', req.url);
      loginUrl.searchParams.set('error', 'unauthorized');
      return NextResponse.redirect(loginUrl);
    }

    // All authenticated staff roles may read internal usage documentation
    if (pathname === '/dashboard/docs' || pathname.startsWith('/dashboard/docs/')) {
      return NextResponse.next();
    }

    // Department & role-based route protection (skip for super_admin)
    if (session.role !== 'super_admin') {
      const isLimitedStaff = session.role === 'staff';
      const isOperations = session.role === 'operations' || (Array.isArray(session.department) && session.department.includes('operations'));
      const isFinance = session.role === 'finance' || (Array.isArray(session.department) && (session.department.includes('finance') || session.department.includes('billing')));
      const departments = Array.isArray(session.department) ? session.department : [];

      // Dedicated restricted Staff tier: Dashboard Overview, Housekeeping/Maintenance & Add-ons only
      if (isLimitedStaff) {
        const staffAllowed = ['/dashboard', '/dashboard/housekeeping', '/dashboard/addons'];
        const isAllowed = staffAllowed.some(r => pathname === r || (r !== '/dashboard' && pathname.startsWith(r + '/')));
        if (!isAllowed) {
          return NextResponse.redirect(new URL('/dashboard', req.url));
        }
        return NextResponse.next();
      }

      // Financing / Billing route: Operation Department does all except financing
      if (pathname.startsWith('/dashboard/billing') && !isFinance) {
        return NextResponse.redirect(new URL('/dashboard', req.url));
      }

      // If user is operations: they have access to all operational routes except billing
      if (isOperations) {
        if (pathname.startsWith('/dashboard/billing') && !isFinance) {
          return NextResponse.redirect(new URL('/dashboard', req.url));
        }
      } else if (isFinance && session.role === 'finance') {
        const financeAllowed = ['/dashboard/billing', '/dashboard/documents', '/dashboard', '/dashboard/verification', '/dashboard/admins'];
        const isAllowed = financeAllowed.some(r => pathname === r || pathname.startsWith(r + '/'));
        if (!isAllowed) {
          return NextResponse.redirect(new URL('/dashboard/billing', req.url));
        }
      } else {
        // Custom 'admin' role: require explicit department grants for all sub-routes
        if (!departments.length && pathname !== '/dashboard') {
          return NextResponse.redirect(new URL('/dashboard', req.url));
        }

        const departmentRouteMap: Array<[string, string[]]> = [
          ['/dashboard/tenants', ['tenants']],
          ['/dashboard/verification', ['tenants']],
          ['/dashboard/documents', ['operations', 'tenants', 'addons', 'finance']],
          ['/dashboard/notifications', ['notifications']],
          ['/dashboard/addons', ['addons']],
          ['/dashboard/housekeeping', ['housekeeping', 'maintenance']],
          ['/dashboard/billing', ['billing', 'finance']],
          ['/dashboard/admins', ['operations', 'finance']],
          ['/dashboard/settings', ['operations']],
        ];

        for (const [route, allowedDepts] of departmentRouteMap) {
          if (pathname.startsWith(route) && !allowedDepts.some(d => departments.includes(d))) {
            return NextResponse.redirect(new URL('/dashboard', req.url));
          }
        }
      }
    }
  }

  // Protect Resident Portal routes (/portal/*)
  if (pathname.startsWith('/portal')) {
    if (!session || session.role !== 'tenant') {
      const loginUrl = new URL('/', req.url);
      loginUrl.searchParams.set('error', 'unauthorized');
      return NextResponse.redirect(loginUrl);
    }
  }

  // If already authenticated and visiting resident login page ('/') or staff login page ('/staff-login')
  if (pathname === '/') {
    if (['admin', 'super_admin', 'operations', 'finance', 'staff'].includes(session?.role as string)) {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
    if (session?.role === 'tenant') {
      return NextResponse.redirect(new URL('/portal', req.url));
    }
  }

  if (pathname === '/staff-login') {
    if (['admin', 'super_admin', 'operations', 'finance', 'staff'].includes(session?.role as string)) {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/portal/:path*', '/api/:path*', '/', '/staff-login'],
};
