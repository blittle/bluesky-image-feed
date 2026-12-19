/* @jsxImportSource preact */
import { render } from "preact";
import { useState, useEffect, useRef } from "preact/hooks";

const EXCLUDED_TAGS = ["photography", "noai"];
const HERO = "bif-hero";

async function getImagePostsFromUser(handle) {
  const url = `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(
    handle
  )}&limit=50`;
  const response = await fetch(url);
  const data = await response.json();

  const postsWithImages = [];

  for (const item of data.feed) {
    const post = item.post;

    if (
      post.embed?.$type === "app.bsky.embed.images#view" &&
      post.embed.images
    ) {
      postsWithImages.push({
        uri: post.uri,
        cid: post.cid,
        author: {
          handle: post.author.handle,
          displayName: post.author.displayName,
          avatar: post.author.avatar,
        },
        text: post.record?.text || "",
        images: post.embed.images.map((img) => ({
          thumb: img.thumb,
          fullsize: img.fullsize,
          alt: img.alt,
          aspectRatio: img.aspectRatio
            ? img.aspectRatio.width / img.aspectRatio.height
            : null,
        })),
        createdAt: post.record?.createdAt || post.indexedAt,
        replyCount: post.replyCount || 0,
        repostCount: post.repostCount || 0,
        likeCount: post.likeCount || 0,
      });
    }
  }

  return postsWithImages;
}

function parseTextAndHashtags(text = "") {
  const hashtagRegex = /#\w+/g;
  const hashtags = (text.match(hashtagRegex) || [])
    .map((tag) => tag.substring(1).toLowerCase())
    .filter((tag) => !EXCLUDED_TAGS.includes(tag.toLowerCase()));
  const textWithoutHashtags = text.replace(hashtagRegex, "").trim();
  return { text: textWithoutHashtags, hashtags };
}

function postUrl(post) {
  const rkey = post.uri.split("/").pop();
  return `https://bsky.app/profile/${post.author.handle}/post/${rkey}`;
}

const dateFormat = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
});

const compactNumber = new Intl.NumberFormat(undefined, {
  notation: "compact",
});

const nextTick = () => new Promise((resolve) => setTimeout(resolve, 0));

const prefersReducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const canViewTransition = () =>
  typeof document.startViewTransition === "function" && !prefersReducedMotion();

function lockScroll(lock) {
  document.documentElement.style.overflow = lock ? "hidden" : "";
}

