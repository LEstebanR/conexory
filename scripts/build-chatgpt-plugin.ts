import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import sharp from "sharp"
import { z } from "zod"

export const PLUGIN_DIR = resolve(import.meta.dir, "../plugins/chatgpt")
export const ZIP_PATH = resolve(import.meta.dir, "../build/conexory-chatgpt-plugin.zip")

const MAX_IMAGE_BYTES = 5 * 1024 * 1024

// Limits for the public directory, stricter than the ones applied on upload:
// https://developers.openai.com/plugins/deploy/submission-errors
const line = (max: number) =>
  z
    .string()
    .max(max)
    .regex(/^\S(.*\S)?$/, "must be one line without outer spaces")
const paragraphs = z.string().trim().min(1).max(4000)
const httpsUrl = z.url({ protocol: /^https$/ }).max(1024)
const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/)
const assetPath = z.string().regex(/^\.\/assets\/[\w-]+\.png$/)

const testCase = z.strictObject({ description: paragraphs, prompt: paragraphs, expected_behavior: paragraphs })

// Strict objects: the portal rejects credentials in the ZIP, and an unknown key
// is how one would get in.
export const manifestSchema = z.strictObject({
  $schema: z.literal("https://agent-plugins.org/schemas/1.0.0/plugin.schema.json"),
  name: z.string().max(64).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  version: z.string().max(64).regex(/^\d+\.\d+\.\d+$/),
  description: paragraphs,
  author: z.strictObject({ name: line(120), url: httpsUrl }),
  homepage: httpsUrl,
  keywords: z.array(line(120)).max(25),
  extensions: z.strictObject({
    "com.openai": z.strictObject({
      interface: z.strictObject({
        displayName: line(30),
        shortDescription: line(30),
        longDescription: paragraphs,
        developerName: line(80),
        category: z.enum([
          "Productivity",
          "Creativity",
          "Developer Tools",
          "Business & Operations",
          "Data & Analytics",
          "Communication",
          "Education & Research",
          "Security",
          "Finance",
          "Healthcare",
          "Travel",
          "Entertainment",
          "Other",
        ]),
        capabilities: z.array(line(120)).max(20),
        websiteURL: httpsUrl,
        supportURL: httpsUrl,
        privacyPolicyURL: httpsUrl,
        termsOfServiceURL: httpsUrl,
        defaultPrompt: z.array(line(128)).max(3),
        brandColor: color,
        brandColorDark: color,
        composerIcon: assetPath,
        composerIconDark: assetPath,
        logo: assetPath,
      }),
      review: z.strictObject({
        test_cases: z.strictObject({
          positive: z.array(testCase.extend({ tools_triggered: line(500) })).length(5),
          negative: z.array(testCase).length(3),
        }),
        demo_recording_url: httpsUrl.optional(),
        commerce: z.boolean(),
        commerce_description: paragraphs,
      }),
      publication: z.strictObject({
        countries: z.array(z.string().regex(/^[A-Z]{2}$/)).optional(),
        release_notes: paragraphs,
        translations: z.record(z.string().min(1), z.strictObject({ subtitle: line(30), description: paragraphs })),
      }),
    }),
  }),
})

export const mcpSchema = z.strictObject({
  $schema: z.literal("https://agent-plugins.org/schemas/1.0.0/mcp.schema.json"),
  mcpServers: z.strictObject({
    conexory: z.strictObject({
      type: z.literal("streamable-http"),
      url: httpsUrl,
      extensions: z.strictObject({
        "com.openai": z.strictObject({
          auth: z.strictObject({
            type: z.literal("oauth"),
            authorizationUrl: httpsUrl,
            tokenUrl: httpsUrl,
            registrationUrl: httpsUrl,
            resource: httpsUrl,
            baseScopes: z.array(z.string().min(1)),
            client: z.strictObject({ mode: z.literal("dcr") }),
          }),
        }),
      }),
    }),
  }),
})

export type PluginManifest = z.infer<typeof manifestSchema>

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"))
}

async function checkImage(path: string) {
  const bytes = readFileSync(path)
  const { format, width, height } = await sharp(bytes).metadata()
  if (format !== "png" || width !== height || width < 48 || width > 4096 || bytes.length > MAX_IMAGE_BYTES) {
    throw new Error(`${path}: must be a square PNG of 48 to 4096 px and at most 5 MiB`)
  }
}

export async function loadPlugin(dir = PLUGIN_DIR) {
  const manifest = manifestSchema.parse(readJson(join(dir, "plugin.json")))
  const mcp = mcpSchema.parse(readJson(join(dir, "mcp.json")))

  const { composerIcon, composerIconDark, logo } = manifest.extensions["com.openai"].interface
  const images = [...new Set([composerIcon, composerIconDark, logo])].map((path) => path.slice(2))
  for (const image of images) await checkImage(join(dir, image))

  const files = ["plugin.json", "mcp.json", ...images].sort()
  const found = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory() && entry.name !== ".DS_Store")
    .map((entry) => join(entry.parentPath, entry.name).slice(dir.length + 1))
  const unexpected = found.filter((file) => !files.includes(file))
  if (unexpected.length > 0) throw new Error(`Files the plugin does not use: ${unexpected.join(", ")}`)

  return { manifest, mcp, files }
}

export function missingForReview(manifest: PluginManifest): string[] {
  const { review, publication } = manifest.extensions["com.openai"]
  return [
    ...(review.demo_recording_url ? [] : ["review.demo_recording_url (link del video)"]),
    ...(publication.countries ? [] : ["publication.countries (países; [] para todos)"]),
  ]
}

export async function buildZip(output = ZIP_PATH, dir = PLUGIN_DIR) {
  const plugin = await loadPlugin(dir)
  mkdirSync(dirname(output), { recursive: true })
  rmSync(output, { force: true })
  const zip = Bun.spawnSync(["zip", "-q", "-X", output, ...plugin.files], { cwd: dir })
  if (!zip.success) throw new Error(`zip failed: ${zip.stderr.toString()}`)
  return plugin
}

if (import.meta.main) {
  const { manifest, files } = await buildZip()
  console.log(`${ZIP_PATH}\n${files.map((file) => `  ${file}`).join("\n")}`)
  const missing = missingForReview(manifest)
  if (missing.length > 0) console.warn(`Falta antes de enviar a revisión:\n${missing.map((m) => `  ${m}`).join("\n")}`)
}
