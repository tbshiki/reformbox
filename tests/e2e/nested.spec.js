const { test, expect } = require( '@playwright/test' );

/**
 * A ReformBox Group owns the lightbox for everything inside it. Blocks inside
 * keep their own settings in the post; the editor shows them as following the
 * parent and the PHP filters ignore them while the parent is enabled.
 *
 * Nothing rewrites the children's attributes. Such writes would land in the
 * undo history, where undo could never get past them, and would make a post
 * that holds such a pair unsaved just by being opened.
 *
 * Each test creates its own post through the REST API.
 */

const IMAGE = '/wp-includes/images/w-logo-blue.png';
const VIDEO = 'https://mdn.github.io/shared-assets/videos/flower.mp4';

const comment = ( name, attrs ) =>
	`<!-- wp:${ name }${ attrs ? ' ' + JSON.stringify( attrs ) : '' } -->`;
const paragraph = ( text, attrs ) =>
	`${ comment( 'paragraph', attrs ) }\n<p>${ text }</p>\n<!-- /wp:paragraph -->`;
const group = ( attrs, inner ) =>
	`${ comment( 'group', {
		...attrs,
		layout: { type: 'constrained' },
	} ) }\n<div class="wp-block-group">${ inner }</div>\n<!-- /wp:group -->`;
const image = ( attrs ) =>
	`${ comment(
		'image',
		attrs
	) }\n<figure class="wp-block-image"><img src="${ IMAGE }" alt="logo"/></figure>\n<!-- /wp:image -->`;
const video = ( attrs ) =>
	`${ comment(
		'video',
		attrs
	) }\n<figure class="wp-block-video"><video controls poster="${ IMAGE }" src="${ VIDEO }"></video></figure>\n<!-- /wp:video -->`;

async function createPost( page, content ) {
	const nonce = await (
		await page.request.get( '/wp-admin/admin-ajax.php?action=rest-nonce' )
	).text();
	const response = await page.request.post( '/?rest_route=/wp/v2/posts', {
		headers: { 'X-WP-Nonce': nonce },
		data: {
			title: `nested ${ Date.now() }`,
			status: 'publish',
			content,
		},
	} );
	expect( response.ok() ).toBe( true );
	return response.json();
}

// The effects under test run after the blocks mount, so give them time to.
const settle = ( page ) => page.waitForTimeout( 1000 );

async function openEditor( page, postId ) {
	await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );
	await page.waitForFunction(
		() =>
			window.wp?.data?.select( 'core/block-editor' )?.getBlocks().length >
			0
	);
	await settle( page );
}

const editorState = ( page ) =>
	page.evaluate( () => {
		const flatten = ( blocks ) =>
			blocks.flatMap( ( block ) => [
				block,
				...flatten( block.innerBlocks ),
			] );
		const { select } = window.wp.data;
		return {
			dirty: select( 'core/editor' ).isEditedPostDirty(),
			blocks: flatten( select( 'core/block-editor' ).getBlocks() ).map(
				( block ) => ( {
					clientId: block.clientId,
					name: block.name,
					enabled: !! block.attributes.reformboxEnabled,
					id: block.attributes.reformboxId || '',
					lightbox: block.attributes.lightbox?.enabled,
					poster: block.attributes.poster || '',
				} )
			),
		};
	} );

const find = ( state, name ) =>
	state.blocks.find( ( block ) => block.name === name );

const openBlockSettings = ( page, blockClientId ) =>
	page.evaluate( ( clientId ) => {
		const { dispatch } = window.wp.data;
		dispatch( 'core/preferences' ).set(
			'core/edit-post',
			'welcomeGuide',
			false
		);
		dispatch( 'core/block-editor' ).selectBlock( clientId );
		dispatch( 'core/edit-post' ).openGeneralSidebar( 'edit-post/block' );
	}, blockClientId );

async function undo( page ) {
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).undo()
	);
	await settle( page );
}

test.beforeEach( async ( { page }, testInfo ) => {
	// The first request auto-logs the admin in and redirects back to '/'.
	await page.goto( '/' );

	/*
	 * The plugin requires WordPress 6.6. The editor script depends on
	 * react-jsx-runtime, which WordPress registers from 6.6 on; below that it
	 * is not loaded at all, so there is no editor behaviour to test. Skipped
	 * by version, not by whether the script loaded, so a broken editor on a
	 * supported version still fails.
	 */
	if ( testInfo.title.startsWith( 'Editor:' ) ) {
		const generator = await page
			.locator( 'meta[name="generator"][content^="WordPress"]' )
			.first()
			.getAttribute( 'content' );
		const [ major, minor ] = generator
			.replace( 'WordPress ', '' )
			.split( '.' )
			.map( Number );
		test.skip(
			major < 6 || ( major === 6 && minor < 6 ),
			`${ generator } does not load the editor script`
		);
	}
} );

