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
	{ around: 'after', added: '<div class="added">' },
	{ around: 'wrapper', added: '<div class="added">' },
] ) {
	for ( const { name, inner } of [
		{ name: 'Preview and Modal', inner: preview + modal },
		{ name: 'Modal only', inner: modal },
	] ) {
		test( `The Group stays a split lightbox when another plugin adds to it (${ around }, ${ name })`, async ( {
			page,
		} ) => {
			const post = await createPost( page, split( inner ) );
			const html = await open( page, post, {
				'reformbox-e2e-around': around,
			} );

			expect( count( html, added ) ).toBe( 1 );
			expect( count( html, '>secret<' ) ).toBe( 1 );
			expect( html ).not.toMatch( /<!--\/?reformbox/ );
			await expect( overlay( page ).getByText( 'secret' ) ).toHaveCount(
				1
			);

			const isButton = inner === modal;
			await expect( trigger( page ) ).toHaveCount( 1 );
			await expect( trigger( page ) ).toHaveClass(
				isButton ? /reformbox-details-trigger/ : /wp-block-group/
			);
			await (
				isButton
					? trigger( page )
					: trigger( page ).getByText( 'shown' )
			).click();
			await expect( overlay( page ).getByText( 'secret' ) ).toBeVisible();
			await page.keyboard.press( 'Escape' );
			await expect( trigger( page ) ).toBeFocused();
		} );
	}
}

// For example, a membership plugin that hides the block from some visitors.
for ( const { name, inner } of [
	{ name: 'Preview and Modal', inner: preview + modal },
	{ name: 'Modal only', inner: modal },
] ) {
	test( `A Group that another plugin replaced stays replaced (${ name })`, async ( {
		page,
	} ) => {
		const post = await createPost( page, split( inner ) );
		const html = await open( page, post, {
			'reformbox-e2e-around': 'notice',
		} );

		expect( count( html, '<p class="added">Members only</p>' ) ).toBe( 1 );
		expect( html ).not.toContain( '>shown<' );
		expect( html ).not.toContain( '>secret<' );
		await expect( overlay( page ) ).toHaveCount( 0 );
		await expect( trigger( page ) ).toHaveCount( 0 );
	} );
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

/*
 * When something stands right before the wrapper, core adds that container to
 * the first child Group instead. A closing tag left over from it would close
 * whatever the Group is in.
 */
test( 'In a classic theme nothing after the Group falls out of its place', async ( {
	page,
} ) => {
	const post = await createPost(
		page,
		group(
			{},
			split( `\n${ preview }\n${ modal }` ) + paragraph( 'neighbour' )
		)
	);
	await open( page, post, {
		'reformbox-e2e-theme': 'classic',
		'reformbox-e2e-around': 'trimmed',
	} );

	// The outer Group's container holds both, as written in the post.
	await expect(
		page
			.locator(
				'main > .wp-block-group > .wp-block-group__inner-container'
			)
			.filter( { has: trigger( page ) } )
			.locator( '> p' )
	).toHaveText( [ 'neighbour' ] );
	await expect( overlay( page ).getByText( 'neighbour' ) ).toHaveCount( 0 );
} );
