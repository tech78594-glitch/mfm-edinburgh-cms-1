# Updating the website content

The changing parts of the website are edited in the browser at **`/admin/`**
(for example `https://<your site>/admin/`). Nothing in the code needs to change.

| In the editor | What it changes |
|---|---|
| **Home slideshow** | The posters on the home page: add, remove, reorder, or give a slide dates so it only shows for a season |
| **Social media & uploaded videos** | Posts from YouTube, TikTok, Facebook and Instagram, and short uploaded videos. They show on the Gallery page, and videos also show on the Videos page (in the "Clips & social" tab) |
| **Pictures page** | The opening photos and the chapters of the lookbook: photos, titles, captions, the scroll animation for each chapter, and seasonal chapters |
| **Gallery page** | Photo albums. The Pictures page photos appear in the Gallery automatically, as their own album |
| **About us page** | All the words and photos on the About us page: top of the page, Who we are, Our name, Our story, mission, vision, statement of faith and the bottom banner. The Community impact and seven programmes sections come from the Our Impact data |
| **Testimonies** | Testimonies, grouped by month |

The page layouts, colours and animations stay as they are; the editor only changes the content.

## How it works

1. Open `/admin/` and sign in (see "Signing in" below).
2. Choose **Website pages**, then the page you want to change.
3. Make your changes and press **Save**.
4. The website updates itself about 1–3 minutes later.

Every save is kept in the history on GitHub, so any change can be undone.

## Things that happen automatically

- **Live services:** when MFM Edinburgh (or MFM Ministries) goes live on YouTube, a "Live now" player appears at the top of the Videos page within about a minute. It disappears when the stream ends. Nothing needs to be done.
- **New YouTube videos:** new uploads appear on the Videos page by themselves.
- **Photo sizes:** upload photos at any size. Smaller copies for phones are made automatically.
- **Seasonal content:** slides, chapters and posts with "Show from" or "Show until" dates switch on and off by themselves. The site rebuilds every morning.
- **Monthly testimonies:** the Testimonies page leads with the current month's testimonies, and earlier months move into "Earlier testimonies". You can add next month's testimonies early; they appear when the month starts.

## Other languages

The globe button in the header (or "Language" in the menu on small phones) lets visitors read the site in about 50 languages. These include Scottish Gaelic, Polish, Romanian, French, Spanish, Arabic, Yoruba, Igbo, Hausa, Twi and Swahili. Google Translate translates each page automatically, and the visitor's choice is remembered until they press "Show original".

- Nothing from Google loads for visitors who stay in English.
- Machine translation can get Bible verses, names and church terms wrong. The English pages remain the official version.
- To change the list of languages, edit `src/data/languages.json`.
- Text marked `translate="no"` (the church name, addresses, phone numbers and emails) is never translated.

## Good practice

- **Photos:** use JPG or PNG. iPhone HEIC photos don't work: set the iPhone camera to "Most Compatible", or send yourself the photo by email first, which converts it to JPG.
- **Describe every image** (the "Describe the image" or "Caption" box) for people who use screen readers. On posters, type out the words that appear on them.
- **Children:** only publish photos of children with their parents' or carers' consent, and never with their full names.
- **Testimonies:** only tick "The person agreed to share this" once they have actually agreed. Until it's ticked, the testimony stays hidden.
- **Uploaded videos:** keep them under 25 MB (about 1–2 minutes). Put anything longer on YouTube and paste the link instead.
- **Social media links:** copy the link to the individual post or video, not to the profile page.
- **Pictures page:** use each photo only once on the page. The first photo of each chapter is the large feature photo.

## Signing in

Each editor needs a free GitHub account with access to the website repository. The repository owner adds them under GitHub → repository → Settings → Collaborators.

- **Sign In with GitHub** works once the GitHub app is set up (see "Setup" below).
- **Sign In Using Access Token** works straight away. On GitHub, go to Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token. Under repository access, choose only the website repository, give it **Contents: Read and write** permission, then copy the token into the editor. The browser remembers it.

---

## Setup (for whoever looks after the website)

### Cloudflare (recommended host)

The site is a Cloudflare Worker with static assets (`wrangler.jsonc`):

- `dist/` is the website.
- `worker/index.js` handles only `/api/youtube` (the live check and newest uploads), `/oauth/*` (signing in to the editor), and `/api/content/*` and `/api/testimonies` (the D1 database, off until it's connected in `wrangler.jsonc`).

1. In Cloudflare, go to Workers & Pages, choose this Worker, then Settings → Builds, and connect it to the GitHub repository.
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`

   Every push, including every save in the editor, then redeploys the site. Online builds also refresh the YouTube lists first.
2. **"Sign in with GitHub" (optional):**
   1. On GitHub, go to Settings → Developer settings → OAuth Apps → New OAuth App.
   2. Set the homepage URL to the site address.
   3. Set the authorization callback URL to `https://<site address>/oauth/callback`.
   4. In Cloudflare, go to the Worker → Settings → Variables and Secrets, and add `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` (as a secret).
3. **Daily rebuild (for dated content):** in GitHub, go to the repository → Settings → Secrets and variables → Actions, and add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
   - Create the token from the "Edit Cloudflare Workers" template.
   - `.github/workflows/cloudflare-daily.yml` then rebuilds every morning.

### GitHub Pages (still works)

`.github/workflows/deploy.yml` still publishes to GitHub Pages, with a few differences:

- **Live check:** there's no Worker there, so the Videos page falls back to showing the channel's live player during Sunday service hours. The rebuilds every 15 minutes on Sunday mornings fill in the details.
- **Signing in:** use the access token method.

### Moving this template to the main website

- Change `repo:` in `public/admin/config.yml` and in `public/admin/index.html` to the new repository.
- Update the callback URL in the GitHub OAuth app to the new address.
- Set `SITE_URL` if the domain changes.

Content lives in `src/data/*.json` and uploaded files in `public/images/uploads/`. Copy both across with the code.

### Where things live

| What | Where |
|---|---|
| Editor settings (which fields can be edited) | `public/admin/config.yml` |
| Content | `src/data/hero.json`, `media.json`, `pictures.json`, `gallery.json`, `testimonies.json`, `about.json` |
| Uploaded files | `public/images/uploads/` (web copies are generated into `public/images/_auto/` at build time and aren't committed) |
| Defaults that fill in anything an editor leaves out | `src/lib/pictures.js`, `src/lib/social.js`, `src/lib/images.js` |
| Live check, sign-in and the D1 database API | `worker/index.js` (the D1 routes switch on once the database is added in `wrangler.jsonc`) |
