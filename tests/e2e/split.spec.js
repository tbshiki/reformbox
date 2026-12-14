const { test, expect } = require( '@playwright/test' );
const {
	createPost,
	group,
	openBlockSettings,
	openEditor,
	paragraph,
	settle,
} = require( './utils' );

/**
 * Split mode with nothing to preview: every direct child is a Modal Group.
 *
 * That content is meant for the dialog only, so the page shows a button that
 * opens it, inside the Group's own wrapper.
 */

const split = ( inner, attrs = {} ) =>
	group(
		{
			reformboxEnabled: true,
			reformboxMode: 'split',
			reformboxId: 'rb63',
			...attrs,
		},
		inner
	);
const slot = ( name, text ) =>
	group( { reformboxSlot: name }, paragraph( text ) );
const modalOnly = split(
	slot( 'modal', 'secret one' ) + slot( 'modal', 'secret two' )
);

const trigger = ( page ) => page.locator( '[data-reformbox-trigger="rb63"]' );
const overlay = ( page ) => page.locator( '#rb63' );

// Copies of the text in the page itself, not in the dialog.
const copiesInPage = ( page, text ) =>
	page
		.getByText( text, { exact: true } )
		.evaluateAll(
			( elements ) =>
				elements.filter(
					( element ) => ! element.closest( '.reformbox-overlay' )
				).length
		);

test.beforeEach( async ( { page } ) => {
	// The first request auto-logs the admin in and redirects back to '/'.
	await page.goto( '/' );
} );

test( 'Modal content stays out of the page when there is nothing to preview', async ( {
	page,
} ) => {
	const post = await createPost( page, modalOnly );
	await page.goto( post.link );

	for ( const text of [ 'secret one', 'secret two' ] ) {
		expect( await copiesInPage( page, text ) ).toBe( 0 );
		await expect( overlay( page ) ).toContainText( text );
	}

	// The button is the trigger, not the Group around it.
	const button = page.getByRole( 'button', { name: 'Open details' } );
	await expect( button ).toBeVisible();
	await expect( trigger( page ) ).toHaveCount( 1 );
	await expect( trigger( page ) ).toHaveJSProperty( 'tagName', 'BUTTON' );
	await expect( trigger( page ) ).toHaveAttribute( 'aria-controls', 'rb63' );
	await expect( trigger( page ) ).toHaveAttribute(
		'aria-haspopup',
		'dialog'
	);
	await expect( trigger( page ) ).toHaveAttribute( 'aria-expanded', 'false' );
	await expect(
		page.locator( '[role="button"]', { has: trigger( page ) } )
	).toHaveCount( 0 );

	// The Group's wrapper is there once, not nested in itself.
	await expect(
		page.locator( '.entry-content .wp-block-group', {
			has: trigger( page ),
		} )
	).toHaveCount( 1 );
} );

for ( const how of [ 'click', 'Enter', 'Space' ] ) {
	test( `The button opens the dialog once and gets focus back (${ how })`, async ( {
		page,
	} ) => {
		const post = await createPost( page, modalOnly );
		await page.goto( post.link );
		const button = trigger( page );

		if ( how === 'click' ) {
			await button.click();
		} else {
			await button.focus();
			// Held down: the second call is a key repeat.
			await page.keyboard.down( how );
			await page.keyboard.down( how );
			await page.keyboard.up( how );
		}
		// Longer than the closing animation, in case it closed again.
		await settle( page );
		await expect( overlay( page ) ).toHaveAttribute(
			'aria-hidden',
			'false'
		);
		await expect( button ).toHaveAttribute( 'aria-expanded', 'true' );
		await expect(
			overlay( page ).getByText( 'secret one', { exact: true } )
		).toBeVisible();
		await expect( overlay( page ).locator( ':focus' ) ).toHaveCount( 1 );

		await page.keyboard.press( 'Escape' );
		await expect( overlay( page ) ).toHaveAttribute(
			'aria-hidden',
			'true'
		);
		await expect( button ).toBeFocused();
	} );
}

