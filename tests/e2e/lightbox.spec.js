const { test, expect } = require( '@playwright/test' );

/**
 * Behaviour that lives in src/view.js, exercised against the demo page created
 * by playground/blueprint.with-content.json.
 *
 * The demo page gives every lightbox a stable id, and the trigger points at it
 * through aria-controls, so the ids below are the contract these tests rely on.
 */

const overlayFor = ( page, id ) => page.locator( `#${ id }` );
const triggerFor = ( page, id ) =>
	page.locator( `[data-reformbox-trigger][aria-controls="${ id }"]` );

/**
 * Answers the demo video request with one second of silence (8 kHz, 8-bit mono
 * PCM), so playing it needs neither the network nor an MP4 decoder.
 *
 * @param {import('@playwright/test').Page} page
 */
const serveSilentMedia = ( page ) => {
	const sampleRate = 8000;
	const header = Buffer.alloc( 44 );
	header.write( 'RIFF', 0 );
	header.writeUInt32LE( 36 + sampleRate, 4 );
	header.write( 'WAVEfmt ', 8 );
	header.writeUInt32LE( 16, 16 ); // Size of the fmt chunk.
	header.writeUInt16LE( 1, 20 ); // PCM.
	header.writeUInt16LE( 1, 22 ); // Channels.
	header.writeUInt32LE( sampleRate, 24 );
	header.writeUInt32LE( sampleRate, 28 ); // Bytes per second.
	header.writeUInt16LE( 1, 32 ); // Bytes per sample.
	header.writeUInt16LE( 8, 34 ); // Bits per sample.
	header.write( 'data', 36 );
	header.writeUInt32LE( sampleRate, 40 );

	return page.route( '**/*.mp4', ( route ) =>
		route.fulfill( {
			contentType: 'audio/wav',
			// 128 is the midpoint of unsigned 8-bit samples.
			body: Buffer.concat( [ header, Buffer.alloc( sampleRate, 128 ) ] ),
		} )
	);
};

test.beforeEach( async ( { page } ) => {
	// The first request auto-logs the admin in and redirects back to '/'.
	await page.goto( '/' );
	await expect( overlayFor( page, 'demo-group-same' ) ).toHaveCount( 1 );
} );

test( 'Group(same): opens from the trigger and closes on Escape', async ( {
	page,
} ) => {
	const overlay = overlayFor( page, 'demo-group-same' );
	const trigger = triggerFor( page, 'demo-group-same' );
	const body = page.locator( 'body' );

	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'true' );
	await expect( body ).not.toHaveClass( /reformbox-open/ );

	await trigger.click();

	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );
	await expect( overlay ).toHaveClass( /reformbox-active/ );
	// Scroll lock.
	await expect( body ).toHaveClass( /reformbox-open/ );

	await page.keyboard.press( 'Escape' );

	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'true' );
	await expect( overlay ).not.toHaveClass( /reformbox-active/ );
	await expect( body ).not.toHaveClass( /reformbox-open/ );
} );

test( 'Group(same): closes from the close button', async ( { page } ) => {
	const overlay = overlayFor( page, 'demo-group-same' );

	await triggerFor( page, 'demo-group-same' ).click();
	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );

	await overlay.locator( '.reformbox-close' ).click();

	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'true' );
} );

test( 'Video: does not load the video until opened', async ( { page } ) => {
	const overlay = overlayFor( page, 'demo-video' );
	const video = overlay.locator( 'video[data-reformbox-video="true"]' );

	// The PHP filter rewrites preload so the poster alone is fetched up front.
	await expect( video ).toHaveAttribute( 'preload', 'none' );
	await expect( video ).not.toHaveAttribute( 'data-reformbox-loaded', 'true' );

	await triggerFor( page, 'demo-video' ).click();

	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );
	// view.js calls load() only once the overlay is open.
	await expect( video ).toHaveAttribute( 'data-reformbox-loaded', 'true' );
} );

