const { test, expect } = require( '@playwright/test' );

/**
 * The overlay background settings print inline CSS only on pages that render
 * the lightbox it styles: the ReformBox rules ride on the reformbox-view
 * stylesheet, and the core image lightbox rule on its own handle, enqueued once
 * core has rendered a lightbox.
 *
 * Block themes render the template before wp_head() and classic themes render
 * the content after it, so every case runs in both. The classic theme runs a
 * second time with the WP 6.9+ output buffer turned off, where styles enqueued
 * late print in the footer as they did in WP 6.4 to 6.8. The theme and the
 * non-default settings are switched per request by
 * tests/e2e/fixtures/reformbox-e2e.php.
 *
 * The card of a dialog takes its colors from the theme instead, and those are in
 * the markup: the same fixture gives the theme a dark background with light text,
 * and colors that do not go with the text, where the card is white or near black.
 */

const REFORMBOX_RULE = '.reformbox-overlay .scrim{';
const CORE_RULE = '.wp-lightbox-overlay:not(.reformbox-overlay) .scrim{';

// ReformBox's video trigger carries `wp-lightbox-container` too, so narrow to core's image.
const CORE_LIGHTBOX = 'figure.wp-block-image.wp-lightbox-container';

// Matches tests/e2e/fixtures/reformbox-e2e.php: ReformBox #ffffff at 50, core #000000 at 70.
const CUSTOM = { 'reformbox-e2e-overlay': 'custom' };

// The close (and core's prev/next) buttons take white or black from the
// background color in each variant of tests/e2e/fixtures/reformbox-e2e.php.
const WHITE = 'rgb(255, 255, 255)';
const BLACK = 'rgb(0, 0, 0)';
const BUTTON_COLORS = {
	custom: { reformbox: BLACK, core: WHITE },
	dark: { reformbox: WHITE, core: BLACK },
	// Just past the opacity where the icon keeps 3:1 over any page.
	edge: { reformbox: WHITE, core: BLACK },
};

/*
 * Backgrounds where neither white nor black keeps 3:1 over
 * every page that may show through, so no button color is printed and the
 * buttons keep a color of the theme: ReformBox's `contrast`, core's the
 * text color. Each is a color that the white-or-black rule alone would give
 * an icon.
 */
const THEME_COLOR_VARIANTS = {
	// Black just under the 42% where white takes over; core black at 30.
	faint: {
		reformbox: 'rgba(0, 0, 0, 0.41)',
		core: 'rgba(0, 0, 0, 0.3)',
	},
	// Mid-tones: #757575 at 70 and #404040 at 50.
	mid: {
		reformbox: 'rgba(117, 117, 117, 0.7)',
		core: 'rgba(64, 64, 64, 0.5)',
	},
	// Short of 3:1 only once the blend is rounded toward the worst case (the
	// browser paints whole 8-bit values): white at 35 for the black icon,
	// #020202 at 42 for the white one. Unrounded, both would get an icon.
	rounding: {
		reformbox: 'rgba(255, 255, 255, 0.35)',
		core: 'rgba(2, 2, 2, 0.42)',
	},
};

// Matches $reformbox_e2e_colors in the fixture.
const THEME_BACKGROUND = 'rgb(16, 32, 48)';
const THEME_TEXT = 'rgb(240, 224, 208)';
const THEME_CONTRAST = 'rgb(208, 240, 224)';
const DARK_TEXT = 'rgb(17, 34, 51)';
const NEAR_BLACK = 'rgb(17, 17, 17)';
/*
 * The card is white unless the text can be read better on the theme's background.
 * `gradient` is whether the page has one: true if the card has it too, 'page' if
 * not.
 */
