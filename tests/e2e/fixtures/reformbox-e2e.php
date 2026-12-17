<?php
/**
 * Per-request switches for the E2E Playground. Never shipped.
 *
 * Loaded as a must-use plugin by playground/blueprint.with-content.json. The
 * suite shares one WordPress instance, so these switch the theme and the
 * overlay settings through the query string instead of storing them:
 *
 * - reformbox-e2e-theme=classic       Render with the minimal classic theme in
 *                                     tests/e2e/fixtures/classic-theme, so the
 *                                     content renders after wp_head().
 * - reformbox-e2e-late-styles=footer  Opt out of the output buffer that WP 6.9+
 *                                     uses in classic themes to move late styles
 *                                     into <head>, so they print in the footer
 *                                     as in WP 6.4 to 6.8.
 * - reformbox-e2e-overlay=custom      Non-default overlay backgrounds: ReformBox
 *                                     white at 50, core black at 70.
 * - reformbox-e2e-overlay=dark        The other way round: ReformBox black at
 *                                     80, core white at 80.
 * - reformbox-e2e-overlay=faint       Too faint for white or black buttons to
 *                                     keep 3:1 over any page: ReformBox black
 *                                     at 41 (white takes over at 42), core
 *                                     black at 30.
 * - reformbox-e2e-overlay=mid         Mid-tones where neither can either:
 *                                     ReformBox #757575 at 70, core #404040
 *                                     at 50.
 * - reformbox-e2e-overlay=edge        Just past those thresholds: ReformBox
 *                                     black at 42, core white at 36.
 * - reformbox-e2e-overlay=rounding    Short of 3:1 only once the blend is
 *                                     rounded toward the worst case:
 *                                     ReformBox white at 35, core #020202 at
 *                                     42.
 * - reformbox-e2e-colors=<case>       The theme's background and text colors,
 *                                     as in a style variation of the theme. See
 *                                     $reformbox_e2e_colors for the cases.
 * - reformbox-e2e-empty=1              Empty the output of every block that has
 *                                     ReformBox enabled before the plugin's
 *                                     filters run, as core's block visibility
 *                                     or another plugin can. Enabled videos
 *                                     also get a poster attribute, so the
 *                                     poster check alone does not stop them.
 * - reformbox-e2e-disable-group=late  Switch ReformBox off on every Group just
 *                                     before it renders, as another plugin can
 *                                     through render_block_data at a later
 *                                     priority than the default.
 * - reformbox-e2e-disable-group=last  The same at the last possible priority,
 *                                     registered after every plugin's filters.
 * - reformbox-e2e-around=<case>       Change the HTML of every enabled Group,
 *                                     paragraph and video, as another plugin
 *                                     can: add something before or after it,
 *                                     wrap it, or replace it. See
 *                                     $reformbox_e2e_around for the cases. Also
 *                                     hides Groups without any text, so a Group
 *                                     must not look empty on the way.
 * - reformbox-e2e-style=paragraphs    Add a style tag in front of every paragraph,
 *                                     enabled or not.
 * - reformbox-e2e-around=notice-data  Replace it before it renders, through
 *                                     render_block_data.
 *
 * @package ReformBox
 */

// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only switches for a local test site.

if ( isset( $_GET['reformbox-e2e-theme'] ) && 'classic' === $_GET['reformbox-e2e-theme'] ) {
	$reformbox_e2e_theme = static function () {
		return 'reformbox-e2e-classic';
	};
	add_filter( 'stylesheet', $reformbox_e2e_theme );
	add_filter( 'template', $reformbox_e2e_theme );
}

if ( isset( $_GET['reformbox-e2e-late-styles'] ) && 'footer' === $_GET['reformbox-e2e-late-styles'] ) {
	add_filter( 'wp_should_output_buffer_template_for_enhancement', '__return_false' );
}

if ( isset( $_GET['reformbox-e2e-empty'] ) ) {
	add_filter(
		'render_block_data',
		static function ( $parsed_block ) {
			if ( 'core/video' === $parsed_block['blockName'] && ! empty( $parsed_block['attrs']['reformboxEnabled'] ) ) {
				$parsed_block['attrs']['poster'] = '/wp-includes/images/w-logo-blue.png';
			}
			return $parsed_block;
		}
	);
	// render_block runs before the render_block_{name} filters the plugin uses.
	add_filter(
		'render_block',
		static function ( $block_content, $block ) {
			return empty( $block['attrs']['reformboxEnabled'] ) ? $block_content : '';
		},
		10,
		2
	);
}

