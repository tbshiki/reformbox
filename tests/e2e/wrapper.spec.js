const { test, expect } = require( '@playwright/test' );
const { comment, createPost, group, paragraph } = require( './utils' );

/**
 * Lightboxes when another plugin has changed a block's HTML. The cases are in
 * fixtures/reformbox-e2e.php.
 *
 * In split mode the Preview goes into the Group's wrapper in the page, and the
 * Modal content into a copy of it in the dialog. What others add around the
 * wrapper, or put in its place, must not mix the two up.
 */

const ID = 'rb82';
const split = ( inner, attrs = {} ) =>
	group(
		{
			reformboxEnabled: true,
			reformboxMode: 'split',
			reformboxId: ID,
			...attrs,
		},
		inner
	);
const preview = group( { reformboxSlot: 'preview' }, paragraph( 'shown' ) );
const modal = group( { reformboxSlot: 'modal' }, paragraph( 'secret' ) );

const trigger = ( page ) =>
	page.locator( `[data-reformbox-trigger="${ ID }"]` );
const overlay = ( page ) => page.locator( `#${ ID }` );

/**
 * Open a post with a query argument and return the HTML the server sent.
 *
 * @param {Object} page Playwright page.
 * @param {Object} post Post from createPost().
 * @param {Object} args Query arguments.
 * @return {Promise<string>} HTML.
 */
async function open( page, post, args ) {
	const url = new URL( post.link );
	for ( const [ name, value ] of Object.entries( args ) ) {
		url.searchParams.set( name, value );
	}
	return ( await page.goto( url.href ) ).text();
}

const count = ( html, text ) => html.split( text ).length - 1;

test.beforeEach( async ( { page } ) => {
	// The first request auto-logs the admin in and redirects back to '/'.
	await page.goto( '/' );
} );

for ( const { around, added } of [
	{ around: 'comment', added: '<!-- added -->' },
	{ around: 'style', added: '<style>.added{}</style>' },
	{ around: 'hidden', added: 'window.hidden = true' },
	{ around: 'script', added: 'window.added = ' },
	{ around: 'before', added: '<div class="added">' },
	{ around: 'trimmed', added: '<div class="added">' },
	{ around: 'after', added: '<div class="added">' },
	{ around: 'wrapper', added: '<div class="added">' },
	{ around: 'escape', added: '<div class="added">' },
	{ around: 'inside', added: '<section class="added">' },
] ) {
	test( `A Group stays a split lightbox when another plugin adds to it (${ around })`, async ( {
		page,
	} ) => {
		const buttonOnly = `[data-reformbox-trigger="${ ID }-button"]`;
		const post = await createPost(
			page,
			group(
				{},
				split( `\n${ preview }\n${ modal }` ) +
					split( `\n${ modal }`, {
						reformboxId: `${ ID }-button`,
					} ) +
					paragraph( 'neighbour' )
			) + paragraph( 'end' )
		);

		for ( const theme of [ 'block', 'classic' ] ) {
			const html = await open( page, post, {
				'reformbox-e2e-around': around,
				...( theme === 'classic' && {
					'reformbox-e2e-theme': 'classic',
				} ),
			} );

			// Once for each Group: in the page, not in the dialog as well.
			expect( count( html, added ) ).toBe( 2 );
			expect( count( html, '>secret<' ) ).toBe( 2 );
			expect( html ).not.toMatch( /<!--\/?reformbox/ );
			await expect( page.locator( '.reformbox-overlay' ) ).toHaveCount(
				2
			);
			await expect(
				page.locator( '.reformbox-content' ).getByText( 'secret' )
			).toHaveCount( 2 );

			// The wrapper is the trigger, or holds it.
			await expect( trigger( page ) ).toHaveClass( /wp-block-group/ );
			await expect( trigger( page ) ).toContainText( 'shown' );
			await expect(
				page
					.locator( '.wp-block-group .wp-block-group' )
					.locator( buttonOnly )
			).toHaveCount( 1 );

			/*
			 * No tag is missing or left over: that would move what follows into
			 * the trigger or out of the outer Group.
			 */
			await expect(
				page.locator(
					'[data-reformbox-trigger] .reformbox-overlay, .reformbox-overlay .reformbox-overlay'
				)
			).toHaveCount( 0 );
			const outer = {
				block: '.entry-content > .wp-block-group',
				classic:
					'main > .wp-block-group > .wp-block-group__inner-container',
			}[ theme ];
			await expect(
				page.locator(
					// The added div closes the outer Group and takes its place.
					around === 'escape' ? '.added > p' : `${ outer } > p`
				)
			).toHaveText( [ 'neighbour' ] );
			await expect(
				page.locator(
					theme === 'classic' ? 'main > p' : '.entry-content > p'
				)
			).toHaveText( [ 'end' ] );
		}

		await open( page, post, { 'reformbox-e2e-around': around } );
		for ( const { opener, dialog } of [
			{ opener: trigger( page ).getByText( 'shown' ), dialog: ID },
			{ opener: page.locator( buttonOnly ), dialog: `${ ID }-button` },
		] ) {
			await opener.click();
			const secret = page.locator( `#${ dialog }` ).getByText( 'secret' );
			await expect( secret ).toBeVisible();
			await page.keyboard.press( 'Escape' );
			await expect(
				page.locator( `[data-reformbox-trigger="${ dialog }"]` )
			).toBeFocused();
			await expect( secret ).toBeHidden();
		}
	} );
}

