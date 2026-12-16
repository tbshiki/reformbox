const { test, expect } = require( '@playwright/test' );
const { comment, createPost, group, paragraph } = require( './utils' );

/**
 * Where the card of a content dialog sits: a card taller than the screen must
 * leave the close button free, without getting too low to read in.
 */

// A Group without the constrained layout, which would hold the content to the
// theme's content width and so keep the card narrower than it may get.
const wideGroup = ( attrs, inner ) =>
	`${ comment( 'group', attrs ) }\n<div class="wp-block-group">${ inner }</div>\n<!-- /wp:group -->`;

// Each line is wider than any card, so the card takes its full width.
const LINE = 'A line that fills the card from side to side. '.repeat( 8 );
const LONG = Array.from( { length: 40 }, () => paragraph( LINE ) ).join( '' );
const CONTENT =
	group(
		{ reformboxEnabled: true, reformboxId: 'short' },
		paragraph( 'Short.' )
	) +
	wideGroup(
		{
			reformboxEnabled: true,
			reformboxMode: 'split',
			reformboxId: 'long',
		},
		wideGroup( { reformboxSlot: 'preview' }, paragraph( 'Open.' ) ) +
			wideGroup( { reformboxSlot: 'modal' }, LONG )
	);

// The height the card could take before, and still can where the close button
// is out of its way.
const cap = ( height ) => height * 0.9;

const open = ( page, id ) =>
	page.locator( `[data-reformbox-trigger="${ id }"]` ).click();

const layout = ( page, id ) =>
	page.locator( `#${ id }` ).evaluate( ( overlay ) => {
		const rect = ( selector ) =>
			overlay.querySelector( selector ).getBoundingClientRect();
		const card = rect( '.reformbox-content' );
		const button = rect( '.reformbox-close' );
		return {
			height: card.height,
			above: card.top,
			below: overlay.clientHeight - card.bottom,
			left: card.left,
			right: overlay.clientWidth - card.right,
			coversButton:
				card.top < button.bottom &&
				card.bottom > button.top &&
				card.left < button.right &&
				card.right > button.left,
		};
	} );

test.beforeEach( async ( { page } ) => {
	// The first request auto-logs the admin in and redirects back to '/'.
	await page.goto( '/' );
} );

test.describe( 'without the zoom', () => {
	let link;

	test.beforeEach( async ( { page } ) => {
		await page.emulateMedia( { reducedMotion: 'reduce' } );
		link = ( await createPost( page, CONTENT ) ).link;
	} );

	for ( const [ width, height ] of [
		[ 320, 568 ],
		[ 375, 667 ],
		[ 390, 844 ],
		[ 667, 375 ], // A phone on its side.
		[ 768, 1024 ],
		[ 1024, 768 ],
		[ 1071, 768 ], // The last width where the card could reach the button.
	] ) {
		test( `a long dialog leaves the close button free (${ width }x${ height })`, async ( {
			page,
		} ) => {
			await page.setViewportSize( { width, height } );
			await page.goto( link );
			await open( page, 'long' );

			const card = await layout( page, 'long' );
			expect( card.coversButton ).toBe( false );
			// Right below the button, and no lower than that.
			expect( card.above ).toBeCloseTo( 56, 0 );
			expect( card.below ).toBeCloseTo( card.above, 0 );
			// The sides are as before: 16px, or more around a 960px card.
			const side = Math.max( 16, ( width - 960 ) / 2 );
			expect( card.left ).toBeCloseTo( side, 0 );
			expect( card.right ).toBeCloseTo( side, 0 );

			// The rest of the content is still in reach.
			const last = page.locator( '#long .reformbox-content p' ).last();
			await last.scrollIntoViewIfNeeded();
			await expect( last ).toBeInViewport();
		} );
	}

	for ( const [ width, height ] of [
		[ 1072, 768 ],
		[ 1366, 768 ],
		[ 1920, 1080 ],
	] ) {
		test( `a long dialog beside the close button keeps its height (${ width }x${ height })`, async ( {
			page,
		} ) => {
			await page.setViewportSize( { width, height } );
			await page.goto( link );
			await open( page, 'long' );

			const card = await layout( page, 'long' );
			expect( card.height ).toBeCloseTo( cap( height ), 0 );
			expect( card.coversButton ).toBe( false );
		} );
	}

	test( 'a short dialog stays as high as its content, in the middle', async ( {
		page,
	} ) => {
		await page.setViewportSize( { width: 375, height: 667 } );
		await page.goto( link );
		await open( page, 'short' );

		const card = await layout( page, 'short' );
		expect( card.height ).toBeLessThan( 100 );
		expect( card.below ).toBeCloseTo( card.above, 0 );
	} );

	// 1280x1024 and 1280x600 at 400%: the room to read comes first.
	for ( const [ height, expected ] of [
		[ 256, 180 ],
		[ 150, cap( 150 ) ],
	] ) {
		test( `on a very low screen, a long dialog keeps room to read (320x${ height })`, async ( {
			page,
		} ) => {
			await page.setViewportSize( { width: 320, height } );
			await page.goto( link );
			await open( page, 'long' );

			const card = await layout( page, 'long' );
			expect( card.height ).toBeCloseTo( expected, 0 );
			expect( card.below ).toBeCloseTo( card.above, 0 );
		} );
	}

	test( 'the close button stays free when the phone is turned while the dialog is open', async ( {
		page,
	} ) => {
		await page.setViewportSize( { width: 375, height: 667 } );
		await page.goto( link );
		await open( page, 'long' );

		await page.setViewportSize( { width: 667, height: 375 } );
		await expect
			.poll( async () => ( await layout( page, 'long' ) ).height )
			.toBeCloseTo( 375 - 2 * 56, 0 );
		expect( ( await layout( page, 'long' ) ).coversButton ).toBe( false );
	} );
} );

test( 'the zoom of a long dialog starts as high as its trigger', async ( {
	page,
} ) => {
	await page.emulateMedia( { reducedMotion: 'no-preference' } );
	const { link } = await createPost( page, CONTENT );
	await page.setViewportSize( { width: 667, height: 375 } );
	await page.goto( link );
	await open( page, 'long' );

	const heights = await page.locator( '#long' ).evaluate( ( overlay ) => {
		const [ zoom ] = overlay
			.querySelector( '.reformbox-lightbox-container' )
			.getAnimations();
		zoom.pause();
		zoom.currentTime = 0;
		const height = ( element ) => element.getBoundingClientRect().height;
		return {
			start: height( overlay.querySelector( '.reformbox-content' ) ),
			trigger: height(
				document.querySelector( '[data-reformbox-trigger="long"]' )
			),
		};
	} );
	expect( Math.abs( heights.start - heights.trigger ) ).toBeLessThan( 1 );
} );