for ( const { name, inner, shown } of [
	{
		name: 'a Preview Group',
		inner: slot( 'preview', 'shown' ) + slot( 'modal', 'secret' ),
		shown: 'shown',
	},
	{
		name: 'a block that is not a Group',
		inner: paragraph( 'shown' ) + slot( 'modal', 'secret' ),
		shown: 'shown',
	},
	{
		name: 'a Group without a slot',
		inner: slot( 'none', 'shown' ) + slot( 'modal', 'secret' ),
		shown: 'shown',
	},
] ) {
	test( `With ${ name }, the Group itself stays the trigger`, async ( {
		page,
	} ) => {
		const post = await createPost( page, split( inner ) );
		await page.goto( post.link );

		await expect( trigger( page ) ).toHaveCount( 1 );
		await expect( trigger( page ) ).toHaveClass( /wp-block-group/ );
		await expect( trigger( page ) ).toContainText( shown );
		await expect( trigger( page ).locator( 'button' ) ).toHaveCount( 0 );
		expect( await copiesInPage( page, 'secret' ) ).toBe( 0 );
		await expect( overlay( page ) ).toContainText( 'secret' );
	} );
}

test( 'A Preview Group hidden by block visibility counts as nothing to preview', async ( {
	page,
} ) => {
	const post = await createPost(
		page,
		split(
			group(
				{
					reformboxSlot: 'preview',
					metadata: { blockVisibility: false },
				},
				paragraph( 'hidden' )
			) + slot( 'modal', 'secret' )
		)
	);
	await page.goto( post.link );
	const generator = await page
		.locator( 'meta[name="generator"][content^="WordPress"]' )
		.first()
		.getAttribute( 'content' );
	const [ major, minor ] = generator
		.replace( 'WordPress ', '' )
		.split( '.' )
		.map( Number );
	test.skip(
		major < 6 || ( major === 6 && minor < 9 ),
		`${ generator } has no block visibility`
	);

	await expect( trigger( page ) ).toHaveJSProperty( 'tagName', 'BUTTON' );
	expect( await copiesInPage( page, 'secret' ) ).toBe( 0 );
	expect( await copiesInPage( page, 'hidden' ) ).toBe( 0 );
} );

test( 'An empty split Group is not wrapped in itself', async ( { page } ) => {
	const post = await createPost( page, split( '' ) );
	await page.goto( post.link );

	await expect( trigger( page ) ).toHaveCount( 1 );
	await expect(
		page.locator( '.entry-content .wp-block-group .wp-block-group' )
	).toHaveCount( 0 );
} );

test( 'Editor: a split Group with Modal content only says that a button will show', async ( {
	page,
} ) => {
	const post = await createPost( page, modalOnly );
	await openEditor( page, post.id );

	const [ parent ] = await page.evaluate( () =>
		window.wp.data
			.select( 'core/block-editor' )
			.getBlocks()
			.map( ( { clientId, innerBlocks } ) => ( {
				clientId,
				children: innerBlocks.map( ( child ) => child.clientId ),
			} ) )
	);
	await openBlockSettings( page, parent.clientId );

	const warnings = page.locator(
		'.block-editor-block-inspector .reformbox-editor-warning'
	);
	await expect( warnings ).toHaveCount( 1 );
	await expect( warnings ).toContainText( 'Open details' );

	const setSlot = ( clientId, reformboxSlot ) =>
		page.evaluate(
			( [ id, value ] ) =>
				window.wp.data
					.dispatch( 'core/block-editor' )
					.updateBlockAttributes( id, { reformboxSlot: value } ),
			[ clientId, reformboxSlot ]
		);
	await setSlot( parent.children[ 0 ], 'preview' );
	await expect( warnings ).toHaveCount( 0 );

	// Without any Modal Group, the existing warning is the only one.
	await setSlot( parent.children[ 1 ], 'preview' );
	await expect( warnings ).toHaveCount( 1 );
	await expect( warnings ).not.toContainText( 'Open details' );
} );
