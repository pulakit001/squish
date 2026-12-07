<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/squish-wordmark-light.svg">
    <img src="assets/squish-wordmark.svg" width="280" alt="squish">
  </picture>
</p>

<p align="center">
  <b>Uploaded images eat your Claude and ChatGPT limits. Drop some pics in and I'll squish them into one.</b>
  <br>
  Upload freely. Save up to <b>80% of your image tokens</b> — and get around per-chat image limits.
</p>

<p align="center">
  <a href="https://github.com/pulakit001/squish/releases/download/v1.1.2/squish-extension.zip"><b>Download Squish extension</b></a>
  &nbsp;·&nbsp;
  <a href="#install">Install</a>
  &nbsp;·&nbsp;
  <a href="#the-honest-part">The honest part</a>
</p>

<p align="center">
  <sub>Free · open source · no account · no image uploads</sub>
</p>

---

> You upload five giant screenshots.
> The AI reads every pixel.
> Your credits vanish.
>
> squish stitches them into one collage first. One image instead of five. The AI still sees everything. You keep your credits.

<p align="center">
  <b>Two problems, one collage.</b>
  <br>
  <b>Save up to 80% of your image tokens — often more.</b>
  <br>
  <b>Many chats cap how many images you can attach. Squish packs up to 12 into one.</b>
  <br>
  <sub>Token counts are estimates; actual savings depend on the images and layout. <a href="#the-honest-part">Read the honest part</a>.</sub>
</p>

<p align="center">
  <img src="docs/screenshot.png" alt="The Squish popup after merging four images into one collage" width="380">
</p>

<p align="center">
  <sub>Four images in, one collage out. This run estimated <b>93% fewer tokens</b> — 5,586 → 392.</sub>
</p>

## what it does

- Drop in up to **12 images** — upload freely, then send one collage instead of a pile of uploads.
- squish packs them into one tidy, numbered collage, saving up to **80% of your image tokens** (often more).
- It also gets around the per-chat image cap: one collage can carry up to 12 screenshots into a single upload.
- Copy or download **one** image instead of a pile of them.
- Paste that one image into Claude, ChatGPT or Gemini.
- The AI still sees the same content. You just stop paying for a separate image upload for every screenshot.

A test run: four images, one collage. The estimate said 93% smaller. Your mileage will vary — token math is explained below.

<p align="center">
  <img src="docs/collage.png" alt="Four images laid out as one numbered collage" width="420">
</p>

## why it works

AI models charge for an image based on its **pixel dimensions**, not its file size. Compressing a 4MB PNG down to 300KB does almost nothing to your token bill. What matters is how many pixels the model has to look at.

So squish does the thing that actually matters:

- It packs several images into one canvas at a sensible resolution.
- It lets you set a token budget, then picks a layout that fits.
- It trims empty edges and downscales huge images before they reach the model.
- It shows you the estimated before/after so you can decide how hard to squish.

One image instead of five. Same pictures. Up to 80% fewer image tokens — often more.

There's a second, less obvious win. Most AI chats only let you attach a handful of images at once. Squish turns up to 12 into one image, so you can get more screenshots into a single message without fighting the upload picker.

## install

Squish isn't in any store yet. The release zip is the same extension, loaded manually. It takes about 30 seconds.

