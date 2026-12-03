Squish - image collage for AI (Chrome, Edge, Brave)

Install:
1. Unzip this folder.
2. Open chrome://extensions (or edge://extensions) and turn on Developer mode.
3. Click "Load unpacked" and choose the folder that contains manifest.json
   (the "extension" folder).
4. Pin Squish to the toolbar. Click the icon, or press Ctrl+Shift+S
   (Cmd+Shift+S on macOS).

Use:
- Add up to 12 images, then Copy or Download the collage.
- The workspace is saved in IndexedDB, so closing and reopening the popup
  keeps your images.
- On claude.ai, chatgpt.com and gemini.google.com, pasting or dragging in
  2+ images shows a prompt to merge them into one numbered collage.
- Text mode runs Tesseract OCR locally, offline.
- HEIC/HEIF photos are converted locally in a sandboxed page; AVIF decodes
  natively.
- "Grab tab" captures the visible tab only, not the full page.
- Right-click an image or page for the Squish context menus.

Privacy:
- No Squish server, no account, no tracking.
- Squish does not upload your images. OCR and HEIC conversion are local.
- The finished collage is only uploaded when you paste it into a chat.

Safari:
Safari support is untested. The manifest is MV3 and can be converted with
Xcode's safari-web-extension-converter, but it has not been verified.
