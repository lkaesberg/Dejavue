#!/usr/bin/env node
// Tells Bing (and through IndexNow also DuckDuckGo, Yahoo, Yandex, Seznam and Naver) about every
// URL in the live sitemap, or only the URLs given as arguments. Google ignores IndexNow and
// reads the sitemap. Run it after a deploy that adds or changes pages, not on every commit.
//   node apps/web/scripts/indexnow-submit.mjs                 # whole sitemap
//   node apps/web/scripts/indexnow-submit.mjs <url> [<url>…]  # just these
// The key is public by design: apps/web/public/<key>.txt proves this site sent the request.
const HOST = "dejavue.app";
const ORIGIN = "https://dejavue.app";
const KEY = "79235f0e74582de5dbb991b48d899ee7";

const fromArgs = process.argv.slice(2);
let urls = fromArgs;
if (urls.length === 0) {
  const res = await fetch(`${ORIGIN}/sitemap.xml`);
  if (!res.ok) throw new Error(`sitemap: HTTP ${res.status}`);
  urls = [...(await res.text()).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
}
urls = urls.filter((u) => u.startsWith(`${ORIGIN}/`) || u === ORIGIN);
if (urls.length === 0) throw new Error("no URLs on this host to submit");

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `${ORIGIN}/${KEY}.txt`, urlList: urls }),
});
const body = await res.text();
console.log(`IndexNow ${HOST}: ${urls.length} URL(s), HTTP ${res.status}${body ? ` ${body}` : ""}`);
// 403 SiteVerificationNotCompleted right after the key file first goes live: wait a minute, retry.
if (res.status !== 200 && res.status !== 202) process.exit(1);
