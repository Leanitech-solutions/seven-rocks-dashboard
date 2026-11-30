import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME, parseSessionCookie } from './lib/auth';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  
  const rawCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await parseSessionCookie(rawCookie);

  // Protect Admin Dashboard routes (/dashboard/*)
  if (pathname.startsWith('/dashboard')) {
    const isStaffRole = session && ['admin', 'super_admin', 'operations', 'finance'].includes(session.role);
    if (!isStaffRole) {
      const loginUrl = new URL('/', req.url);
      loginUrl.searchParams.set('error', 'unauthorized');
      return NextResponse.redirect(loginUrl);
    }

    // Department-based route protection (skip for super_admin)
    if (session.role !== 'super_admin') {
      const isOperations = session.role === 'operations' || (Array.isArray(session.department) && session.department.includes('operations'));
      const isFinance = session.role === 'finance' || (Array.isArray(session.department) && (session.department.includes('finance') || session.department.includes('billing')));
      const departments = Array.isArray(session.department) ? session.department : [];

      // Financing / Billing route: Operation Department does all except financing
      if (pathname.startsWith('/dashboard/billing')) {
        if (!isFinance) {
          return NextResponse.redirect(new URL('/dashboard', req.url));
        }
      }

      // If user is operations: they have access to all operational routes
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
        const departmentRouteMap: Record<string, string> = {
          '/dashboard/tenants': 'tenants',
          '/dashboard/notifications': 'notifications',
          '/dashboard/addons': 'addons',
          '/dashboard/housekeeping': 'housekeeping',
          '/dashboard/billing': 'billing',
        };

        for (const [route, dept] of Object.entries(departmentRouteMap)) {
          if (pathname.startsWith(route) && !departments.includes(dept)) {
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

  // If already authenticated and visiting login page ('/'), redirect to appropriate portal
  if (pathname === '/') {
    if (['admin', 'super_admin', 'operations', 'finance'].includes(session?.role as string)) {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
    if (session?.role === 'tenant') {
      return NextResponse.redirect(new URL('/portal', req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/portal/:path*', '/'],
};