// For example, a membership plugin that hides the block from some visitors.
for ( const around of [ 'notice', 'notice-data' ] ) {
	for ( const { name, inner } of [
		{ name: 'Preview and Modal', inner: preview + modal },
		{ name: 'Modal only', inner: modal },
	] ) {
		test( `A Group that another plugin replaced stays replaced (${ around }, ${ name })`, async ( {
			page,
		} ) => {
			const post = await createPost( page, split( inner ) );
			const html = await open( page, post, {
				'reformbox-e2e-around': around,
			} );

			expect( count( html, '>Members only<' ) ).toBe( 1 );
			expect( html ).not.toContain( '>shown<' );
			expect( html ).not.toContain( '>secret<' );
			await expect( overlay( page ) ).toHaveCount( 0 );
			await expect( trigger( page ) ).toHaveCount( 0 );
		} );
	}
}

// Core adds an inner container to Groups in themes without a theme.json.
test( 'In a classic theme the wrapper has the same structure as without a lightbox', async ( {
	page,
} ) => {
	const post = await createPost(
		page,
		split( preview + modal ) +
			split( preview + modal, {
				reformboxEnabled: false,
				anchor: 'control',
			} ).replace(
				'<div class="wp-block-group">',
				'<div id="control" class="wp-block-group">'
			)
	);
	await open( page, post, { 'reformbox-e2e-theme': 'classic' } );

	// Classes from the Group down to the first child Group.
	const classes = ( locator ) =>
		locator.evaluate( ( element ) => {
			const found = [];
			let current = element;
			while ( current && found.length < 3 ) {
				found.push( [ ...current.classList ].sort().join( ' ' ) );
				current = current.firstElementChild;
			}
			return found;
		} );
	const control = await classes( page.locator( '#control' ) );
	expect( control[ 1 ] ).toContain( 'wp-block-group__inner-container' );

	expect( await classes( trigger( page ) ) ).toEqual( control );
	expect(
		await classes(
			overlay( page ).locator( '.reformbox-content > .wp-block-group' )
		)
	).toEqual( control );
} );

const IMAGE = '/wp-includes/images/w-logo-blue.png';
const video = ( attrs, caption = '' ) =>
	`${ comment(
		'video',
		attrs
	) }\n<figure class="wp-block-video"><video controls poster="${ IMAGE }" src="/reformbox-e2e.mp4"></video>${
		caption &&
		`<figcaption class="wp-element-caption">${ caption }</figcaption>`
	}</figure>\n<!-- /wp:video -->`;

