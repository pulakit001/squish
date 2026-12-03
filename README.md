<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/squish-wordmark-light.svg">
    <img src="assets/squish-wordmark.svg" width="280" alt="squish">
  </picture>
</p>

<p align="center">
  <b>Uploaded images eat your Claude and ChatGPT limits. Drop some pics in and I'll squish them into one.</b>
  <br>
  Upload freely. Save up to <b>80% of your image tokens</b> — often more.
</p>

<p align="center">
  <a href="https://github.com/pulakit001/squish/releases/download/v1.1.2/squish-extension.zip"><b>Download Squish</b></a>
  &nbsp;·&nbsp;
  <a href="#install">Install</a>
  &nbsp;·&nbsp;
  <a href="#the-honest-part">The honest part</a>
</p>

<p align="center">
  <sub>Free · open source · no account · no Squish server</sub>
</p>

---

> You upload five giant screenshots.
> The AI reads every pixel.
> Your credits vanish.
>
> squish stitches them into one collage first. One image instead of five. The AI still sees everything. You keep your credits.

<p align="center">
  <b>Upload your images freely. Pay for one image instead of many. Save up to 80% of your image tokens — often more.</b>
  <br>
  <sub>Up to 80% fewer image tokens in our tests, and some runs do better. Actual savings depend on the images and layout — token counts are estimates. <a href="#the-honest-part">Read the honest part</a>.</sub>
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

## install

Squish is not on the Chrome Web Store yet. The release zip is the same extension, loaded manually. It takes about 30 seconds.

1. [Download `squish-extension.zip`](https://github.com/pulakit001/squish/releases/download/v1.1.2/squish-extension.zip).
2. Unzip it.
3. Open `chrome://extensions` and turn on **Developer mode**.
4. Click **Load unpacked** and choose the unzipped `extension` folder (the one with `manifest.json` inside).
5. Pin Squish to your toolbar. Click the icon, or press **Ctrl+Shift+S** / **Cmd+Shift+S**.

Works in Chrome, Edge and Brave. Safari is untested — the manifest is MV3 and can be converted with Xcode, but I haven't verified it.

## stuff it can do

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

And no — Squish doesn't upload your pictures anywhere. There's no Squish server. Everything happens in your browser. Images are kept in IndexedDB on your device so the workspace survives a popup close. OCR runs locally too. The only upload is the finished collage you choose to paste into Claude, ChatGPT or Gemini — that part is between you and the provider.

### not here yet

- Chrome Web Store listing. For now, the release zip is the install path.
- Full-page screenshots. **Grab tab** captures the visible tab only.
- Batch export.
- Safari is untested.

I'd rather list these than pretend they exist.

## free, open source, one person

- **Free.** No account, no upsell, no "pro" tier hiding the good buttons.
- **Open source.** MIT — see [LICENSE](LICENSE). Read every line, fork it, break it, fix it.
- **Your pics stay on your device.** Squish has no server. The collage only goes somewhere when you paste it into a chat.
- **Made by one person** at [Snippetz Labs](https://www.snippetz-labs.com). Not a startup. Not a growth team. Just a tool I wanted and couldn't find.

If it saves you a few dollars of credits, that's the whole point. If it's broken, [open an issue](https://github.com/pulakit001/squish/issues) and I'll actually read it.

## under the hood

Plain JavaScript, no build step, no framework, no tracking.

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
