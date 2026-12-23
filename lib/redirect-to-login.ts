import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { RETURN_PATH_HEADER, withReturnPath } from "@/lib/return-path"

// Layouts and pages can't read the current URL, so proxy.ts passes it in a header.
export async function redirectToLogin(): Promise<never> {
  redirect(withReturnPath("/login", (await headers()).get(RETURN_PATH_HEADER)))
}
