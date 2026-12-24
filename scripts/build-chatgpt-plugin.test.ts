import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { McpServer } from "@modelcontextprotocol/server"
import { registerPropertyCards } from "@/lib/mcp/property-cards"
import { registerReadTools } from "@/lib/mcp/tools"
import { registerWriteTools } from "@/lib/mcp/write-tools"
import { mcpProtectedResourceMetadata } from "@/lib/oauth"
import { buildZip, loadPlugin, manifestSchema, mcpSchema, missingForReview, PLUGIN_DIR } from "./build-chatgpt-plugin"

const { manifest, mcp, files } = await loadPlugin()
const openai = manifest.extensions["com.openai"]

let tmp: string
beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), "chatgpt-plugin-"))
})
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

function registeredTools(): string[] {
  const names: string[] = []
  const server = {
    registerTool: (name: string) => names.push(name),
    registerResource: () => {},
  } as unknown as McpServer
  registerReadTools(server)
  registerWriteTools(server)
  registerPropertyCards(server)
  return names
}

describe("plugin package", () => {
  test("connects to the production MCP server with the scopes it asks for", () => {
    const saved = process.env.BETTER_AUTH_URL
    process.env.BETTER_AUTH_URL = "https://conexory.com"
    const metadata = mcpProtectedResourceMetadata("https://conexory.com")
    if (saved === undefined) delete process.env.BETTER_AUTH_URL
    else process.env.BETTER_AUTH_URL = saved

    const server = mcp.mcpServers.conexory
    const { auth } = server.extensions["com.openai"]
    const [issuer] = metadata.authorization_servers
    expect(server.url).toBe(metadata.resource)
    expect(auth.resource).toBe(metadata.resource)
    expect(auth.baseScopes).toEqual(metadata.scopes_supported)
    expect(auth.authorizationUrl).toBe(`${issuer}/oauth2/authorize`)
    expect(auth.tokenUrl).toBe(`${issuer}/oauth2/token`)
    expect(auth.registrationUrl).toBe(`${issuer}/oauth2/register`)
  })

  test("the review cases only expect tools that exist", () => {
    const tools = registeredTools()
    const expected = openai.review.test_cases.positive.flatMap((c) => c.tools_triggered.split(", "))
    expect(expected.filter((tool) => !tools.includes(tool))).toEqual([])
  })

  test("the listing doesn't mention plans or what Conexory costs", () => {
    const { interface: listing, publication } = openai
    const texts = [
      manifest.description,
      listing.shortDescription,
      listing.longDescription,
      ...listing.capabilities,
      ...listing.defaultPrompt,
      publication.release_notes,
      ...Object.values(publication.translations).flatMap((t) => [t.subtitle, t.description]),
    ].join("\n")
    expect(texts).not.toMatch(/\b(free|pro|plans?|planes|gratis|gratuit[oa]|subscriptions?|suscripci[oó]n(es)?|trial|upgrade)\b/i)
  })

  test("has no email addresses", () => {
    expect(JSON.stringify([manifest, mcp])).not.toMatch(/[\w.+-]+@[\w-]+\.\w+/)
  })
})

describe("validation", () => {
  test("rejects a subtitle over 30 characters", () => {
    const invalid = structuredClone(manifest)
    invalid.extensions["com.openai"].interface.shortDescription = "x".repeat(31)
    expect(manifestSchema.safeParse(invalid).success).toBe(false)
  })

  test("rejects credentials in the manifest and in the MCP connection", () => {
    const withCredentials = structuredClone(manifest)
    Object.assign(withCredentials.extensions["com.openai"].review, { test_credentials: { username: "x" } })
    expect(manifestSchema.safeParse(withCredentials).success).toBe(false)

    const withSecret = structuredClone(mcp)
    Object.assign(withSecret.mcpServers.conexory.extensions["com.openai"].auth.client, { clientSecret: "x" })
    expect(mcpSchema.safeParse(withSecret).success).toBe(false)
  })

  test("rejects files the plugin doesn't use", async () => {
    const dir = join(tmp, "extra-file")
    cpSync(PLUGIN_DIR, dir, { recursive: true })
    writeFileSync(join(dir, "notes.txt"), "")
    expect(loadPlugin(dir)).rejects.toThrow("notes.txt")
  })

  test("lists what is missing before the review", () => {
    const complete = structuredClone(manifest)
    complete.extensions["com.openai"].review.demo_recording_url = "https://example.com/video"
    complete.extensions["com.openai"].publication.countries = ["CO"]
    expect(missingForReview(complete)).toEqual([])

    delete complete.extensions["com.openai"].review.demo_recording_url
    delete complete.extensions["com.openai"].publication.countries
    expect(missingForReview(complete)).toHaveLength(2)
  })
})

test("the ZIP has only the plugin files, with the manifest at the root", async () => {
  const output = join(tmp, "plugin.zip")
  await buildZip(output)

  const entries = Bun.spawnSync(["unzip", "-Z1", output]).stdout.toString().trim().split("\n")
  expect(entries.sort()).toEqual(files)
  expect(entries).toContain("plugin.json")
})