// Host pages may scroll an inner element (e.g. a page wrapper) instead of the
// window, so always work with the nearest scrolling ancestor.
function scrollParent(el) {
  for (let node = el?.parentElement; node; node = node.parentElement) {
    if (node === document.body || node === document.documentElement) break;
    const { overflowY } = getComputedStyle(node);
    if (/(auto|scroll|overlay)/.test(overflowY) && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return document.scrollingElement || document.documentElement;
}

const scrollTopOf = (el) => scrollParent(el).scrollTop;

// Height of host fixed/sticky bars (e.g. a sticky site header) that cover
// the top of the viewport above `el`.
function coveredTop(el) {
  const r = el.getBoundingClientRect();
  const x = Math.min(Math.max(r.left + r.width / 2, 0), window.innerWidth - 1);
  let cover = 0;
  for (const node of document.elementsFromPoint(x, 1)) {
    if (el.contains(node)) continue;
    for (let n = node; n && n !== document.body; n = n.parentElement) {
      const { position } = getComputedStyle(n);
      if (position === "fixed" || position === "sticky") {
        cover = Math.max(cover, n.getBoundingClientRect().bottom);
        break;
      }
    }
  }
  return Math.min(Math.max(cover, 0), window.innerHeight / 2);
}

// Bring the top of `el` into view below any sticky host header, instantly
// (host pages often set scroll-behavior: smooth).
function scrollToTopOf(el) {
  const cover = coveredTop(el);
  if (el.getBoundingClientRect().top >= cover) return;
  el.style.scrollMarginTop = `${cover}px`;
  el.scrollIntoView({ block: "start", behavior: "instant" });
}

// Run a view transition that also works on host pages with their own view
// transition styles: capture the page as "root" even if the host turned that
// off, so the whole page (header included) fades consistently.
function startTransition(update) {
  const html = document.documentElement;
  html.style.viewTransitionName = "root";
  const transition = document.startViewTransition(update);
  transition.finished.finally(() => {
    html.style.viewTransitionName = "";
  });
  return transition;
}

/* ---------- Icons ---------- */

const Icon = ({ d, size = 20, ...rest }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    {...rest}
  >
    <path d={d} />
  </svg>
);

const ICONS = {
  close: "M6 6l12 12M18 6L6 18",
  prev: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  heart:
    "M12 20s-7-4.35-7-10a4 4 0 0 1 7-2.65A4 4 0 0 1 19 10c0 5.65-7 10-7 10z",
  external: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
};

/* ---------- Styles ---------- */

const STYLES = `
@keyframes bif-fade-in { from { opacity: 0; } }
@keyframes bif-pop-in { from { opacity: 0; transform: scale(0.96); } }
@keyframes bif-enter-next { from { opacity: 0; transform: translateX(56px) scale(0.98); } }
@keyframes bif-enter-prev { from { opacity: 0; transform: translateX(-56px) scale(0.98); } }
@keyframes bif-spin { to { transform: rotate(360deg); } }


/* Active-filter pill: floats at the bottom of the viewport while the
   gallery is on screen; zero-height sticky wrapper takes no layout space. */
.bif-chip-dock {
  position: sticky;
  bottom: 24px;
  height: 0;
  display: flex;
  justify-content: center;
  z-index: 5;
  pointer-events: none;
}
.bif-chip {
  all: unset;
  box-sizing: border-box;
  pointer-events: auto;
  translate: 0 -100%;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 8px 0 18px;
  border-radius: 999px;
  background: rgb(20 20 22 / 0.82);
  backdrop-filter: blur(14px) saturate(1.4);
  -webkit-backdrop-filter: blur(14px) saturate(1.4);
  color: #fff;
  font-size: 14px;
  letter-spacing: 0.01em;
  box-shadow: 0 10px 30px -10px rgb(0 0 0 / 0.5), 0 0 0 1px rgb(255 255 255 / 0.06);
  cursor: pointer;
  view-transition-name: bif-chip;
  animation: bif-chip-in 0.4s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  transition: background 0.15s ease;
}
.bif-chip:hover { background: rgb(20 20 22 / 0.92); }
.bif-chip:focus-visible { outline: 2px solid #0085ff; outline-offset: 3px; }
.bif-chip-count {
  color: rgb(255 255 255 / 0.5);
  font-variant-numeric: tabular-nums;
}
.bif-chip-x {
  display: inline-grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.12);
  transition: background 0.15s ease;
}
.bif-chip:hover .bif-chip-x { background: rgb(255 255 255 / 0.22); }
@keyframes bif-chip-in { from { opacity: 0; transform: translateY(16px) scale(0.96); } }
@keyframes bif-chip-out { to { opacity: 0; transform: translateY(16px) scale(0.96); } }
::view-transition-new(bif-chip):only-child {
  animation: bif-chip-in 0.4s cubic-bezier(0.2, 0.8, 0.2, 1) 0.1s both;
}
::view-transition-old(bif-chip):only-child {
  animation: bif-chip-out 0.25s ease both;
}

/* Filter change: tiles glide to their new spots, others fade */
.bif-grid > li { view-transition-class: bif-t; }
::view-transition-group(*.bif-t) {
  animation-duration: 0.5s;
  animation-timing-function: cubic-bezier(0.2, 0.8, 0.2, 1);
}
::view-transition-new(*.bif-t):only-child {
  animation: bif-tile-in 0.4s cubic-bezier(0.2, 0.8, 0.2, 1) 0.12s both;
}
::view-transition-old(*.bif-t):only-child {
  animation: bif-tile-out 0.22s ease both;
}
@keyframes bif-tile-in { from { opacity: 0; transform: scale(0.94); } }
@keyframes bif-tile-out { to { opacity: 0; transform: scale(0.94); } }

.bif-grid {
  display: grid;
  gap: var(--bif-gap, 8px);
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 400px), 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}
.bif-tile {
  all: unset;
  display: block;
  width: 100%;
  position: relative;
  cursor: zoom-in;
  box-sizing: border-box;
}
.bif-thumb {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  overflow: hidden;
  background: var(--bif-placeholder, #eeeef0);
}
.bif-thumb.is-loading {
  background: linear-gradient(
    100deg,
    var(--bif-placeholder, #eeeef0) 30%,
    var(--bif-placeholder-hi, #f7f7f8) 50%,
    var(--bif-placeholder, #eeeef0) 70%
  );
  background-size: 300% 100%;
  animation: bif-sheen 1.6s ease-in-out infinite;
}
.bif-thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: transform 0.9s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.bif-thumb img.is-loaded {
  opacity: 1;
  animation: bif-develop 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) var(--bif-delay, 0ms) backwards;
}
.bif-tile:hover .bif-thumb img.is-loaded { transform: scale(1.035); }
@keyframes bif-develop {
  from { opacity: 0; filter: blur(14px); transform: scale(1.08); }
}
@keyframes bif-sheen {
  from { background-position: 100% 0; }
  to { background-position: 0 0; }
}
@media (prefers-reduced-motion: reduce) {
  .bif-thumb img, .bif-thumb img.is-loaded, .bif-thumb.is-loading {
    animation: none;
    transition: none;
  }
  .bif-tile:hover .bif-thumb img.is-loaded { transform: none; }
}
.bif-tile:focus-visible {
  outline: 3px solid #0085ff;
  outline-offset: -3px;
  z-index: 1;
}

/* ---------- Ambient ---------- */

/* A heavily blurred copy of the photo in focus fills the viewport behind the
   gallery, cross-fading as you scroll or hover. No pixel reads needed. */
.bif-ambient {
  position: fixed;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
  background: var(--bif-ambient-base, #0d0d10);
  opacity: 0;
  transition: opacity 0.9s ease;
}
.bif-ambient.is-visible { opacity: 1; }
.bif-ambient img,
.bif-glow img {
  position: absolute;
  inset: -15%;
  width: 130%;
  height: 130%;
  object-fit: cover;
  filter: blur(var(--bif-ambient-blur, 90px)) saturate(var(--bif-ambient-saturate, 1.5));
  animation: bif-ambient-in 1.4s ease both;
}
.bif-ambient-veil,
.bif-glow-veil {
  position: absolute;
  inset: 0;
  background: var(--bif-ambient-veil, rgb(10 10 14 / 0.5));
}
.bif-ambient-veil {
  /* vignette keeps edges calm and photos the brightest thing on screen */
  background:
    radial-gradient(120% 90% at 50% 40%, transparent 0%, rgb(0 0 0 / 0.35) 100%),
    var(--bif-ambient-veil, rgb(10 10 14 / 0.5));
}
.bif-root[data-ambient="light"] {
  --bif-ambient-base: #f4f4f2;
  --bif-ambient-veil: rgb(255 255 255 / 0.55);
  --bif-ambient-saturate: 1.3;
}
.bif-root[data-ambient] {
  padding: var(--bif-frame, clamp(12px, 4vw, 56px));
}
.bif-root[data-ambient] .bif-grid {
  gap: var(--bif-gap, 8px);
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
}
.bif-root[data-ambient] .bif-thumb {
  background: rgb(255 255 255 / 0.06);
}
.bif-root[data-ambient] .bif-tile {
  box-shadow: 0 18px 40px -24px rgb(0 0 0 / 0.6);
}
@keyframes bif-ambient-in { from { opacity: 0; } }
@media (hover: none) {
  .bif-ambient img { animation-duration: 2s; }
}

/* ---------- Darkroom ---------- */

/* Scroll-driven, no JS: photos sit muted at the screen edges and reach full
   colour near the centre, then fade back as they leave. Hover (or keyboard
   focus) develops a tile fully. The photo also drifts slowly inside its frame. */
@property --bif-dev { syntax: "<number>"; inherits: true; initial-value: 1; }
@property --bif-lift { syntax: "<number>"; inherits: true; initial-value: 0; }
@property --bif-top { syntax: "<number>"; inherits: true; initial-value: 0; }
/* At the top of the page the first rows can never reach the screen centre,
   so everything starts developed and the effect eases in as you scroll. */
@keyframes bif-top {
  from { --bif-top: 1; }
  to { --bif-top: 0; }
}
@keyframes bif-darkroom {
  0% { --bif-dev: var(--bif-dark-min, 0); }
  40%, 60% { --bif-dev: 1; }
  100% { --bif-dev: var(--bif-dark-min, 0); }
}
@keyframes bif-drift {
  from { translate: 0 -5%; }
  to { translate: 0 5%; }
}
@supports (animation-timeline: view()) {
  .bif-root[data-darkroom] {
    animation: bif-top linear both;
    animation-timeline: scroll(nearest block);
    animation-range: 0px 45vh;
  }
  .bif-root[data-darkroom] .bif-tile {
    view-timeline: --bif-tile block;
    animation: bif-darkroom linear both;
    animation-timeline: --bif-tile;
    animation-range: cover;
    transition: --bif-lift 0.7s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .bif-root[data-darkroom] .bif-tile:hover,
  .bif-root[data-darkroom] .bif-tile:focus-visible { --bif-lift: 1; }
  .bif-root[data-darkroom] .bif-thumb {
    --d: max(var(--bif-dev), var(--bif-lift), var(--bif-top));
    /* the photo in focus is sharp, full colour and full size; the rest
       recede: grey, dark, a little soft and slightly smaller */
    filter:
      grayscale(calc(1 - var(--d)))
      brightness(calc(0.4 + 0.6 * var(--d)))
      contrast(calc(0.8 + 0.2 * var(--d)))
      blur(calc((1 - var(--d)) * 2.5px));
    scale: calc(0.93 + 0.07 * var(--d));
    will-change: filter, scale;
  }
  /* The focus ring belongs to the photo, so it scales with it instead of
     being covered as the photo grows back to full size. */
  .bif-root[data-darkroom] .bif-tile:focus-visible { outline: none; }
  .bif-root[data-darkroom] .bif-tile:focus-visible::after {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    outline: 2px solid var(--bif-focus, #0085ff);
    outline-offset: 3px;
    scale: calc(0.93 + 0.07 * max(var(--bif-dev), var(--bif-lift), var(--bif-top)));
  }
  .bif-root[data-darkroom][data-ambient="dark"] { --bif-focus: rgb(255 255 255 / 0.85); }
  .bif-root[data-darkroom][data-ambient] .bif-tile { box-shadow: none; }
  .bif-root[data-darkroom][data-ambient] .bif-thumb {
    box-shadow: 0 18px 40px -24px rgb(0 0 0 / 0.6);
  }
  .bif-root[data-darkroom] .bif-thumb img {
    scale: 1.14;
    animation: bif-drift linear both;
    animation-timeline: --bif-tile;
    animation-range: cover;
  }
  .bif-root[data-darkroom] .bif-thumb img.is-loaded {
    animation:
      bif-develop 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) var(--bif-delay, 0ms) backwards,
      bif-drift linear both;
    animation-timeline: auto, --bif-tile;
    animation-range: normal, cover;
  }
}
@media (prefers-reduced-motion: reduce) {
  .bif-root[data-darkroom] .bif-thumb img,
  .bif-root[data-darkroom] .bif-thumb img.is-loaded { animation: none; scale: none; }
  .bif-root[data-darkroom] .bif-tile { transition: none; }
}

/* Lightbox glow: the open photo, blurred, replaces the flat black backdrop */
.bif-glow {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  --bif-ambient-blur: 110px;
  --bif-ambient-saturate: 1.6;
  --bif-ambient-veil: rgb(6 6 8 / 0.62);
}
.bif-glow img { animation-duration: 0.9s; }

/* ---------- Lightbox ---------- */

.bif-lightbox {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100dvh;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: #0b0b0c;
  color: #e7e7e9;
  overflow: hidden;
  font: inherit;
}
.bif-lightbox:focus { outline: none; }
.bif-lightbox::backdrop { background: #0b0b0c; }
.bif-lightbox[open] {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
}
.bif-lightbox[data-anim="fade"][open] { animation: bif-fade-in 0.25s ease both; }

.bif-stage {
  position: relative;
  z-index: 1;
  min-height: 0;
  box-sizing: border-box;
  padding: 56px 80px 20px;
  display: grid;
  place-items: center;
  container-type: size;
  touch-action: pan-y;
  user-select: none;
  -webkit-user-select: none;
}
.bif-frame {
  --ar: 1;
  position: relative;
  box-shadow: 0 50px 120px -40px rgb(0 0 0 / 0.85);
  width: min(100cqw, calc(100cqh * var(--ar)));
  aspect-ratio: var(--ar);
  overflow: hidden;
  background: #161618;
  view-transition-name: ${HERO};
}
.bif-frame img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  -webkit-user-drag: none;
}
.bif-full { opacity: 0; transition: opacity 0.45s ease; }
.bif-full.is-loaded { opacity: 1; }
.bif-spinner {
  position: absolute;
  right: 10px;
  bottom: 10px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1.5px solid rgb(255 255 255 / 0.2);
  border-top-color: rgb(255 255 255 / 0.8);
  animation: bif-spin 0.8s linear infinite;
}
.bif-frame.bif-enter-next { animation: bif-enter-next 0.38s cubic-bezier(0.2, 0.8, 0.2, 1) both; }
.bif-frame.bif-enter-prev { animation: bif-enter-prev 0.38s cubic-bezier(0.2, 0.8, 0.2, 1) both; }
.bif-lightbox[data-anim="fade"] .bif-frame:not(.bif-enter-next):not(.bif-enter-prev) {
  animation: bif-pop-in 0.3s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}

.bif-btn {
  all: unset;
  box-sizing: border-box;
  display: inline-grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 999px;
  color: rgb(255 255 255 / 0.5);
  cursor: pointer;
  transition: color 0.15s ease, opacity 0.2s ease;
}
.bif-btn:hover { color: #fff; }
.bif-btn:focus-visible { outline: 1px solid rgb(255 255 255 / 0.5); }
.bif-btn:disabled { opacity: 0 !important; pointer-events: none; }

.bif-nav {
  position: absolute;
  top: 50%;
  translate: 0 -50%;
  opacity: 0;
}
.bif-stage:hover .bif-nav,
.bif-nav:focus-visible { opacity: 1; }
.bif-nav.bif-prev { left: 18px; }
.bif-nav.bif-next { right: 18px; }

.bif-topbar {
  position: fixed;
  inset: 0 0 auto 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px 6px 24px;
  pointer-events: none;
  z-index: 2;
}
.bif-topbar > * { pointer-events: auto; }
.bif-count {
  font-size: 12px;
  letter-spacing: 0.08em;
  font-variant-numeric: tabular-nums;
  color: rgb(255 255 255 / 0.4);
}

.bif-info {
  position: relative;
  z-index: 1;
  view-transition-name: bif-info;
  justify-self: center;
  width: 100%;
  max-width: 720px;
  box-sizing: border-box;
  padding: 0 24px 28px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 14px;
  line-height: 1.55;
  animation: bif-fade-in 0.35s ease both;
}
.bif-caption {
  margin: 0;
  color: rgb(255 255 255 / 0.8);
  white-space: pre-line;
  overflow-wrap: anywhere;
  max-height: 30dvh;
  overflow-y: auto;
}
.bif-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
  font-size: 12.5px;
  color: rgb(255 255 255 / 0.4);
  font-variant-numeric: tabular-nums;
}
.bif-tag {
  all: unset;
  cursor: pointer;
  color: rgb(255 255 255 / 0.6);
  transition: color 0.15s ease;
}
.bif-tag:hover,
.bif-tag.is-active { color: #fff; }
.bif-tag:focus-visible,
.bif-link:focus-visible { outline: 1px solid rgb(255 255 255 / 0.5); outline-offset: 2px; }
.bif-meta-end {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 14px;
}
.bif-stat,
.bif-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.bif-link {
  color: inherit;
  text-decoration: none;
  transition: color 0.15s ease;
}
.bif-link:hover { color: #fff; }

/* View transition: the lightbox is its own layer, stacked above any named
   layers of the host page (e.g. a sticky header) during the animation. */
.bif-lightbox[open] { view-transition-name: bif-lightbox; }
::view-transition-group(bif-lightbox) { z-index: 1000; animation-duration: 0.3s; }
::view-transition-group(${HERO}) { z-index: 1001; }
::view-transition-group(bif-info) { z-index: 1002; }
::view-transition-group(bif-chip) { z-index: 1000; }

/* View transition: thumbnail grows into the lightbox */
::view-transition-group(${HERO}) {
  animation-duration: 0.45s;
  animation-timing-function: cubic-bezier(0.2, 0.8, 0.2, 1);
}
::view-transition-old(${HERO}),
::view-transition-new(${HERO}) {
  width: 100%;
  height: 100%;
  object-fit: cover;
  animation-duration: 0.45s;
}
::view-transition-old(root),
::view-transition-new(root) { animation-duration: 0.3s; }
::view-transition-new(bif-info) {
  animation: bif-info-in 0.45s cubic-bezier(0.2, 0.8, 0.2, 1) 0.1s both;
}
::view-transition-old(bif-info) {
  animation: bif-fade-out 0.15s ease both;
}
@keyframes bif-info-in { from { opacity: 0; transform: translateY(8px); } }
@keyframes bif-fade-out { to { opacity: 0; } }

@media (max-width: 640px) {
  .bif-stage { padding: 52px 0 14px; }
  .bif-info { padding: 0 16px 20px; }
  .bif-topbar { padding-left: 16px; }
}
@media (hover: none) {
  .bif-nav { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .bif-ambient img, .bif-glow img { animation: none; }
  .bif-ambient { transition: none; }
  .bif-lightbox *, .bif-lightbox { animation: none !important; transition: none !important; }
}
`;

/* ---------- Grid image ---------- */

// One shared observer: tiles that scroll into view together get increasing
// delays so a row "develops" left-to-right instead of all at once.
const STAGGER_MS = 60;
const STAGGER_MAX = 8;
const lazyCallbacks = new WeakMap();
let lazyObserver = null;

function observeLazy(el, onVisible) {
  if (!lazyObserver) {
    lazyObserver = new IntersectionObserver(
      (entries) => {
        entries
          .filter((e) => e.isIntersecting)
          .sort(
            (a, b) =>
              a.boundingClientRect.top - b.boundingClientRect.top ||
              a.boundingClientRect.left - b.boundingClientRect.left
          )
          .forEach((entry, i) => {
            lazyObserver.unobserve(entry.target);
            lazyCallbacks.get(entry.target)?.(Math.min(i, STAGGER_MAX) * STAGGER_MS);
            lazyCallbacks.delete(entry.target);
          });
      },
      { rootMargin: "200px" }
    );
  }
  lazyCallbacks.set(el, onVisible);
  lazyObserver.observe(el);
  return () => {
    lazyObserver.unobserve(el);
    lazyCallbacks.delete(el);
  };
}

function LazyImage({ src, alt }) {
  const [delay, setDelay] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const ref = useRef(null);

  useEffect(() => observeLazy(ref.current, setDelay), []);

  return (
    <span ref={ref} class={`bif-thumb${loaded ? "" : " is-loading"}`}>
      {delay != null && (
        <img
          src={src}
          alt={alt}
          decoding="async"
          draggable={false}
          class={loaded ? "is-loaded" : ""}
          style={{ "--bif-delay": `${delay}ms` }}
          onLoad={() => setLoaded(true)}
        />
      )}
    </span>
  );
}

/* ---------- Ambient ---------- */

// Stack of blurred layers: the newest fades in over the previous one, which
// is dropped once the fade has finished.
function AmbientLayers({ src, instant = false }) {
  const [layers, setLayers] = useState([]);

  useEffect(() => {
    if (!src) return;
    setLayers((ls) =>
      ls[ls.length - 1]?.src === src
        ? ls
        : instant
        ? [{ src, key: `${src}-${Date.now()}`, instant }]
        : [...ls.filter((l) => l.src !== src).slice(-1), { src, key: `${src}-${Date.now()}` }]
    );
  }, [src]);

  useEffect(() => {
    if (layers.length < 2) return;
    const t = setTimeout(() => setLayers((ls) => ls.slice(-1)), 2200);
    return () => clearTimeout(t);
  }, [layers]);

  return layers.map((l) => (
    <img
      key={l.key}
      src={l.src}
      alt=""
      decoding="async"
      style={l.instant ? { animation: "none" } : undefined}
    />
  ));
}

function Ambient({ src, visible, instant }) {
  return (
    <div class={`bif-ambient${visible ? " is-visible" : ""}`} aria-hidden="true">
      <AmbientLayers src={src} instant={instant} />
      <span class="bif-ambient-veil" />
    </div>
  );
}

/* ---------- Lightbox ---------- */

function LightboxFrame({ item, direction }) {
  const [loaded, setLoaded] = useState(false);
  const [ratio, setRatio] = useState(item.aspectRatio || 1);

  return (
    <div
      class={`bif-frame${direction ? ` bif-enter-${direction}` : ""}`}
      style={{ "--ar": ratio }}
    >
      <img
        src={item.thumb}
        alt=""
        aria-hidden="true"
        draggable={false}
        onLoad={(e) => {
          if (!item.aspectRatio && e.currentTarget.naturalHeight) {
            setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight);
          }
        }}
      />
      <img
        class={`bif-full${loaded ? " is-loaded" : ""}`}
        src={item.fullsize}
        alt={item.alt || ""}
        draggable={false}
        onLoad={() => setLoaded(true)}
      />
      {!loaded && <span class="bif-spinner" aria-hidden="true" />}
    </div>
  );
}

function LightboxDetails({ item, activeTag, onTag }) {
  const { post } = item;
  const { text, hashtags } = parseTextAndHashtags(post.text);

  return (
    <div class="bif-info">
      {text && <p class="bif-caption">{text}</p>}
      <div class="bif-meta">
        {hashtags.map((tag) =>
          tag === activeTag ? (
            <button
              key={tag}
              type="button"
              class="bif-tag is-active"
              onClick={() => onTag(null)}
              aria-label={`Clear ${tag} filter and show all photos`}
            >
              #{tag} ×
            </button>
          ) : (
            <button
              key={tag}
              type="button"
              class="bif-tag"
              onClick={() => onTag(tag)}
              aria-label={`Show all photos tagged ${tag}`}
            >
              #{tag}
            </button>
          )
        )}
        <span class="bif-meta-end">
          <time dateTime={post.createdAt}>
            {dateFormat.format(new Date(post.createdAt))}
          </time>
          <span class="bif-stat" aria-label={`${post.likeCount} likes`}>
            <Icon d={ICONS.heart} size={13} />
            {compactNumber.format(post.likeCount)}
          </span>
          <a
            class="bif-link"
            href={postUrl(post)}
            target="_blank"
            rel="noopener"
            aria-label="View on Bluesky"
          >
            Bluesky
            <Icon d={ICONS.external} size={12} />
          </a>
        </span>
      </div>
    </div>
  );
}

function Lightbox({
  dialogRef,
  items,
  index,
  direction,
  onPrev,
  onNext,
  onRequestClose,
  onClosed,
  onTag,
  activeTag,
}) {
  const item = index != null ? items[index] : null;
  const swipe = useRef(null);
  const suppressClick = useRef(false);

  // Preload neighbours so prev/next feel instant.
  useEffect(() => {
    if (index == null) return;
    [index - 1, index + 1].forEach((i) => {
      if (items[i]) new Image().src = items[i].fullsize;
    });
  }, [index, items]);

  const onKeyDown = (e) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onNext();
    }
  };

  const onPointerDown = (e) => {
    swipe.current = { x: e.clientX, y: e.clientY };
  };

  const onPointerUp = (e) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      suppressClick.current = true;
      dx < 0 ? onNext() : onPrev();
    }
  };

  const onStageClick = (e) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    // Clicking the empty area around the photo closes the viewer.
    if (e.target === e.currentTarget) onRequestClose();
  };

  const key = item ? `${item.post.uri}-${item.imageIndex}` : null;

  return (
    <dialog
      ref={dialogRef}
      class="bif-lightbox"
      tabIndex={-1}
      aria-label="Photo viewer"
      onCancel={(e) => {
        e.preventDefault();
        onRequestClose();
      }}
      onClose={onClosed}
      onKeyDown={onKeyDown}
    >
      {item && (
        <>
          <div class="bif-glow" aria-hidden="true">
            <AmbientLayers src={item.thumb} />
            <span class="bif-glow-veil" />
          </div>
          <div class="bif-topbar">
            <span class="bif-count" aria-live="polite">
              {activeTag && `#${activeTag} · `}
              {index + 1} / {items.length}
            </span>
            <button
              type="button"
              class="bif-btn"
              onClick={onRequestClose}
              aria-label="Close"
            >
              <Icon d={ICONS.close} size={22} />
            </button>
          </div>

          <div
            class="bif-stage"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => (swipe.current = null)}
            onClick={onStageClick}
          >
            <LightboxFrame key={key} item={item} direction={direction} />
            <button
              type="button"
              class="bif-btn bif-nav bif-prev"
              onClick={onPrev}
              disabled={index === 0}
              aria-label="Previous photo"
            >
              <Icon d={ICONS.prev} />
            </button>
            <button
              type="button"
              class="bif-btn bif-nav bif-next"
              onClick={onNext}
              disabled={index === items.length - 1}
              aria-label="Next photo"
            >
              <Icon d={ICONS.next} />
            </button>
          </div>

          <LightboxDetails
            key={key}
            item={item}
            activeTag={activeTag}
            onTag={onTag}
          />
        </>
      )}
    </dialog>
  );
}

