=== ReformBox ===
Contributors: tbshiki
Tags: lightbox, modal, gutenberg, blocks, popup
Requires at least: 6.6
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.3.8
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

If there is nothing to show in the page, such as when the split Group contains only child Groups set to `Modal`, ReformBox shows an "Open details" button that opens the lightbox. Empty paragraphs and empty Groups do not count as content.

= Where can I change ReformBox overlay appearance? =

Open `Settings > ReformBox` in WordPress Admin. You can set the ReformBox overlay background color and opacity there.
The same settings screen is also linked from the plugin row action (`Plugins > ReformBox > Settings`).

== Changelog ==

= 0.3.8 =
* A split Group that contains only child Groups set to `Modal` no longer shows their content in the page. The page shows an "Open details" button that opens it in the lightbox, and the editor points out that there is nothing to preview
* When another plugin puts something else in the place of a split Group, such as a notice for members only, that is now shown. Before, the Group's content was shown in spite of it
* A split Group no longer shows its `Modal` content in the page when another plugin adds something around the Group, such as a style or script tag
* In themes without a theme.json, a split Group keeps the inner container that WordPress adds to Groups
* When another plugin adds a style or script tag in front of a Group or paragraph, its lightbox now opens. Before, nothing in the page opened it. A video in the same case keeps its block's classes, such as its alignment
* When another plugin puts something else in the place of a video, such as a notice for members only, only that is shown, also when the plugin keeps the video in the page with the hidden attribute. Before, some videos still showed their poster image
* A video caption that contains a figure with its own caption, or a template tag with one, is now shown in full under the poster. Before, it was cut short, which could hide the rest of the page
* An empty paragraph or an empty Group in a split Group no longer counts as its preview or its modal content. Before, one left in the Group could make the page show nothing to click. If there is no content at all, there is no lightbox
* The lightbox of Groups and paragraphs now has the background and text color that the theme sets in its theme.json or its styles, as long as the text can be read on that background. Before, its card was always white, and the light text of a dark theme could not be read on it
* With the default overlay background, the close button is now black. Before, it had a color of the theme, which could not be seen in many dark themes
* On phones and other narrow screens, the lightbox of a long Group or paragraph now starts below the close button. Before, the button lay over its top edge, where it could be hard to see

= 0.3.7 =
* Now requires WordPress 6.6 or later. The block editor panel has depended on a script that WordPress only ships from 6.6, so on 6.4 and 6.5 the ReformBox settings never appeared in the editor
* Holding Enter or Space on a trigger no longer makes the lightbox open and close repeatedly; it opens once and stays open
* Closing a lightbox no longer scrolls the page when its trigger is taller than the screen
* A block that renders nothing (hidden with block visibility, or emptied by another plugin) no longer leaves an empty dialog on the page or loads the lightbox CSS and JS
* Blocks inside a ReformBox Group now keep their own lightbox settings; the Group simply takes over while it is enabled, and the settings apply again once it is disabled. The editor used to switch them off for good
* Undo now works after enabling ReformBox on a Group that contains lightbox blocks, after removing a video's poster image, and after duplicating a lightbox block. Opening a post no longer marks it as changed
* Turning on ReformBox for three or more selected blocks, or duplicating three or more lightbox blocks at once, no longer makes one of them show an error in the editor. Each block now gets its own ID
* On the front end, a lightbox block inside a ReformBox Group no longer gets a second, nested lightbox when the post was written by hand or saved by an older version
* Removed the outdated translation template (.pot) from the plugin. Translations are delivered by WordPress.org language packs, as before

= Older versions =
See [changelog.txt](https://github.com/tbshiki/reformbox/blob/main/changelog.txt), which is also included in the plugin.
