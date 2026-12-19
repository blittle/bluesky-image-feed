# Bluesky Image Feed

A web component for displaying image feeds from Bluesky profiles. See an example at https://photos.bretlittle.com/pages/feed.

## Features

- 📸 Displays all images from a Bluesky user's feed
- 🖼️ Full-screen lightbox with full-resolution images, swipe and keyboard navigation
- 🏷️ Hashtag filtering with animated transitions
- ✨ View-transition animations (graceful fallback; respects reduced motion)
- ♿ Accessible: native dialog, focus management, keyboard support
- 🎨 Customizable with CSS custom properties

## Installation

### Via NPM

```bash
npm install bluesky-image-feed
```

Then import in your JavaScript:

```javascript
import "bluesky-image-feed";
```

### Via CDN (unpkg)

Add this script tag to your HTML:

```html
<script
  type="module"
  src="https://unpkg.com/bluesky-image-feed@latest/dist/bluesky-image-feed.js"
></script>
```

## Usage

```html
<!DOCTYPE html>
<html>
  <head>
    <title>My Bluesky Images</title>
  </head>
  <body>
    <!-- Add a container with max-width for best results -->
    <div style="max-width: 1200px; margin: 0 auto;">
      <bluesky-image-feed
        user-profile="username.bsky.social"
      ></bluesky-image-feed>
    </div>

    <script
      type="module"
      src="https://unpkg.com/bluesky-image-feed@latest/dist/bluesky-image-feed.js"
    ></script>
  </body>
</html>
```

## Attributes

- `user-profile` (required): The Bluesky handle to display images from (e.g., "username.bsky.social")

## Styling

Set these CSS custom properties on the element (or any ancestor):

| Property | Default | Description |
| --- | --- | --- |
| `--bif-gap` | `8px` | Space between photos |
| `--bif-placeholder` | `#eeeef0` | Tile color while a photo loads |
| `--bif-placeholder-hi` | `#f7f7f8` | Highlight of the loading shimmer |

```css
bluesky-image-feed {
  --bif-gap: 4px;
}
```

## Customization

The component is full-width and uses container queries to adapt to its container size. Wrap it in a container to control the width:

```html
<!-- Fixed width -->
<div style="max-width: 1200px; margin: 0 auto;">
  <bluesky-image-feed user-profile="username.bsky.social"></bluesky-image-feed>
</div>

<!-- Full width -->
<bluesky-image-feed user-profile="username.bsky.social"></bluesky-image-feed>

<!-- Sidebar (narrow) -->
<div style="width: 400px;">
  <bluesky-image-feed user-profile="username.bsky.social"></bluesky-image-feed>
</div>
```

## Interaction

- **Click a photo** to open it full-screen with its caption, tags, date, and like count
- **Navigate** with ←/→, the on-screen arrows, or by swiping; **Escape** or ✕ closes
- **Click a tag** in the viewer to filter the gallery to photos with that tag
- **Clear a filter** with the floating pill at the bottom of the gallery, the active tag in the viewer, or the browser's Back button
