const { expect } = require( '@playwright/test' );

/**
 * Block markup, and posts made from it through the REST API.
 */

const comment = ( name, attrs ) =>
	`<!-- wp:${ name }${ attrs ? ' ' + JSON.stringify( attrs ) : '' } -->`;
const paragraph = ( text, attrs ) =>
	`${ comment( 'paragraph', attrs ) }\n<p>${ text }</p>\n<!-- /wp:paragraph -->`;
const group = ( attrs, inner ) =>
	`${ comment( 'group', {
		...attrs,
		layout: { type: 'constrained' },
	} ) }\n<div class="wp-block-group">${ inner }</div>\n<!-- /wp:group -->`;

async function createPost( page, content ) {
	const nonce = await (
		await page.request.get( '/wp-admin/admin-ajax.php?action=rest-nonce' )
	).text();
	const response = await page.request.post( '/?rest_route=/wp/v2/posts', {
		headers: { 'X-WP-Nonce': nonce },
		data: {
			title: `e2e ${ Date.now() }`,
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

module.exports = {
	comment,
	createPost,
	group,
	openBlockSettings,
	openEditor,
	paragraph,
	settle,
};
