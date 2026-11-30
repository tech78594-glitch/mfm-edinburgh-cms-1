# MFM Edinburgh website

A fast static website built with [Astro](https://astro.build), hosted on Cloudflare. There's no database.
Content lives in simple data files, edited either in the browser at **`/admin/`** (a free Git-based editor called Sveltia CMS) or by hand.
A small Cloudflare Worker adds the live YouTube check. **See [EDITING.md](EDITING.md)** for how to update content and how it's set up.

## Quick start

```bash
npm install
npm run dev      # preview at http://localhost:4321 while editing
npm run build    # produce the finished site in dist/ (also makes web copies of uploaded photos)
npm run videos   # refresh the video lists from both YouTube channels (the GitHub workflow also does this daily)
```

Requires Node.js 22 or newer.

## Where to edit content

All content lives in `src/data/`:

| File | What it controls |
|---|---|
| `site.json` | Name, address, phones, emails, minister numbers, top announcement bar, testimony form settings |
| `services.json` | Weekly services and monthly programmes. The "Next service" countdown updates itself. |
| `events.json` | Special events. Past events move to "Past events" automatically, with no rebuild needed. |
| `hero.json` | Home page slideshow: the posters, their text and buttons, seconds per slide, and optional show-from and show-until dates (editable at /admin/) |
| `videos.json` | Video lists for MFM Edinburgh and MFM Worldwide. Update with `npm run videos`. |
| `give.json` | **Bank details: currently PLACEHOLDER numbers.** Replace them before going live. |
| `gallery.json` | Photo albums (editable at /admin/). Each photo needs `src` and `alt`; sizes are measured automatically. |
| `media.json` | Social media posts (YouTube, TikTok, Facebook, Instagram) and uploaded videos for the Gallery and Videos pages (editable at /admin/) |
| `pictures.json` | Pictures page lookbook (editable at /admin/): opening photos and chapters, each with a scroll animation style, optional dates for seasonal chapters, and photos uploaded at any size |
| `community.json` | Community support page: the ways the church helps, the steps to ask, trusted local services and FAQs. Items with `"confirm": true` show "Details to follow". |
| `impact.json` | Our impact page: intro, figures, the five areas of impact and the year ribbon. Figures with `"show": false` stay hidden until you enter a real number and set `show` to `true`. |
| `governance.json` | Governance policies page: charity details, how the church is run and policy summaries. Policies show "Draft" until you set `"status": "adopted"` and a `reviewed` date. Add `"pdf"` to offer the full policy as a download. |
| `testimonies.json` | Testimonies by month; only those with `"consent": true` show (editable at /admin/) |
| `news/*.md` | News stories. Add a new `.md` file with `title`, `date`, `summary` and optionally `image`. |

Images go in `public/images/`. Hero posters go in `public/images/hero/`.

## Before going live

1. **Give Online:** replace every value in `src/data/give.json → bank` with the real account. The "Placeholder details" badge disappears when the word PLACEHOLDER and the number 12345678 are gone.
2. **Plan your visit:** in `src/pages/services.astro`, replace "[Add parking and bus details]".
3. **Testimony form:** by default it opens the visitor's email app, addressed to `testimony_form.send_to`. To receive submissions directly, create a free form endpoint (for example Formspree) and paste its URL into `site.json → testimony_form.endpoint`.

## Deploying

**GitHub Pages (set up):** `.github/workflows/deploy.yml` builds and publishes the site on every push to `main`.
1. One-time step: on GitHub, open the repo's **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**. Don't choose "Deploy from a branch", because that runs Jekyll, which can't build Astro.
2. Push to `main`. The site appears at `https://<user>.github.io/<repo>/`. The workflow passes the sub-folder in as `BASE_PATH`, so every link still works.
3. Later, add `mfmedinburgh.org` as a custom domain under Settings → Pages. The workflow detects it and builds for the root of the domain.

Or upload the `dist/` folder to any other static host:

- **Cloudflare Pages:** build command `npm run build`, output directory `dist`
- **GitHub Pages**
- **Any web host:** upload the contents of `dist/` by FTP

## Pages

Each page has its own look and shares the header, footer, colours and type of the home page:

- Home: moving hero
- About: heritage
- Services: timetable
- Events: agenda and countdown
- Testimonies: wall of praise and the site's only form
- Gallery: dark exhibition with lightbox
- News Update: newsroom
- Videos: cinema with channel tabs
- Give Online: generosity card with copy buttons
- Contact: map and cards
- 404 page

The design is in Figma: https://www.figma.com/design/kJ72MpGXZ7nWL8021qpU6s. It contains the header, the foundations, the Home page and the About page.
