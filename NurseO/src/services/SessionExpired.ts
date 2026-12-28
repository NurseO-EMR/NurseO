import { TRPCClientError } from "@trpc/client";
import { signOut } from "next-auth/react";
import type { AppRouter } from "~/server/api/root";

/** Checks if a request failed because the user is no longer signed in. If so, it clears the old session from the browser,
 * otherwise the sign in page thinks the user is still signed in and sends them right back */
export async function handleSessionExpired(error: unknown) {
    const isExpired = error instanceof TRPCClientError && (error as TRPCClientError<AppRouter>).data?.code === "UNAUTHORIZED"
    if (isExpired) await signOut({ redirect: false })
    return isExpired
}