if ( isset( $_GET['reformbox-e2e-disable-group'] ) ) {
	$reformbox_e2e_priority = 'last' === $_GET['reformbox-e2e-disable-group'] ? PHP_INT_MAX : 20;
	// Must-use plugins load first; wait, so that this comes after filters of the same priority.
	add_action(
		'wp_loaded',
		static function () use ( $reformbox_e2e_priority ) {
			add_filter(
				'render_block_data',
				static function ( $parsed_block ) {
					if ( 'core/group' === $parsed_block['blockName'] ) {
						$parsed_block['attrs']['reformboxEnabled'] = false;
					}
					return $parsed_block;
				},
				$reformbox_e2e_priority
			);
		}
	);
}

if ( isset( $_GET['reformbox-e2e-style'] ) && 'paragraphs' === $_GET['reformbox-e2e-style'] ) {
	add_filter(
		'render_block_core/paragraph',
		static function ( $html ) {
			return '<style>.added{}</style>' . $html;
		}
	);
}

$reformbox_e2e_around = array(
	'comment'         => static function ( $html ) {
		return '<!-- added -->' . $html;
	},
	'style'           => static function ( $html ) {
		return '<style>.added{}</style>' . $html;
	},
	// Everything that is not shown. The last two have tags inside, a video with a
	// caption too, and one template holds another, so that what follows the inner
	// one is still inside the outer one.
	'hidden'          => static function ( $html ) {
		return '<script>window.hidden = true;</script>'
			// phpcs:ignore WordPress.WP.EnqueuedResources.NonEnqueuedStylesheet -- Markup another plugin can add.
			. '<link rel="stylesheet" href="data:text/css,.added{}">'
			. '<meta itemprop="added" content="added">'
			. '<template><template><div class="added">added</div></template>'
			. '<figure><video class="added" src="/reformbox-e2e.mp4" autoplay muted></video><figcaption>template caption</figcaption></figure>'
			. '<div class="added">added</div></template>'
			. '<noscript><div class="added">added</div></noscript>'
			. $html;
	},
	// For a video only: elements with the hidden attribute, before it and in its
	// figure, and a figure after it. The <p> leaves its end out, a <br> has none,
	// a <textarea> is read as one tag, and a <div> holds another, with a video
	// and a caption.
	'hidden-video'    => static function ( $html ) {
		return '<p hidden>added'
			. '<br hidden>'
			. '<textarea hidden><video src="/reformbox-e2e.mp4"></video></textarea>'
			. '<div class="added" hidden><div>added</div>'
			. '<figure><video class="added" src="/reformbox-e2e.mp4" autoplay muted></video><figcaption>hidden caption</figcaption></figure></div>'
			. preg_replace( '#</video>#', '</video><figcaption hidden>hidden caption</figcaption>', $html, 1 )
			. '<figure class="added"><figcaption>caption after</figcaption></figure>';
	},
	// A video another plugin keeps hidden, in front of the block.
	'hidden-sibling'  => static function ( $html ) {
		return '<video class="added" hidden autoplay muted src="/reformbox-e2e-hidden.mp4"></video>' . $html;
	},
	// The same, hidden until found: the browser keeps its box.
	'until-found'     => static function ( $html ) {
		return '<video class="added" hidden="until-found" autoplay muted src="/reformbox-e2e-hidden.mp4"></video>' . $html;
	},
	// The block hidden, and what to show instead after it.
	'gate'            => static function ( $html ) {
		$tags = new WP_HTML_Tag_Processor( $html );
		$tags->next_tag();
		$tags->set_attribute( 'hidden', true );
		return $tags->get_updated_html() . '<a class="added" href="#log-in">Log in</a>';
	},
	'script'          => static function ( $html ) {
		return $html . '<script>window.added = ( window.added || 0 ) + 1;</script>';
	},
	'before'          => static function ( $html ) {
		return '<div class="added">added</div>' . $html;
	},
	// Hidden until a script shows it.
	'tab'             => static function ( $html ) {
		return '<div class="added" hidden>' . $html . '</div>';
	},
	'after'           => static function ( $html ) {
		return $html . '<div class="added">added</div>';
	},
	'wrapper'         => static function ( $html ) {
		return '<div class="added">' . $html . '</div>';
	},
	// Nothing between the two tags, not even the line break core leaves there.
	'trimmed'         => static function ( $html ) {
		return '<div class="added">added</div>' . trim( $html );
	},
	// Out of the element it is in, for example to span the window.
	'escape'          => static function ( $html ) {
		return '</div>' . $html . '<div class="added">';
	},
	// Around the content, inside the wrapper.
	'inside'          => static function ( $html ) {
		return preg_replace( '#^(\s*<div\b[^>]*>)(.*)(</div>\s*)$#s', '$1<section class="added">$2</section>$3', $html );
	},
	'notice'          => static function () {
		return '<p class="added">Members only</p>';
	},
	// With a video that is not shown, for example one for a script to copy.
	'notice-template' => static function () {
		return '<template><video src="/reformbox-e2e.mp4"></video></template><p class="added">Members only</p>';
	},
	'notice-hidden'   => static function () {
		return '<video hidden src="/reformbox-e2e.mp4"></video><p class="added">Members only</p>';
	},
);
if ( isset( $_GET['reformbox-e2e-around'] ) && is_string( $_GET['reformbox-e2e-around'] ) && isset( $reformbox_e2e_around[ $_GET['reformbox-e2e-around'] ] ) ) {
	$reformbox_e2e_change = $reformbox_e2e_around[ $_GET['reformbox-e2e-around'] ];
	add_filter(
		'render_block',
		static function ( $block_content, $block ) use ( $reformbox_e2e_change ) {
			return in_array( $block['blockName'], array( 'core/group', 'core/paragraph', 'core/video' ), true ) && ! empty( $block['attrs']['reformboxEnabled'] )
				? $reformbox_e2e_change( $block_content )
				: $block_content;
		},
		10,
		2
	);
	// Must-use plugins load first, so this comes before ReformBox's filter of the same priority.
	add_filter(
		'render_block_core/group',
		static function ( $block_content ) {
			return '' === trim( wp_strip_all_tags( $block_content ) ) ? '' : $block_content;
		}
	);
}
if ( isset( $_GET['reformbox-e2e-around'] ) && 'notice-data' === $_GET['reformbox-e2e-around'] ) {
	add_filter(
		'render_block_data',
		static function ( $parsed_block ) {
			if ( in_array( $parsed_block['blockName'], array( 'core/group', 'core/video' ), true ) && ! empty( $parsed_block['attrs']['reformboxEnabled'] ) ) {
				$parsed_block['innerContent'] = array( '<p class="added">Members only</p>' );
			}
			return $parsed_block;
		}
	);
}