test( 'Background inert: the background is inert only while open, and closing removes what was added', async ( {
	page,
} ) => {
	const overlay = overlayFor( page, 'demo-group-same' );
	const trigger = triggerFor( page, 'demo-group-same' );

	expect( await page.locator( '[inert]' ).count() ).toBe( 0 );

	await trigger.click();
	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );

	const whileOpen = await page.evaluate( () => ( {
		inertCount: document.querySelectorAll( '[inert]' ).length,
		// The background must be inert...
		backgroundLeftOut: [
			...document.querySelectorAll(
				'body > :not(.wp-lightbox-overlay)'
			),
		]
			.filter( ( element ) => ! element.hasAttribute( 'inert' ) )
			.map( ( element ) => element.tagName.toLowerCase() ),
		// ...and the overlay itself must not be.
		overlayInert: document
			.querySelector( '#demo-group-same' )
			.hasAttribute( 'inert' ),
	} ) );

	expect( whileOpen.inertCount ).toBeGreaterThan( 0 );
	expect(
		whileOpen.backgroundLeftOut,
		'a direct child of body is left without inert'
	).toEqual( [] );
	expect( whileOpen.overlayInert, 'the overlay itself became inert' ).toBe(
		false
	);

	await page.keyboard.press( 'Escape' );
	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'true' );

	// The roadmap's acceptance criterion: nothing is left inert.
	await expect( page.locator( '[inert]' ) ).toHaveCount( 0 );
	// And the page is operable again.
	await expect( trigger ).toBeFocused();
} );

test( 'Background inert: inert set by the page itself is kept after closing', async ( {
	page,
} ) => {
	const preexistingInert = page.locator( '#preexisting-inert' );

	await page.evaluate( () => {
		const element = document.createElement( 'div' );
		element.id = 'preexisting-inert';
		element.setAttribute( 'inert', '' );
		document.body.appendChild( element );
	} );

	await expect( preexistingInert ).toHaveAttribute( 'inert', '' );
	await triggerFor( page, 'demo-group-same' ).click();
	await expect( overlayFor( page, 'demo-group-same' ) ).toHaveAttribute(
		'aria-hidden',
		'false'
	);

	await page.keyboard.press( 'Escape' );

	await expect( overlayFor( page, 'demo-group-same' ) ).toHaveAttribute(
		'aria-hidden',
		'true'
	);
	await expect( preexistingInert ).toHaveAttribute( 'inert', '' );
} );

test( 'Background inert: switching to another lightbox leaves no inert behind', async ( {
	page,
} ) => {
	await triggerFor( page, 'demo-group-same' ).click();
	await expect( overlayFor( page, 'demo-group-same' ) ).toHaveAttribute(
		'aria-hidden',
		'false'
	);

	// Opening another lightbox closes the first one with the "immediate" path.
	await page.keyboard.press( 'Escape' );
	await triggerFor( page, 'demo-paragraph' ).click();
	await expect( overlayFor( page, 'demo-paragraph' ) ).toHaveAttribute(
		'aria-hidden',
		'false'
	);
	expect( await page.locator( '[inert]' ).count() ).toBeGreaterThan( 0 );

	await page.keyboard.press( 'Escape' );
	await expect( overlayFor( page, 'demo-paragraph' ) ).toHaveAttribute(
		'aria-hidden',
		'true'
	);
	await expect( page.locator( '[inert]' ) ).toHaveCount( 0 );
} );

test( 'Focus trap: Tab stays inside the overlay, and closing returns focus to the trigger', async ( {
	page,
} ) => {
	const overlay = overlayFor( page, 'demo-group-same' );
	const trigger = triggerFor( page, 'demo-group-same' );

	await trigger.click();
	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );

	for ( let press = 1; press <= 5; press++ ) {
		await page.keyboard.press( 'Tab' );
		const staysInside = await overlay.evaluate( ( element ) =>
			element.contains( document.activeElement )
		);
		expect(
			staysInside,
			`focus left the overlay after ${ press } Tab presses`
		).toBe( true );
	}

	await page.keyboard.press( 'Escape' );

	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'true' );
	await expect( trigger ).toBeFocused();
} );

