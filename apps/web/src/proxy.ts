import { NextResponse, type NextRequest } from 'next/server';

/**
 * Coarse routing gate: sends signed-out visitors to /login and signed-in users away from it.
 * It only checks the non-secret session hint cookie; real authorisation happens in the API
 * on every request.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = request.cookies.has('pc_session');

  if (pathname === '/login') {
    return signedIn ? NextResponse.redirect(new URL('/dashboard', request.url)) : NextResponse.next();
  }
  if (!signedIn) {
    const url = new URL('/login', request.url);
    if (pathname !== '/') url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|webp)$).*)'],
};