$reformbox_e2e_overlays = array(
	'custom'   => array(
		'reformbox_overlay_opacity'      => 50,
		'reformbox_overlay_color'        => '#ffffff',
		'reformbox_core_overlay_opacity' => 70,
		'reformbox_core_overlay_color'   => '#000000',
	),
	'dark'     => array(
		'reformbox_overlay_opacity'      => 80,
		'reformbox_overlay_color'        => '#000000',
		'reformbox_core_overlay_opacity' => 80,
		'reformbox_core_overlay_color'   => '#ffffff',
	),
	'faint'    => array(
		'reformbox_overlay_opacity'      => 41,
		'reformbox_overlay_color'        => '#000000',
		'reformbox_core_overlay_opacity' => 30,
		'reformbox_core_overlay_color'   => '#000000',
	),
	'mid'      => array(
		'reformbox_overlay_opacity'      => 70,
		'reformbox_overlay_color'        => '#757575',
		'reformbox_core_overlay_opacity' => 50,
		'reformbox_core_overlay_color'   => '#404040',
	),
	'edge'     => array(
		'reformbox_overlay_opacity'      => 42,
		'reformbox_overlay_color'        => '#000000',
		'reformbox_core_overlay_opacity' => 36,
		'reformbox_core_overlay_color'   => '#ffffff',
	),
	'rounding' => array(
		'reformbox_overlay_opacity'      => 35,
		'reformbox_overlay_color'        => '#ffffff',
		'reformbox_core_overlay_opacity' => 42,
		'reformbox_core_overlay_color'   => '#020202',
	),
);

