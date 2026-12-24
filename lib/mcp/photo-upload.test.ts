import { afterAll, afterEach, beforeAll, describe, expect, setSystemTime, test } from "bun:test"
import type { ServerContext } from "@modelcontextprotocol/server"
import { SignJWT } from "jose"
import {
  createPendingPhotoCodec,
  createUploadUrl,
  MAX_UPLOAD_BYTES,
  type PendingPhoto,
  UPLOAD_PATH,
  verifyUploadTicket,
} from "./photo-upload"

const realSecret = process.env.BETTER_AUTH_SECRET

beforeAll(() => {
  process.env.BETTER_AUTH_SECRET = "test-secret"
})

afterEach(() => {
  setSystemTime()
})

afterAll(() => {
  if (realSecret === undefined) delete process.env.BETTER_AUTH_SECRET
  else process.env.BETTER_AUTH_SECRET = realSecret
})

const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000)

describe("upload URL", () => {
  const ticket = { uploadId: crypto.randomUUID(), userId: "u1", size: 1000 }
  const tokenFor = async () => (await createUploadUrl(ticket)).split("/").at(-1)!

  test("carries a ticket that verifies back to the same upload", async () => {
    expect(new URL(await createUploadUrl(ticket)).pathname).toStartWith(`${UPLOAD_PATH}/`)
    expect(await verifyUploadTicket(await tokenFor())).toEqual(ticket)
  })

  test("lasts more than the 20 minutes Claude asks for, then expires", async () => {
    const token = await tokenFor()
    setSystemTime(minutesFromNow(25))
    expect(await verifyUploadTicket(token)).toEqual(ticket)
    setSystemTime(minutesFromNow(10))
    expect(await verifyUploadTicket(token)).toBeNull()
  })

  test("rejects an altered ticket", async () => {
    const [header, , signature] = (await tokenFor()).split(".")
    const payload = Buffer.from(
      JSON.stringify({ ...ticket, userId: "u2", aud: "mcp-photo-upload", exp: Date.now() }),
    ).toString("base64url")
    expect(await verifyUploadTicket(`${header}.${payload}.${signature}`)).toBeNull()
    expect(await verifyUploadTicket("garbage")).toBeNull()
  })

  test("rejects a token signed directly with the auth secret", async () => {
    const token = await new SignJWT(ticket)
      .setProtectedHeader({ alg: "HS256" })
      .setAudience("mcp-photo-upload")
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode("test-secret"))
    expect(await verifyUploadTicket(token)).toBeNull()
  })

  test("is never issued for a photo over the limit", async () => {
    await expect(createUploadUrl({ ...ticket, size: MAX_UPLOAD_BYTES + 1 })).rejects.toThrow()
  })

  test("fails loudly without a secret", async () => {
    delete process.env.BETTER_AUTH_SECRET
    try {
      await expect(createUploadUrl(ticket)).rejects.toThrow("BETTER_AUTH_SECRET")
    } finally {
      process.env.BETTER_AUTH_SECRET = "test-secret"
    }
  })
})

describe("pending photo state", () => {
  const pending: PendingPhoto = {
    uploadId: crypto.randomUUID(),
    propertyId: "p1",
    fileId: "file-1",
    size: 1000,
    setAsCover: false,
  }
  const as = (userId: string | undefined, clientId = "claude") =>
    ({ http: { authInfo: { token: "t", clientId, scopes: [], extra: { userId } } } }) as unknown as ServerContext

  test("comes back intact for the same user and app", async () => {
    const codec = createPendingPhotoCodec()
    expect(await codec.verify(await codec.mint(pending, as("u1")), as("u1"))).toEqual(pending)
  })

  test("is rejected for another user, another app or an anonymous request", async () => {
    const codec = createPendingPhotoCodec()
    const state = await codec.mint(pending, as("u1"))
    await expect(codec.verify(state, as("u2"))).rejects.toThrow()
    await expect(codec.verify(state, as("u1", "other"))).rejects.toThrow()
    await expect(codec.verify(state, as(undefined))).rejects.toThrow()
  })

  test("is rejected when altered or expired", async () => {
    const codec = createPendingPhotoCodec()
    const state = await codec.mint(pending, as("u1"))
    const [version, body, mac] = state.split(".")
    const forged = Buffer.from(
      Buffer.from(body, "base64url").toString().replace('"p1"', '"p2"'),
    ).toString("base64url")
    await expect(codec.verify([version, forged, mac].join("."), as("u1"))).rejects.toThrow()
    setSystemTime(minutesFromNow(31))
    await expect(codec.verify(state, as("u1"))).rejects.toThrow()
  })
})
