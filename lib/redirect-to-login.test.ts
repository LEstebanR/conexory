import { afterAll, expect, spyOn, test } from "bun:test"
import * as nextHeaders from "next/headers"
import { redirectToLogin } from "./redirect-to-login"
import { RETURN_PATH_HEADER } from "./return-path"

const headers = spyOn(nextHeaders, "headers")

afterAll(() => headers.mockRestore())

test("sends the agent to log in and back to the page they asked for", async () => {
  headers.mockResolvedValueOnce(
    new Headers({ [RETURN_PATH_HEADER]: "/dashboard/properties/abc/edit" }) as Awaited<ReturnType<typeof nextHeaders.headers>>,
  )
  await expect(redirectToLogin()).rejects.toThrow("REDIRECT:/login?redirect=%2Fdashboard%2Fproperties%2Fabc%2Fedit")
})

test("goes to plain /login without a known page", async () => {
  await expect(redirectToLogin()).rejects.toThrow("REDIRECT:/login")
})
