=== ReformBox ===
Contributors: tbshiki
Tags: lightbox, modal, gutenberg, blocks, popup
Requires at least: 6.6
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.3.6
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Universal Lightbox for WordPress – lightbox support for Group, Paragraph, Video blocks with poster images, and core Image workflows.

== Description ==

ReformBox extends WordPress Lightbox functionality beyond images. It currently supports Group, Paragraph, and Video blocks with poster images directly, while delegating Image lightbox behavior to WordPress core. For `core/image`, ReformBox only syncs the sidebar toggle with core lightbox settings.

[This plugin is developed on GitHub.](https://github.com/tbshiki/reformbox)

**Supported Blocks:**

* Image Block – Uses WordPress core lightbox behavior (ReformBox panel toggles core `lightbox.enabled`)
* Video Block – Opens in a lightbox when a poster image is set (poster acts as the click trigger)
* Group Block – Supports both `same` mode (same content in page + modal) and `split` mode (separate Preview/Modal direct child Group slots)
* Paragraph Block – Click to open itself in a lightbox

**Features:**

* No-code lightbox creation via block editor controls
* Core-first image lightbox integration (`core/image`)
* Core-aligned overlay markup for custom lightboxes
* Core-aligned zoom animation
* ESC key and overlay click to close
* Accessible (ARIA attributes, focus management, keyboard navigation)
* Group split mode with Preview/Modal slot mapping
* Safe split fallback: if no Modal slot is assigned, Preview content is used
* Lazy-loaded assets (CSS/JS only loaded when needed)
* Self-lightbox videos defer preload/autoplay until opened, and skip autoplay for visitors who prefer reduced motion
* Core image workflow integration without overriding core image rendering
* Global overlay background color and opacity controls in Settings > ReformBox
* Plugin list row includes a Settings action link for quick access
* Lightweight and performant

== Installation ==

1. In your WordPress admin, go to Plugins > Add New Plugin
2. Search for `ReformBox`
3. Click `Install Now`, then click `Activate`
4. Open the block editor and select any supported block
5. Enable ReformBox in the block's settings panel (for Image blocks, use `Enable Core Image Lightbox`)

For Video blocks, add a poster image in the block settings before enabling ReformBox.

== Frequently Asked Questions ==

= Does ReformBox replace the core image lightbox? =

No. `core/image` self-lightbox behavior is delegated to the WordPress core lightbox. ReformBox extends the surrounding workflow so images, videos, and container content can share a common modal workflow.

For images, the ReformBox sidebar toggle only updates the core `lightbox.enabled` setting; the clickable link behavior and overlay rendering are still handled by WordPress core.

= Why does Video lightbox require a poster image? =

Video self-lightbox uses the poster image as the visible in-page trigger and loads the full video inside the overlay. Without a poster image, ReformBox keeps the video lightbox toggle disabled.

= How does Group split mode work? =

Enable ReformBox on a Group block, then switch `Display Mode` to `Split`. Inside that parent Group, set direct child Group blocks to `Preview`, `Modal`, or `Preview + Modal (Both)` in the sidebar.

Preview content is rendered in-page, Modal content is rendered inside the lightbox overlay, and unassigned child Groups (none) are rendered in both. If modal content is still empty, ReformBox automatically falls back to Preview content.
Slot Type controls are shown only on direct child Group blocks of the split parent.

= Where can I change ReformBox overlay appearance? =

Open `Settings > ReformBox` in WordPress Admin. You can set the ReformBox overlay background color and opacity there.
The same settings screen is also linked from the plugin row action (`Plugins > ReformBox > Settings`).

== Changelog ==

= 0.3.7 =
* Now requires WordPress 6.6 or later. The block editor panel has depended on a script that WordPress only ships from 6.6, so on 6.4 and 6.5 the ReformBox settings never appeared in the editor
* Holding Enter or Space on a trigger no longer makes the lightbox open and close repeatedly; it opens once and stays open
* Closing a lightbox no longer scrolls the page when its trigger is taller than the screen
* A block that renders nothing (hidden with block visibility, or emptied by another plugin) no longer leaves an empty dialog on the page or loads the lightbox CSS and JS
* Blocks inside a ReformBox Group now keep their own lightbox settings; the Group simply takes over while it is enabled, and the settings apply again once it is disabled. The editor used to switch them off for good
* Undo now works after enabling ReformBox on a Group that contains lightbox blocks, after removing a video's poster image, and after duplicating a lightbox block. Opening a post no longer marks it as changed
* On the front end, a lightbox block inside a ReformBox Group no longer gets a second, nested lightbox when the post was written by hand or saved by an older version
* Removed the outdated translation template (.pot) from the plugin. Translations are delivered by WordPress.org language packs, as before

= 0.3.6 =
* Verified against WordPress 7.2 and updated the tested-up-to version
* Group and Paragraph triggers now show the pointer cursor instead of the magnifier, since they open a dialog rather than enlarge an image; video and core image lightboxes keep the magnifier
* The lightbox content no longer shows the "click to close" cursor, which only appears on the backdrop that actually closes the dialog
* Custom overlay background color and opacity CSS is now printed only on pages with a lightbox: the ReformBox rules where a ReformBox lightbox renders, the core image rule where a core image lightbox renders
* With a custom overlay background, the close button (and the core image lightbox's previous/next buttons) turns white or black instead of keeping its default color, which a dark background could hide. It does so only when that color keeps at least 3:1 contrast whatever page shows through the background; on a faint or mid-tone background, where neither can, the buttons keep the color they have with the default background, as in 0.3.5
* The lightbox animations no longer share keyframe names with the core image lightbox, so on pages with both they no longer override core's WordPress 7.2 zoom for cropped images
* An autoplay video no longer starts playing when its lightbox opens for visitors who prefer reduced motion, as core's Video block does from WordPress 7.2; it opens paused and plays from its controls, which are shown even if the video was saved without them
* A video with a minimum width or height (WordPress 7.2) now fits the lightbox on small screens; the inline size used to override the lightbox sizing, leaving a cropped corner with the controls cut off

= 0.3.5 =
* Preserved `inert` attributes owned by themes, WordPress core, or other plugins when a ReformBox lightbox closes
* Expanded the focus trap to media controls, iframes, summary elements, and editable content while excluding disabled, hidden, inert, and negative-tabindex elements
* Updated development dependencies to reduce known build-tool vulnerabilities; the distributed WordPress plugin continues to have no runtime npm dependencies

= 0.3.4 =
* Verified against WordPress 7.1 and updated the tested-up-to version
* Made the page behind an open lightbox inert, so screen readers and keyboard focus stay inside the dialog (same approach as the core image lightbox)
* Fixed the overlay opacity setting being ignored on pages that also load core's image lightbox styles; video overlays could turn fully opaque there
* Fixed lightbox dialogs being nearly edge-to-edge on phone widths; the gutter is now a consistent 16px at every viewport width
* Fixed short content collapsing into a very narrow dialog box
* Added WordPress 7.1's `wp-lightbox-close-button` class to the close button so it keeps matching the core lightbox design

= 0.3.3 =
* Unified ReformBox overlay controls into a single background color + opacity setting
* Improved consistency of overlay background rendering across ReformBox lightboxes
* Kept WordPress core lightbox appearance override separate from ReformBox overlay controls

= 0.3.2 =
* Improved overlay styling and close behavior to avoid unintended interactions with page content and WordPress core lightbox instances

= 0.3.1 =
* Clarified Image and Video lightbox behavior in the plugin documentation

= 0.3.0 =
* Improved internal code quality and release preparation for the plugin

= 0.2.0 =
* Added Group split mode and refined lightbox behavior for content and media blocks

= 0.1.0 =
* Initial release
* Group block as lightbox container
* Image/Video block self-lightbox
* Paragraph block as self-lightbox
* Core-aligned zoom animation
* Keyboard and accessibility support
