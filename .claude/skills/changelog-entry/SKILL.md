---
name: changelog-entry
description: Decides whether a PR deserves a post in Conexory's public changelog (UseChangelog, the "Novedades" panel) and writes the PR's "## Changelog" section, which becomes a draft post when the PR is merged. Use while creating a PR (/create-pr runs it), or when asked to announce a change, add it to the changelog/novedades, or edit a PR's changelog entry.
argument-hint: "[PR#]"
---

# Changelog entry

Writes the `## Changelog` section of a PR description. When the PR is merged into `main`, `.github/workflows/usechangelog.yml` sends that section to UseChangelog as a **draft**. Luis reviews and publishes it at https://www.usechangelog.com/app, and it then shows up at https://www.usechangelog.com/conexory and in the dashboard's "Novedades" panel.

UseChangelog's API only creates drafts. Never say the post was published, and don't look for another way to publish it.

## 1. Does it deserve a post?

Judge from the real diff, not the commit titles. Ask: **would a real estate agent using Conexory notice this and care?**

- **Yes:** a new feature, a visible improvement to something they use, a fix for a problem they could have run into, a change to plans or limits.
- **No:** refactors, dependencies, CI, tests, docs, agent skills, internal metrics, a bug introduced and fixed before reaching production, a feature that isn't available to agents yet.
- **In doubt** (small visual tweak, part of a larger feature): recommend one option and ask Luis.

One PR gives at most one post. If a feature spans several PRs, fill in the section only in the one that makes it available.

If the answer is no, leave `Title:` empty: the workflow skips the PR.

## 2. Format

```markdown
## Changelog

Title: Comparte tus propiedades en inglés
Category: new

Si trabajas con clientes extranjeros, ahora puedes publicar cada propiedad también en inglés. Actívalo al crear o editar la propiedad.
```

- `Title:` up to 120 characters, on one line.
- `Category:` exactly `new` (something that didn't exist), `improved` (something that existed and is better) or `fixed` (something that failed). Any other value fails the workflow.
- The body is Markdown, with no headings: the section ends at the next heading.
- Keep the section where the template has it, **before `## Checklist`**. At the end of the description, the attribution line would be sent as part of the post.

## 3. Writing

- In Spanish, addressing the agent as "tú", with natural punctuation (no em dashes as asides).
- One to three short sentences: what they can do now, what it's good for and where to find it. For a fix: what was failing, without technical causes.
- Name screens and buttons as they appear in the app; check them in the code.
- Mention the plan if it's only for Pro, deriving limits from `lib/plans.ts`.
- No PR or issue numbers, file names, libraries or internal terms. This repo and the changelog are public: no customer data, and for security fixes no details that help exploit them.
- Only claim what the diff does. No promises about future work.

## 4. Apply it

- **Creating a PR:** include the section in the description `/create-pr` drafts, and show Luis the text (or say in one line why there's no post).
- **PR already open** (`$ARGUMENTS` or the current branch's): read the body with `gh pr view <n> --json body --jq .body`, change only that section, show the text to Luis, and after his approval apply it with `gh pr edit <n> --body-file <file>`.
- **PR already merged:** editing the description doesn't send anything by itself. If no draft was created, after editing it re-run that merge's "UseChangelog" workflow. If the post already exists, a re-run doesn't update it: edit it in UseChangelog.

## If the draft doesn't show up

Look at the "UseChangelog" run on `main` (`gh run list --workflow usechangelog.yml --limit 5`, then `gh run view <id> --log`):

- `No changelog title in this pull request`: `Title:` is empty or the section is missing.
- `Add the USECHANGELOG_API_KEY secret` or a 401: the repo secret is missing or was rotated. Luis creates the key in UseChangelog → Settings and runs `gh secret set USECHANGELOG_API_KEY`. Never ask him to paste the key in the chat.
- `This pull request already has a post`: it was already sent, nothing to do.
