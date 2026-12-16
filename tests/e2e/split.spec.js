const { test, expect } = require( '@playwright/test' );
const {
	comment,
	createPost,
	group,
	openBlockSettings,
	openEditor,
	paragraph,
	settle,
} = require( './utils' );

/**
 * Split mode with nothing to preview: every direct child is a Modal Group, or a
 * paragraph or Group that shows nothing.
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

// Shows nothing on the page, so it is no preview and no Modal content either.
const BLANK = {
	'an empty paragraph': paragraph( '' ),
	'a paragraph with a space only': paragraph( '&nbsp;' ),
	'a paragraph with a zero-width space only': paragraph( '\u200b' ),
	'a paragraph with a line break only': paragraph( '<br>' ),
	'a paragraph with a line height': `${ comment( 'paragraph', {
		style: { typography: { lineHeight: '2' } },
	} ) }\n<p style="line-height:2"></p>\n<!-- /wp:paragraph -->`,
	'a Group with an empty paragraph': group( undefined, paragraph( '' ) ),
	'a Group in a Group': group( undefined, group( undefined, '' ) ),
};

// Shows something, or could: everything that is not known to be blank.
const spacer =
	'<!-- wp:spacer -->\n<div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div>\n<!-- /wp:spacer -->';
const styledGroup = ( attrs, html ) =>
	`${ comment( 'group', {
		...attrs,
		layout: { type: 'constrained' },
	} ) }\n${ html }${ paragraph( '' ) }</div>\n<!-- /wp:group -->`;
const NOT_BLANK = {
	'a spacer': spacer,
	'a spacer in a Group': group( undefined, spacer ),
	'a separator':
		'<!-- wp:separator -->\n<hr class="wp-block-separator has-alpha-channel-opacity"/>\n<!-- /wp:separator -->',
	'an image in a paragraph': paragraph(
		'<img src="/wp-includes/images/w-logo-blue.png" alt=""/>'
	),
	'an icon font': paragraph( '&#xe001;' ),
	'a Group with a background image': styledGroup(
		{
			style: {
				background: {
					backgroundImage: {
						url: '/wp-includes/images/w-logo-blue.png',
					},
				},
			},
		},
		'<div class="wp-block-group">'
	),
	'a Group with a background color': styledGroup(
		{ backgroundColor: 'contrast' },
		'<div class="wp-block-group has-contrast-background-color has-background">'
	),
	'a Group with a minimum height': styledGroup(
		{ style: { dimensions: { minHeight: '100px' } } },
		'<div class="wp-block-group" style="min-height:100px">'
	),
	'a Group with a border': styledGroup(
		{ style: { border: { width: '2px' } } },
		'<div class="wp-block-group" style="border-width:2px">'
	),
	// WP 7.0+ and 7.1+. Core prints them as CSS for a class it adds.
	'a Group with custom CSS': styledGroup(
		{ style: { css: 'min-height:100px;background:red' } },
		'<div class="wp-block-group">'
	),
	'a Group with a style for a screen size': styledGroup(
		{ style: { '@mobile': { color: { background: '#ff0000' } } } },
		'<div class="wp-block-group">'
	),
	'a Group with a CSS class': styledGroup(
		{ className: 'hero' },
		'<div class="wp-block-group hero">'
	),
};

for ( const [ name, blank ] of Object.entries( BLANK ) ) {
	test( `${ name } is no preview`, async ( { page } ) => {
		const post = await createPost(
			page,
			split( blank + slot( 'modal', 'secret' ) )
		);
		await page.goto( post.link );

		await expect( trigger( page ) ).toHaveCount( 1 );
		await expect( trigger( page ) ).toHaveJSProperty( 'tagName', 'BUTTON' );
		expect( await copiesInPage( page, 'secret' ) ).toBe( 0 );
		await trigger( page ).click();
		await expect( overlay( page ) ).toBeVisible();
		await expect( overlay( page ) ).toContainText( 'secret' );
	} );
}

for ( const [ name, inner ] of Object.entries( {
	...NOT_BLANK,
	// Not in the block's attributes, as another plugin can add it.
	'a Group with a background in its HTML only': styledGroup(
		{},
		'<div class="wp-block-group" style="background:red;min-height:100px">'
	),
} ) ) {
	test( `${ name } stays the preview`, async ( { page } ) => {
		const post = await createPost(
			page,
			split( inner + slot( 'modal', 'secret' ) )
		);
		await page.goto( post.link );

		await expect( trigger( page ) ).toHaveCount( 1 );
		await expect( trigger( page ) ).toHaveClass( /wp-block-group/ );
		await expect(
			page.locator( '.reformbox-details-trigger' )
		).toHaveCount( 0 );
	} );
}

test( 'An empty paragraph with a style tag in front is no preview', async ( {
	page,
} ) => {
	const post = await createPost(
		page,
		split( paragraph( '' ) + slot( 'modal', 'secret' ) )
	);
	const url = new URL( post.link );
	url.searchParams.set( 'reformbox-e2e-style', 'paragraphs' );
	await page.goto( url.href );

	// Guard: the tag is there, in front of the paragraph in the dialog.
	await expect( overlay( page ).locator( 'style + p' ) ).toHaveCount( 1 );
	await expect( trigger( page ) ).toHaveJSProperty( 'tagName', 'BUTTON' );
} );

test( 'An empty paragraph next to the preview stays in the page', async ( {
	page,
} ) => {
	const post = await createPost(
		page,
		split(
			paragraph( 'shown' ) + paragraph( '' ) + slot( 'modal', 'secret' )
		)
	);
	await page.goto( post.link );

	await expect( trigger( page ).locator( 'p' ) ).toHaveCount( 2 );
} );

test( 'Without Modal content, the dialog shows the preview', async ( {
	page,
} ) => {
	const post = await createPost(
		page,
		split( slot( 'preview', 'shown' ) + slot( 'modal', '' ) )
	);
	await page.goto( post.link );

	await expect( trigger( page ) ).toContainText( 'shown' );
	await trigger( page ).click();
	await expect( overlay( page ).getByText( 'shown' ) ).toBeVisible();
} );

for ( const [ name, inner ] of Object.entries( {
	'no blocks': '',
	'an empty paragraph': paragraph( '' ),
} ) ) {
	test( `A split Group with a background and ${ name } opens itself`, async ( {
		page,
	} ) => {
		const post = await createPost(
			page,
			`${ comment( 'group', {
				reformboxEnabled: true,
				reformboxMode: 'split',
				reformboxId: 'rb63',
				style: {
					color: { background: '#ff0000' },
					dimensions: { minHeight: '200px' },
				},
			} ) }\n<div class="wp-block-group has-background" style="background-color:#ff0000;min-height:200px">${ inner }</div>\n<!-- /wp:group -->`
		);
		await page.goto( post.link );

		await expect( trigger( page ) ).toHaveClass( /wp-block-group/ );
		await trigger( page ).click();
		await expect( overlay( page ).locator( '.wp-block-group' ) ).toHaveCSS(
			'background-color',
			'rgb(255, 0, 0)'
		);
		// It is not wrapped in itself.
		await expect(
			page.locator(
				':is(.entry-content, #rb63) .wp-block-group .wp-block-group'
			)
		).toHaveCount( 0 );
	} );
}

for ( const [ name, inner ] of Object.entries( {
	'no blocks': '',
	'an empty paragraph': paragraph( '' ),
	'an empty Modal Group': slot( 'modal', '' ),
	'an empty Preview and an empty Modal Group':
		slot( 'preview', '' ) + slot( 'modal', '' ),
} ) ) {
	test( `A split Group with ${ name } gets no lightbox`, async ( {
		page,
	} ) => {
		const post = await createPost( page, split( inner ) );
		await page.goto( post.link );

		// Guard: the Group itself is there.
		await expect(
			page.locator( '.entry-content > .wp-block-group' )
		).toHaveCount( 1 );
		await expect( trigger( page ) ).toHaveCount( 0 );
		await expect( overlay( page ) ).toHaveCount( 0 );
		await expect( page.locator( '#reformbox-view-css' ) ).toHaveCount( 0 );
	} );
}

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

test( 'Editor: the warnings count the blocks that show something', async ( {
	page,
} ) => {
	const cases = [
		...Object.values( BLANK ).map( ( blank ) => ( {
			inner: blank + slot( 'modal', 'secret' ),
			warning: 'Open details',
		} ) ),
		...Object.values( NOT_BLANK ).map( ( inner ) => ( {
			inner: inner + slot( 'modal', 'secret' ),
			warning: null,
		} ) ),
		{
			inner: paragraph( 'shown' ) + slot( 'modal', '' ),
			warning: 'No child Group with content',
		},
		{
			inner: slot( 'preview', '' ) + slot( 'modal', '' ),
			warning: null,
		},
		{ inner: '', warning: null },
	];
	const post = await createPost(
		page,
		cases
			.map( ( { inner }, index ) =>
				split( inner, { reformboxId: `rb81-${ index }` } )
			)
			.join( '\n\n' )
	);
	await openEditor( page, post.id );

	const groups = await page.evaluate( () =>
		window.wp.data
			.select( 'core/block-editor' )
			.getBlocks()
			.map( ( { clientId, isValid } ) => ( { clientId, isValid } ) )
	);
	expect( groups ).toHaveLength( cases.length );

	const warnings = page.locator(
		'.block-editor-block-inspector .reformbox-editor-warning'
	);
	const modeControl = page
		.locator( '.block-editor-block-inspector' )
		.getByLabel( 'Display Mode' );
	for ( const [ index, { clientId, isValid } ] of groups.entries() ) {
		const { inner, warning } = cases[ index ];
		expect( isValid, inner ).toBe( true );

		// Not the settings of the Group before.
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);
		await expect( modeControl ).toHaveCount( 0 );
		await openBlockSettings( page, clientId );
		await expect( modeControl ).toHaveCount( 1 );

		await expect( warnings, inner ).toHaveCount( warning ? 1 : 0 );
		if ( warning ) {
			await expect( warnings, inner ).toContainText( warning );
		}
	}
} );
