Squish - image collage for AI (Chrome, Edge, Brave, Firefox, Safari)

Install in Chrome, Edge, Brave or Opera:
1. Unzip this folder.
2. Open chrome://extensions (or edge://extensions) and turn on Developer mode.
3. Click "Load unpacked" and choose the folder that contains manifest.json
   (the "extension" folder).
4. Pin Squish to the toolbar. Click the icon, or press Ctrl+Shift+S
   (Cmd+Shift+S on macOS).

Install in Firefox (128+):
1. Open about:debugging#/runtime/this-firefox
2. Click "Load Temporary Add-on..." and pick manifest.json in this folder.
3. Allow site access for the AI chats when Firefox asks. A temporary add-on
   disappears when Firefox restarts; submit the folder to addons.mozilla.org
   for a permanent install.

Use:
- Add up to 12 images, then Copy or Download the collage.
- The workspace is saved in IndexedDB, so closing and reopening the popup
  keeps your images.
- On claude.ai, chatgpt.com and gemini.google.com, pasting or dragging in
  2+ images shows a prompt to merge them into one numbered collage.
- Text mode runs Tesseract OCR locally, offline.
- HEIC/HEIF photos decode natively where the browser supports it (Safari,
  newer Chrome), otherwise they're converted locally in a sandboxed page.
  AVIF always decodes natively.
- "Grab tab" captures the visible tab only, not the full page.
- Right-click an image or page for the Squish context menus.

Privacy:
- No account. No image uploads. OCR and HEIC conversion are local.
- The finished collage is only uploaded when you paste it into a chat.
- The only thing that leaves your device is an anonymous usage count: a
  random id, the event (install / opened / collage made), the day, the
  version and the browser. No images, file names, page URLs or text, ever.
  Turn it off any time: popup -> Tools -> "Send anonymous usage counts".

Safari (macOS):
Safari can't load an unpacked folder. Convert this folder once with Xcode:

  xcrun safari-web-extension-converter . --app-name Squish \
    --bundle-identifier com.snippetzlabs.squish

Open the generated project, press Run, then enable Squish in
Safari -> Settings -> Extensions.
