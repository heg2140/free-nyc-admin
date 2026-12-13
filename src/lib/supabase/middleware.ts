import { createServerClient } from "@supabase/ssr";
import { supabaseConfig } from "@/lib/supabase/config";
import { NextResponse, type NextRequest } from "next/server";

// Pages anyone can open: the login screen and the OAuth return route.
const PUBLIC_PATHS = ["/login", "/auth/callback"];

function redirectTo(request: NextRequest, pathname: string, from?: NextResponse) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  const response = NextResponse.redirect(url);
  // Keep any refreshed auth cookies on the redirect.
  from?.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
  return response;
}

// Refreshes the Supabase auth session on every request and sends signed-out
// users to /login. The superadmin check lives in requireSuperadmin()
// (src/lib/auth.ts), which every admin page and server action calls; doing it
// here too gave a different answer than the pages and caused a redirect loop.
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    supabaseConfig().url,
    supabaseConfig().anonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Do not remove: this refreshes the auth token and must run before any
  // other logic that reads cookies.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.includes(pathname)) {
    return supabaseResponse;
  }

  if (!user) {
    return redirectTo(request, "/login", supabaseResponse);
  }

  return supabaseResponse;
}