test( 'Focus trap: skips disabled and hidden elements and cycles between the video and the close button', async ( {
	page,
} ) => {
	const overlay = overlayFor( page, 'demo-video' );
	const closeButton = overlay.locator( '.reformbox-close' );
	const video = overlay.locator( 'video[controls]' );

	await serveSilentMedia( page );
	await overlay.evaluate( ( element ) => {
		const disabledButton = document.createElement( 'button' );
		disabledButton.disabled = true;
		element.appendChild( disabledButton );

		const hiddenInput = document.createElement( 'input' );
		hiddenInput.type = 'hidden';
		element.appendChild( hiddenInput );

		const negativeTabIndex = document.createElement( 'button' );
		negativeTabIndex.tabIndex = -2;
		element.appendChild( negativeTabIndex );

		const displayNoneButton = document.createElement( 'button' );
		displayNoneButton.style.display = 'none';
		element.appendChild( displayNoneButton );
	} );

	await triggerFor( page, 'demo-video' ).click();
	await expect( closeButton ).toBeFocused();

	await page.keyboard.press( 'Tab' );
	await expect( video ).toBeFocused();
	await video.evaluate( ( media ) => {
		media.addEventListener(
			'play',
			() => {
				media.dataset.reformboxKeyboardPlayed = 'true';
			},
			{ once: true }
		);
	} );
	// Right after load(), while the browser is still selecting the source, the
	// native controls ignore Space.
	await expect
		.poll( () => video.evaluate( ( media ) => media.readyState ) )
		.toBeGreaterThan( 0 );
	await page.keyboard.press( 'Space' );
	await expect( video ).toHaveAttribute(
		'data-reformbox-keyboard-played',
		'true'
	);
	await video.evaluate( ( media ) => media.pause() );

	await page.keyboard.press( 'Tab' );
	await expect( closeButton ).toBeFocused();
} );

/*
 * The demo page also holds a core image lightbox, so core's block styles are
 * printed on it — after this plugin's stylesheet. Core styles the same
 * `.wp-lightbox-overlay .scrim` with an opaque background and `opacity: .9`, so
 * at equal specificity it would win: media overlays would lose their alpha
 * entirely and content dialogs would end up at 0.9 x 0.9 once the fade
 * animation is out of the way. Reduced motion is what removes that animation,
 * which is why these run with it forced on.
 */
/*
 * Pressing a key that is already down sends keydown with repeat set, which is
 * what a held key does. Opening moves focus to the close button and closing
 * moves it back to the trigger, so an unguarded held Enter would bounce between
 * the two.
 */
for ( const key of [ 'Enter', 'Space' ] ) {
	test( `Key repeat: holding ${ key } opens once and stays open`, async ( {
		page,
	} ) => {
		const overlay = overlayFor( page, 'demo-group-same' );
		const closeButton = overlay.locator( '.reformbox-close' );

		await triggerFor( page, 'demo-group-same' ).focus();
		for ( let press = 1; press <= 6; press++ ) {
			await page.keyboard.down( key );
		}

		await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );
		await expect( closeButton ).toBeFocused();

		// Releasing over the close button must not press it either.
		await page.keyboard.up( key );
		await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );

		// A new press on the close button still closes.
		await page.keyboard.press( key );
		await expect( overlay ).toHaveAttribute( 'aria-hidden', 'true' );
	} );
}

test( 'Key repeat: holding Enter on the close button does not reopen after closing', async ( {
	page,
} ) => {
	const overlay = overlayFor( page, 'demo-group-same' );
	const trigger = triggerFor( page, 'demo-group-same' );

	await trigger.click();
	await expect( overlay.locator( '.reformbox-close' ) ).toBeFocused();

	for ( let press = 1; press <= 6; press++ ) {
		await page.keyboard.down( 'Enter' );
	}

	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'true' );
	await expect( trigger ).toBeFocused();

	await page.keyboard.up( 'Enter' );
	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'true' );
} );