test( 'Editor: enabling a Group with enabled children is undone in one step', async ( {
	page,
} ) => {
	const post = await createPost(
		page,
		group(
			{},
			paragraph( 'child', {
				reformboxEnabled: true,
				reformboxId: 'rb68-child',
			} ) + image( { lightbox: { enabled: true } } )
		)
	);
	await openEditor( page, post.id );

	const before = await editorState( page );
	expect( before.dirty ).toBe( false );

	await page.evaluate( ( clientId ) => {
		window.wp.data
			.dispatch( 'core/block-editor' )
			.updateBlockAttributes( clientId, {
				reformboxEnabled: true,
				reformboxId: 'rb68-parent',
			} );
	}, find( before, 'core/group' ).clientId );
	await settle( page );

	// The children keep what the author set; the parent simply wins.
	const enabled = await editorState( page );
	expect( find( enabled, 'core/group' ).enabled ).toBe( true );
	expect( find( enabled, 'core/paragraph' ).enabled ).toBe( true );
	expect( find( enabled, 'core/image' ).lightbox ).toBe( true );

	await undo( page );

	const after = await editorState( page );
	expect( find( after, 'core/group' ).enabled ).toBe( false );
	expect( find( after, 'core/paragraph' ).enabled ).toBe( true );
	expect( find( after, 'core/image' ).lightbox ).toBe( true );
	// Whether the post still counts as changed after an undo is core's call:
	// WordPress 6.6 keeps it changed even for a plain edit.
} );

test( 'Editor: while the parent is enabled, the child toggles show off and cannot be used', async ( {
	page,
} ) => {
	const post = await createPost(
		page,
		group(
			{ reformboxEnabled: true, reformboxId: 'rb68-outer' },
			paragraph( 'child', {
				reformboxEnabled: true,
				reformboxId: 'rb68-inner',
			} )
		)
	);
	await openEditor( page, post.id );

	const state = await editorState( page );
	await openBlockSettings( page, find( state, 'core/paragraph' ).clientId );

	const toggle = page
		.locator( '.block-editor-block-inspector' )
		.getByLabel( 'Enable Lightbox on Click' );
	await expect( toggle ).toBeVisible();
	await expect( toggle ).not.toBeChecked();
	await expect( toggle ).toBeDisabled();
} );

test( 'Editor: opening a post with both nested blocks enabled does not make it unsaved', async ( {
	page,
} ) => {
	const post = await createPost(
		page,
		group(
			{ reformboxEnabled: true, reformboxId: 'rb68-outer' },
			paragraph( 'child', {
				reformboxEnabled: true,
				reformboxId: 'rb68-inner',
			} ) + image( { lightbox: { enabled: true } } )
		)
	);
	await openEditor( page, post.id );
	await settle( page );

	const state = await editorState( page );
	expect( state.dirty ).toBe( false );
	expect( find( state, 'core/paragraph' ).enabled ).toBe( true );
	expect( find( state, 'core/image' ).lightbox ).toBe( true );
} );

test( 'Editor: removing a video poster is undone in one step', async ( {
	page,
} ) => {
	const post = await createPost(
		page,
		video( { reformboxEnabled: true, reformboxId: 'rb68-video' } )
	);
	await openEditor( page, post.id );

	const before = await editorState( page );
	expect( find( before, 'core/video' ).poster ).toBe( IMAGE );
	expect( find( before, 'core/video' ).enabled ).toBe( true );

	await page.evaluate( ( clientId ) => {
		window.wp.data
			.dispatch( 'core/block-editor' )
			.updateBlockAttributes( clientId, { poster: undefined } );
	}, find( before, 'core/video' ).clientId );
	await settle( page );
	expect( find( await editorState( page ), 'core/video' ).poster ).toBe( '' );

	// Without a poster there is no lightbox, so its options go away too.
	await openBlockSettings( page, find( before, 'core/video' ).clientId );
	const inspector = page.locator( '.block-editor-block-inspector' );
	await expect(
		inspector.getByLabel( 'Enable Lightbox on Click' )
	).toBeDisabled();
	await expect(
		inspector.getByLabel( 'Close on Overlay Click' )
	).toHaveCount( 0 );

	await undo( page );

	const after = await editorState( page );
	expect( find( after, 'core/video' ).poster ).toBe( IMAGE );
	expect( find( after, 'core/video' ).enabled ).toBe( true );

	// WordPress 6.6 recreates the blocks when undo gets back to the saved
	// state: the client id is a new one and nothing is selected.
	await openBlockSettings( page, find( after, 'core/video' ).clientId );
	await expect(
		inspector.getByLabel( 'Close on Overlay Click' )
	).toBeVisible();
} );