// What is not shown cannot be clicked: the block must stay the trigger. The
// hidden attribute counts for a video only: see the tests after this one.
for ( const around of [ 'style', 'hidden', 'hidden-video' ] ) {
	test( `A lightbox opens when another plugin puts something unseen before the block (${ around })`, async ( {
		page,
	} ) => {
		await page.route( '**/*.mp4', ( route ) => route.abort() );
		const post = await createPost(
			page,
			group(
				{ reformboxEnabled: true, reformboxId: 'rb83-group' },
				paragraph( 'group' )
			) +
				paragraph( 'paragraph', {
					reformboxEnabled: true,
					reformboxId: 'rb83-paragraph',
				} ) +
				video( { reformboxEnabled: true, reformboxId: 'rb83-video' } ) +
				video(
					{ reformboxEnabled: true, reformboxId: 'rb83-caption' },
					'real caption'
				)
		);

		for ( const theme of [ 'block', 'classic' ] ) {
			await open( page, post, {
				'reformbox-e2e-around': around,
				...( theme === 'classic' && {
					'reformbox-e2e-theme': 'classic',
				} ),
			} );

			for ( const { id, block, caption } of [
				{ id: 'rb83-group', block: 'div.wp-block-group' },
				{ id: 'rb83-paragraph', block: 'p' },
				// The trigger stands in for the video and keeps its classes.
				{
					id: 'rb83-video',
					block: 'figure.wp-block-video',
					caption: [],
				},
				{
					id: 'rb83-caption',
					block: 'figure.wp-block-video',
					caption: [ 'real caption' ],
				},
			].filter(
				// Only the videos have a caption to check.
				( entry ) => around !== 'hidden-video' || 'caption' in entry
			) ) {
				const opener = page.locator(
					`${ block }[data-reformbox-trigger="${ id }"]`
				);
				const dialog = page.locator( `#${ id }` );
				if ( caption ) {
					// This video loads when opened, not one in a <template> before it.
					await expect(
						dialog.locator( 'video[data-reformbox-video="true"]' )
					).toHaveAttribute( 'preload', 'none' );
					// Its own caption goes with the poster, and only that.
					await expect( opener.locator( 'figcaption' ) ).toHaveText(
						caption
					);
				}
				await expect( opener ).toBeVisible();
				await opener.click();
				await expect( dialog ).toHaveAttribute(
					'aria-hidden',
					'false'
				);
				await page.keyboard.press( 'Escape' );
				await expect( opener ).toBeFocused();
				await expect( dialog ).toHaveAttribute( 'aria-hidden', 'true' );
			}
		}
	} );
}

// A caption can hold a figure with a caption of its own, and a template with
// one and an end tag the browser ignores there: the poster gets the whole
// caption, and what follows the video stays out of the poster and in sight.
test( 'A caption with a template in it keeps the rest of the page', async ( {
	page,
} ) => {
	await page.route( '**/*.mp4', ( route ) => route.abort() );
	const post = await createPost(
		page,
		video(
			{ reformboxEnabled: true, reformboxId: 'rb89' },
			'start<figure><figcaption>shown</figcaption></figure><template><figure><figcaption>inner</figcaption></figure></figcaption></template>end'
		) + paragraph( 'after the video' )
	);
	await open( page, post, {} );

	const opener = page.locator(
		'figure.wp-block-video[data-reformbox-trigger="rb89"]'
	);
	await expect( opener.locator( ':scope > figcaption' ) ).toHaveText(
		'startshownend'
	);
	await expect( opener.getByText( 'after the video' ) ).toHaveCount( 0 );
	await expect(
		page.getByText( 'after the video', { exact: true } )
	).toBeVisible();
	await opener.click();
	await expect( page.locator( '#rb89' ) ).toHaveAttribute(
		'aria-hidden',
		'false'
	);
	await page.keyboard.press( 'Escape' );
	await expect( opener ).toBeFocused();
} );