test( 'Focus return: closing a trigger taller than the viewport does not move the scroll position', async ( {
	page,
} ) => {
	const overlay = overlayFor( page, 'demo-group-same' );
	const trigger = triggerFor( page, 'demo-group-same' );

	// Taller than the viewport, with its top 1000px scrolled out of view.
	const before = await trigger.evaluate( ( element ) => {
		element.style.minHeight = '1500px';
		const top = element.getBoundingClientRect().top + window.scrollY;
		window.scrollTo( { top: top + 1000, behavior: 'instant' } );
		const rect = element.getBoundingClientRect();
		return { scrollY: window.scrollY, top: rect.top, left: rect.left };
	} );
	expect( before.top ).toBeLessThan( -900 );

	// locator.click() would first scroll the trigger's centre into view.
	await page.mouse.click( before.left + 10, 100 );
	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );

	await page.keyboard.press( 'Escape' );
	await expect( overlay ).toHaveAttribute( 'aria-hidden', 'true' );
	await expect( trigger ).toBeFocused();

	// Let any scroll the focus call started settle before reading.
	const after = await page.evaluate(
		() =>
			new Promise( ( resolve ) =>
				window.requestAnimationFrame( () =>
					window.requestAnimationFrame( () =>
						resolve( window.scrollY )
					)
				)
			)
	);
	expect( after ).toBe( before.scrollY );
} );

test.describe( 'scrim opacity', () => {
	test.use( { reducedMotion: 'reduce' } );

	const scrimStyles = async ( page, id ) =>
		page.evaluate( ( overlayId ) => {
			const scrim = document.querySelector( `#${ overlayId } .scrim` );
			const styles = getComputedStyle( scrim );
			const channels = styles.backgroundColor.match( /[\d.]+/g ) || [];
			return {
				alpha: channels.length === 4 ? Number( channels[ 3 ] ) : 1,
				opacity: Number( styles.opacity ),
			};
		}, id );

	for ( const id of [ 'demo-group-same', 'demo-video' ] ) {
		test( `${ id }: opacity comes from the rgba alpha alone`, async ( {
			page,
		} ) => {
			await triggerFor( page, id ).click();
			await expect( overlayFor( page, id ) ).toHaveAttribute(
				'aria-hidden',
				'false'
			);

			const styles = await scrimStyles( page, id );

			/*
			 * Asserting the product alone would not catch the regression: core's
			 * opaque background at `opacity: .9` lands on the same 0.9 as the
			 * default setting. The invariant is where the opacity comes from.
			 */
			expect( styles.alpha, 'rgba alpha is the configured value' ).toBe(
				0.9
			);
			expect( styles.opacity, 'element opacity stays at 1' ).toBe( 1 );
		} );
	}
} );

/*
 * getComputedStyle reports the cursor value, not the glyph the browser draws
 * for `auto`, so these pin the contract: which elements get which keyword. Hovering first and reading the element under the pointer measures
 * what the visitor actually points at, children included.
 */