const CARD_COLORS = {
	dark: { card: THEME_BACKGROUND, text: THEME_TEXT },
	plain: { card: THEME_BACKGROUND, text: THEME_TEXT },
	// The theme has no text color to go with the background.
	'no-text': { card: WHITE },
	// References are not followed, so the card is white even if the text is light. Its
	// color is that of the headings, which depends on the default theme of WordPress.
	ref: { card: WHITE, contrast: null },
	// The gradient is what the page shows, and the text goes with it.
	gradient: { card: NEAR_BLACK, text: THEME_TEXT, gradient: true },
	boxed: { card: WHITE, text: DARK_TEXT },
};
// Without a theme.json, these would only repeat the above.
const BLOCK_THEME_CARD_COLORS = {
	...CARD_COLORS,
	'gradient-only': { card: NEAR_BLACK, text: THEME_TEXT, gradient: true },
	'gradient-shorthand': {
		card: NEAR_BLACK,
		text: THEME_TEXT,
		gradient: true,
	},
	'gradient-ref': { card: THEME_BACKGROUND, text: THEME_TEXT },
	'gradient-71': { card: NEAR_BLACK, text: THEME_TEXT, gradient: true },
	'gradient-translucent': {
		card: THEME_BACKGROUND,
		text: THEME_TEXT,
		gradient: true,
	},
	'light-gradient': { card: WHITE, text: DARK_TEXT, gradient: 'page' },
	'boxed-gradient': { card: WHITE, text: DARK_TEXT, gradient: 'page' },
	'boxed-gray': { card: WHITE, text: 'rgb(119, 119, 119)' },
	'boxed-gray-heading': { card: WHITE, text: 'rgb(119, 119, 119)' },
	'boxed-gray-link': { card: WHITE, text: 'rgb(136, 136, 136)' },
	'boxed-gray-h2': { card: WHITE, text: 'rgb(136, 136, 136)' },
	gray: { card: THEME_BACKGROUND, text: 'rgb(138, 138, 138)' },
	'light-text-headings': { card: THEME_BACKGROUND, text: THEME_TEXT },
	pale: { card: WHITE, text: 'rgb(187, 187, 187)', contrast: 1.5 },
	'light-text': { card: NEAR_BLACK, text: THEME_TEXT },
	'light-text-gray': { card: NEAR_BLACK, text: 'rgb(204, 204, 204)' },
	'pale-headings': {
		card: WHITE,
		text: 'rgb(204, 204, 204)',
		contrast: 1.5,
	},
	'light-text-transparent': { card: NEAR_BLACK, text: THEME_TEXT },
	'light-text-light': { card: NEAR_BLACK, text: THEME_TEXT },
	'light-text-gradient': {
		card: NEAR_BLACK,
		text: THEME_TEXT,
		gradient: 'page',
	},
	unknown: {
		card: 'oklch(0.3 0.1 260)',
		text: THEME_TEXT,
		contrast: null,
	},
	'unknown-boxed': { card: WHITE, text: DARK_TEXT },
	'alpha-100': { card: WHITE, text: BLACK },
};

// The rules that color the buttons (see get_overlay_css()).
const CLOSE_COLOR_RULE = '--reformbox-close-color:';
const CORE_BUTTON_RULE = '.wp-lightbox-navigation-button{fill:';
const CORE_BUTTONS = [
	'.close-button', // WP 6.4 to 6.9.
	'.wp-lightbox-close-button', // WP 7.0+.
	'.wp-lightbox-navigation-button', // WP 7.0+, hidden outside galleries.
]
	.map(
		( button ) => `.wp-lightbox-overlay:not(.reformbox-overlay) ${ button }`
	)
	.join( ',' );

const THEMES = [
	{
		label: 'block theme',
		query: {},
		classic: false,
		lateStylesIn: 'head',
	},
	{
		label: 'classic theme',
		query: { 'reformbox-e2e-theme': 'classic' },
		classic: true,
		// WP 6.9+ moves them into <head>, older versions print them in the footer.
		lateStylesIn: null,
	},
	{
		label: 'classic theme (late-enqueued CSS printed in the footer)',
		query: {
			'reformbox-e2e-theme': 'classic',
			'reformbox-e2e-late-styles': 'footer',
		},
		classic: true,
		lateStylesIn: 'body',
	},
];

const inlineCss = ( page ) =>
	page
		.locator( 'style' )
		.evaluateAll( ( styles ) =>
			styles.map( ( style ) => style.textContent ).join( '\n' )
		);

const occurrences = ( haystack, needle ) => haystack.split( needle ).length - 1;