test( 'Editor: a duplicated block gets its own ID, and one undo removes the duplicate', async ( {
	page,
} ) => {
	const post = await createPost(
		page,
		paragraph( 'original', {
			reformboxEnabled: true,
			reformboxId: 'rb68-dup',
		} )
	);
	await openEditor( page, post.id );

	const before = await editorState( page );
	await page.evaluate( ( clientId ) => {
		window.wp.data
			.dispatch( 'core/block-editor' )
			.duplicateBlocks( [ clientId ] );
	}, find( before, 'core/paragraph' ).clientId );
	await settle( page );

	const duplicated = await editorState( page );
	expect( duplicated.blocks ).toHaveLength( 2 );
	expect(
		new Set( duplicated.blocks.map( ( block ) => block.id ) ).size
	).toBe( 2 );

	await undo( page );

	const after = await editorState( page );
	expect( after.blocks ).toHaveLength( 1 );
	expect( after.blocks[ 0 ].id ).toBe( 'rb68-dup' );
} );

/*
 * While several blocks are selected, core's setAttributes() writes to all of
 * them. An ID written that way lands on every selected block, so from three
 * blocks on they kept replacing each other's ID until React gave up and one of
 * them showed an error instead of its content.
 */
const selectBlocks = ( page, clientIds ) =>
	page.evaluate( ( ids ) => {
		window.wp.data
			.dispatch( 'core/block-editor' )
			.multiSelect( ids[ 0 ], ids[ ids.length - 1 ] );
	}, clientIds );

const crashedBlocks = ( page ) =>
	page.evaluate( () => {
		const canvas = document.querySelector( 'iframe[name="editor-canvas"]' );
		return [ document, canvas?.contentDocument ]
			.filter( Boolean )
			.reduce(
				( count, root ) =>
					count +
					root.querySelectorAll(
						'.block-editor-block-list__block-crash-warning'
					).length,
				0
			);
	} );

const topLevel = ( state, name ) =>
	state.blocks.filter( ( block ) => block.name === name );

for ( const { name, label, block } of [
	{
		name: 'core/paragraph',
		label: 'Enable Lightbox on Click',
		block: ( text, attrs ) => paragraph( text, attrs ),
	},
	{
		name: 'core/group',
		label: 'Enable as Lightbox Container',
		block: ( text, attrs ) => group( attrs, paragraph( text ) ),
	},
] ) {
	test( `Editor: enabling three selected blocks gives each its own ID (${ name })`, async ( {
		page,
	} ) => {
		const post = await createPost(
			page,
			block( 'one' ) +
				block( 'two', { reformboxId: 'rb78-kept' } ) +
				block( 'three' )
		);
		await openEditor( page, post.id );

		const before = topLevel( await editorState( page ), name );
		expect( before.map( ( { enabled } ) => enabled ) ).toEqual( [
			false,
			false,
			false,
		] );

		await openBlockSettings( page, before[ 0 ].clientId );
		await selectBlocks(
			page,
			before.map( ( { clientId } ) => clientId )
		);
		const inspector = page.locator( '.block-editor-block-inspector' );
		// The panel starts closed for a block without a lightbox.
		await inspector
			.getByRole( 'button', { name: 'ReformBox', exact: true } )
			.click();
		await inspector.getByLabel( label ).click();
		await settle( page );

		expect( await crashedBlocks( page ) ).toBe( 0 );
		const enabled = topLevel( await editorState( page ), name );
		expect( enabled.map( ( item ) => item.enabled ) ).toEqual( [
			true,
			true,
			true,
		] );
		const ids = enabled.map( ( { id } ) => id );
		expect( ids ).not.toContain( '' );
		expect( new Set( ids ).size ).toBe( 3 );
		// An ID that a block already had may be in use elsewhere.
		expect( ids[ 1 ] ).toBe( 'rb78-kept' );

		await undo( page );

		const after = topLevel( await editorState( page ), name );
		expect( after.map( ( item ) => item.enabled ) ).toEqual( [
			false,
			false,
			false,
		] );
		expect( after.map( ( { id } ) => id ) ).toEqual( [
			'',
			'rb78-kept',
			'',
		] );
	} );
}