test.describe( 'cursor', () => {
	const cursorUnderPointer = async ( page, locator ) => {
		await locator.hover();
		const box = await locator.boundingBox();
		return page.evaluate(
			( { x, y } ) =>
				getComputedStyle( document.elementFromPoint( x, y ) ).cursor,
			{ x: box.x + box.width / 2, y: box.y + box.height / 2 }
		);
	};

	for ( const id of [
		'demo-group-same',
		'demo-group-split',
		'demo-paragraph',
	] ) {
		test( `${ id }: a trigger that opens content shows pointer`, async ( {
			page,
		} ) => {
			expect(
				await cursorUnderPointer( page, triggerFor( page, id ) )
			).toBe( 'pointer' );
		} );
	}

	test( 'Video: the poster trigger keeps zoom-in', async ( { page } ) => {
		expect(
			await cursorUnderPointer( page, triggerFor( page, 'demo-video' ) )
		).toBe( 'zoom-in' );
	} );

	test( "core/image: core's image lightbox keeps zoom-in", async ( {
		page,
	} ) => {
		const image = page
			.locator( '.wp-block-image.wp-lightbox-container img' )
			.first();

		expect( await cursorUnderPointer( page, image ) ).toBe( 'zoom-in' );
	} );

	/*
	 * The contract is "zoom-out only where a click closes", so each cursor check
	 * also clicks there. The scrim sits under the centred container, and the
	 * close button holds the top-right corner, so aim at the bottom-left one.
	 */
	const clickScrim = async ( page ) => {
		const { height } = page.viewportSize();
		await page.mouse.click( 5, height - 5 );
	};

	for ( const id of [ 'demo-group-same', 'demo-video' ] ) {
		test( `${ id }: content that does not close shows no zoom-out, only the background does`, async ( {
			page,
		} ) => {
			const overlay = overlayFor( page, id );

			await triggerFor( page, id ).click();
			await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );

			const cursorOf = ( selector ) =>
				overlay
					.locator( selector )
					.evaluate(
						( element ) => getComputedStyle( element ).cursor
					);

			expect( await cursorOf( '.reformbox-lightbox-container' ) ).toBe(
				'auto'
			);
			expect( await cursorOf( '.reformbox-content' ) ).toBe( 'auto' );
			expect( await cursorOf( '.scrim' ) ).toBe( 'zoom-out' );
			expect( await cursorOf( '.reformbox-close' ) ).toBe( 'pointer' );

			// closeLightbox() flips aria-hidden synchronously inside the click.
			await overlay.locator( '.reformbox-content' ).click();
			await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );

			await clickScrim( page );
			await expect( overlay ).toHaveAttribute( 'aria-hidden', 'true' );
		} );
	}

	test( 'with close on overlay click off, the background shows no zoom-out either', async ( {
		page,
	} ) => {
		const overlay = overlayFor( page, 'demo-group-same' );

		await overlay.evaluate( ( element ) =>
			element.setAttribute( 'data-reformbox-overlay-close', 'false' )
		);
		await triggerFor( page, 'demo-group-same' ).click();
		await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );

		const cursors = await overlay.evaluate( ( element ) =>
			Object.fromEntries(
				[
					[ 'overlay', element ],
					[ 'scrim', element.querySelector( '.scrim' ) ],
					[
						'container',
						element.querySelector(
							'.reformbox-lightbox-container'
						),
					],
					[ 'close', element.querySelector( '.reformbox-close' ) ],
				].map( ( [ name, node ] ) => [
					name,
					getComputedStyle( node ).cursor,
				] )
			)
		);
		expect( cursors ).toEqual( {
			overlay: 'auto',
			scrim: 'auto',
			container: 'auto',
			close: 'pointer',
		} );

		await clickScrim( page );
		await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );
	} );

	/*
	 * Gutenberg #78898 gives core's own container `cursor: default` through
	 * `.wp-lightbox-overlay .lightbox-image-container`, which also matches ours
	 * and can be printed after this plugin's stylesheet. WordPress 7.1 does not
	 * ship it yet, so append the rule after everything else.
	 */
	test( "stays auto even when core's later CSS sets a cursor on the same container", async ( {
		page,
	} ) => {
		const overlay = overlayFor( page, 'demo-group-same' );

		await page.evaluate( () => {
			const style = document.createElement( 'style' );
			style.textContent =
				'.wp-lightbox-overlay .lightbox-image-container{cursor:default}';
			document.body.appendChild( style );
		} );
		await triggerFor( page, 'demo-group-same' ).click();
		await expect( overlay ).toHaveAttribute( 'aria-hidden', 'false' );

		expect(
			await overlay
				.locator( '.reformbox-lightbox-container' )
				.evaluate( ( element ) => getComputedStyle( element ).cursor )
		).toBe( 'auto' );
	} );
} );
