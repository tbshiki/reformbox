const { test, expect } = require( '@playwright/test' );
const { createPost, group, paragraph } = require( './utils' );

/**
 * Split mode when another plugin has changed the Group's HTML.
 *
 * The Preview goes into the Group's wrapper in the page, and the Modal content
 * into a copy of it in the dialog. What others add around the wrapper, or put
 * in its place, must not mix the two up. The cases are in
 * fixtures/reformbox-e2e.php.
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
