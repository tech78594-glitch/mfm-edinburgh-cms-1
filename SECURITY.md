# Security review – 3 December 2026

This was a defensive review of the website's own code and settings. It covered the Worker (`/api/*`, `/oauth/*`), the admin page, the pages and their scripts, the build scripts, the GitHub workflows, the packages and data protection. It was a code-only review, with nothing sent to the live site. A second, independent reviewer then checked the result, and every finding was confirmed against the code before being fixed.

**Result:** nothing high-risk was found. Everything below marked *Fixed* is in the code. *To do* items need someone with access to the accounts, or a decision from the church.

## Fixed

| Area | What could have gone wrong | Fix |
|---|---|---|
| Testimony form (`/api/testimonies`) | Spam floods, very large posts, posts sent from other websites | Only the church's own pages can post. Posts are capped at 32 KB and need a length. Emails are checked. There's a limit of 5 posts a minute per visitor (`FORM_LIMIT` in `wrangler.jsonc`) |
| Database routes | Database error details shown to visitors | Visitors see a generic message, and the details go to the Cloudflare logs |
| GitHub sign-in page (`/oauth/*`) | An error message containing `</script>` could inject code | The text is escaped, and the page can't be framed or load anything else |
| Data inside pages (`<script type="application/json">`) | A caption or title containing `</script>` could run code | `scriptJson()` in `src/lib/format.js` |
| Links from content (events, governance, social media) | A `javascript:` link added by an editor would run when clicked | `safeUrl()`, and social links must be `https://` to the platform |
| News from the database | Raw HTML in a post would appear on the page | `scripts/pull-d1.mjs` escapes `<`, so posts are Markdown only |
| YouTube video IDs | A malformed ID from YouTube placed inside page code | Only 11-character IDs are accepted |
| Admin editor script | A changed copy on the download server would run with an editor's GitHub sign-in | Pinned to version 5.2.0 and checked with a fingerprint (integrity hash) in `public/admin/index.html` |
| Packages | Astro ≤ 7.4.6 had moderate advisories | Upgraded to 7.4.14 (`npm audit`: 0 vulnerabilities) |
| Browser security settings | No protection against the site being framed or browsers guessing file types | Security headers for every page and file in `public/_headers`: framing blocked, file-type guessing off, camera/microphone/location/payment/USB access off, HTTPS always |
| Daily rebuild workflow | Broad default permissions, and a Cloudflare tool version that could change | `permissions: contents: read`, wrangler pinned to 4.169.1 |
| Testimony form privacy | No link to how personal data is used | The form links to the Data protection policy |

## To do

1. **Turn on two-factor sign-in** (an authenticator app, not text messages) for every GitHub, Cloudflare and domain or email account. Anyone with those accounts can change the whole site. *This is the most important item.*
2. **Keep the access list short.** Every few months, check who can edit on GitHub and Cloudflare, remove anyone who has left, and revoke old GitHub access tokens.
3. **Move the admin editor to its own address** (e.g. `cms.mfmedinburgh.org`) when the site moves to the main domain. It keeps the editor's GitHub sign-in in the browser, so separating it from the public pages is the best remaining protection.
4. **Narrow the GitHub sign-in access.** `worker/index.js` asks for `repo,user`, which can reach every repository the editor owns. If the repository is public, try `public_repo` (check that signing in still works), or use a GitHub App limited to this one repository.
5. **Testimony data (UK GDPR):** testimonies can reveal religious belief and health, which are special-category data.
   - Set a retention period, e.g. delete submissions after 12 months and delete emails once the person has been thanked.
   - Write a short privacy notice, stating who holds the data, why, for how long and the person's rights.
   - Record Cloudflare and Google (Translate, Maps, Fonts) as processors.
6. **Google Fonts** load from Google on every visit. Hosting the two fonts on the site itself would remove that.
7. **D1 content:** whoever can edit the D1 database can change any page, including where the testimony form sends its data. Keep Cloudflare access to as few people as possible.
8. **The GitHub Pages copy** doesn't get the security headers or the Worker. Retire it once Cloudflare is the main host.
9. **GitHub Actions** are pinned to version tags. Pinning them to commit hashes is stronger. This is optional.

## Updating the admin editor safely

To update the admin editor:

1. Choose a new version of `@sveltia/cms`.
2. Run `npm pack @sveltia/cms@<version>` and unpack the file.
3. Run `openssl dgst -sha384 -binary package/dist/sveltia-cms.js | openssl base64 -A`.
4. Put the version and `sha384-<hash>` into `public/admin/index.html`.