test( 'Editor: duplicating three enabled blocks at once gives each copy its own ID', async ( {
	page,
} ) => {
	const originals = [ 'rb78-a', 'rb78-b', 'rb78-c' ];
	const post = await createPost(
		page,
		originals
			.map( ( reformboxId ) =>
				paragraph( reformboxId, {
					reformboxEnabled: true,
					reformboxId,
				} )
			)
			.join( '' )
	);
	await openEditor( page, post.id );

	// Core selects the copies, so their IDs are written while three are selected.
	const before = await editorState( page );
	await page.evaluate(
		( clientIds ) => {
			window.wp.data
				.dispatch( 'core/block-editor' )
				.duplicateBlocks( clientIds );
		},
		before.blocks.map( ( { clientId } ) => clientId )
	);
	await settle( page );

	expect( await crashedBlocks( page ) ).toBe( 0 );
	const ids = ( await editorState( page ) ).blocks.map( ( { id } ) => id );
	expect( ids ).toHaveLength( 6 );
	expect( ids.slice( 0, 3 ) ).toEqual( originals );
	expect( new Set( ids ).size ).toBe( 6 );

	await undo( page );

	const after = await editorState( page );
	expect( after.blocks.map( ( { id } ) => id ) ).toEqual( originals );
} );

for ( const mode of [ 'same', 'split' ] ) {
	test( `Front end: enabled blocks inside an enabled Group (${ mode }) render no lightbox of their own`, async ( {
		page,
	} ) => {
		const inner =
			paragraph( 'nested paragraph', {
				reformboxEnabled: true,
				reformboxId: 'rb68-inner-p',
			} ) +
			group(
				{ reformboxEnabled: true, reformboxId: 'rb68-inner-g' },
				paragraph( 'nested group' )
			) +
			video( { reformboxEnabled: true, reformboxId: 'rb68-inner-v' } ) +
			image( { lightbox: { enabled: true } } );
		const content =
			group(
				{
					reformboxEnabled: true,
					reformboxId: 'rb68-outer',
					...( mode === 'split' ? { reformboxMode: 'split' } : {} ),
				},
				mode === 'split'
					? group( { reformboxSlot: 'preview' }, inner ) +
							group( { reformboxSlot: 'modal' }, inner )
					: inner
			) +
			// After the Group closes, blocks own their lightboxes again.
			paragraph( 'after the group', {
				reformboxEnabled: true,
				reformboxId: 'rb68-after',
			} ) +
			image( { lightbox: { enabled: true } } );

		const post = await createPost( page, content );
		await page.goto( post.link );

		const overlayIds = await page
			.locator( '.reformbox-overlay' )
			.evaluateAll( ( overlays ) =>
				overlays.map( ( overlay ) => overlay.id )
			);
		expect( overlayIds.sort() ).toEqual( [ 'rb68-after', 'rb68-outer' ] );
		await expect( page.locator( '[data-reformbox-trigger]' ) ).toHaveCount(
			2
		);

		// The nested video stays a plain video, in the page and in the modal.
		await expect( page.locator( '.reformbox-video-trigger' ) ).toHaveCount(
			0
		);
		// Only the image after the Group gets core's lightbox.
		await expect(
			page.locator( 'figure.wp-lightbox-container' )
		).toHaveCount( 1 );

		// The outer lightbox still works.
		await page
			.locator( '[data-reformbox-trigger][aria-controls="rb68-outer"]' )
			.click( { position: { x: 5, y: 5 } } );
		await expect( page.locator( '#rb68-outer' ) ).toHaveAttribute(
			'aria-hidden',
			'false'
		);
	} );
}

/*
 * The Group is itself an inner block here, and a second Group follows it: the
 * rule must switch on and off around each one, wherever it sits in the tree.
 */