// The icon is what the visitor sees, so read the fill the SVG path inherits.
const buttonColors = ( page, selector ) =>
	page.locator( selector ).evaluateAll( ( buttons ) =>
		buttons.map( ( button ) => ( {
			iconFill: window.getComputedStyle(
				button.querySelector( 'svg path' )
			).fill,
			color: window.getComputedStyle( button ).color,
		} ) )
	);

const dialogColors = ( page ) =>
	page
		.locator( '.reformbox-overlay[data-reformbox-dialog-type="content"]' )
		.evaluateAll( ( overlays ) =>
			overlays.map( ( overlay ) => {
				const styles = ( selector ) =>
					window.getComputedStyle(
						overlay.querySelector( selector )
					);
				return {
					card: styles( '.reformbox-content' ).backgroundColor,
					cardImage: styles( '.reformbox-content' ).backgroundImage,
					cardOrigin: styles( '.reformbox-content' ).backgroundOrigin,
					text: styles( '.reformbox-content' ).color,
					scrim: styles( '.scrim' ).backgroundColor,
					iconFill: styles( '.reformbox-close svg path' ).fill,
				};
			} )
		);

// The lowest contrast of the text with the colors that the card is painted in.
const lowestContrast = ( { card, cardImage, text } ) => {
	const parse = ( color ) => color.match( /[\d.]+/g ).map( Number );
	const below = parse( card );
	const luminance = ( [ red, green, blue, alpha = 1 ] ) =>
		[ red, green, blue ]
			.map( ( channel, index ) => {
				const value =
					( alpha * channel + ( 1 - alpha ) * below[ index ] ) / 255;
				return value <= 0.04045
					? value / 12.92
					: ( ( value + 0.055 ) / 1.055 ) ** 2.4;
			} )
			.reduce(
				( sum, channel, index ) =>
					sum + channel * [ 0.2126, 0.7152, 0.0722 ][ index ],
				0
			);
	const textLuminance = luminance( parse( text ) );
	return Math.min(
		...( cardImage.match( /rgba?\([^)]*\)/g ) || [ card ] ).map(
			( color ) => {
				const pair = [ textLuminance, luminance( parse( color ) ) ];
				return (
					( Math.max( ...pair ) + 0.05 ) /
					( Math.min( ...pair ) + 0.05 )
				);
			}
		)
	);
};

const scrimStyles = ( page, selector ) =>
	page.locator( selector ).evaluateAll( ( scrims ) =>
		scrims.map( ( scrim ) => {
			const styles = window.getComputedStyle( scrim );
			return {
				backgroundColor: styles.backgroundColor,
				opacity: styles.opacity,
			};
		} )
	);

