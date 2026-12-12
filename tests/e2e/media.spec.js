const { test, expect } = require( '@playwright/test' );

/**
 * Video lightboxes, against the reformbox-media fixture page created by
 * playground/blueprint.with-content.json (and the demo video on '/').
 *
 * - fixture-video-autoplay: `autoplay` in the saved markup. The PHP filter
 *   moves it to data-reformbox-autoplay so the hidden overlay never plays.
 * - fixture-video-autoplay-no-controls: the same with the video block's
 *   playback controls turned off, as for a looping GIF-like clip.
 * - fixture-video-min-size: markup as the WP 7.2 editor saves the video
 *   block's min-width / min-height support, an inline style on <video>.
 */

const overlayFor = ( page, id ) => page.locator( `#${ id }` );
const triggerFor = ( page, id ) =>
	page.locator( `[data-reformbox-trigger][aria-controls="${ id }"]` );

/**
 * Records play() calls without starting playback, so the assertions do not
 * depend on fetching the external demo video.
 *
 * @param {import('@playwright/test').Page} page
 */
const stubPlay = ( page ) =>
	page.addInitScript( () => {
		window.reformboxPlayCalls = [];
		window.HTMLMediaElement.prototype.play = function () {
			window.reformboxPlayCalls.push(
				this.closest( '.reformbox-overlay' )?.id || null
			);
			return Promise.resolve();
		};
	} );

/**
 * Keeps the external demo video from loading, so every browser tests the same
 * state: no metadata, with view.js sizing the box from its fallback. Without
 * this, installed Chrome sized from the real metadata while CI's bundled
 * Chromium may not decode the MP4 at all, and the network is not under test.
 *
 * @param {import('@playwright/test').Page} page
 */
const blockVideoFiles = ( page ) =>
	page.route( '**/*.mp4', ( route ) => route.abort() );

const playCallsFor = ( page, id ) =>
	page.evaluate(
		( overlayId ) =>
			window.reformboxPlayCalls.filter( ( call ) => call === overlayId )
				.length,
		id
	);

/**
 * Core's video block stops autoplay for visitors who prefer reduced motion
 * from WP 7.2 on, and ReformBox follows: opening the lightbox plays an autoplay
 * video only without prefers-reduced-motion: reduce. play() runs synchronously
 * in the click handler, so it has run once the open class is set.
 */
const MOTION = [
	{ reducedMotion: 'no-preference', autoplayCalls: 1, controlsAdded: false },
	{ reducedMotion: 'reduce', autoplayCalls: 0, controlsAdded: true },
];

for ( const { reducedMotion, autoplayCalls, controlsAdded } of MOTION ) {
	test.describe( `autoplay (prefers-reduced-motion: ${ reducedMotion })`, () => {
		test.use( { reducedMotion } );

		test.beforeEach( async ( { page } ) => {
			await stubPlay( page );
			await blockVideoFiles( page );
			await page.goto( '/reformbox-media/' );
		} );

		test( `play() calls on opening an autoplay video: ${ autoplayCalls }`, async ( {
			page,
		} ) => {
			const overlay = overlayFor( page, 'fixture-video-autoplay' );
			const video = overlay.locator( 'video' );

			// The hidden overlay copy never autoplays on its own.
			await expect( video ).not.toHaveAttribute( 'autoplay' );
			await expect( video ).toHaveAttribute(
				'data-reformbox-autoplay',
				'true'
			);

			await triggerFor( page, 'fixture-video-autoplay' ).click();
			await expect( overlay ).toHaveClass( /reformbox-active/ );

			expect( await playCallsFor( page, 'fixture-video-autoplay' ) ).toBe(
				autoplayCalls
			);
			// load() has run; how much the browser fetches is up to it.
			await expect( video ).toHaveAttribute(
				'data-reformbox-loaded',
				'true'
			);
		} );

		/*
		 * Paused for reduced motion, a video saved without controls would have
		 * no way to play, so it gets them, and with them a place in the focus
		 * trap. Without reduced motion it plays and keeps the author's look.
		 */
		test( `autoplay video without controls: play() calls on opening: ${ autoplayCalls }, controls ${
			controlsAdded ? 'added' : 'not added'
		}`, async ( { page } ) => {
			const id = 'fixture-video-autoplay-no-controls';
			const overlay = overlayFor( page, id );
			const video = overlay.locator( 'video' );
			const closeButton = overlay.locator( '.reformbox-close' );

			// As saved: no controls.
			await expect( video ).not.toHaveAttribute( 'controls' );

			await triggerFor( page, id ).click();
			await expect( overlay ).toHaveClass( /reformbox-active/ );

			expect( await playCallsFor( page, id ) ).toBe( autoplayCalls );
			if ( controlsAdded ) {
				await expect( video ).toHaveAttribute( 'controls' );
			} else {
				await expect( video ).not.toHaveAttribute( 'controls' );
			}

			// Keyboard: Tab from the close button reaches the video only when
			// it has controls; otherwise the trap wraps to the close button.
			await expect( closeButton ).toBeFocused();
			await page.keyboard.press( 'Tab' );
			await expect( controlsAdded ? video : closeButton ).toBeFocused();
		} );

		test( 'opening a video without autoplay does not call play()', async ( {
			page,
		} ) => {
			const overlay = overlayFor( page, 'fixture-video-min-size' );

			await triggerFor( page, 'fixture-video-min-size' ).click();
			await expect( overlay ).toHaveClass( /reformbox-active/ );

			expect( await playCallsFor( page, 'fixture-video-min-size' ) ).toBe(
				0
			);
		} );
	} );
}

