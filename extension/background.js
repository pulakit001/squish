// Context-menu helpers. The popup itself does the squishing; this just grabs
// images the user points at and queues them for the next popup open.
// Firefox and Safari load db.js from the manifest's background.scripts list;
// Chrome's service worker has no script list, so pull it in here.
if (typeof importScripts === "function") { importScripts("db.js"); importScripts("stats.js"); }

chrome.runtime.onInstalled.addListener(function () {
  chrome.contextMenus.create({ id: "squish-image", title: "Add image to Squish", contexts: ["image"] });
  chrome.contextMenus.create({ id: "squish-page", title: "Squish images on this page", contexts: ["page"] });
  // One anonymous "installed" ping, so the stats page knows how many installs exist.
  if (typeof SquishStats !== "undefined") SquishStats.track("install");
});

async function fetchImages(urls) {
  var out = [];
  for (var i = 0; i < urls.length && out.length < 12; i++) {
    try {
      var r = await fetch(urls[i], { credentials: "include" });
      if (!r.ok) continue;
      var b = await r.blob();
      if (!/^image\//.test(b.type)) continue;
      var name = (urls[i].split("?")[0].split("/").pop() || "image").slice(0, 60);
      out.push({ name: name, type: b.type, blob: b });
    } catch (e) {}
  }
  return out;
}

chrome.contextMenus.onClicked.addListener(async function (info, tab) {
  var urls = [];

  if (info.menuItemId === "squish-image" && info.srcUrl) {
    urls = [info.srcUrl];
  } else if (info.menuItemId === "squish-page" && tab && tab.id) {
    try {
      var res = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: function () {
          return Array.from(document.images)
            .filter(function (i) { return i.naturalWidth > 80 && i.naturalHeight > 80; })
            .map(function (i) { return i.currentSrc || i.src; })
            .filter(Boolean)
            .slice(0, 12);
        }
      });
      urls = (res && res[0] && res[0].result) || [];
    } catch (e) {}
  }

  var files = await fetchImages(urls);
  if (!files.length) return;

  await SquishDB.addPending(files);
  // Firefox and Safari don't implement action.openPopup; the queued images are
  // picked up the next time the popup opens.
  try { if (chrome.action && chrome.action.openPopup) await chrome.action.openPopup(); } catch (e) {}
});
