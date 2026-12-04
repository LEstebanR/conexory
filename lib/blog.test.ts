import { describe, test, expect } from "bun:test"
import { getAllPosts, getRelatedPosts, getPost, postLastModified } from "./blog"

describe("getAllPosts", () => {
  test("returns posts with the expected shape", () => {
    const posts = getAllPosts()
    expect(posts.length).toBeGreaterThan(0)
    for (const post of posts) {
      expect(typeof post.slug).toBe("string")
      expect(typeof post.title).toBe("string")
      expect(typeof post.date).toBe("string")
      expect(typeof post.description).toBe("string")
      expect(Array.isArray(post.tags)).toBe(true)
      expect(post.readingTime).toBeGreaterThanOrEqual(1)
    }
  })

  test("sorts posts by date, most recent first", () => {
    const dates = getAllPosts().map((p) => p.date)
    const sortedDescending = [...dates].sort((a, b) => (a < b ? 1 : -1))
    expect(dates).toEqual(sortedDescending)
  })
})

describe("getRelatedPosts", () => {
  test("excludes the given slug and respects the limit", () => {
    const [first] = getAllPosts()
    const related = getRelatedPosts(first.slug, 2)
    expect(related.length).toBeLessThanOrEqual(2)
    expect(related.some((p) => p.slug === first.slug)).toBe(false)
  })

  test("returns an empty array for a slug that doesn't exist", () => {
    expect(getRelatedPosts("this-slug-does-not-exist")).toEqual([])
  })

  test("fills up to the limit with unrelated posts when not enough share a tag", () => {
    const [first] = getAllPosts()
    const totalOthers = getAllPosts().length - 1
    // A limit this high can never be reached by tag-matching alone, so the
    // "fill with whatever's left" branch always has to run.
    const related = getRelatedPosts(first.slug, 999)
    expect(related.length).toBe(totalOthers)
    expect(related.some((p) => p.slug === first.slug)).toBe(false)
  })
})

describe("search snippets", () => {
  test("titles stay within 60 characters and descriptions within 150", () => {
    for (const post of getAllPosts()) {
      expect(post.title.length).toBeLessThanOrEqual(60)
      expect(post.description.length).toBeGreaterThan(0)
      expect(post.description.length).toBeLessThanOrEqual(150)
    }
  })
})

describe("postLastModified", () => {
  test("prefers the update day and otherwise the publish day", () => {
    expect(postLastModified({ date: "2026-07-17" })).toBe("2026-07-17")
    expect(postLastModified({ date: "2026-07-17", dateModified: "2026-12-04" })).toBe("2026-12-04")
  })

  test("high-impression posts expose an update day, not the original publish day", () => {
    for (const slug of ["ficha-de-propiedad-perfecta-guia", "como-compartir-propiedades-whatsapp"]) {
      const post = getPost(slug)
      expect(post).not.toBeNull()
      if (!post?.dateModified) throw new Error(`missing dateModified for ${slug}`)
      expect(post.dateModified).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(postLastModified(post)).toBe(post.dateModified)
      expect(postLastModified(post)).not.toBe(post.date)
    }
  })
})

describe("getPost", () => {
  test("returns the full post, including content, for an existing slug", () => {
    const [meta] = getAllPosts()
    const post = getPost(meta.slug)
    expect(post).not.toBeNull()
    expect(post?.slug).toBe(meta.slug)
    expect(post?.title).toBe(meta.title)
    expect(typeof post?.content).toBe("string")
    expect(post?.content.length).toBeGreaterThan(0)
  })

  test("returns null for a slug that doesn't exist", () => {
    expect(getPost("this-slug-does-not-exist")).toBeNull()
  })
})
