import { describe, expect, test } from "bun:test"
import { getAllPosts, getPost } from "./blog"
import {
  BLOG_POST_CTA,
  PRICING_PATH,
  addBlogUtmToToolLinks,
  blogToolClickFromHref,
  blogCtaFor,
  blogToolHref,
} from "./blog-cta"
import { FLYER_TOOL_PATH } from "./urls"

const TOP_POSTS = [
  "ficha-de-propiedad-perfecta-guia",
  "seguimiento-clientes-potenciales-sin-ser-invasivo",
  "como-compartir-propiedades-whatsapp",
  "como-fijar-precio-propiedad-colombia",
  "como-conseguir-clientes-asesor-inmobiliario-colombia",
]

describe("BLOG_POST_CTA", () => {
  test("maps every post, and only existing posts", () => {
    const slugs = getAllPosts().map((p) => p.slug).sort()
    expect(Object.keys(BLOG_POST_CTA).sort()).toEqual(slugs)
  })

  test("sends at least 8 posts to the flyer tool", () => {
    const flyerPosts = Object.values(BLOG_POST_CTA).filter((t) => t === "flyer_tool")
    expect(flyerPosts.length).toBeGreaterThanOrEqual(8)
  })
})

describe("blogCtaFor", () => {
  test("resolves the tool path for the post's target", () => {
    expect(blogCtaFor("cuantas-propiedades-portafolio-agente").path).toBe(PRICING_PATH)
    expect(blogCtaFor("guia-fotografias-propiedades").path).toBe(FLYER_TOOL_PATH)
  })
})

describe("blogToolHref", () => {
  test("tags the link with the blog source, the medium and the post slug", () => {
    expect(blogToolHref(FLYER_TOOL_PATH, "mi-post", "cta")).toBe(
      `${FLYER_TOOL_PATH}?utm_source=blog&utm_medium=cta&utm_campaign=mi-post`
    )
  })
})

describe("addBlogUtmToToolLinks", () => {
  test("adds UTM params to bare tool links and leaves other links alone", () => {
    const md = `[flyer](${FLYER_TOOL_PATH}) [planes](/precios) [post](/blog/otro) [registro](/register)`
    expect(addBlogUtmToToolLinks(md, "mi-post")).toBe(
      `[flyer](${FLYER_TOOL_PATH}?utm_source=blog&utm_medium=inline&utm_campaign=mi-post) ` +
        `[planes](/precios?utm_source=blog&utm_medium=inline&utm_campaign=mi-post) [post](/blog/otro) [registro](/register)`
    )
  })

  test("the top-impression posts link a tool inside the text", () => {
    for (const slug of TOP_POSTS) {
      const post = getPost(slug)
      if (!post) throw new Error(`missing post ${slug}`)
      expect(addBlogUtmToToolLinks(post.content, slug)).toContain(`utm_source=blog&utm_medium=inline&utm_campaign=${slug}`)
    }
  })
})

describe("blogToolClickFromHref", () => {
  test("reads the target, slug and location from a blog tool link", () => {
    expect(blogToolClickFromHref(blogToolHref(PRICING_PATH, "mi-post", "cta"))).toEqual({
      target: "pricing",
      slug: "mi-post",
      location: "cta",
    })
    expect(blogToolClickFromHref(blogToolHref(FLYER_TOOL_PATH, "mi-post", "inline"))).toEqual({
      target: "flyer_tool",
      slug: "mi-post",
      location: "inline",
    })
  })

  test("ignores links that aren't blog tool links", () => {
    expect(blogToolClickFromHref("/register")).toBeNull()
    expect(blogToolClickFromHref("/blog/otro-post")).toBeNull()
    expect(blogToolClickFromHref(FLYER_TOOL_PATH)).toBeNull()
    expect(blogToolClickFromHref(`${FLYER_TOOL_PATH}?utm_source=footer&utm_medium=cta&utm_campaign=x`)).toBeNull()
    expect(blogToolClickFromHref(`${FLYER_TOOL_PATH}?utm_source=blog&utm_medium=otro&utm_campaign=x`)).toBeNull()
    expect(blogToolClickFromHref(`${FLYER_TOOL_PATH}?utm_source=blog&utm_medium=cta`)).toBeNull()
    expect(blogToolClickFromHref("http://[")).toBeNull()
    expect(blogToolClickFromHref(`https://otro.com${FLYER_TOOL_PATH}?utm_source=blog&utm_medium=cta&utm_campaign=x`)).toBeNull()
  })
})