// A video another plugin keeps hidden in front of the block stays hidden in the
// dialog, which takes its size from the block's own video. Hidden until found,
// the browser keeps a box for it, which must not push the block's video down.
for ( const around of [ 'hidden-sibling', 'until-found' ] ) {
	test( `A video another plugin keeps hidden stays hidden in the dialog (${ around })`, async ( {
		page,
	} ) => {
		const requested = [];
		await page.route( '**/*.mp4', ( route ) => {
			requested.push( new URL( route.request().url() ).pathname );
			return route.abort();
		} );
		const post = await createPost(
			page,
			video( { reformboxEnabled: true, reformboxId: 'rb88' } )
		);
		// Measured once open, not while it zooms in.
		await page.emulateMedia( { reducedMotion: 'reduce' } );
		await open( page, post, { 'reformbox-e2e-around': around } );

		const opener = page.locator(
			'figure.wp-block-video[data-reformbox-trigger="rb88"]'
		);
		const dialog = page.locator( '#rb88' );
		const hidden = dialog.locator( 'video.added' );
		const own = dialog.locator( 'video[data-reformbox-video="true"]' );
		// Only their sizes tell the two apart, and no video file gives one here.
		for ( const [ media, width, height ] of [
			[ hidden, 1600, 200 ],
			[ own, 320, 180 ],
		] ) {
			await media.evaluate(
				( element, size ) => {
					Object.defineProperty( element, 'videoWidth', {
						value: size[ 0 ],
					} );
					Object.defineProperty( element, 'videoHeight', {
						value: size[ 1 ],
					} );
				},
				[ width, height ]
			);
		}
		await expect( own ).toHaveAttribute( 'preload', 'none' );
		expect( requested ).not.toContain( '/reformbox-e2e.mp4' );

		await opener.click();
		await expect( dialog ).toHaveAttribute( 'aria-hidden', 'false' );
		await expect( hidden ).toBeHidden();
		await expect( own ).toBeVisible();
		const box = await own.boundingBox();
		expect( box.width / box.height ).toBeCloseTo( 320 / 180, 1 );
		// Nothing above it: the video fills the frame from its top edge.
		const frame = await dialog
			.locator( '.reformbox-lightbox-container' )
			.boundingBox();
		expect( Math.abs( box.y - frame.y ) ).toBeLessThan( 1 );
		expect( box.y + box.height ).toBeLessThanOrEqual(
			frame.y + frame.height + 1
		);
		await page.keyboard.press( 'Escape' );
		await expect( opener ).toBeFocused();
	} );
}

// The same goes for a Group's dialog, which has a copy of its content: what is
// hidden in the page stays hidden there.
test( 'Hidden media in a Group stays hidden in its dialog', async ( {
	page,
} ) => {
	await page.route( '**/*.mp4', ( route ) => route.abort() );
	const post = await createPost(
		page,
		group(
			{ reformboxEnabled: true, reformboxId: 'rb88-group' },
			paragraph( 'group text' ) +
				`<img hidden src="${ IMAGE }" alt="">` +
				'<video hidden controls src="/reformbox-e2e.mp4"></video>'
		)
	);
	await open( page, post, {} );

	const opener = page.locator( '[data-reformbox-trigger="rb88-group"]' );
	const dialog = page.locator( '#rb88-group' );
	await opener.click();
	await expect( dialog ).toHaveAttribute( 'aria-hidden', 'false' );
	await expect(
		dialog.getByText( 'group text', { exact: true } )
	).toBeVisible();
	for ( const tag of [ 'img', 'video' ] ) {
		await expect( dialog.locator( `${ tag }[hidden]` ) ).toBeHidden();
	}
	await page.keyboard.press( 'Escape' );
	await expect( opener ).toBeFocused();
} );