/* ---------- Feed ---------- */

function ImageFeed({ handle, ambient = null, darkroom = false }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterHashtag, setFilterHashtag] = useState(
    () => history.state?.bifTag ?? null
  );
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [direction, setDirection] = useState(null);
  const rootRef = useRef(null);
  const dialogRef = useRef(null);
  const indexRef = useRef(null);
  indexRef.current = lightboxIndex;
  const filterRef = useRef(null);
  filterRef.current = filterHashtag;
  const [focusId, setFocusId] = useState(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (handle) {
      setLoading(true);
      getImagePostsFromUser(handle)
        .then(setPosts)
        .finally(() => setLoading(false));
    }
  }, [handle]);

  useEffect(() => () => lockScroll(false), []);

  const allImages = posts.flatMap((post) => {
    const { hashtags } = parseTextAndHashtags(post.text);
    return post.images.map((image, imageIndex) => ({
      ...image,
      imageIndex,
      hashtags,
      post,
    }));
  });
  allImages.forEach((item, i) => (item.id = i));

  const filteredImages = filterHashtag
    ? allImages.filter((item) => item.hashtags.includes(filterHashtag))
    : allImages;

  const tileAt = (i) => rootRef.current?.querySelector(`[data-tile="${i}"]`);

  // A tile keeps the hero name until its close transition finishes; clear any
  // leftovers so a quick re-open never has two elements with the same name.
  const clearHeroNames = () =>
    rootRef.current
      ?.querySelectorAll("[data-tile]")
      .forEach((el) => (el.style.viewTransitionName = ""));

  const openLightbox = (i) => {
    const dialog = dialogRef.current;
    const tile = tileAt(i);

    const show = async () => {
      setDirection(null);
      setLightboxIndex(i);
      await nextTick();
      dialog.showModal();
      dialog.focus({ preventScroll: true });
      lockScroll(true);
    };

    if (!canViewTransition() || !tile) {
      dialog.dataset.anim = "fade";
      show();
      return;
    }

    delete dialog.dataset.anim;
    clearHeroNames();
    tile.style.viewTransitionName = HERO;
    startTransition(async () => {
      tile.style.viewTransitionName = "";
      await show();
    });
  };

  // After viewing a photo, keep it as the ambient mood when the lightbox
  // closes, until the visitor deliberately hovers another photo (or scrolls
  // well away).
  const ambientPinRef = useRef(null);
  const pinAmbientTo = (i) => {
    const item = filteredImages[i];
    if (!ambient || !item) return;
    ambientPinRef.current = { id: item.id, scrollY: scrollTopOf(rootRef.current) };
    setFocusId(item.id);
  };

  useEffect(() => {
    if (lightboxIndex != null) pinAmbientTo(lightboxIndex);
  }, [lightboxIndex]);

  const closeLightbox = ({ animate = true } = {}) => {
    const i = indexRef.current;
    const dialog = dialogRef.current;
    if (i == null || !dialog) return;

    const tile = tileAt(i);
    if (tile) {
      const r = tile.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) {
        tile.scrollIntoView({ block: "center", behavior: "instant" });
      }
    }
    pinAmbientTo(i);

    const hide = async () => {
      if (dialog.open) dialog.close();
      lockScroll(false);
      setLightboxIndex(null);
      await nextTick();
    };

    if (!animate || !canViewTransition() || !tile) {
      hide();
      return;
    }

    const transition = startTransition(async () => {
      await hide();
      clearHeroNames();
      tile.style.viewTransitionName = HERO;
    });
    transition.finished.finally(() => {
      tile.style.viewTransitionName = "";
    });
  };

  const step = (delta) => {
    const i = indexRef.current;
    if (i == null) return;
    const next = i + delta;
    if (next < 0 || next >= filteredImages.length) return;
    setDirection(delta > 0 ? "next" : "prev");
    setLightboxIndex(next);
  };

  // Give every tile a unique transition name for the duration of a filter
  // change so the browser can animate each one to its new position.
  const nameTiles = () =>
    rootRef.current
      ?.querySelectorAll(".bif-grid > li")
      .forEach((li) => (li.style.viewTransitionName = `bif-t-${li.dataset.id}`));
  const unnameTiles = () =>
    rootRef.current
      ?.querySelectorAll(".bif-grid > li")
      .forEach((li) => (li.style.viewTransitionName = ""));

  const applyFilter = (tag) => {
    if (tag === filterRef.current) return;

    const update = async () => {
      setFilterHashtag(tag);
      await nextTick();
      if (rootRef.current) scrollToTopOf(rootRef.current);
    };

    if (!canViewTransition()) {
      update();
      return;
    }

    nameTiles();
    const transition = startTransition(async () => {
      await update();
      nameTiles();
    });
    transition.finished.finally(unnameTiles);
  };

  // Filters are kept in session history (no URL change) so the browser's
  // Back button returns to the unfiltered gallery.
  const filterByTag = (tag) => {
    closeLightbox({ animate: false });
    const inFilteredEntry = history.state?.bifTag != null;
    if (tag == null) {
      if (inFilteredEntry) history.back(); // popstate applies the change
      else applyFilter(null);
      return;
    }
    const state = { ...history.state, bifTag: tag };
    if (inFilteredEntry) history.replaceState(state, "");
    else history.pushState(state, "");
    applyFilter(tag);
  };

  const popRef = useRef(null);
  popRef.current = (e) => {
    closeLightbox({ animate: false });
    applyFilter(e.state?.bifTag ?? null);
  };
  useEffect(() => {
    const onPop = (e) => popRef.current(e);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Ambient: on desktop, follow a hovered tile (after a dwell), otherwise the
  // one nearest the viewport centre. On touch, change only on scroll pauses.
  const hoverRef = useRef(null);
  useEffect(() => {
    if (!ambient || loading) return;
    const root = rootRef.current;
    let raf = 0;
    let timer = 0;
    let pending = null;
    // Hover needs a deliberate dwell before the mood shifts; scrolling only a
    // short settle so the background keeps up with the page.
    const HOVER_DWELL_MS = 1200;
    const SCROLL_SETTLE_MS = 160;
    const propose = (id, delay) => {
      const pin = ambientPinRef.current;
      if (pin) {
        if (id == null || id === pin.id) return; // keep the viewed photo
        ambientPinRef.current = null; // a different photo takes over
      }
      if (id === pending) return; // still dwelling on the same tile
      clearTimeout(timer);
      pending = id;
      if (id == null) return;
      timer = setTimeout(() => {
        pending = null;
        const pin = ambientPinRef.current;
        if (pin && pin.id !== id) return; // a photo was viewed meanwhile
        setFocusId(id);
      }, delay);
    };
    // The tile at the viewport centre, or null while a viewed photo is still
    // pinned (until the page has scrolled well away from it).
    const centerTile = () => {
      const pin = ambientPinRef.current;
      if (pin) {
        if (Math.abs(scrollTopOf(root) - pin.scrollY) < window.innerHeight / 2) return null;
        ambientPinRef.current = null; // scrolled well away: follow the page again
      }
      const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
      const li = el?.closest?.(".bif-grid > li");
      return li && root.contains(li) ? li : null;
    };

    // Desktop: follow the centre tile shortly after it changes.
    const fromCenter = () => {
      raf = 0;
      if (hoverRef.current != null) return;
      const li = centerTile();
      if (li) propose(Number(li.dataset.id), SCROLL_SETTLE_MS);
    };

    // Touch (no hover): only change once scrolling has stopped, and only when
    // one photo is clearly centred, so a flick or a pause between two photos
    // never shifts the mood.
    const touch = window.matchMedia?.("(hover: none)").matches;
    const TOUCH_SETTLE_MS = 400;
    const CENTRED = 0.3; // photo centre within 30% of its height of screen centre
    let settleTimer = 0;
    const fromDominant = () => {
      const pin = ambientPinRef.current;
      if (pin) {
        if (Math.abs(scrollTopOf(root) - pin.scrollY) < window.innerHeight / 2) return;
        ambientPinRef.current = null;
      }
      const mid = window.innerHeight / 2;
      let best = null;
      root.querySelectorAll(".bif-grid > li").forEach((li) => {
        const r = li.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) return;
        const dist = Math.abs(r.top + r.height / 2 - mid);
        if (!best || dist < best.dist) best = { li, dist, height: r.height };
      });
      if (best && best.dist <= CENTRED * best.height) {
        setFocusId(Number(best.li.dataset.id));
      }
    };

    const onScroll = touch
      ? () => {
          clearTimeout(settleTimer);
          settleTimer = setTimeout(fromDominant, TOUCH_SETTLE_MS);
        }
      : () => {
          if (!raf) raf = requestAnimationFrame(fromCenter);
        };
    const onOver = (e) => {
      if (e.pointerType !== "mouse") return; // taps aren't hovers
      const li = e.target.closest?.(".bif-grid > li");
      hoverRef.current = li ? Number(li.dataset.id) : null;
      if (li) propose(hoverRef.current, HOVER_DWELL_MS);
      else propose(null);
    };
    const onLeave = (e) => {
      if (e.pointerType !== "mouse") return;
      hoverRef.current = null;
      onScroll();
    };
    const io = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: "-25% 0px -25% 0px" }
    );
    io.observe(root);
    // capture: also hears scrolling of an inner host scroller
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onScroll);
    root.addEventListener("pointerover", onOver);
    root.addEventListener("pointerleave", onLeave);
    touch ? fromDominant() : fromCenter();
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      clearTimeout(settleTimer);
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
      root.removeEventListener("pointerover", onOver);
      root.removeEventListener("pointerleave", onLeave);
    };
  }, [ambient, loading]);

  const focusItem =
    allImages.find((item) => item.id === focusId) ?? filteredImages[0] ?? null;

  if (loading) {
    return (
      <div>
        <style>{STYLES}</style>
        <div class="bif-grid">
          {Array.from({ length: 12 }).map((_, idx) => (
            <span key={idx} class="bif-thumb is-loading" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      class="bif-root"
      data-ambient={ambient || undefined}
      data-darkroom={darkroom || undefined}
      style={{ position: "relative" }}
    >
      <style>{STYLES}</style>
      {ambient && (
        <Ambient
          src={focusItem?.thumb}
          visible={inView}
          instant={lightboxIndex != null}
        />
      )}
      <ul class="bif-grid" aria-label={`Photos from @${handle}`}>
        {filteredImages.map((item, idx) => (
          <li key={item.id} data-id={item.id}>
            <button
              type="button"
              class="bif-tile"
              data-tile={idx}
              onClick={() => openLightbox(idx)}
              aria-label={`Open photo ${idx + 1}: ${
                item.alt || parseTextAndHashtags(item.post.text).text || "untitled"
              }`}
            >
              <LazyImage src={item.thumb} alt="" />
            </button>
          </li>
        ))}
      </ul>

      {filterHashtag && (
        <div class="bif-chip-dock">
          <button
            type="button"
            class="bif-chip"
            onClick={() => filterByTag(null)}
            aria-label={`Clear ${filterHashtag} filter and show all photos`}
          >
            <span>
              #{filterHashtag}{" "}
              <span class="bif-chip-count">· {filteredImages.length}</span>
            </span>
            <span class="bif-chip-x" aria-hidden="true">
              <Icon d={ICONS.close} size={14} />
            </span>
          </button>
        </div>
      )}

      <Lightbox
        dialogRef={dialogRef}
        items={filteredImages}
        index={lightboxIndex}
        direction={direction}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
        onRequestClose={() => closeLightbox()}
        onClosed={() => {
          if (indexRef.current != null) pinAmbientTo(indexRef.current);
          lockScroll(false);
          setLightboxIndex(null);
        }}
        onTag={filterByTag}
        activeTag={filterHashtag}
      />
    </div>
  );
}

class BlueskyImageFeed extends HTMLElement {
  static get observedAttributes() {
    return ["user-profile", "ambient", "darkroom"];
  }

  connectedCallback() {
    this.#render();
  }

  disconnectedCallback() {
    render(null, this);
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue !== newValue && this.isConnected) this.#render();
  }

  #render() {
    // <bluesky-image-feed ambient> → dark; ambient="light" → light wash
    const ambient = this.hasAttribute("ambient")
      ? this.getAttribute("ambient") === "light"
        ? "light"
        : "dark"
      : null;
    render(
      <ImageFeed
        handle={this.getAttribute("user-profile")}
        ambient={ambient}
        darkroom={this.hasAttribute("darkroom")}
      />,
      this
    );
  }
}

customElements.define("bluesky-image-feed", BlueskyImageFeed);
