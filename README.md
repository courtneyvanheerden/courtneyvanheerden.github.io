# Courtney van Heerden: portfolio site

Plain HTML, CSS and a little JavaScript. No build step and nothing to install. Fonts load from Google Fonts.

## Working on it on your Mac

1. **Get a copy.** Open Terminal and run:

   ```
   cd ~/Documents
   git clone https://github.com/courtneyvanheerden/courtneyvanheerden.github.io.git
   cd courtneyvanheerden.github.io
   ```

   The first time, macOS may ask to install the Command Line Developer Tools (this includes git). Say yes, then run the commands again.

2. **Preview it.** In the same folder, run:

   ```
   python3 -m http.server 8000
   ```

   Then open http://localhost:8000 in your browser. Leave Terminal open while you work, and press Control-C to stop. Opening `index.html` directly by double-clicking won't show the 3D carousel, so use this preview.

3. **Edit.** Open the folder in a code editor such as [Visual Studio Code](https://code.visualstudio.com/). Save, then refresh the browser to see the change.

4. **Save your changes to GitHub.**

   ```
   git add -A
   git commit -m "Describe what you changed"
   git push
   ```

   The first push asks you to sign in to GitHub. If you prefer buttons to commands, [GitHub Desktop](https://desktop.github.com/) does the same thing.

## Pages

| File | What it is |
| --- | --- |
| `index.html` | Home: intro, the four case studies, emails, about, contact |
| `work/snuggletime-grobaby.html` | Case study 01 |
| `work/volume99.html` | Case study 02 |
| `work/herbalife.html` | Case study 03 |
| `work/evergreens.html` | Case study 04 |
| `gallery.html` | Selected single pieces |
| `tools.html` | Toolkit: the tools I use and what for |
| `photography.html` | Photography, grouped into collections |

Styles are in `css/style.css`; the brand colours and fonts are the variables at the top.

**After changing `css/style.css` or a file in `js/`,** raise the number in `?v=5` (to `?v=6`, and so on) where each page links to it. Browsers then load the new file instead of an old saved copy. A quick way: search the whole folder for `?v=5` and replace all. Images are in `assets/img/`, brand logos in `assets/logos/`.

## Before publishing

1. **Fill in the placeholders.** Every unconfirmed fact or number is wrapped in `<span class="todo">…</span>` and shows highlighted yellow. Search the HTML for `class="todo"`. Replace each one with the real fact, or delete it.
2. **Replace the dashed "Add: …" boxes** on the Snuggletime page with real images (Momcozy pop-up, abandoned-cart emails, Black Friday, Christmas, photography, retail).
3. **Swap in full-resolution emails.** The emails in `assets/img/email-*.jpg` were cropped from the old portfolio PDF and are only about 270px wide. Export the originals from Figma, Photoshop or Klaviyo at 600px or 1200px wide and keep the same file names.
4. **Confirm permission** to show each client's work.

## Deploy to GitHub Pages

When it's ready to go live:

1. In this repository on GitHub, go to **Settings → Pages**.
2. Set **Source** to "Deploy from a branch", and choose `main` and `/ (root)`.
3. After a minute or two the site is live at https://courtneyvanheerden.github.io. Every later `git push` updates it.
4. Optional: add a custom domain such as `courtneyvanheerden.com` in the same Pages settings.

The empty `.nojekyll` file tells GitHub Pages to serve the files as they are.

## Photography page

Photos live in `assets/photos/`. Each collection on `photography.html` is one `<section class="photo-collection">`; to add one (Pets, Landscapes, Wildlife, New York...), copy that section and follow the note above it. Use the `grid` layout for any mix of photo shapes. Export photos at about 2000px on the long side so they stay sharp when enlarged, and give each one alt text.

## Toolkit page

`tools.html` lists the tools Courtney uses and what she uses each one for. The descriptions are first drafts: Courtney should read every line and change anything that doesn't match how she works.

## Selected work carousel (home page)

The Work section on the home page is a Three.js scene (`js/orb.js`, with Three.js r170 saved in `js/vendor/`).
- The numbered project list under the carousel is the real content. Each link's `data-cover` (images) and `data-layout` (`single`, `two`, `emails`, `quad`) decide how that project's 3D card is drawn.
- The text and images that open when a project is clicked are the `.od-panel` blocks in `index.html`. Edit them there.
- The ring's speed and direction are `SPIN_TURNS_PER_MINUTE` and `SPIN_DIRECTION` near the top of `js/orb.js`.
- `index.html#project-02` opens straight into a project, which is handy for sharing.
- Visitors with reduced motion turned on, or without WebGL, see the list as cards with thumbnails instead.