// A plugin that hides the block can show something else after it, such as a link
// to log in: that keeps working, and a hidden video gets no lightbox.
test( 'What another plugin shows in place of a hidden block keeps working', async ( {
	page,
} ) => {
	await page.route( '**/*.mp4', ( route ) => route.abort() );
	const post = await createPost(
		page,
		group(
			{ reformboxEnabled: true, reformboxId: 'rb87-gate-group' },
			paragraph( 'group' )
		) +
			paragraph( 'paragraph', {
				reformboxEnabled: true,
				reformboxId: 'rb87-gate-paragraph',
			} ) +
			video( { reformboxEnabled: true, reformboxId: 'rb87-gate-video' } )
	);
	await open( page, post, { 'reformbox-e2e-around': 'gate' } );

	await expect( page.locator( '#rb87-gate-video' ) ).toHaveCount( 0 );
	const links = page.locator( 'a.added:not(.reformbox-overlay *)' );
	await expect( links ).toHaveCount( 3 );
	for ( const link of await links.all() ) {
		expect(
			await link.getAttribute( 'data-reformbox-trigger' )
		).toBeNull();
	}
	await links.first().click();
	await expect( page ).toHaveURL( /#log-in$/ );
	for ( const id of [ 'rb87-gate-group', 'rb87-gate-paragraph' ] ) {
		await expect( page.locator( `#${ id }` ) ).toHaveAttribute(
			'aria-hidden',
			'true'
		);
	}
} );

// For a Group or a paragraph the hidden attribute does not count, so the first
// tag stays the trigger, for when a script shows it.
test( 'A lightbox opens once another plugin shows what it hid', async ( {
	page,
} ) => {
	await page.route( '**/*.mp4', ( route ) => route.abort() );
	const post = await createPost(
		page,
		group(
			{ reformboxEnabled: true, reformboxId: 'rb87-group' },
			paragraph( 'group' )
		) +
			paragraph( 'paragraph', {
				reformboxEnabled: true,
				reformboxId: 'rb87-paragraph',
			} ) +
			video( { reformboxEnabled: true, reformboxId: 'rb87-video' } )
	);
	await open( page, post, { 'reformbox-e2e-around': 'tab' } );

	// No hidden video stands in for the block: it plays in the page once shown.
	await expect( page.locator( '#rb87-video' ) ).toHaveCount( 0 );
	/*
	 * The dialog has a copy of what is hidden. A script that shows only the one
	 * in the page leaves the dialog empty: shown here by class, so both.
	 */
	await page
		.locator( '.added[hidden]' )
		.evaluateAll( ( tabs ) =>
			tabs.forEach( ( tab ) => tab.removeAttribute( 'hidden' ) )
		);
	await expect( page.locator( 'figure.wp-block-video video' ) ).toBeVisible();

	for ( const [ id, text ] of [
		[ 'rb87-group', 'group' ],
		[ 'rb87-paragraph', 'paragraph' ],
	] ) {
		const opener = page.locator(
			`div.added[data-reformbox-trigger="${ id }"]`
		);
		const dialog = page.locator( `#${ id }` );
		await expect( opener ).toBeVisible();
		await opener.click();
		await expect( dialog ).toHaveAttribute( 'aria-hidden', 'false' );
		await expect( dialog.getByText( text, { exact: true } ) ).toBeVisible();
		await page.keyboard.press( 'Escape' );
		await expect( opener ).toBeFocused();
	}
} );

// The poster must not stand in for whatever replaced the video.
for ( const around of [
	'notice',
	'notice-data',
	'notice-template',
	'notice-hidden',
] ) {
	test( `A video that another plugin replaced stays replaced (${ around })`, async ( {
		page,
	} ) => {
		// Set in the block comment, as hand-written markup can.
		const post = await createPost(
			page,
			video( {
				reformboxEnabled: true,
				reformboxId: 'rb84',
				poster: IMAGE,
			} )
		);
		const html = await open( page, post, {
			'reformbox-e2e-around': around,
		} );

		expect( count( html, '>Members only<' ) ).toBe( 1 );
		expect( html ).not.toContain( IMAGE );
		await expect( page.locator( '.reformbox-overlay' ) ).toHaveCount( 0 );
		await expect( page.locator( '[data-reformbox-trigger]' ) ).toHaveCount(
			0
		);
		await expect( page.locator( '#reformbox-view-css' ) ).toHaveCount( 0 );
		await expect(
			page.locator( 'script[src*="/reformbox/build/view.js"]' )
		).toHaveCount( 0 );
	} );
}
