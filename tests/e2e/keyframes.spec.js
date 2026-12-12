const { test, expect } = require( '@playwright/test' );

/**
 * ReformBox must not define @keyframes under core's names.
 *
 * Only the last @keyframes rule with a given name applies, to every element
 * that uses that name. Core's image lightbox animates with `lightbox-zoom-in`,
 * `lightbox-zoom-out`, `turn-on-visibility` and `turn-off-visibility`. If
 * ReformBox defined the same names, whichever stylesheet printed last would
 * win for both lightboxes. Core's keyframes change between versions (WP 7.2
 * added a `clip-path` to the zoom keyframes), so a copy printed later would
 * alter core's animation.
 *
 * The demo page has ReformBox lightboxes and a core image lightbox. In a block
 * theme it prints core's stylesheet last and in a classic theme ReformBox's,
 * so both themes run (switched by tests/e2e/fixtures/reformbox-e2e.php).
 */

const CORE_KEYFRAMES = [
	'lightbox-zoom-in',
	'lightbox-zoom-out',
	'turn-on-visibility',
	'turn-off-visibility',
];

const THEMES = [
	{ label: 'block theme', path: '/' },
	{ label: 'classic theme', path: '/?reformbox-e2e-theme=classic' },
];

/**
 * Names of the @keyframes rules in ReformBox's stylesheet, read from the CSSOM
 * so it holds whether the sheet is linked or printed inline.
 *
 * @param {import('@playwright/test').Page} page
 * @return {Promise<string[]>} Keyframes names.
 */
const reformBoxKeyframes = ( page ) =>
	page.evaluate( () =>
		[ ...document.styleSheets ]
			.filter( ( sheet ) =>
				( sheet.ownerNode?.id || '' ).startsWith( 'reformbox-view' )
			)
			.flatMap( ( sheet ) => [ ...sheet.cssRules ] )
			.filter( ( rule ) => rule.type === window.CSSRule.KEYFRAMES_RULE )
			.map( ( rule ) => rule.name )
	);

test.describe( 'keyframes names', () => {
	// The animations below run only without prefers-reduced-motion: reduce.
	test.use( { reducedMotion: 'no-preference' } );

	for ( const theme of THEMES ) {
		test( `${ theme.label }: defines no keyframes under core's names`, async ( {
			page,
		} ) => {
			await page.goto( theme.path );
			// Both lightboxes on the page, so both stylesheets are loaded.
			await expect( page.locator( '#demo-group-same' ) ).toHaveCount( 1 );
			await expect(
				page.locator( 'figure.wp-block-image.wp-lightbox-container' )
			).toHaveCount( 1 );

			const names = await reformBoxKeyframes( page );

			// Guards against a vacuous pass if the stylesheet is not found.
			expect( names.length ).toBeGreaterThan( 0 );
			for ( const name of CORE_KEYFRAMES ) {
				expect( names ).not.toContain( name );
			}
		} );

		test( `${ theme.label }: ReformBox still animates open and close with its own keyframes`, async ( {
			page,
		} ) => {
			await page.goto( theme.path );
			const overlay = page.locator( '#demo-group-same' );
			const container = overlay.locator(
				'.reformbox-lightbox-container'
			);
			const scrim = overlay.locator( '.scrim' );

			// The computed animation-name, not getAnimations(): the 0.4s zoom-in has
			// no fill mode, so it leaves getAnimations() once it ends, while the
			// name stays for as long as the open class is set.
			await page
				.locator(
					'[data-reformbox-trigger][aria-controls="demo-group-same"]'
				)
				.click();
			await expect( overlay ).toHaveClass( /reformbox-active/ );
			await expect( container ).toHaveCSS(
				'animation-name',
				'reformbox-lightbox-zoom-in'
			);
			await expect( scrim ).toHaveCSS(
				'animation-name',
				'reformbox-turn-on-visibility'
			);

			// The closing class stays for the 0.4s of the close animation.
			await page.keyboard.press( 'Escape' );
			await expect( overlay ).toHaveClass( /show-closing-animation/ );
			await expect( container ).toHaveCSS(
				'animation-name',
				'reformbox-lightbox-zoom-out'
			);
			await expect( scrim ).toHaveCSS(
				'animation-name',
				'reformbox-turn-off-visibility'
			);
		} );
	}
} );