1. [Download `squish-extension.zip`](https://github.com/pulakit001/squish/releases/download/v1.1.2/squish-extension.zip).
2. Unzip it.
3. Load the unzipped `extension` folder (the one with `manifest.json` inside) using the browser note below.
4. Pin Squish to your toolbar. Click the icon, or press **Ctrl+Shift+S** / **Cmd+Shift+S**.

**Chrome, Edge, Brave, Opera** — open `chrome://extensions` (or `edge://extensions`, `brave://extensions`, `opera://extensions`), turn on **Developer mode**, click **Load unpacked**, pick the `extension` folder.

**Firefox (128+)** — open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, pick `manifest.json` inside the `extension` folder. Firefox asks you to allow site access; say yes, or grabbing images from a page won't work. A temporary add-on disappears when Firefox restarts — zip the *contents* of `extension/` (manifest at the top level) and submit that zip to addons.mozilla.org for a permanent install.

**Safari (macOS)** — Safari can't load a folder, so it goes through Xcode once:

```bash
xcrun safari-web-extension-converter extension --app-name Squish --bundle-identifier com.snippetzlabs.squish
```

Open the generated project, press **Run**, then enable Squish in **Safari → Settings → Extensions**. `scripts/build-safari.sh` runs the same conversion into `dist/safari` for you.

## stuff it can do

- **Beat the image cap** — many chats only accept a few images at once. Squish packs up to 12 into one collage.
- **Token budget** — pick 500, 1k, 2k or 3.5k and squish finds the sharpest layout that fits.
- **Model presets** — Claude, GPT-4o and Gemini each read pixels a little differently, so squish tunes the size and columns to match.
- **Auto layout** — it picks columns and canvas shape for you, so you don't get a weird wide strip.
- **Trim + downscale** — cuts empty edges and shrinks giant images before they ever reach the model.
- **Layout templates** — 2×2, 3 across, 9 grid, contact sheet, story. Or just let it decide.
- **Number the pics** — tiny numbers so you can say "look at pic 3" and the AI knows what you mean.
- **Before / after slider** — see exactly what you're trading away.
- **Per-image token breakdown** — see which pic is the expensive one.
- **Annotate** — arrows, circles and labels, right in the popup.
- **Text mode** — runs OCR locally on your screenshots and gives you the text. Paste the text instead of the image and skip image tokens entirely. Fully offline.
- **HEIC + AVIF support** — iPhone HEIC photos are converted locally in a sandboxed page; AVIF decodes natively.
- **Grab tab** — screenshot the visible tab and squish it.
- **Auto-squish** — on Claude, ChatGPT and Gemini, paste or drop 2+ images and it offers to merge them. Tick "always" and it stops asking.
- **Undo, drag to reorder, start over** — the basics, done properly.
- **Your workspace sticks around** — close the popup, reopen it, your pics are still there.
- **Dark mode** — follows your system.
- **Right-click menus** — "Add image to Squish" and "Squish images on this page".
- **Pick your output** — JPEG, WebP or PNG, with a quality slider.

## the honest part

The token numbers are **estimates**. Every model counts images differently and the providers change it. squish uses a reasonable approximation:

- **Claude** — caps around 1.15 megapixels and 1568px on the long edge.
- **GPT-4o** — a 2048px long edge, counted in 512px tiles.
- **Gemini** — counted in 384px tiles.

They're close enough to make good decisions with. They are not a bill. If you need exact numbers, trust the provider's own tokenizer on the final image, not me.

Also: squish is **not** trying to hide information from the model. If your screenshots are tiny text at 5px, squishing them harder will make them unreadable and the AI will miss stuff. That's why there's a before/after slider and a budget control. Use them.

Packing images into one collage gets around the **count** limit, not the model's total token budget. You still need to keep the collage readable. That's what the budget control and before/after slider are for.

And no — Squish doesn't upload your pictures anywhere. There's no Squish server that ever sees them. Everything happens in your browser. Images are kept in IndexedDB on your device so the workspace survives a popup close. OCR runs locally too. The only upload is the finished collage you choose to paste into Claude, ChatGPT or Gemini — that part is between you and the provider.

The one thing that does leave your device is a tiny anonymous count, so I can tell how many people actually use this thing: a random id, the event (installed / opened / collage made), the day, the version and the browser. No images, no file names, no page URLs, no text, no account. Turn it off in the popup under **Tools → Send anonymous usage counts**.

### not here yet

- Store listings. For now, the release zip is the install path.
- Full-page screenshots. **Grab tab** captures the visible tab only.
- Batch export.
- A one-click Firefox build and a notarized Safari app — both need the browser's own signing steps.

I'd rather list these than pretend they exist.

## free, open source, one person

- **Free.** No account, no upsell, no "pro" tier hiding the good buttons.
- **Open source.** MIT — see [LICENSE](LICENSE). Read every line, fork it, break it, fix it.
- **Your pics stay on your device.** There's nothing to sign into, no upload queue, no account. The collage only goes somewhere when you paste it into a chat.
- **Fewer uploads, fewer limits.** One collage can carry up to 12 screenshots into a chat that only accepts a few images at once.
- **Made by one person** at [Snippetz Labs](https://www.snippetz-labs.com). Not a startup. Not a growth team. Just a tool I wanted and couldn't find.

If it saves you a few dollars of credits, that's the whole point. If it's broken, [open an issue](https://github.com/pulakit001/squish/issues) and I'll actually read it.

## under the hood

Plain JavaScript, no build step, no framework, no third-party scripts.

```text
extension/
  manifest.json       MV3 config, permissions, keyboard shortcut
  popup.html/css/js   the whole UI
  collage.js          layout engine, trimming, token math, annotations
  content.js          paste/drop interception on AI sites
  background.js       context menus + pending images
  db.js               IndexedDB so your workspace survives
  ocr.js              local Tesseract OCR for text mode
  sandbox.html/js     local HEIC converter (MV3 sandbox)
  vendor/             bundled Tesseract + heic2any (offline, no CDN)
```

The OCR and HEIC libraries are bundled locally and licensed under Apache-2.0 / MIT — see [extension/vendor/NOTICE.txt](extension/vendor/NOTICE.txt).

## credits

Built by the team at [Snippetz Labs](https://www.snippetz-labs.com).

If squish saved you some credits, the best thank-you is using it and telling one friend who also burns through screenshots.

<br>

<p align="center">
  <sub>made for people who upload too many screenshots</sub>
</p>