$reformbox_e2e_colors = array(
	// A dark theme, with the colors as presets, the way themes have them. The
	// text is not always in the `contrast` color.
	'dark'    => array(
		'background' => 'var:preset|color|base',
		'text'       => 'var:preset|color|text',
	),
	// The same colors as plain values.
	'plain'   => array(
		'background' => '#102030',
		'text'       => '#f0e0d0',
	),
	// Only one of the two, and a reference to another value.
	'no-text' => array(
		'background' => '#102030',
		'text'       => '',
	),
	'ref'     => array(
		'background' => '#102030',
		'text'       => array( 'ref' => 'styles.elements.heading.color.text' ),
	),
	// A dark gradient over the light color, and light text to go with it, as in
	// the site editor, which leaves the color alone. Up to WP 7.0.
	'gradient' => array(
		'background' => '#fcfcfc',
		'gradient'   => 'var:preset|gradient|dark',
		'text'       => '#f0e0d0',
	),
	// The same without a color, which a gradient does not need.
	'gradient-only' => array(
		'background' => '',
		'gradient'   => 'linear-gradient(90deg, #000000 0%, #222222 100%)',
		'text'       => '#f0e0d0',
	),
	// A gradient can be a whole `background`, as in Twenty Twenty-Three's Aubergine.
	'gradient-shorthand' => array(
		'background' => '#fcfcfc',
		'gradient'   => 'linear-gradient(90deg, #000000 0%, #222222 100%) no-repeat #000000',
		'text'       => '#f0e0d0',
	),
	'gradient-ref' => array(
		'background' => '#102030',
		'gradient'   => array( 'ref' => 'styles.blocks.core/button.color.gradient' ),
		'text'       => '#f0e0d0',
	),
	// Where the site editor puts the gradient from WP 7.1. Wins over the other.
	'gradient-71' => array(
		'background' => '#fcfcfc',
		'gradient'   => 'linear-gradient(90deg, #221100 0%, #000000 100%)',
		'text'       => '#f0e0d0',
	),
	// A gradient that shows the color below, where the text can be read.
	'gradient-translucent' => array(
		'background' => '#102030',
		'gradient'   => 'linear-gradient(90deg, rgba(255, 255, 255, 0.1) 0%, transparent 100%)',
		'text'       => '#f0e0d0',
	),
	// The other way round: text that can be read on white.
	'light-gradient' => array(
		'background' => '#102030',
		'gradient'   => 'linear-gradient(90deg, #ffffff 0%, #ddeeff 100%)',
		'text'       => '#112233',
	),
	// A dark page with its content in white boxes, and text for those.
	'boxed'    => array(
		'background' => '#1b2a80',
		'text'       => '#112233',
	),
	'boxed-gradient' => array(
		'background' => '#ffffff',
		'gradient'   => 'linear-gradient(90deg, #000000 0%, #222222 100%)',
		'text'       => '#112233',
	),
	// Gray text has slightly more contrast with black, but the headings do not.
	'boxed-gray' => array(
		'background' => '#000000',
		'text'       => '#777777',
		'elements'   => array( 'heading' => '#112233' ),
	),
	// The same with headings between 2:1 and 3:1, and where only the links or one
	// level of the headings cannot be read on the dark color.
	'boxed-gray-heading' => array(
		'background' => '#000000',
		'text'       => '#777777',
		'elements'   => array( 'heading' => '#444444' ),
	),
	'boxed-gray-link' => array(
		'background' => '#222222',
		'text'       => '#888888',
		'elements'   => array( 'link' => '#0b5394' ),
	),
	'boxed-gray-h2' => array(
		'background' => '#111111',
		'text'       => '#888888',
		'elements'   => array( 'h2' => '#222222' ),
	),
	// Such a gray in a dark theme.
	'gray'     => array(
		'background' => 'var:preset|color|base',
		'text'       => '#8a8a8a',
		'elements'   => array(
			'heading' => '#ffffff',
			'link'    => '#8ab4f8',
			'h1'      => 'var:preset|color|contrast',
		),
	),
	// Light text cannot be read on white, so the headings do not count.
	'light-text-headings' => array(
		'background' => '#102030',
		'text'       => '#f0e0d0',
		'elements'   => array( 'heading' => '#333333' ),
	),
	// Pale, but the same on the page: the design of the site.
	'pale'     => array(
		'background' => '#ffffff',
		'text'       => '#bbbbbb',
	),
	// Light text and no background for it: none, one that shows through, a light
	// one, or a gradient that is too light at one end. The gradient is made of other
	// presets, without a space between them.
	'light-text' => array(
		'background' => '',
		'text'       => '#f0e0d0',
	),
	'light-text-gray' => array(
		'background' => '',
		'text'       => '#cccccc',
	),
	// Here the headings are dark, so this is the design of the site too.
	'pale-headings' => array(
		'background' => '#ffffff',
		'text'       => '#cccccc',
		'elements'   => array( 'heading' => '#112233' ),
	),
	'light-text-transparent' => array(
		'background' => '#10203080',
		'text'       => '#f0e0d0',
	),
	'light-text-light' => array(
		'background' => '#fcfcfc',
		'text'       => '#f0e0d0',
	),
	'light-text-gradient' => array(
		'background' => '#fcfcfc',
		'gradient'   => 'var:preset|gradient|base-text',
		'text'       => '#f0e0d0',
	),
	// Colors that the plugin cannot read: the first counts as readable for light
	// text only. The last is black, with an alpha that CSS takes as 1.
	'unknown'  => array(
		'background' => 'oklch(0.3 0.1 260)',
		'text'       => '#f0e0d0',
	),
	'unknown-boxed' => array(
		'background' => 'oklch(0.3 0.1 260)',
		'text'       => '#112233',
	),
	'alpha-100' => array(
		'background' => '#ffffff',
		'text'       => 'rgb(0 0 0 / 100)',
	),
);