test( 'Front end: the same holds for a Group inside another block, and blocks outside the Group are not affected', async ( {
	page,
} ) => {
	const nestedParagraph = ( id ) =>
		paragraph( `inside ${ id }`, {
			reformboxEnabled: true,
			reformboxId: id,
		} );
	const content =
		`${ comment( 'columns' ) }\n<div class="wp-block-columns">${ comment(
			'column'
		) }\n<div class="wp-block-column">${
			group(
				{ reformboxEnabled: true, reformboxId: 'rb68-in-column' },
				nestedParagraph( 'rb68-hidden-a' )
			) + nestedParagraph( 'rb68-beside' )
		}</div>\n<!-- /wp:column --></div>\n<!-- /wp:columns -->` +
		group(
			{ reformboxEnabled: true, reformboxId: 'rb68-second' },
			nestedParagraph( 'rb68-hidden-b' )
		) +
		nestedParagraph( 'rb68-last' );

	const post = await createPost( page, content );
	await page.goto( post.link );

	const overlayIds = await page
		.locator( '.reformbox-overlay' )
		.evaluateAll( ( overlays ) =>
			overlays.map( ( overlay ) => overlay.id )
		);
	expect( overlayIds.sort() ).toEqual( [
		'rb68-beside',
		'rb68-in-column',
		'rb68-last',
		'rb68-second',
	] );
} );

/*
 * Another plugin may switch the Group off between this plugin's look at it and
 * its rendering. The Group then is no lightbox, and the rule it would have
 * switched on must not stay on for the rest of the page.
 *
 * This plugin looks last, so after a change at an ordinary priority the block
 * inside keeps its lightbox too. Only a change at that same last priority comes
 * too late for it.
 */
for ( const { when, insideKeepsLightbox } of [
	{ when: 'late', insideKeepsLightbox: true },
	{ when: 'last', insideKeepsLightbox: false },
] ) {
	test( `Front end: a Group switched off by another plugin (${ when }) does not disable the blocks after it`, async ( {
		page,
	} ) => {
		const post = await createPost(
			page,
			group(
				{ reformboxEnabled: true, reformboxId: 'rb68-switched-off' },
				paragraph( 'inside', {
					reformboxEnabled: true,
					reformboxId: 'rb68-inside',
				} )
			) +
				paragraph( 'after the group', {
					reformboxEnabled: true,
					reformboxId: 'rb68-after',
				} ) +
				group(
					{},
					paragraph( 'inside a plain group', {
						reformboxEnabled: true,
						reformboxId: 'rb68-after-nested',
					} )
				)
		);
		const url = new URL( post.link );
		url.searchParams.set( 'reformbox-e2e-disable-group', when );
		await page.goto( url.href );

		const overlayIds = await page
			.locator( '.reformbox-overlay' )
			.evaluateAll( ( overlays ) =>
				overlays.map( ( overlay ) => overlay.id )
			);
		expect( overlayIds.sort() ).toEqual( [
			'rb68-after',
			'rb68-after-nested',
			...( insideKeepsLightbox ? [ 'rb68-inside' ] : [] ),
		] );
	} );
}

/*
 * Core names the CSS class for a Group's own presets (the `settings`
 * attribute) after a hash of the whole parsed block: once for the CSS, before
 * the block renders, and once for the markup, after it. A block changed in
 * between gets a class that no CSS rule has, and the presets are lost.
 */
test( 'Front end: an enabled Group keeps the class that its own presets are printed for', async ( {
	page,
} ) => {
	const withPalette = ( text, attrs = {} ) =>
		group(
			{
				...attrs,
				settings: {
					color: {
						palette: {
							custom: [
								{
									slug: 'rb-test',
									name: 'Test',
									color: '#123456',
								},
							],
						},
					},
				},
			},
			paragraph( text )
		);
	const post = await createPost(
		page,
		withPalette( 'plain palette' ) +
			withPalette( 'lightbox palette', {
				reformboxEnabled: true,
				reformboxId: 'rb68-palette',
			} )
	);
	await page.goto( post.link );

	// For every copy of the text: does a style rule name its Group's class?
	const groupsWithPresets = ( text ) =>
		page.getByText( text, { exact: true } ).evaluateAll( ( paragraphs ) => {
			const css = [ ...document.querySelectorAll( 'style' ) ]
				.map( ( style ) => style.textContent )
				.join( '\n' );
			return paragraphs.map( ( element ) => {
				const name = [
					...element.closest( '.wp-block-group' ).classList,
				].find( ( token ) => token.startsWith( 'wp-settings-' ) );
				return !! name && css.includes( `.${ name }` );
			} );
		} );

	// Control: a plain Group.
	expect( await groupsWithPresets( 'plain palette' ) ).toEqual( [ true ] );
	// In the page and in the dialog.
	expect( await groupsWithPresets( 'lightbox palette' ) ).toEqual( [
		true,
		true,
	] );
} );