/**
 * The media box inside the lightbox is sized by view.js to fit the viewport,
 * and an inline size from the copied block markup must not override it.
 * Otherwise the 900x600 minimum would leave a 375px screen showing a cropped
 * corner of the video with its controls cut off. The landscape phone is
 * shorter than the 600px minimum height, which breaks on its own.
 */
const VIEWPORTS = [
	{ width: 375, height: 667 },
	{ width: 667, height: 375 },
	{ width: 768, height: 1024 },
	{ width: 1280, height: 800 },
	{ width: 1920, height: 1080 },
];

const VIDEOS = [
	{ path: '/reformbox-media/', id: 'fixture-video-min-size' },
	// Control: a video without an inline size.
	{ path: '/', id: 'demo-video' },
];

/**
 * Whether the overlay's video box lies inside both the viewport and the
 * lightbox container (which clips it), with 1px for rounding.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string}                          id   Overlay id.
 * @return {Promise<Object>} Rects and the verdict.
 */
const videoFit = ( page, id ) =>
	page.evaluate( ( overlayId ) => {
		const overlay = document.getElementById( overlayId );
		const video = overlay.querySelector( 'video' ).getBoundingClientRect();
		const box = overlay
			.querySelector( '.reformbox-lightbox-container' )
			.getBoundingClientRect();
		const inside = ( inner, outer ) =>
			inner.left >= outer.left - 1 &&
			inner.top >= outer.top - 1 &&
			inner.right <= outer.right + 1 &&
			inner.bottom <= outer.bottom + 1;
		const viewport = {
			left: 0,
			top: 0,
			right: window.innerWidth,
			bottom: window.innerHeight,
		};

		return {
			fits:
				video.width > 100 &&
				inside( video, viewport ) &&
				inside( video, box ),
			video: [ video.left, video.top, video.width, video.height ].map(
				Math.round
			),
		};
	}, id );

test.describe( 'video lightbox size', () => {
	// No zoom animation, so the rects are the final layout.
	test.use( { reducedMotion: 'reduce' } );

	for ( const viewport of VIEWPORTS ) {
		for ( const { path, id } of VIDEOS ) {
			test( `${ viewport.width }x${ viewport.height }: the ${ id } video fits the viewport and its container`, async ( {
				page,
			} ) => {
				await page.setViewportSize( viewport );
				await stubPlay( page );
				await blockVideoFiles( page );
				await page.goto( path );
				const overlay = overlayFor( page, id );

				await triggerFor( page, id ).click();
				await expect( overlay ).toHaveClass( /reformbox-active/ );

				// Poll until the layout settles after opening.
				await expect
					.poll( async () => ( await videoFit( page, id ) ).fits )
					.toBe( true );
			} );
		}
	}

	test( 'the inline minimum size style is kept (saved markup is not changed)', async ( {
		page,
	} ) => {
		await page.goto( '/reformbox-media/' );

		await expect(
			overlayFor( page, 'fixture-video-min-size' ).locator( 'video' )
		).toHaveAttribute( 'style', /min-width:\s*900px/ );
	} );
} );