if ( isset( $_GET['reformbox-e2e-colors'] ) && is_string( $_GET['reformbox-e2e-colors'] ) && isset( $reformbox_e2e_colors[ $_GET['reformbox-e2e-colors'] ] ) ) {
	$reformbox_e2e_color = $reformbox_e2e_colors[ $_GET['reformbox-e2e-colors'] ];
	add_filter(
		'wp_theme_json_data_theme',
		static function ( $theme_json ) use ( $reformbox_e2e_color ) {
			$reformbox_e2e_elements = array();
			foreach ( $reformbox_e2e_color['elements'] ?? array() as $reformbox_e2e_name => $reformbox_e2e_value ) {
				$reformbox_e2e_elements[ $reformbox_e2e_name ] = array( 'color' => array( 'text' => $reformbox_e2e_value ) );
			}
			return $theme_json->update_with(
				array(
					'version'  => 2,
					'settings' => array(
						'color' => array(
							'palette' => array(
								array(
									'slug'  => 'base',
									'name'  => 'Base',
									'color' => '#102030',
								),
								array(
									'slug'  => 'contrast',
									'name'  => 'Contrast',
									'color' => '#d0f0e0',
								),
								array(
									'slug'  => 'text',
									'name'  => 'Text',
									'color' => '#f0e0d0',
								),
							),
							'gradients' => array(
								array(
									'slug'     => 'dark',
									'name'     => 'Dark',
									'gradient' => 'linear-gradient(90deg, #000000 0%, #222222 100%)',
								),
								array(
									'slug'     => 'base-text',
									'name'     => 'Base to text',
									'gradient' => 'linear-gradient(90deg,var(--wp--preset--color--base),var(--wp--preset--color--text))',
								),
							),
						),
					),
					'styles'   => array_merge(
						array(
							'color'    => array_diff_key( $reformbox_e2e_color, array( 'elements' => true ) ),
							'elements' => $reformbox_e2e_elements,
						),
						'gradient-71' === $_GET['reformbox-e2e-colors'] ? array( 'background' => array( 'gradient' => 'linear-gradient(90deg, #000000 0%, #222222 100%)' ) ) : array()
					),
				)
			);
		}
	);
}

if ( isset( $_GET['reformbox-e2e-overlay'] ) && is_string( $_GET['reformbox-e2e-overlay'] ) && isset( $reformbox_e2e_overlays[ $_GET['reformbox-e2e-overlay'] ] ) ) {
	foreach ( $reformbox_e2e_overlays[ $_GET['reformbox-e2e-overlay'] ] as $reformbox_e2e_name => $reformbox_e2e_value ) {
		add_filter(
			"pre_option_{$reformbox_e2e_name}",
			static function () use ( $reformbox_e2e_value ) {
				return $reformbox_e2e_value;
			}
		);
	}
}