for ( const theme of THEMES ) {
	test.describe( `background inline CSS: ${ theme.label }`, () => {
		const open = async ( page, path, settings = CUSTOM ) => {
			const query = new URLSearchParams( {
				...theme.query,
				...settings,
			} ).toString();
			await page.goto( query ? `${ path }?${ query }` : path );

			// Guard: the switch must really have changed the theme.
			await expect(
				page.locator( '#reformbox-e2e-classic' )
			).toHaveCount( theme.classic ? 1 : 0 );
		};

		test( 'a page without lightboxes gets neither rule', async ( {
			page,
		} ) => {
			await open( page, '/reformbox-plain/' );

			// The image is there, only without a lightbox.
			await expect( page.locator( 'figure.wp-block-image' ) ).toHaveCount(
				1
			);
			await expect( page.locator( CORE_LIGHTBOX ) ).toHaveCount( 0 );

			const css = await inlineCss( page );
			expect( occurrences( css, REFORMBOX_RULE ) ).toBe( 0 );
			expect( occurrences( css, CORE_RULE ) ).toBe( 0 );
			// The handle that printed both rules on every page up to 0.3.5.
			await expect(
				page.locator( '#reformbox-overlay-inline-inline-css' )
			).toHaveCount( 0 );
			await expect(
				page.locator( '#reformbox-core-overlay-inline-inline-css' )
			).toHaveCount( 0 );
			await expect( page.locator( '#reformbox-view-css' ) ).toHaveCount(
				0
			);
		} );

		test( 'a page with only ReformBox gets only the ReformBox rule, once, and the configured background', async ( {
			page,
		} ) => {
			await open( page, '/reformbox-fixtures/' );

			// Several lightboxes, one rule.
			const scrims = await scrimStyles(
				page,
				'.reformbox-overlay .scrim'
			);
			expect( scrims.length ).toBeGreaterThanOrEqual( 2 );

			const css = await inlineCss( page );
			expect( occurrences( css, REFORMBOX_RULE ) ).toBe( 1 );
			expect( occurrences( css, CORE_RULE ) ).toBe( 0 );

			// Printed right after the stylesheet it belongs to.
			const inline = page.locator( 'style#reformbox-view-inline-css' );
			await expect( inline ).toHaveCount( 1 );
			expect(
				await inline.evaluate(
					( style ) => style.previousElementSibling?.id
				)
			).toBe( 'reformbox-view-css' );
			if ( theme.lateStylesIn ) {
				await expect(
					page.locator(
						`${ theme.lateStylesIn } style#reformbox-view-inline-css`
					)
				).toHaveCount( 1 );
			}

			for ( const scrim of scrims ) {
				expect( scrim.backgroundColor ).toBe(
					'rgba(255, 255, 255, 0.5)'
				);
			}
		} );

		test( "a page with only core's image lightbox gets only the core rule, once, and the configured background", async ( {
			page,
		} ) => {
			await open( page, '/reformbox-core-image/' );

			await expect( page.locator( CORE_LIGHTBOX ) ).toHaveCount( 2 );

			const css = await inlineCss( page );
			expect( occurrences( css, CORE_RULE ) ).toBe( 1 );
			expect( occurrences( css, REFORMBOX_RULE ) ).toBe( 0 );
			await expect( page.locator( '#reformbox-view-css' ) ).toHaveCount(
				0
			);
			if ( theme.lateStylesIn ) {
				await expect(
					page.locator(
						`${ theme.lateStylesIn } style#reformbox-core-overlay-inline-inline-css`
					)
				).toHaveCount( 1 );
			}

			const scrims = await scrimStyles(
				page,
				'.wp-lightbox-overlay:not(.reformbox-overlay) .scrim'
			);
			expect( scrims.length ).toBeGreaterThanOrEqual( 1 );
			for ( const scrim of scrims ) {
				expect( scrim.backgroundColor ).toBe( 'rgba(0, 0, 0, 0.7)' );
				expect( scrim.opacity ).toBe( '1' );
			}
		} );

		test( 'a page with both gets each rule once', async ( { page } ) => {
			await open( page, '/' );

			await expect(
				page.locator( '.reformbox-overlay#demo-group-same' )
			).toHaveCount( 1 );
			await expect( page.locator( CORE_LIGHTBOX ) ).toHaveCount( 1 );

			const css = await inlineCss( page );
			expect( occurrences( css, REFORMBOX_RULE ) ).toBe( 1 );
			expect( occurrences( css, CORE_RULE ) ).toBe( 1 );
		} );

		test( 'with default settings, even a page with both gets no rule', async ( {
			page,
		} ) => {
			await open( page, '/', {} );

			await expect( page.locator( CORE_LIGHTBOX ) ).toHaveCount( 1 );

			const css = await inlineCss( page );
			expect( occurrences( css, REFORMBOX_RULE ) ).toBe( 0 );
			expect( occurrences( css, CORE_RULE ) ).toBe( 0 );
			await expect(
				page.locator( '#reformbox-view-inline-css' )
			).toHaveCount( 0 );
			await expect(
				page.locator( '#reformbox-core-overlay-inline-inline-css' )
			).toHaveCount( 0 );
		} );

		for ( const [ variant, expected ] of Object.entries( BUTTON_COLORS ) ) {
			test( `the close button turns white or black to suit the background (${ variant })`, async ( {
				page,
			} ) => {
				await open( page, '/', { 'reformbox-e2e-overlay': variant } );

				const reformbox = await buttonColors(
					page,
					'.reformbox-overlay .reformbox-close'
				);
				expect( reformbox.length ).toBeGreaterThanOrEqual( 4 );
				for ( const button of reformbox ) {
					expect( button.iconFill ).toBe( expected.reformbox );
				}

				const core = await buttonColors( page, CORE_BUTTONS );
				expect( core.length ).toBeGreaterThanOrEqual( 1 );
				for ( const button of core ) {
					expect( button.iconFill ).toBe( expected.core );
					// Core can show text labels instead of icons.
					expect( button.color ).toBe( expected.core );
				}
			} );
		}

		for ( const [ variant, scrimColors ] of Object.entries(
			THEME_COLOR_VARIANTS
		) ) {
			test( `when neither white nor black keeps 3:1 on every page, the close button has the theme's contrast color (${ variant })`, async ( {
				page,
			} ) => {
				// Light colors, so neither of the two. The default settings
				// print no CSS, so core's buttons have their own color there.
				const colors = { 'reformbox-e2e-colors': 'dark' };
				await open( page, '/', colors );
				const coreButtons = await buttonColors( page, CORE_BUTTONS );
				expect( coreButtons.length ).toBeGreaterThanOrEqual( 1 );
				await open( page, '/', {
					...colors,
					'reformbox-e2e-overlay': variant,
				} );

				// No button color is printed. This, not the colors below, is
				// what fails if the decision is wrong: a theme's default color
				// may itself be black or white (WP 7.2's Ipsum is near black).
				const css = await inlineCss( page );
				expect( occurrences( css, CLOSE_COLOR_RULE ) ).toBe( 0 );
				expect( occurrences( css, CORE_BUTTON_RULE ) ).toBe( 0 );

				// Guard: the backgrounds themselves still follow the settings.
				for ( const scrim of await scrimStyles(
					page,
					'.reformbox-overlay .scrim'
				) ) {
					expect( scrim.backgroundColor ).toBe(
						scrimColors.reformbox
					);
				}
				for ( const scrim of await scrimStyles(
					page,
					'.wp-lightbox-overlay:not(.reformbox-overlay) .scrim'
				) ) {
					expect( scrim.backgroundColor ).toBe( scrimColors.core );
				}

				const reformbox = await buttonColors(
					page,
					'.reformbox-overlay .reformbox-close'
				);
				expect( reformbox.length ).toBeGreaterThanOrEqual( 4 );
				for ( const button of reformbox ) {
					expect( button.iconFill ).toBe( THEME_CONTRAST );
				}
				expect( await buttonColors( page, CORE_BUTTONS ) ).toEqual(
					coreButtons
				);
			} );
		}

		for ( const [ colors, expected ] of Object.entries(
			theme.classic ? CARD_COLORS : BLOCK_THEME_CARD_COLORS
		) ) {
			test( `with default settings, the dialog can be read and closed (theme colors: ${ colors })`, async ( {
				page,
			} ) => {
				await open( page, '/reformbox-fixtures/', {
					'reformbox-e2e-colors': colors,
				} );

				// The card has the gradient that the page has, if any.
				const pageImage = await page
					.locator( 'body' )
					.evaluate(
						( body ) =>
							window.getComputedStyle( body ).backgroundImage
					);
				if ( ! theme.classic ) {
					expect( pageImage !== 'none' ).toBe( !! expected.gradient );
				}

				const dialogs = await dialogColors( page );
				expect( dialogs.length ).toBeGreaterThanOrEqual( 2 );
				for ( const dialog of dialogs ) {
					const { contrast = 3 } = expected;
					if ( contrast && ! theme.classic ) {
						expect( lowestContrast( dialog ) ).toBeGreaterThan(
							contrast
						);
					}
					expect( dialog.cardImage ).toBe(
						! theme.classic && expected.gradient === true
							? pageImage
							: 'none'
					);
					// Otherwise its other end shows under the border.
					expect( dialog.cardOrigin ).toBe( 'border-box' );
					expect( dialog.iconFill ).toBe( BLACK );
					expect( dialog.scrim ).toBe( 'rgba(255, 255, 255, 0.9)' );
					expect( dialog.card ).toBe(
						theme.classic ? WHITE : expected.card
					);
					if ( ! theme.classic && expected.text ) {
						expect( dialog.text ).toBe( expected.text );
					}
				}

				// The colors are in the markup: no CSS for the default settings.
				await expect(
					page.locator( '#reformbox-view-inline-css' )
				).toHaveCount( 0 );
			} );
		}
	} );
}
