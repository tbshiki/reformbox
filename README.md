[English](README.md) | [日本語](docs/README.ja.md)

# ReformBox – Universal Lightbox

A WordPress plugin that extends the Lightbox concept beyond images. It adds lightbox support for **Group, Paragraph, and Video blocks with poster images**, while delegating **Image** behavior to WordPress core, all configured through the native Block Editor UI.

[![WordPress Plugin Version](https://img.shields.io/wordpress/plugin/v/reformbox?logo=wordpress)](https://wordpress.org/plugins/reformbox/)
[![WordPress Tested](https://img.shields.io/wordpress/plugin/tested/reformbox?logo=wordpress)](https://wordpress.org/plugins/reformbox/)
![GitHub License](https://img.shields.io/github/license/tbshiki/reformbox)

> **Status:** v0.3.5 - accessibility hardening and development dependency updates

## What is ReformBox?

Traditional lightbox plugins only enlarge images. ReformBox redefines the lightbox as a **Universal Content Container** for the blocks it currently supports, letting you reuse Gutenberg content in a modal overlay.

### Use Cases

- **Image zoom (Core integration)** - Click the image link to open the WordPress core lightbox (ReformBox only provides the sidebar toggle linkage)
- **Video player (poster required)** - Click the poster image to play video content in a lightbox overlay
- **Detail popups** - Show additional text, descriptions, or FAQ answers
- **CTA modals** - Display a call-to-action form or message
- **Content previews** - Preview grouped content (text + images + buttons) in a modal
- **Inline galleries** - *(planned)* Navigate multiple items with prev/next

## Features

| Feature | Status |
|---|---|
| Image Block -> Lightbox (WordPress Core) | ✅ |
| Video Block -> Lightbox (poster required) | ✅ |
| Group Block as Lightbox Container | ✅ |
| Group Split Mode (Preview/Modal slots) | ✅ |
| Paragraph Block as Self-Lightbox | ✅ |
| Zoom animation (core-aligned) | ✅ |
| ESC key close | ✅ |
| Overlay click close (optional) | ✅ |
| Focus trap & keyboard navigation | ✅ |
| ARIA dialog attributes | ✅ |
| Background inert while open | ✅ |
| Lazy-loaded assets | ✅ |
| RTL support | ✅ |
| Admin settings page (`Settings -> ReformBox`) | ✅ |
| Plugin list `Settings` action link | ✅ |
| Gallery navigation (prev/next) | 🔜 Planned |
| Embed Block support | 🔜 Planned |
| Custom animation hooks | 🔜 Planned |

## How It Works

ReformBox adds a **"ReformBox" panel** to the Block Editor sidebar for supported blocks. No custom blocks to learn - it extends the blocks you already use.

### Block Roles

| Role | Blocks | Description |
|---|---|---|
| **Container** | Group | Supports `same` mode (same content in page + modal) and `split` mode (separate Preview/Modal direct child groups) |
| **Self-Lightbox** | Paragraph, Video with poster image | Clicks itself to open in a lightbox (video uses poster image as the trigger) |
| **Core Image Integration** | Image (`core/image`) | ReformBox panel toggles core lightbox setting (`lightbox.enabled`), while rendering/click behavior remains WordPress core |

### Workflow

1. **Add a supported block** - Group/Paragraph/Image, or a Video block with a poster image.
2. **Enable lightbox** - Toggle ReformBox in the sidebar (for Image, toggle Core Image Lightbox).
3. **Done** - Visitors click the block and its content appears in a modal overlay.

For **Video** blocks, first set a poster image in the block settings, then toggle "Enable Lightbox on Click" in the ReformBox panel. If no poster is set, the toggle stays disabled.
For **Image** blocks, "Enable Core Image Lightbox" in the ReformBox panel only toggles the core setting. ReformBox does not replace image overlay rendering; the open behavior remains WordPress core.
For **Group** blocks, you can choose `Display Mode`: `Same` (legacy behavior) or `Split` (assign direct child Group blocks to `Preview` / `Modal` slots).
In `Split` mode, direct child Groups set to `Preview` render in-page, `Modal` groups render inside the overlay, and unassigned child Groups (`none`) are rendered in both. If modal content is still empty, ReformBox falls back to the Preview content.
`Slot Type` controls appear only on direct child Group blocks inside the split parent.
When a parent Group already has ReformBox enabled, nested blocks follow the parent: their ReformBox controls show as off and are disabled, and they do not get a lightbox of their own. Their own settings are kept and apply again once the parent is disabled.

### Settings

| Setting | Available On | Options |
|---|---|---|
| Enable ReformBox | Group, Paragraph, Video with poster image | On / Off |
| Enable Core Image Lightbox | Image | On / Off (syncs `core/image` `lightbox.enabled`) |
| Display Mode | Group (when ReformBox enabled) | Same / Split |
| Slot Type | Direct child Group inside Split parent | Preview / Modal / Preview + Modal (Both) |
| Close on Overlay Click | Group, Paragraph, Video with poster image | On / Off |

Global overlay background color and opacity are configured in **WordPress Admin -> Settings -> ReformBox**.
Once the background differs from the default, the close button turns white or black when that keeps at least 3:1 contrast whatever page shows through the background. On a faint or mid-tone background, where neither can, it keeps the color it has with the default background.
You can also open the same screen from **Plugins -> ReformBox -> Settings**.

## Requirements

- WordPress 6.6+
- PHP 7.4+
- Block Editor (Gutenberg)

## Installation

1. Download or clone this repository into `wp-content/plugins/reformbox/`
2. Run `npm install && npm run build`
3. Activate **ReformBox - Universal Lightbox** in WordPress Admin -> Plugins

## Development

```bash
# Install dependencies
npm install

# Development build (watch mode)
npm run start

# Production build
npm run build

# Create distributable plugin ZIP (reformbox.zip)
npm run release:zip
```

### Distributable ZIP

Run this before publishing a release:

```bash
npm install
npm run lint:js
npm run lint:css
npm run release:zip
```

This generates `reformbox.zip` at the project root, ready to upload in **WordPress Admin -> Plugins -> Add New Plugin -> Upload Plugin**.

The ZIP intentionally includes both compiled assets and the original `src/`, `package.json`, and `webpack.config.js` files so WordPress.org reviewers can inspect the human-readable source that produced the build output.

Packaging (`npm run release:zip`, `npm run package:zip`, and the `--svn-dir` sync) stops before writing anything when:

- the version declarations disagree (the same check as `npm run check:version`);
- an entry listed in `files` in `package.json` is missing, such as `build/` before `npm run build`;
- an entry in the plugin root is neither shipped through `files` nor listed as development-only at the top of `scripts/plugin-zip.js`, so a new file is never dropped from the ZIP by accident. Git-ignored entries are skipped.

On success it prints every packed file, the ZIP size, its SHA-256, and the commit it was built from. A warning lists shipped paths that differ from that commit; the ZIP is still written.

### WordPress.org Release

For a plugin-directory release:

```bash
npm install
npm run lint:js
npm run lint:css
npm run build
npm run release:zip
```

Then:

1. Run the **Plugin Check** plugin with the `Plugin Repo` ruleset.
2. Verify the plugin on the latest stable WordPress release before updating `Tested up to`.
3. Copy the plugin to WordPress.org SVN `trunk/`, including the built `build/` assets.
4. Confirm the assigned plugin-directory slug is `reformbox` so it matches the plugin Text Domain before the first SVN import.
5. Copy the same release to `tags/<version>/` and keep `readme.txt` `Stable tag` aligned with the released version.

### Project Structure

```text
reformbox/
├── reformbox.php              # Plugin bootstrap
├── includes/
│   └── class-reformbox.php    # Core class (assets + render_block filters)
├── src/
│   ├── editor/
│   │   ├── index.js           # Block Editor extensions (filters + UI)
│   │   └── editor.css         # Editor-only styles
│   ├── view.js                # Frontend lightbox (vanilla JS)
│   └── style.css              # Frontend styles
├── build/                     # Compiled assets (git-ignored)
├── package.json
└── webpack.config.js
```

### Architecture

- **No custom blocks** - Extends core blocks via `blocks.registerBlockType`, `editor.BlockEdit`, and `editor.BlockListBlock` WordPress JS filters
- **Core-first image lightbox** - `core/image` self-lightbox behavior is delegated to WordPress core lightbox
- **Core-aligned custom overlays** - ReformBox reuses core lightbox class conventions where practical (`wp-lightbox-overlay`, `wp-lightbox-close-button` / `close-button`, `wp-lightbox-container`)
- **Server-side rendering** - PHP `render_block_core/{name}` filters inject lightbox markup on the frontend
- **Split group rendering** - In `split` mode, child `core/group` blocks are mapped into preview/modal output with safe modal fallback
- **Non-destructive** - No `save()` modifications, so blocks remain valid with or without the plugin active
- **Lazy loading** - CSS/JS only enqueued when a page contains lightbox-enabled blocks; the same applies to the inline CSS for custom overlay backgrounds
- **Deferred video loading** - Self-lightbox videos avoid eager preload/autoplay until the overlay is opened. An autoplay video then plays on opening unless the visitor prefers reduced motion; then it opens paused with its controls shown
- **Lightweight frontend** - Vanilla JS with no WordPress dependencies (~2.3 KB minified)

### Core Layout Reference

For future core-layout follow-up work, see:

- `docs/CORE_LIGHTBOX_LAYOUT_REFERENCE.md`
- `docs/GROUP_SPLIT_LIGHTBOX_DESIGN.ja.md` (group split design for display/modal slots)

### HTML Output

```html
<!-- Trigger -->
<div
  data-reformbox-trigger="rb-abc123"
  aria-controls="rb-abc123"
  aria-expanded="false"
  aria-haspopup="dialog"
  role="button"
  tabindex="0">
  Open Modal
</div>

<!-- Lightbox Overlay -->
<div class="reformbox-overlay wp-lightbox-overlay reformbox-animation-zoom"
     id="rb-abc123"
     data-reformbox-dialog-type="content"
     data-reformbox-overlay-close="true"
     aria-hidden="true"
     role="dialog"
     aria-modal="true"
     aria-label="Lightbox dialog"
     tabindex="-1">
  <button class="reformbox-close close-button" type="button" aria-label="Close">
    ...
  </button>
  <div class="reformbox-lightbox-container lightbox-image-container">
    <div class="reformbox-content">
      <!-- Block content here -->
    </div>
  </div>
  <div class="scrim" aria-hidden="true"></div>
</div>
```

### CSS Customization

Override these classes in your theme:

```css
.reformbox-overlay { }          /* Full-screen backdrop */
.reformbox-lightbox-container { }/* Modal box */
.reformbox-content { }          /* Inner content wrapper */
.reformbox-close { }            /* Close button */
.reformbox-overlay--media { }   /* Image/Video variant */
```

The container's `cursor` is set with `.reformbox-overlay.wp-lightbox-overlay .reformbox-lightbox-container`, so that core's image lightbox styles cannot override it. To change it, use a selector at least that specific.

## Changelog

### 0.3.7

- Raised the minimum WordPress version from 6.4 to 6.6. The editor script depends on `react-jsx-runtime`, which WordPress registers from 6.6 on. On 6.4 and 6.5 the script was never printed, so the ReformBox panel did not appear in the editor (lightboxes already saved in posts still worked on the front end). This has been the case since 0.3.2; the requirement now says so
- Fixed a held Enter or Space making the lightbox open and close repeatedly. Opening moves focus to the close button, so the key's repeats pressed it, and closing sent focus back to the trigger. The repeats of the key that opened the lightbox are now ignored until it is released, and a repeat never opens a trigger
- Fixed the page scrolling after a lightbox closes when its trigger is taller than the viewport. Focus now returns to the trigger without scrolling it into view
- Stopped rendering a lightbox for a block whose output is empty (hidden with core's block visibility, or emptied by another plugin's `render_block` filter). It used to leave an empty `role="dialog"` on the page and load the lightbox CSS/JS. This covers Group, Paragraph and Video
- Changed how blocks inside a ReformBox Group follow it. The editor no longer rewrites their attributes: they keep their own ReformBox and core image lightbox settings, their controls show as off and disabled while the parent is enabled, and the PHP filters ignore the settings for as long as it is. Disable the parent and they apply again. A video without a poster is handled the same way
- Fixed undo in the editor. The attribute rewrites above, and the automatic ReformBox ID assignment, were recorded as undo steps that immediately re-applied themselves, so undo could not get past enabling a Group that contains lightbox blocks, removing a video's poster, or duplicating a lightbox block. A post that already held an enabled block inside an enabled Group also became unsaved just by being opened
- Fixed nested lightboxes on the front end. A post written by hand, or saved before the editor guarded against it, could hold an enabled block inside an enabled Group; it rendered a trigger inside the trigger and repeated the overlay inside the dialog
- Removed the outdated translation template (.pot) from the plugin. Translations are delivered by WordPress.org language packs, as before

### 0.3.6

- Verified the plugin against WordPress 7.2 (front end, editor, and core image lightbox delegation) and raised `Tested up to` to 7.2
- Changed the mouse cursor on Group and Paragraph triggers from `zoom-in` to `pointer`. They are buttons that open a card dialog, and in split mode the dialog shows different content, so a magnifier implied an enlargement that never happens. Core image lightboxes and video poster triggers keep `zoom-in`
- Stopped the lightbox content from showing the `zoom-out` "click to close" cursor, since clicking the content never closed the dialog (core's image lightbox stopped closing on image clicks and dropped the cursor there too, in Gutenberg #78898). Text now shows the text-selection cursor (I-beam) and links the pointer. `zoom-out` stays on the backdrop that closes the dialog, and is dropped there too when "Close on Overlay Click" is turned off
- Stopped printing the custom overlay background CSS on every page. Once the color or opacity differed from the defaults, the `<style id="reformbox-overlay-inline-inline-css">` block appeared in the `<head>` of all pages, lightbox or not. The ReformBox rules are now attached to the `reformbox-view` stylesheet and print only where a ReformBox lightbox renders; the core image lightbox rule prints only where core renders an image lightbox (`reformbox-core-overlay-inline`). Both block and classic themes are covered
- Made the close button follow a custom overlay background: it turns white or black when that keeps at least 3:1 WCAG contrast whatever page shows through the background. It used to keep its default color, so a dark background hid it. The core image lightbox's close and previous/next buttons follow the core background setting the same way. On a faint or mid-tone background, where neither white nor black can keep 3:1, the buttons keep the color they have with the default background, as in 0.3.5. With the default background, nothing changes
- Prefixed the open/close animation keyframes with `reformbox-` so they no longer share names with the core image lightbox. Only the last `@keyframes` rule with a given name applies page-wide, so on pages with both lightboxes ReformBox's copy overrode core's animation. WordPress 7.2 adds a crop (`clip-path`) to core's zoom, and opening a cropped image showed the whole uncropped image spilling out on the first frame. ReformBox's own animation looks the same
- Stopped autoplay videos from playing on opening for visitors with `prefers-reduced-motion: reduce`. They open paused and play from their controls, which are shown even if the video was saved without them. This matches core's Video block, which stops autoplay for these visitors from WordPress 7.2. Videos without autoplay are unchanged
- Fixed videos with a minimum width or height (the WordPress 7.2 Video block dimensions support, saved as an inline `min-width` / `min-height` on `<video>`) overflowing the lightbox on small screens. The inline size beat the lightbox sizing, so a 375px screen showed a cropped corner with the controls cut off. The lightbox now pins the media box size with `!important`; shadow, duotone and the saved markup are left as they are

### 0.3.5

- Preserved `inert` attributes owned by themes, WordPress core, or other plugins when a ReformBox lightbox closes; ReformBox now removes only the attributes it added
- Expanded the focus trap to media controls, iframes, summary elements, and editable content, while excluding disabled, hidden, inert, and negative-tabindex elements; keyboard users can now reach and operate video controls
- Updated `adm-zip` and WordPress build tooling to reduce known development dependency vulnerabilities; `npm audit --omit=dev` remains at zero and the distributed plugin has no runtime npm dependencies

### 0.3.4

- Verified the plugin against WordPress 7.1 (front end, editor, and core image lightbox delegation) and raised `Tested up to` to 7.1
- Made every body-level element outside the overlay `inert` while a lightbox is open, mirroring core's image lightbox (`setInertElements`), so screen readers and Tab no longer reach the page behind the dialog; `aria-modal` alone still let a virtual cursor read the background
- Fixed the overlay opacity setting being ignored on pages that also load core's image lightbox styles: core styles the same `.scrim` at equal specificity but later in the document, so video overlays lost their alpha and turned fully opaque, and content dialogs landed on 0.9 x 0.9 under `prefers-reduced-motion`. Opacity now comes from the rgba alpha alone
- Fixed content lightbox dialogs rendering nearly edge-to-edge on phone widths; the viewport gutter is now a consistent 16px at every width, matching the media overlay
- Fixed short content collapsing the dialog into a narrow sliver (88px at a 375px viewport); dialogs now keep a sensible minimum width
- Removed the 480px JavaScript breakpoint from the dialog sizing so rotating or resizing while the dialog is open no longer leaves a stale width
- Added WordPress 7.1's `wp-lightbox-close-button` class to the ReformBox close button (core renamed `close-button` in 7.1) and mirrored core's button metrics so the appearance stays identical with or without core lightbox CSS on the page

### 0.3.3

- Added a dedicated settings screen at `Settings -> ReformBox` for lightbox appearance controls
- Added `Settings` shortcut link on the plugins list row for faster access to the plugin options
- Unified ReformBox overlay appearance settings into one background color + opacity pair
- Kept WordPress core image lightbox appearance override as a separate setting group
- Synced release metadata and documentation for the 0.3.3 release

### 0.3.2

- Scoped ReformBox lightbox styles to ReformBox overlay selectors to avoid unintended styling effects on core lightbox instances
- Prevented click-through during close animation so background links are not triggered while the overlay is fading out
- Updated trigger activation handling to call `preventDefault` only when a valid overlay target exists
- Fixed close animation end-frame flicker by retaining the final keyframe state until the overlay cleanup runs

### 0.3.1

- Clarified that Image lightbox behavior is delegated to WordPress core and ReformBox syncs the core toggle only
- Clarified Video self-lightbox behavior: poster image is required and used as the visible trigger
- Synced README/README.ja/readme.txt wording with current plugin behavior

### 0.3.0

- PHPCS cleanup for plugin bootstrap and core class documentation
- Added project-level `phpcs.xml.dist` (WordPress standard) for consistent linting
- Documentation/version metadata synced for release

### 0.2.0

- Initial implementation completed
- Core-aligned lightbox behavior refinements
- Content and media overlay UX fixes (layout, animation, scroll lock)
- Group split mode (Preview/Modal slots) for `core/group`

### 0.1.0

- Initial release
- Group block as lightbox container
- Image/Video block self-lightbox
- Paragraph block as self-lightbox
- Core-aligned zoom animation
- Keyboard and accessibility support

## License

GPL-2.0-or-later
