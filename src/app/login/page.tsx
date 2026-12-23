import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoadingState } from "@/components/ui/loading-state";
import { Room } from "@/components/site/page";
import { AuthForm } from "@/components/auth/auth-form";
import { getCurrentUser, oidcEnabled, sanitizeRedirectPath } from "@/lib/auth";

export const metadata = { title: "Sign in - quizza" };

function safeNext(next: string | undefined): string | undefined {
  if (!next) return undefined;
  const sanitized = sanitizeRedirectPath(next, "");
  return sanitized || undefined;
}

async function Inner({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  const dest = safeNext(next);
  const user = await getCurrentUser();
  if (user) redirect(dest ?? "/dashboard");
  return (
    <AuthForm initialError={error} next={dest} oidcAvailable={oidcEnabled()} />
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  return (
    <Room peek="wave">
        <Suspense fallback={<LoadingState label="Making yourself at home…" />}>
          <Inner searchParams={searchParams} />
        </Suspense>
    </Room>
  );
}
