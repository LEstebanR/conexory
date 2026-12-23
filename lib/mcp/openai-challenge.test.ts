import { afterEach, expect, test } from "bun:test"
import { openaiChallengeResponse } from "./openai-challenge"

const original = process.env.OPENAI_APPS_CHALLENGE_TOKEN

afterEach(() => {
  if (original === undefined) delete process.env.OPENAI_APPS_CHALLENGE_TOKEN
  else process.env.OPENAI_APPS_CHALLENGE_TOKEN = original
})

test("answers only the token, as plain text", async () => {
  process.env.OPENAI_APPS_CHALLENGE_TOKEN = " token-123\n"
  const res = openaiChallengeResponse()
  expect(res.status).toBe(200)
  expect(res.headers.get("content-type")).toStartWith("text/plain")
  expect(await res.text()).toBe("token-123")
})

test("answers 404 when the variable is missing or empty", () => {
  delete process.env.OPENAI_APPS_CHALLENGE_TOKEN
  expect(openaiChallengeResponse().status).toBe(404)
  process.env.OPENAI_APPS_CHALLENGE_TOKEN = ""
  expect(openaiChallengeResponse().status).toBe(404)
})
