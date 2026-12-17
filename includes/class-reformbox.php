<?php
/**
 * ReformBox core class.
 *
 * Registers editor extensions and modifies block output
 * to add lightbox functionality.
 *
 * @package ReformBox
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * ReformBox plugin runtime.
 */
class ReformBox {

	/**
	 * Marks around the content of a split Group while it renders. Set by
	 * mark_split_content(), removed by render_container_block().
	 */
	const CONTENT_START = '<!--reformbox:content-->';
	const CONTENT_END   = '<!--/reformbox:content-->';

	/**
	 * Singleton instance.
	 *
	 * @var self|null
	 */
	private static $instance = null;

	/**
	 * Whether the current page has lightbox content.
	 *
	 * @var bool
	 */
	private $has_lightbox = false;

	/**
	 * Whether frontend assets have been registered for the request.
	 *
	 * @var bool
	 */
	private $frontend_assets_registered = false;

	/**
	 * Cached editor asset manifest (false = build file missing).
	 *
	 * @var array|false|null
	 */
	private $editor_asset_cache = null;

	/**
	 * ReformBox IDs reserved during the current request.
	 *
	 * @var array<string,bool>
	 */
	private $reserved_reformbox_ids = array();

	/**
	 * Cached overlay background CSS (null = not built yet).
	 *
	 * @var array{core:string,reformbox:string}|null
	 */
	private $overlay_css_cache = null;

	/**
	 * Cached style attribute with the theme's colors for dialogs (null = not built yet).
	 *
	 * @var string|null
	 */
	private $dialog_style_cache = null;

	/**
	 * Whether the core image lightbox background CSS has been enqueued.
	 *
	 * @var bool
	 */
	private $core_overlay_css_enqueued = false;

	/**
	 * Content of the enabled Group being rendered, or null outside of one.
	 *
	 * @var array|null
	 */
	private $open_container = null;

	/**
	 * Initialize the singleton instance.
	 */
	public static function init() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	/**
	 * Constructor – registers all hooks.
	 */
	private function __construct() {
		// Editor assets.
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_editor_assets' ) );
		add_action( 'enqueue_block_assets', array( $this, 'enqueue_editor_canvas_assets' ) );

		// Frontend assets (register early, enqueue lazily).
		add_action( 'wp_enqueue_scripts', array( $this, 'register_frontend_assets' ) );

		// A ReformBox Group owns the lightbox for the blocks inside it.
		// Last, so that it sees the attributes the block will render with.
		add_filter( 'render_block_data', array( $this, 'follow_parent_container' ), PHP_INT_MAX );

		// Container block (content displayed in lightbox).
		add_filter( 'render_block', array( $this, 'mark_split_content' ), PHP_INT_MIN, 3 );
		add_filter( 'render_block_core/group', array( $this, 'render_container_block' ), 10, 2 );

		// Self-lightbox media block.
		add_filter( 'render_block_core/video', array( $this, 'render_video_block' ), 10, 2 );

		// Paragraph block (self-lightbox).
		add_filter( 'render_block_core/paragraph', array( $this, 'render_trigger_block' ), 10, 2 );

		// Core image lightbox background. Core adds its lightbox at priority 15.
		add_filter( 'render_block_core/image', array( $this, 'enqueue_core_overlay_css' ), 20 );

		// Overlay opacity settings.
		add_action( 'admin_init', array( $this, 'register_settings' ) );
		add_action( 'admin_menu', array( $this, 'register_settings_page' ) );
		add_filter(
			'plugin_action_links_' . REFORMBOX_PLUGIN_BASENAME,
			array( $this, 'add_settings_action_link' )
		);
	}

	// Asset loading.

	/**
	 * Load and cache the editor asset manifest.
	 *
	 * @return array|false False when the build file is missing.
	 */
	private function get_editor_asset() {
		if ( null !== $this->editor_asset_cache ) {
			return $this->editor_asset_cache;
		}

		$asset_file               = REFORMBOX_PLUGIN_DIR . 'build/editor.asset.php';
		$this->editor_asset_cache = file_exists( $asset_file ) ? require $asset_file : false;

		return $this->editor_asset_cache;
	}

	/**
	 * Enqueue editor script and style.
	 */
	public function enqueue_editor_assets() {
		$asset = $this->get_editor_asset();
		if ( false === $asset ) {
			return;
		}

		wp_enqueue_script(
			'reformbox-editor',
			REFORMBOX_PLUGIN_URL . 'build/editor.js',
			$asset['dependencies'],
			$asset['version'],
			array( 'in_footer' => true )
		);

		wp_set_script_translations( 'reformbox-editor', 'reformbox' );

		if ( file_exists( REFORMBOX_PLUGIN_DIR . 'build/editor.css' ) ) {
			wp_enqueue_style(
				'reformbox-editor',
				REFORMBOX_PLUGIN_URL . 'build/editor.css',
				array(),
				$asset['version']
			);
			wp_style_add_data( 'reformbox-editor', 'rtl', 'replace' );
		}
	}

	/**
	 * Enqueue editor canvas stylesheet for iframe-based block editors.
	 *
	 * In modern WordPress, post content is often rendered inside an iframe.
	 * Styles enqueued only via enqueue_block_editor_assets may not reach that canvas.
	 */
	public function enqueue_editor_canvas_assets() {
		if ( ! is_admin() ) {
			return;
		}

		// Limit to block editor screens only (e.g. exclude plugins/settings pages).
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen || ! $screen->is_block_editor() ) {
			return;
		}

		$css_file = REFORMBOX_PLUGIN_DIR . 'build/editor.css';
		if ( ! file_exists( $css_file ) ) {
			return;
		}

		$cached = $this->get_editor_asset();
		$asset  = false !== $cached
			? $cached
			: array(
				'version' => REFORMBOX_VERSION,
			);

		wp_enqueue_style(
			'reformbox-editor-canvas',
			REFORMBOX_PLUGIN_URL . 'build/editor.css',
			array(),
			$asset['version']
		);
		wp_style_add_data( 'reformbox-editor-canvas', 'rtl', 'replace' );
	}

	/**
	 * Register frontend assets without enqueueing.
	 * They will be enqueued lazily when a lightbox block is rendered.
	 */
	public function register_frontend_assets() {
		if ( $this->frontend_assets_registered ) {
			return;
		}

		$asset_file = REFORMBOX_PLUGIN_DIR . 'build/view.asset.php';
		$asset      = file_exists( $asset_file )
			? require $asset_file
			: array(
				'dependencies' => array(),
				'version'      => REFORMBOX_VERSION,
			);

		wp_register_script(
			'reformbox-view',
			REFORMBOX_PLUGIN_URL . 'build/view.js',
			$asset['dependencies'],
			$asset['version'],
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);

		if ( file_exists( REFORMBOX_PLUGIN_DIR . 'build/style-view.css' ) ) {
			wp_register_style(
				'reformbox-view',
				REFORMBOX_PLUGIN_URL . 'build/style-view.css',
				array(),
				$asset['version']
			);
			wp_style_add_data( 'reformbox-view', 'rtl', 'replace' );
		}

		$this->frontend_assets_registered = true;
	}

	/**
	 * Enqueue frontend CSS + JS (called once per page load).
	 */
	private function enqueue_frontend() {
		if ( $this->has_lightbox ) {
			return;
		}

		// Defensive registration for render contexts where wp_enqueue_scripts may not have fired yet.
		if ( ! $this->frontend_assets_registered || ! wp_script_is( 'reformbox-view', 'registered' ) ) {
			$this->register_frontend_assets();
		}

		$this->has_lightbox = true;

		if ( wp_style_is( 'reformbox-view', 'registered' ) ) {
			wp_enqueue_style( 'reformbox-view' );

			// Printed right after the stylesheet, so only on pages with a ReformBox lightbox.
			$overlay_css = $this->get_overlay_css();
			if ( '' !== $overlay_css['reformbox'] ) {
				wp_add_inline_style( 'reformbox-view', $overlay_css['reformbox'] );
			}
		}
		if ( wp_script_is( 'reformbox-view', 'registered' ) ) {
			wp_enqueue_script( 'reformbox-view' );
		}
	}

	// Helpers.

	/**
	 * Sanitize a ReformBox ID to safe HTML id characters.
	 *
	 * @param string $id ReformBox ID candidate.
	 * @return string
	 */
	private function sanitize_reformbox_id( $id ) {
		return preg_replace( '/[^a-zA-Z0-9_-]/', '', (string) $id );
	}

	/**
	 * Reserve a unique ReformBox ID for the current request.
	 *
	 * @param string $preferred_id Sanitized preferred ID.
	 * @return string
	 */
	private function reserve_reformbox_id( $preferred_id ) {
		$base_id   = '' !== $preferred_id ? $preferred_id : wp_unique_id( 'rb-' );
		$candidate = $base_id;
		$suffix    = 2;

		while ( isset( $this->reserved_reformbox_ids[ $candidate ] ) ) {
			$candidate = sprintf( '%1$s-%2$d', $base_id, $suffix );
			++$suffix;
		}

		$this->reserved_reformbox_ids[ $candidate ] = true;

		return $candidate;
	}

	/**
	 * Resolve a unique ReformBox ID from block attributes.
	 *
	 * @param array $attrs Block attributes.
	 * @return string
	 */
	private function get_reformbox_id( $attrs ) {
		$preferred_id = isset( $attrs['reformboxId'] )
			? $this->sanitize_reformbox_id( $attrs['reformboxId'] )
			: '';

		return $this->reserve_reformbox_id( $preferred_id );
	}

	/**
	 * Get Group lightbox mode.
	 *
	 * @param array $attrs Block attributes.
	 * @return string 'same' or 'split'.
	 */
	private function get_reformbox_mode( $attrs ) {
		return ( isset( $attrs['reformboxMode'] ) && 'split' === $attrs['reformboxMode'] )
			? 'split'
			: 'same';
	}

	/**
	 * Get slot type for Group blocks used in split mode.
	 *
	 * @param array $attrs Block attributes.
	 * @return string 'none'|'preview'|'modal'.
	 */
	private function get_reformbox_slot( $attrs ) {
		if ( ! isset( $attrs['reformboxSlot'] ) ) {
			return 'none';
		}

		$slot = (string) $attrs['reformboxSlot'];
		if ( 'preview' === $slot || 'modal' === $slot ) {
			return $slot;
		}

		return 'none';
	}

	/**
	 * Whether a child of a split Group shows nothing on the page.
	 *
	 * The editor easily leaves an empty paragraph behind. As the only thing to
	 * preview, it would be a trigger that nobody can see, without a name.
	 *
	 * Only paragraphs and Groups can be blank, see is_plain_block(). Anything else
	 * that has output counts as shown, a spacer too, and so does what another
	 * plugin added to the HTML, unless it shows nothing: see skip_unshown_tag().
	 *
	 * @param array  $block Parsed block data.
	 * @param string $html  Rendered block HTML.
	 * @return bool
	 */
	private function is_blank_block( $block, $html ) {
		if ( $this->is_empty_output( $html ) ) {
			return true;
		}
		if ( ! $this->is_plain_block( $block ) ) {
			return false;
		}

		$tokens = new WP_HTML_Tag_Processor( $html );
		while ( $tokens->next_token() ) {
			if ( '#text' === $tokens->get_token_type() ) {
				// Not a space of any kind, nor a character without a width.
				if ( 0 !== preg_match( '/[^\s\p{Cf}]/u', $tokens->get_modifiable_text() ) ) {
					return false;
				}
				continue;
			}
			if (
				'#tag' !== $tokens->get_token_type()
				|| $tokens->is_tag_closer()
				|| $this->skip_unshown_tag( $tokens )
			) {
				continue;
			}

			$is_plain_tag = in_array( $tokens->get_tag(), array( 'BR', 'P' ), true )
				|| $tokens->has_class( 'wp-block-group' )
				|| $tokens->has_class( 'wp-block-group__inner-container' );
			if ( ! $is_plain_tag || false !== stripos( (string) $tokens->get_attribute( 'style' ), 'background' ) ) {
				return false;
			}
		}

		// Cut short in the middle of a tag: no telling what it is.
		return ! $tokens->paused_at_incomplete_token();
	}

	/**
	 * Whether a block is a paragraph, or a Group of nothing but such blocks,
	 * without a look of its own, such as a background or a minimum height.
	 *
	 * The user's own CSS classes can give it one, and so can any style that is not
	 * known to show only with text: core keeps adding new ones, such as custom CSS
	 * and styles for a screen size in WP 7.0 and 7.1.
	 *
	 * @param array $block Parsed block data.
	 * @return bool
	 */
	private function is_plain_block( $block ) {
		$attrs = $block['attrs'] ?? array();

		// Hidden in the editor (WP 6.9+). Older versions show it, and then its HTML tells.
		if ( isset( $attrs['metadata']['blockVisibility'] ) && false === $attrs['metadata']['blockVisibility'] ) {
			return true;
		}
		if ( ! in_array( $block['blockName'] ?? '', array( 'core/group', 'core/paragraph' ), true ) ) {
			return false;
		}

		$style = (array) ( $attrs['style'] ?? array() );
		if (
			! empty( $attrs['className'] )
			|| ! empty( $attrs['backgroundColor'] )
			|| ! empty( $attrs['gradient'] )
			|| ! empty( $attrs['borderColor'] )
			|| ! empty( $style['color']['background'] )
			|| ! empty( $style['color']['gradient'] )
			|| array_diff( array_keys( $style ), array( 'color', 'elements', 'layout', 'position', 'spacing', 'typography' ) )
		) {
			return false;
		}

		foreach ( $block['innerBlocks'] ?? array() as $inner_block ) {
			if ( ! $this->is_plain_block( $inner_block ) ) {
				return false;
			}
		}

		return true;
	}

	/**
	 * Mark where the content of a split Group starts and ends.
	 *
	 * Runs on core's own output, before other plugins' `render_block` filters.
	 * Once they have added to the HTML, or replaced it, it no longer shows which
	 * tag is the Group's wrapper. Comments, because core only looks at tags.
	 *
	 * Output that is not the inner blocks in the Group's own markup gets no marks,
	 * and so no lightbox: it may be there to hide them.
	 *
	 * @param string        $block_content Rendered block content.
	 * @param array         $block         Parsed block data.
	 * @param WP_Block|null $instance      Block instance.
	 * @return string
	 */
	public function mark_split_content( $block_content, $block, $instance = null ) {
		if (
			! isset( $block['blockName'] )
			|| 'core/group' !== $block['blockName']
			|| empty( $block['attrs']['reformboxEnabled'] )
			|| empty( $block['innerBlocks'] )
			|| 'split' !== $this->get_reformbox_mode( $block['attrs'] )
			|| ! $instance instanceof WP_Block
		) {
			return $block_content;
		}

		// The Group's own HTML, with a null in the place of each inner block.
		$chunks = $instance->inner_content;
		$open   = (string) reset( $chunks );
		$close  = (string) end( $chunks );
		if (
			'' === $open
			|| '' === $close
			|| count( array_keys( $chunks, null, true ) ) < count( $instance->inner_blocks )
			|| ! str_starts_with( $block_content, $open )
			|| ! str_ends_with( $block_content, $close )
		) {
			return $block_content;
		}

		$content = substr( $block_content, strlen( $open ), -strlen( $close ) );

		/*
		 * In themes without a theme.json, core puts a container into the Group. It
		 * looks for a Group tag at the start of a line and a closing tag at the end
		 * of one, and can take a child's for the wrapper's when something stands in
		 * front of the wrapper. So no tag in the content starts or ends a line. It
		 * is only there for other plugins to see: the slots are rendered again.
		 */
		if ( ! wp_theme_has_theme_json() ) {
			$content = preg_replace( '/(?<=>)\s++|(?<!\s)\s++(?=<)/', ' ', $content ) ?? $content;
		}

		return $open . self::CONTENT_START . $content . self::CONTENT_END . $close;
	}

	/**
	 * Create a tag processor that tells where the current tag is in the HTML.
	 *
	 * @param string $html HTML to process.
	 * @return WP_HTML_Tag_Processor With get_tag_span(), which returns a WP_HTML_Span.
	 */
	private function create_span_processor( $html ) {
		return new class( $html ) extends WP_HTML_Tag_Processor {
			/**
			 * Where the current tag is in the HTML.
			 *
			 * @return WP_HTML_Span
			 */
			public function get_tag_span() {
				$this->set_bookmark( 'tag' );
				return $this->bookmarks['tag'];
			}
		};
	}

	/**
	 * Get what surrounds the content of a split Group.
	 *
	 * @param string $block_content Rendered Group HTML.
	 * @return array{before:string,open:string,after:string,dialog_open:string,dialog_close:string}|null
	 *     For the page, with all that other plugins added: `before` the wrapper,
	 *     `open` from the wrapper to the content, `after` the content.
	 *     For the dialog: the tags of the wrapper and of core's inner container only.
	 *     Null without the marks: another plugin put something else in the Group's place.
	 */
	private function get_split_frame( $block_content ) {
		$start = strpos( $block_content, self::CONTENT_START );
		$end   = strrpos( $block_content, self::CONTENT_END );
		if ( false === $start || false === $end ) {
			return null;
		}

		$html = substr( $block_content, 0, $start );
		$tags = $this->create_span_processor( $html );

		// The wrapper is the last Group tag before the content.
		$wrapper_start = 0;
		$dialog_open   = '';
		$dialog_close  = '';
		while ( $tags->next_tag() ) {
			$is_wrapper = '' === $dialog_open || $tags->has_class( 'wp-block-group' );
			if ( ! $is_wrapper && ! $tags->has_class( 'wp-block-group__inner-container' ) ) {
				continue;
			}

			$span = $tags->get_tag_span();
			if ( $is_wrapper ) {
				$wrapper_start = $span->start;
				$dialog_open   = '';
				$dialog_close  = '';
			}
			$dialog_open .= substr( $html, $span->start, $span->length );
			$dialog_close = '</' . strtolower( (string) $tags->get_tag() ) . '>' . $dialog_close;
		}

		return array(
			'before'       => substr( $html, 0, $wrapper_start ),
			'open'         => substr( $html, $wrapper_start ),
			'after'        => substr( $block_content, $end + strlen( self::CONTENT_END ) ),
			'dialog_open'  => $dialog_open,
			'dialog_close' => $dialog_close,
		);
	}

	/**
	 * Render the Preview and Modal content of a split Group.
	 *
	 * @param array $block Parsed Group block.
	 * @return array{preview:string,modal:string} Empty strings where there is no output.
	 */
	private function render_split_slots( $block ) {
		$slots = array(
			'preview' => array(),
			'modal'   => array(),
		);

		foreach ( $block['innerBlocks'] as $inner_block ) {
			if ( ! is_array( $inner_block ) ) {
				continue;
			}

			// Blocks other than Groups are treated as preview.
			$is_group = isset( $inner_block['blockName'] ) && 'core/group' === $inner_block['blockName'];
			$slot     = $is_group ? $this->get_reformbox_slot( $inner_block['attrs'] ?? array() ) : 'preview';

			if ( 'modal' !== $slot ) {
				$slots['preview'][] = $inner_block;
			}
			if ( 'preview' !== $slot ) {
				$slots['modal'][] = $inner_block;
			}
		}

		$html = array();
		foreach ( $slots as $slot => $blocks ) {
			$slot_html = '';
			$is_blank  = true;
			foreach ( $blocks as $inner_block ) {
				$block_html = render_block( $inner_block );
				$slot_html .= $block_html;
				$is_blank   = $is_blank && $this->is_blank_block( $inner_block, $block_html );
			}
			$html[ $slot ] = $is_blank ? '' : $slot_html;
		}

		return $html;
	}

	/**
	 * Build the lightbox overlay HTML that wraps content.
	 *
	 * @param string $content   Inner HTML.
	 * @param string $id        Unique overlay ID.
	 * @param array  $attrs     Block attributes.
	 * @param string $type      'content' or 'media'.
	 * @return string
	 */
	private function get_lightbox_overlay( $content, $id, $attrs, $type = 'content' ) {
		$overlay_close = isset( $attrs['reformboxOverlayClose'] ) ? (bool) $attrs['reformboxOverlayClose'] : true;
		$dialog_label  = 'media' === $type
			? __( 'Video lightbox dialog', 'reformbox' )
			: __( 'Lightbox dialog', 'reformbox' );

		$overlay_class = 'reformbox-overlay wp-lightbox-overlay reformbox-animation-zoom';
		if ( 'media' === $type ) {
			$overlay_class .= ' reformbox-overlay--media';
		}

		// The close button carries both core class names: `wp-lightbox-close-button`
		// is core's since WP 7.0, `close-button` was core's up to 6.9 and may be
		// targeted by existing user CSS. On the default background, which is white
		// in every theme, the icon is black. A custom background sets
		// `--reformbox-close-color`; if neither white nor black would do there, the
		// icon has the theme's `contrast` color (see get_overlay_icon_color()).
		$icon_color = '' === $this->get_overlay_css()['reformbox']
			? '#000'
			: 'var(--wp--preset--color--contrast, currentColor)';

		return sprintf(
			'<div class="%1$s" id="%2$s" data-reformbox-dialog-type="%3$s" data-reformbox-overlay-close="%4$s" aria-hidden="true" role="dialog" aria-modal="true" aria-label="%5$s" tabindex="-1"%8$s>'
			. '<button class="reformbox-close wp-lightbox-close-button close-button" type="button" aria-label="%6$s" style="fill: var(--reformbox-close-color, %9$s)">'
			. '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="m13.06 12 6.47-6.47-1.06-1.06L12 10.94 5.53 4.47 4.47 5.53 10.94 12l-6.47 6.47 1.06 1.06L12 13.06l6.47 6.47 1.06-1.06L13.06 12Z"></path></svg>'
			. '</button>'
			. '<div class="reformbox-lightbox-container lightbox-image-container"><div class="reformbox-content">%7$s</div></div>'
			. '<div class="scrim" aria-hidden="true"></div>'
			. '</div>',
			esc_attr( $overlay_class ),
			esc_attr( $id ),
			esc_attr( $type ),
			esc_attr( $overlay_close ? 'true' : 'false' ),
			esc_attr( $dialog_label ),
			esc_attr__( 'Close', 'reformbox' ),
			$content, // Already rendered block HTML – escaped by core.
			'media' === $type ? '' : $this->get_dialog_style(), // Escaped there.
			esc_attr( $icon_color )
		);
	}

	/**
	 * Get the style attribute that gives a dialog the theme's colors.
	 *
	 * The text in a dialog has the theme's color, so on a fixed white card the
	 * light text of a dark theme cannot be read. Core's image lightbox takes its
	 * colors from the same place, and prints them in the markup too.
	 *
	 * The theme's background need not go with that text: the content can be in
	 * white boxes on a dark page, and a gradient can cover the background color. So
	 * the card stays white unless the text can be read better on the theme's color,
	 * or on its gradient. For gray text, which can be read on white too, the headings
	 * and links count as well. Light text without such a background gets a near
	 * black card. Without a text color, such as in a theme without a theme.json, the
	 * card is always white.
	 *
	 * @return string Escaped attribute with a space in front, or ''.
	 */
	private function get_dialog_style() {
		if ( null !== $this->dialog_style_cache ) {
			return $this->dialog_style_cache;
		}
		$this->dialog_style_cache = '';

		$styles = wp_theme_has_theme_json() ? wp_get_global_styles() : array();
		$text   = $styles['color']['text'] ?? '';

		// Not a string when it refers to another value in the theme.json.
		if ( ! is_string( $text ) || '' === $text ) {
			return '';
		}

		// WP 7.1+ also has gradients in `background`, and prints those over the others.
		$gradient = $styles['background']['gradient'] ?? '';
		if ( empty( $gradient ) ) {
			$gradient = $styles['color']['gradient'] ?? '';
		}

		$variables  = $this->get_theme_variables();
		$text_color = $this->get_css_colors( $text, $variables )[0] ?? null;
		$accents    = array();
		foreach ( array( 'heading', 'link', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6' ) as $element ) {
			$accents[] = $this->get_css_colors( $styles['elements'][ $element ]['color']['text'] ?? '', $variables )[0] ?? null;
		}

		// Near black only for text that is nearly as light as white: pale text, such as
		// #bbb, can be the design of the site. So can #ccc, if the headings are dark.
		$limit      = $this->can_all_be_read( $accents, array( array( 17, 17, 17, 1 ) ) ) ? 1.7 : 1.5;
		$background = $this->get_lowest_contrast( $text_color, array( array( 255, 255, 255, 1 ) ) ) < $limit ? '#111111' : '#ffffff';
		$color      = $styles['color']['background'] ?? '';
		$below      = null;
		if ( ! empty( $color ) && is_string( $color ) ) {
			$colors = $this->get_css_colors( $color, $variables );
			if ( $this->is_better_than_white( $colors, null, $text_color, $accents ) ) {
				$background = $color;
				$below      = $colors[0] ?? null;
			}
		}
		$style = "--reformbox-dialog-background:{$background};--reformbox-dialog-color:{$text};";

		if (
			! empty( $gradient ) && is_string( $gradient )
			&& $this->is_better_than_white( $this->get_css_colors( $gradient, $variables ), $below, $text_color, $accents )
		) {
			$style = "--reformbox-dialog-gradient:{$gradient};" . $style;
		}

		$this->dialog_style_cache = sprintf( ' style="%s"', esc_attr( $style ) );

		return $this->dialog_style_cache;
	}

	/**
	 * Whether the opening tag the processor is on shows nothing on the page. If so,
	 * move the processor past what is inside it.
	 *
	 * Other plugins can put a `<style>`, a `<script>` and the like before a block,
	 * or something with the `hidden` attribute, such as a video they hid. Nobody can
	 * click them, so they cannot be the trigger, and they say nothing about the block.
	 * Elements hidden by CSS, even in a `style` attribute, still count as shown.
	 *
	 * @param WP_HTML_Tag_Processor $processor   Processor on an opening tag.
	 * @param bool                  $skip_hidden Whether the `hidden` attribute counts.
	 * @return bool
	 */
	private function skip_unshown_tag( $processor, $skip_hidden = true ) {
		$tag = (string) $processor->get_tag();
		if ( in_array( $tag, array( 'LINK', 'META', 'SCRIPT', 'STYLE' ), true ) ) {
			return true;
		}

		if (
			'NOSCRIPT' !== $tag
			&& 'TEMPLATE' !== $tag
			&& ! ( $skip_hidden && null !== $processor->get_attribute( 'hidden' ) )
		) {
			return false;
		}

		/*
		 * Only an <svg/> or a <math/> closes itself: the browser ignores the slash
		 * in an HTML tag, such as <template/>.
		 */
		$closes_itself = in_array( $tag, array( 'MATH', 'SVG' ), true );

		/*
		 * Nothing inside to skip: a <br> or an <img> has no end tag, and the HTML
		 * API reads an <iframe> or a <textarea> as one tag with what is inside.
		 */
		if (
			WP_HTML_Processor::is_void( $tag )
			|| in_array( $tag, array( 'IFRAME', 'NOEMBED', 'NOFRAMES', 'TEXTAREA', 'TITLE', 'XMP' ), true )
			|| ( $closes_itself && $processor->has_self_closing_flag() )
		) {
			return true;
		}

		// The HTML API reads the tags inside, so skip to the matching end.
		$processor->set_bookmark( 'reformbox-unshown' );
		$depth = 1;
		while (
			$depth > 0
			&& $processor->next_tag(
				array(
					'tag_name'    => $tag,
					'tag_closers' => 'visit',
				)
			)
		) {
			if ( $processor->is_tag_closer() ) {
				--$depth;
			} elseif ( ! ( $closes_itself && $processor->has_self_closing_flag() ) ) {
				++$depth;
			}
		}

		/*
		 * Without its end tag, as a <p> can be, only the tag is skipped. A
		 * <template> or a <noscript> needs one, and the browser puts all that
		 * follows inside it.
		 */
		if ( $depth > 0 && 'NOSCRIPT' !== $tag && 'TEMPLATE' !== $tag ) {
			$processor->seek( 'reformbox-unshown' );
		}
		$processor->release_bookmark( 'reformbox-unshown' );

		return true;
	}

	/**
	 * Move to the next tag that shows on the page: see skip_unshown_tag().
	 *
	 * Comments and closing tags are skipped as by next_tag().
	 *
	 * @param WP_HTML_Tag_Processor $processor   Processor over block HTML.
	 * @param bool                  $skip_hidden Whether the `hidden` attribute counts.
	 * @return bool Whether such a tag was found.
	 */
	private function next_shown_tag( $processor, $skip_hidden = true ) {
		while ( $processor->next_tag() ) {
			if ( ! $this->skip_unshown_tag( $processor, $skip_hidden ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Move to the next video that shows on the page.
	 *
	 * One in a `<template>` or a `<noscript>` that another plugin added is not the
	 * block's, nor one it hid with the `hidden` attribute: see skip_unshown_tag().
	 * Here the attribute counts, as the trigger of a video is built anew: what the
	 * plugin added after the video is only in the dialog.
	 *
	 * @param WP_HTML_Tag_Processor $processor Processor over block HTML.
	 * @return bool Whether such a video was found.
	 */
	private function next_shown_video( $processor ) {
		while ( $this->next_shown_tag( $processor ) ) {
			if ( 'VIDEO' === $processor->get_tag() ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Add a trigger data-attribute to the first tag that shows in block HTML.
	 *
	 * @param string $html      Block HTML.
	 * @param string $target_id Target lightbox ID.
	 * @return string Modified HTML.
	 */
	private function add_trigger_attribute( $html, $target_id ) {
		/*
		 * The hidden attribute does not count: another plugin can hide the block
		 * and add something after it, such as a link to log in, which must not
		 * become the trigger. Which tag is the block's own is not known here.
		 */
		$processor = new WP_HTML_Tag_Processor( $html );
		if ( ! $this->next_shown_tag( $processor, false ) ) {
			return $html;
		}

		$tag_name = strtolower( (string) $processor->get_tag() );

		$processor->set_attribute( 'data-reformbox-trigger', $target_id );
		$processor->set_attribute( 'aria-controls', $target_id );
		$processor->set_attribute( 'aria-expanded', 'false' );
		$processor->set_attribute( 'aria-haspopup', 'dialog' );

		$interactive_tags = array( 'a', 'button', 'input', 'select', 'textarea', 'summary' );
		if ( ! in_array( $tag_name, $interactive_tags, true ) ) {
			if ( null === $processor->get_attribute( 'role' ) ) {
				$processor->set_attribute( 'role', 'button' );
			}
			if ( null === $processor->get_attribute( 'tabindex' ) ) {
				$processor->set_attribute( 'tabindex', '0' );
			}
		}

		return $processor->get_updated_html();
	}

	/**
	 * Build the trigger for a split Group with nothing to preview: a button to go
	 * into the Group's own wrapper.
	 *
	 * The button is the trigger, not the wrapper, so that no button ends up inside
	 * another one. `wp-element-button` is core's class for the theme's button style.
	 *
	 * @param string $id Target lightbox ID.
	 * @return string Button HTML.
	 */
	private function build_details_button( $id ) {
		$button = sprintf(
			'<button type="button" class="reformbox-details-trigger wp-element-button">%s</button>',
			esc_html__( 'Open details', 'reformbox' )
		);

		return '<div>' . $this->add_trigger_attribute( $button, $id ) . '</div>';
	}

	/**
	 * Extract wrapper tag attributes used for the lightweight video trigger.
	 *
	 * @param string $block_content Original video block HTML.
	 * @return array{tag:string,class:string,style:string}
	 */
	private function get_video_trigger_wrapper( $block_content ) {
		$processor = new WP_HTML_Tag_Processor( $block_content );
		if ( ! $this->next_shown_tag( $processor ) ) {
			return array(
				'tag'   => 'div',
				'class' => '',
				'style' => '',
			);
		}

		$tag_name = strtolower( (string) $processor->get_tag() );
		if ( ! in_array( $tag_name, array( 'figure', 'div' ), true ) ) {
			$tag_name = 'div';
		}

		return array(
			'tag'   => $tag_name,
			'class' => (string) $processor->get_attribute( 'class' ),
			'style' => (string) $processor->get_attribute( 'style' ),
		);
	}

	/**
	 * Extract the caption of the video that shows, when it has one.
	 *
	 * Core puts it after the video, in the same figure. One in a `<template>` that
	 * another plugin added is not the video's: see skip_unshown_tag().
	 *
	 * @param string $block_content Original video block HTML.
	 * @return string The figcaption element.
	 */
	private function get_figcaption_html( $block_content ) {
		$tags = $this->create_span_processor( $block_content );
		if ( ! $this->next_shown_video( $tags ) ) {
			return '';
		}

		// Figures inside the video's figure, which ends at depth 0.
		$depth = 0;
		while ( $tags->next_tag( array( 'tag_closers' => 'visit' ) ) ) {
			$tag = $tags->get_tag();
			if ( $tags->is_tag_closer() ) {
				if ( 'FIGURE' === $tag ) {
					if ( 0 === $depth ) {
						return '';
					}
					--$depth;
				}
				continue;
			}

			if ( $this->skip_unshown_tag( $tags ) ) {
				continue;
			}

			if ( 'FIGURE' === $tag ) {
				++$depth;
			} elseif ( 'FIGCAPTION' === $tag && 0 === $depth ) {
				$start = $tags->get_tag_span()->start;

				/*
				 * Captions inside the caption, which ends at depth 0. A template's
				 * or noscript's content is skipped whole: an end tag in it does not
				 * close the caption in the browser. Without the caption's own end
				 * tag nothing is taken, as the part up to another one could leave
				 * an element such as a template open after the poster and hide the
				 * rest of the page.
				 */
				$captions = 0;
				while ( $tags->next_tag( array( 'tag_closers' => 'visit' ) ) ) {
					if ( ! $tags->is_tag_closer() ) {
						if ( ! $this->skip_unshown_tag( $tags, false ) && 'FIGCAPTION' === $tags->get_tag() ) {
							++$captions;
						}
					} elseif ( 'FIGCAPTION' === $tags->get_tag() ) {
						if ( 0 === $captions ) {
							$end = $tags->get_tag_span();
							return substr( $block_content, $start, $end->start + $end->length - $start );
						}
						--$captions;
					}
				}
				return '';
			}
		}

		return '';
	}

	/**
	 * Extract the poster URL from a rendered video block.
	 *
	 * @param string $block_content Rendered video block HTML.
	 * @param array  $attrs         Block attributes.
	 * @return string
	 */
	private function get_video_poster_url( $block_content, $attrs ) {
		if ( ! empty( $attrs['poster'] ) ) {
			return (string) $attrs['poster'];
		}

		$processor = new WP_HTML_Tag_Processor( $block_content );
		if ( $this->next_shown_video( $processor ) ) {
			return (string) $processor->get_attribute( 'poster' );
		}

		return '';
	}

	/**
	 * Convert an associative array into escaped HTML attributes.
	 *
	 * @param array<string,string> $attributes Attribute map.
	 * @return string
	 */
	private function build_html_attributes( $attributes ) {
		$parts = array();

		foreach ( $attributes as $name => $value ) {
			if ( '' === $value ) {
				continue;
			}

			$parts[] = sprintf(
				' %s="%s"',
				esc_attr( $name ),
				esc_attr( $value )
			);
		}

		return implode( '', $parts );
	}

	/**
	 * Prepare video markup for lazy loading inside the lightbox overlay.
	 *
	 * The overlay stays hidden until opened, so prevent eager preload/autoplay
	 * and restore playback in the frontend script only when needed.
	 *
	 * @param string $block_content Original video block HTML.
	 * @return string
	 */
	private function prepare_video_lightbox_content( $block_content ) {
		$processor = new WP_HTML_Tag_Processor( $block_content );
		if ( ! $this->next_shown_video( $processor ) ) {
			return $block_content;
		}

		$processor->set_attribute( 'preload', 'none' );
		$processor->set_attribute( 'data-reformbox-video', 'true' );

		if ( null !== $processor->get_attribute( 'autoplay' ) ) {
			$processor->remove_attribute( 'autoplay' );
			$processor->set_attribute( 'data-reformbox-autoplay', 'true' );
		}

		return $processor->get_updated_html();
	}

	/**
	 * Build a video trigger element: shows the video poster as a
	 * thumbnail with a play icon, rather than duplicating the
	 * full <video> element in the page.
	 *
	 * @param string $block_content Original video block HTML.
	 * @param string $id            Target lightbox ID.
	 * @param array  $attrs         Block attributes.
	 * @return string Trigger HTML.
	 */
	private function build_video_trigger( $block_content, $id, $attrs ) {
		$poster = $this->get_video_poster_url( $block_content, $attrs );
		if ( '' === $poster ) {
			return $block_content;
		}

		$wrapper         = $this->get_video_trigger_wrapper( $block_content );
		$wrapper_tag     = $wrapper['tag'];
		$wrapper_classes = trim( $wrapper['class'] . ' reformbox-video-trigger wp-lightbox-container' );
		$wrapper_style   = $wrapper['style'];
		$caption_html    = $this->get_figcaption_html( $block_content );
		$wrapper_attrs   = array(
			'class'                  => $wrapper_classes,
			'data-reformbox-trigger' => $id,
			'aria-controls'          => $id,
			'aria-expanded'          => 'false',
			'aria-haspopup'          => 'dialog',
			'aria-label'             => __( 'Play video', 'reformbox' ),
			'role'                   => 'button',
			'tabindex'               => '0',
		);

		if ( $wrapper_style ) {
			$wrapper_attrs['style'] = $wrapper_style;
		}

		return sprintf(
			'<%1$s%2$s><span class="reformbox-video-trigger__frame"><img src="%3$s" alt="" class="reformbox-video-trigger__poster" loading="lazy" decoding="async" /><span class="reformbox-video-trigger__play" aria-hidden="true">&#9654;</span></span>%4$s</%1$s>',
			tag_escape( $wrapper_tag ),
			$this->build_html_attributes( $wrapper_attrs ),
			esc_url( $poster ),
			$caption_html
		);
	}

	/**
	 * Whether a block rendered nothing.
	 *
	 * Core's block visibility and other plugins' `render_block` filters can empty
	 * a block before the `render_block_{name}` filters run. Such a block gets no
	 * lightbox: no id is reserved for it and no assets are enqueued.
	 *
	 * @param mixed $block_content Rendered block content.
	 * @return bool
	 */
	private function is_empty_output( $block_content ) {
		return '' === trim( (string) $block_content );
	}

	// render_block callbacks.

	/**
	 * Inside an enabled Group, switch off the lightboxes of the blocks it contains.
	 *
	 * The Group is the trigger and its content is the dialog, so a nested trigger
	 * would sit inside a button and repeat itself in the dialog. The blocks keep
	 * their own settings in the post: the editor does not rewrite them, and they
	 * apply again once the Group is disabled.
	 *
	 * Runs before each block renders, inner blocks included; render_container_block()
	 * runs when the Group is done.
	 *
	 * @param array $parsed_block Parsed block about to be rendered.
	 * @return array
	 */
	public function follow_parent_container( $parsed_block ) {
		if ( ! is_array( $parsed_block ) ) {
			return $parsed_block;
		}

		$name    = isset( $parsed_block['blockName'] ) ? $parsed_block['blockName'] : '';
		$enabled = ! empty( $parsed_block['attrs']['reformboxEnabled'] );

		if ( null !== $this->open_container ) {
			if ( $enabled ) {
				$parsed_block['attrs']['reformboxEnabled'] = false;
			}

			// Core reads the image lightbox from the same attributes.
			if (
				'core/image' === $name
				&& isset( $parsed_block['attrs']['lightbox'] )
				&& is_array( $parsed_block['attrs']['lightbox'] )
				&& ! empty( $parsed_block['attrs']['lightbox']['enabled'] )
			) {
				$parsed_block['attrs']['lightbox']['enabled'] = false;
			}

			return $parsed_block;
		}

		if ( 'core/group' === $name && $enabled ) {
			$this->open_container = $this->get_container_content( $parsed_block );
		}

		return $parsed_block;
	}

	/**
	 * What identifies a Group from the start to the end of its rendering.
	 *
	 * Not its attributes, which other plugins can still change in between, and not
	 * a mark on the block: core names CSS classes after a hash of the whole block.
	 *
	 * @param array $block Parsed block data.
	 * @return array
	 */
	private function get_container_content( $block ) {
		return array(
			isset( $block['innerBlocks'] ) ? $block['innerBlocks'] : array(),
			isset( $block['innerHTML'] ) ? $block['innerHTML'] : '',
		);
	}

	/**
	 * Group → lightbox container.
	 *
	 * @param string $block_content Rendered block content.
	 * @param array  $block         Parsed block data.
	 * @return string
	 */
	public function render_container_block( $block_content, $block ) {
		$html = empty( $block['attrs']['reformboxEnabled'] )
			? $block_content
			: $this->build_container_lightbox( $block_content, $block );

		/*
		 * Pairs with follow_parent_container(), after the split mode re-render
		 * above, which still runs inside this Group. Not only for a Group that is
		 * still enabled: another plugin can switch it off in between, and leaving
		 * it open would switch off every lightbox after this one.
		 */
		if ( null !== $this->open_container && $this->get_container_content( $block ) === $this->open_container ) {
			$this->open_container = null;
		}

		return str_replace( array( self::CONTENT_START, self::CONTENT_END ), '', $html );
	}

	/**
	 * Build the trigger and overlay for an enabled Group.
	 *
	 * In split mode, what other plugins added around the Group stays in the page
	 * only: the dialog gets a copy of the wrapper with the Modal content.
	 *
	 * @param string $block_content Rendered block content.
	 * @param array  $block         Parsed block data.
	 * @return string
	 */
	private function build_container_lightbox( $block_content, $block ) {
		if ( $this->is_empty_output( $block_content ) ) {
			return $block_content;
		}

		$is_split = 'split' === $this->get_reformbox_mode( $block['attrs'] );
		$frame    = null;
		$preview  = '';
		$modal    = '';
		if ( $is_split && ! empty( $block['innerBlocks'] ) ) {
			$frame = $this->get_split_frame( $block_content );
			if ( null === $frame ) {
				// Replaced by another plugin, for example with a notice for members only.
				return $block_content;
			}

			$slots   = $this->render_split_slots( $block );
			$preview = $slots['preview'];
			$modal   = $slots['modal'];
		}

		// Without content for either slot, all there can be to show is the Group itself.
		$is_whole = '' === $preview && '' === $modal;
		if ( $is_split && $is_whole && $this->is_blank_block( $block, $block_content ) ) {
			return $block_content;
		}

		$id = $this->get_reformbox_id( $block['attrs'] );
		if ( '' === $id ) {
			return $block_content;
		}

		$this->enqueue_frontend();

		if ( $is_whole ) {
			$trigger_content = $this->add_trigger_attribute( $block_content, $id );
			$dialog_content  = $block_content;
		} else {
			// Nothing to preview: that content was meant for the dialog only.
			$trigger_content = '' === $preview
				? $frame['open'] . $this->build_details_button( $id ) . $frame['after']
				: $this->add_trigger_attribute( $frame['open'] . $preview . $frame['after'], $id );
			$trigger_content = $frame['before'] . $trigger_content;
			$dialog_content  = $frame['dialog_open'] . ( '' === $modal ? $preview : $modal ) . $frame['dialog_close'];
		}

		return $trigger_content . $this->get_lightbox_overlay( $dialog_content, $id, $block['attrs'] );
	}

	/**
	 * Video → self-lightbox.
	 *
	 * @param string $block_content Rendered block content.
	 * @param array  $block         Parsed block data.
	 * @return string
	 */
	public function render_video_block( $block_content, $block ) {
		if ( ! empty( $block['attrs']['reformboxEnabled'] ) && ! $this->is_empty_output( $block_content ) ) {
			/*
			 * Without a video another plugin has put something else in its place,
			 * for example a notice for members only. A poster from the attributes
			 * must not show instead.
			 */
			if ( ! $this->next_shown_video( new WP_HTML_Tag_Processor( $block_content ) ) ) {
				return $block_content;
			}

			if ( '' === $this->get_video_poster_url( $block_content, $block['attrs'] ?? array() ) ) {
				return $block_content;
			}

			$id = $this->get_reformbox_id( $block['attrs'] );
			if ( '' === $id ) {
				return $block_content;
			}

			$this->enqueue_frontend();

			// Build a placeholder trigger that shows a play icon overlay.
			// The actual video is only inside the lightbox overlay.
			$trigger_content = $this->build_video_trigger( $block_content, $id, $block['attrs'] );
			$lightbox_html   = $this->get_lightbox_overlay(
				$this->prepare_video_lightbox_content( $block_content ),
				$id,
				$block['attrs'],
				'media'
			);

			return $trigger_content . $lightbox_html;
		}

		return $block_content;
	}

	/**
	 * Paragraph → self-lightbox.
	 *
	 * @param string $block_content Rendered block content.
	 * @param array  $block         Parsed block data.
	 * @return string
	 */
	public function render_trigger_block( $block_content, $block ) {
		if ( ! empty( $block['attrs']['reformboxEnabled'] ) && ! $this->is_empty_output( $block_content ) ) {
			$id = $this->get_reformbox_id( $block['attrs'] );
			if ( '' === $id ) {
				return $block_content;
			}

			$this->enqueue_frontend();

			$trigger_content = $this->add_trigger_attribute( $block_content, $id );
			$overlay_content = $this->get_lightbox_overlay( $block_content, $id, $block['attrs'] );

			return $trigger_content . $overlay_content;
		}

		return $block_content;
	}

	/**
	 * Image → enqueue the core lightbox background CSS once core has rendered a lightbox.
	 *
	 * The lightbox stays core's: the markup is returned untouched. Core marks the
	 * figure with `wp-lightbox-container` (WP 6.4 to 7.1), which is also set when
	 * the lightbox comes from theme.json rather than the block attributes.
	 *
	 * @param string $block_content Rendered block content.
	 * @return string
	 */
	public function enqueue_core_overlay_css( $block_content ) {
		if ( $this->core_overlay_css_enqueued ) {
			return $block_content;
		}

		$overlay_css = $this->get_overlay_css();
		if ( '' === $overlay_css['core'] || false === strpos( (string) $block_content, 'wp-lightbox-container' ) ) {
			return $block_content;
		}

		$processor = new WP_HTML_Tag_Processor( (string) $block_content );
		if ( ! $processor->next_tag( array( 'class_name' => 'wp-lightbox-container' ) ) ) {
			return $block_content;
		}

		$this->core_overlay_css_enqueued = true;

		$handle = 'reformbox-core-overlay-inline';
		if ( ! wp_style_is( $handle, 'registered' ) ) {
			wp_register_style( $handle, false, array(), REFORMBOX_VERSION );
		}

		wp_add_inline_style( $handle, $overlay_css['core'] );
		wp_enqueue_style( $handle );

		return $block_content;
	}

	// Settings.

	/**
	 * Register the ReformBox settings page under Settings.
	 */
	public function register_settings_page() {
		add_options_page(
			__( 'ReformBox', 'reformbox' ),
			__( 'ReformBox', 'reformbox' ),
			'manage_options',
			'reformbox',
			array( $this, 'render_settings_page' )
		);
	}

	/**
	 * Add a Settings shortcut link on the plugins list table.
	 *
	 * @param array $links Existing action links.
	 * @return array
	 */
	public function add_settings_action_link( $links ) {
		$settings_url  = admin_url( 'options-general.php?page=reformbox' );
		$settings_link = sprintf(
			'<a href="%1$s">%2$s</a>',
			esc_url( $settings_url ),
			esc_html__( 'Settings', 'reformbox' )
		);

		$links[] = $settings_link;

		return $links;
	}

	/**
	 * Render the ReformBox settings page.
	 */
	public function render_settings_page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		?>
		<div class="wrap">
			<h1><?php esc_html_e( 'ReformBox Settings', 'reformbox' ); ?></h1>
			<form method="post" action="options.php">
				<?php
				settings_fields( 'reformbox' );
				do_settings_sections( 'reformbox' );
				submit_button();
				?>
			</form>
		</div>
		<?php
	}

	/**
	 * Register lightbox overlay opacity settings on the ReformBox settings page.
	 */
	public function register_settings() {
		$opacity_settings = array(
			'reformbox_core_overlay_opacity' => array(
				'default' => 90,
				'label'   => __( 'WordPress Core Lightbox Opacity', 'reformbox' ),
				'desc'    => __( 'Background opacity of the WordPress core image lightbox.', 'reformbox' ),
			),
			'reformbox_overlay_opacity'      => array(
				'default' => 90,
				'label'   => __( 'ReformBox Overlay Opacity', 'reformbox' ),
				'desc'    => __( 'Background opacity for all ReformBox lightbox overlays.', 'reformbox' ),
			),
		);
		$color_settings   = array(
			'reformbox_core_overlay_color' => array(
				'default' => '#ffffff',
				'label'   => __( 'WordPress Core Lightbox Background', 'reformbox' ),
				'desc'    => __( 'Background color of the WordPress core image lightbox.', 'reformbox' ),
			),
			'reformbox_overlay_color'      => array(
				'default' => '#ffffff',
				'label'   => __( 'ReformBox Overlay Background', 'reformbox' ),
				'desc'    => __( 'Background color for all ReformBox lightbox overlays.', 'reformbox' ),
			),
		);

		add_settings_section(
			'reformbox_overlay_settings',
			__( 'ReformBox Lightbox', 'reformbox' ),
			array( $this, 'render_settings_section' ),
			'reformbox'
		);

		foreach ( $opacity_settings as $option_name => $config ) {
			register_setting(
				'reformbox',
				$option_name,
				array(
					'type'              => 'integer',
					'default'           => $config['default'],
					'sanitize_callback' => array( $this, 'sanitize_opacity' ),
				)
			);

			add_settings_field(
				$option_name,
				$config['label'],
				array( $this, 'render_opacity_field' ),
				'reformbox',
				'reformbox_overlay_settings',
				array(
					'label_for'   => $option_name,
					'option_name' => $option_name,
					'default'     => $config['default'],
					'description' => $config['desc'],
				)
			);
		}

		foreach ( $color_settings as $option_name => $config ) {
			register_setting(
				'reformbox',
				$option_name,
				array(
					'type'              => 'string',
					'default'           => $config['default'],
					'sanitize_callback' => array( $this, 'sanitize_overlay_color' ),
				)
			);

			add_settings_field(
				$option_name,
				$config['label'],
				array( $this, 'render_color_field' ),
				'reformbox',
				'reformbox_overlay_settings',
				array(
					'label_for'   => $option_name,
					'option_name' => $option_name,
					'default'     => $config['default'],
					'description' => $config['desc'],
				)
			);
		}
	}

	/**
	 * Render the description for the overlay settings section.
	 */
	public function render_settings_section() {
		echo '<p>' . esc_html__( 'Configure lightbox overlay background color and opacity. Opacity: 0 = fully transparent, 100 = fully opaque.', 'reformbox' ) . '</p>';
	}

	/**
	 * Render a range input field for opacity settings.
	 *
	 * @param array $args Field arguments.
	 */
	public function render_opacity_field( $args ) {
		$option_name = $args['option_name'];
		$default     = $args['default'];
		$value       = $this->sanitize_opacity( get_option( $option_name, $default ) );
		$description = isset( $args['description'] ) ? $args['description'] : '';

		printf(
			'<input type="range" id="%1$s" name="%1$s" min="0" max="100" step="1" value="%2$d" '
			. 'oninput="document.getElementById(\'%1$s_val\').textContent=this.value" style="vertical-align:middle" /> '
			. '<output id="%1$s_val" style="min-width:2.5em;display:inline-block;text-align:right">%2$d</output>%%',
			esc_attr( $option_name ),
			absint( $value )
		);

		if ( '' !== $description ) {
			printf( '<p class="description">%s</p>', esc_html( $description ) );
		}
	}

	/**
	 * Render a color input field for overlay background settings.
	 *
	 * @param array $args Field arguments.
	 */
	public function render_color_field( $args ) {
		$option_name = $args['option_name'];
		$default     = $this->normalize_hex_color( $args['default'], '#ffffff' );
		$value       = $this->sanitize_overlay_color( get_option( $option_name, $default ) );
		$description = isset( $args['description'] ) ? $args['description'] : '';

		printf(
			'<input type="color" id="%1$s" name="%1$s" value="%2$s" /> <code>%2$s</code>',
			esc_attr( $option_name ),
			esc_attr( $value )
		);

		if ( '' !== $description ) {
			printf( '<p class="description">%s</p>', esc_html( $description ) );
		}
	}

	/**
	 * Sanitize an opacity value to 0-100 integer range.
	 *
	 * @param mixed $value Raw input.
	 * @return int
	 */
	public function sanitize_opacity( $value ) {
		return max( 0, min( 100, (int) $value ) );
	}

	/**
	 * Sanitize an overlay color to a normalized 6-digit hex value.
	 *
	 * @param mixed $value Raw input.
	 * @return string
	 */
	public function sanitize_overlay_color( $value ) {
		return $this->normalize_hex_color( $value, '#ffffff' );
	}

	/**
	 * Normalize a color string to a lower-case 6-digit hex color.
	 *
	 * @param mixed  $value    Raw color candidate.
	 * @param string $fallback Fallback color.
	 * @return string
	 */
	private function normalize_hex_color( $value, $fallback ) {
		$sanitized = sanitize_hex_color( (string) $value );
		if ( ! $sanitized ) {
			$sanitized = sanitize_hex_color( $fallback );
		}
		if ( ! $sanitized ) {
			$sanitized = '#ffffff';
		}

		if ( 4 === strlen( $sanitized ) ) {
			$sanitized = sprintf(
				'#%1$s%1$s%2$s%2$s%3$s%3$s',
				$sanitized[1],
				$sanitized[2],
				$sanitized[3]
			);
		}

		return strtolower( $sanitized );
	}

	/**
	 * Convert a hex color to comma-separated RGB values.
	 *
	 * @param string $hex Hex color value.
	 * @return string
	 */
	private function get_color_rgb( $hex ) {
		$normalized = $this->normalize_hex_color( $hex, '#ffffff' );
		$hex_value  = ltrim( $normalized, '#' );

		return sprintf(
			'%d, %d, %d',
			hexdec( substr( $hex_value, 0, 2 ) ),
			hexdec( substr( $hex_value, 2, 2 ) ),
			hexdec( substr( $hex_value, 4, 2 ) )
		);
	}

	/**
	 * Pick the close (and prev/next) button color for an overlay background.
	 *
	 * The page shows through the background, and what lies behind the buttons
	 * is unknown here. A white icon has the least contrast when the page
	 * behind is white, a black icon when it is black, so each is measured
	 * against the background blended over that page: if it keeps 3:1 (WCAG's
	 * minimum for icons) there, it keeps it over any page, images included.
	 * The blend is rounded toward that worst case, as the browser paints whole
	 * 8-bit values. Whichever of the two keeps more contrast is used; when
	 * neither reaches 3:1 (a faint or mid-tone background) this returns '' and
	 * the buttons get the color they had in 0.3.5: the theme's text color for
	 * core's buttons, the theme's `contrast` preset or ReformBox's #111 for the
	 * ReformBox close button. At full opacity both measure the color itself, so it
	 * picks whichever contrasts more with it.
	 *
	 * @param string $hex     Background hex color.
	 * @param int    $opacity Background opacity percentage.
	 * @return string '#ffffff', '#000000', or '' to keep the default color.
	 */
	private function get_overlay_icon_color( $hex, $opacity ) {
		$min_contrast = 3;
		$hex_value    = ltrim( $this->normalize_hex_color( $hex, '#ffffff' ), '#' );
		$alpha        = $this->sanitize_opacity( $opacity ) / 100;
		$over_white   = array();
		$over_black   = array();

		for ( $index = 0; $index < 3; $index++ ) {
			$channel      = $alpha * hexdec( substr( $hex_value, $index * 2, 2 ) );
			$over_white[] = min( 255, ceil( $channel + ( 1 - $alpha ) * 255 ) );
			$over_black[] = floor( $channel );
		}

		$white_contrast = $this->get_contrast_ratio( 1, $this->get_relative_luminance( $over_white ) );
		$black_contrast = $this->get_contrast_ratio( 0, $this->get_relative_luminance( $over_black ) );

		if ( max( $white_contrast, $black_contrast ) < $min_contrast ) {
			return '';
		}

		return $white_contrast > $black_contrast ? '#ffffff' : '#000000';
	}

	/**
	 * WCAG relative luminance of an sRGB color.
	 *
	 * @param array<int|float> $channels Red, green and blue, 0 to 255.
	 * @return float 0 (black) to 1 (white).
	 */
	private function get_relative_luminance( $channels ) {
		$luminance = 0;

		foreach ( array( 0.2126, 0.7152, 0.0722 ) as $index => $weight ) {
			$channel    = $channels[ $index ] / 255;
			$linear     = $channel <= 0.04045 ? $channel / 12.92 : pow( ( $channel + 0.055 ) / 1.055, 2.4 );
			$luminance += $weight * $linear;
		}

		return $luminance;
	}

	/**
	 * WCAG contrast ratio between two relative luminances.
	 *
	 * @param float $first  Relative luminance.
	 * @param float $second Relative luminance.
	 * @return float 1 to 21.
	 */
	private function get_contrast_ratio( $first, $second ) {
		return ( max( $first, $second ) + 0.05 ) / ( min( $first, $second ) + 0.05 );
	}

	/**
	 * Whether a dialog can be read better on a background of the theme than on white.
	 *
	 * @param array[]    $background Color of the background, or those of a gradient.
	 * @param array|null $below      See get_lowest_contrast().
	 * @param array|null $text       Color of the text, or null if unknown.
	 * @param array[]    $accents    Colors of the headings and links, null if unknown.
	 * @return bool
	 */
	private function is_better_than_white( $background, $below, $text, $accents ) {
		$contrast = $this->get_lowest_contrast( $text, $background, $below );

		// Text in an unknown color is taken to go with the theme's background.
		if ( null === $text ) {
			return $contrast > 0;
		}

		$on_white = $this->get_lowest_contrast( $text, array( array( 255, 255, 255, 1 ) ) );
		if ( $contrast <= max( 2, $on_white ) ) {
			return false;
		}

		// Gray text can be read on white and on black. The headings and links tell which
		// is meant.
		return $on_white < 2 || $this->can_all_be_read( $accents, $background, $below );
	}

	/**
	 * Whether headings and links can be read on a background. Unknown colors pass.
	 *
	 * @param array[]    $accents    Their colors, null if unknown.
	 * @param array[]    $background See get_lowest_contrast().
	 * @param array|null $below      See get_lowest_contrast().
	 * @return bool
	 */
	private function can_all_be_read( $accents, $background, $below = null ) {
		foreach ( $accents as $accent ) {
			if ( $this->get_lowest_contrast( $accent, $background, $below ) < 3 ) {
				return false;
			}
		}

		return true;
	}

	/**
	 * Get the lowest contrast ratio of text with the colors of a background.
	 *
	 * @param array|null $text       Color of the text, or null if unknown.
	 * @param array[]    $background Color of the background, or those of a gradient.
	 * @param array|null $below      Opaque color below the background, or null if unknown.
	 * @return float 1 to 21, 3 if a color is unknown, or 0 if something unknown shows
	 *               through the background.
	 */
	private function get_lowest_contrast( $text, $background, $below = null ) {
		$ratios = array();

		foreach ( $background as $color ) {
			if ( $color[3] < 1 ) {
				if ( null === $below ) {
					return 0;
				}
				$color = $this->blend_colors( $color, $below );
			}
			if ( null !== $text ) {
				$ratios[] = $this->get_contrast_ratio(
					$this->get_relative_luminance( $this->blend_colors( $text, $color ) ),
					$this->get_relative_luminance( $color )
				);
			}
		}

		return $ratios ? min( $ratios ) : 3;
	}

	/**
	 * Blend a color over an opaque one.
	 *
	 * @param array<int|float> $color Red, green and blue, 0 to 255, and alpha, 0 to 1.
	 * @param array<int|float> $below The same for the opaque color.
	 * @return array<int|float> The same for the result.
	 */
	private function blend_colors( $color, $below ) {
		$blended = array();

		for ( $index = 0; $index < 3; $index++ ) {
			$blended[] = $color[3] * $color[ $index ] + ( 1 - $color[3] ) * $below[ $index ];
		}
		$blended[] = 1;

		return $blended;
	}

	/**
	 * Get the values of the theme's CSS variables, such as its color presets.
	 *
	 * @return array<string,string> Values by `var(--name)`.
	 */
	private function get_theme_variables() {
		$variables = array();

		preg_match_all( '/(--wp--[\w-]+):([^;}]+)/', wp_get_global_stylesheet( array( 'variables' ) ), $matches, PREG_SET_ORDER );
		foreach ( $matches as $match ) {
			// Those of the page come first. A block can have others for itself.
			$variables += array( "var({$match[1]})" => trim( $match[2] ) );
		}

		return $variables;
	}

	/**
	 * Find the colors in a CSS value, such as a color or a gradient.
	 *
	 * Only hex colors, rgb() and a few names are known. Others, such as oklch(), are
	 * left out.
	 *
	 * @param string|array         $value     CSS value. None if it refers to another value.
	 * @param array<string,string> $variables See get_theme_variables().
	 * @return array[] Red, green and blue, 0 to 255, and alpha, 0 to 1, of each color.
	 */
	private function get_css_colors( $value, $variables ) {
		if ( ! is_string( $value ) ) {
			return array();
		}

		$names = array(
			'black'       => '#000',
			'transparent' => '#0000',
			'white'       => '#fff',
		);

		// A preset can refer to others. Core's `resolve-variables` does not follow
		// those, and loses colors where there is no space between two variables.
		for ( $depth = 0; $depth < 3; $depth++ ) {
			$value = strtr( $value, $variables );
		}

		// Leave out other functions with all they hold: `color-mix(in srgb, #000, #fff)`.
		$value = preg_replace( '/(?<![\w-])(?!rgba?\(|[a-z-]+-gradient\()[a-z][\w-]*(\((?:[^()]++|(?1))*\))/i', '', $value );

		preg_match_all(
			'/(?<![\w-])(?:#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})|rgba?\((?:[\s,\/]*[\d.]++%?){3,4}\s*\)|' . implode( '|', array_keys( $names ) ) . ')(?![\w-])/i',
			(string) $value,
			$matches
		);

		$colors = array();
		foreach ( $matches[0] as $color ) {
			$color    = $names[ strtolower( $color ) ] ?? $color;
			$channels = array();

			// Both add an opaque alpha at the end, which is one too many if there is an alpha.
			if ( '#' === $color[0] ) {
				$hex      = substr( $color, 1 );
				$hex      = strlen( $hex ) < 5 ? preg_replace( '/./', '$0$0', $hex ) : $hex;
				$channels = array_map( 'hexdec', str_split( $hex . 'ff', 2 ) );

				$channels[3] /= 255;
			} else {
				preg_match_all( '/([\d.]+)(%?)/', $color . ' 1', $numbers, PREG_SET_ORDER );
				foreach ( $numbers as $index => $number ) {
					$most       = $index < 3 ? 255 : 1;
					$channels[] = min( $most, (float) $number[1] * ( '%' === $number[2] ? $most / 100 : 1 ) );
				}
			}
			$colors[] = array_slice( $channels, 0, 4 );
		}

		return $colors;
	}

	/**
	 * Convert an opacity percentage to a CSS alpha value string.
	 *
	 * @param int $opacity Opacity percentage.
	 * @return string
	 */
	private function get_opacity_alpha( $opacity ) {
		return number_format( $this->sanitize_opacity( $opacity ) / 100, 2, '.', '' );
	}

	/**
	 * Build the overlay background CSS for settings changed from their defaults.
	 *
	 * Split by target so each part is printed only on pages that render that
	 * lightbox: `reformbox` from enqueue_frontend(), `core` from
	 * enqueue_core_overlay_css(). An empty string means the default is in use.
	 *
	 * @return array{core:string,reformbox:string}
	 */
	private function get_overlay_css() {
		if ( null !== $this->overlay_css_cache ) {
			return $this->overlay_css_cache;
		}

		$default_core_opacity    = 90;
		$default_overlay_opacity = 90;
		$default_core_color      = '#ffffff';
		$default_overlay_color   = '#ffffff';

		$core_opacity    = $this->sanitize_opacity( get_option( 'reformbox_core_overlay_opacity', $default_core_opacity ) );
		$core_color      = $this->sanitize_overlay_color( get_option( 'reformbox_core_overlay_color', $default_core_color ) );
		$overlay_opacity = $this->sanitize_opacity( get_option( 'reformbox_overlay_opacity', $default_overlay_opacity ) );
		$overlay_color   = $this->sanitize_overlay_color( get_option( 'reformbox_overlay_color', $default_overlay_color ) );

		$core_css      = '';
		$reformbox_css = '';

		if ( $default_core_opacity !== $core_opacity || $default_core_color !== $core_color ) {
			/*
			 * `opacity` is pinned so the configured percentage is the effective one.
			 * Core styles the scrim with `opacity: .9` on top of its background
			 * color, which would otherwise multiply with the alpha below. It stays
			 * a plain declaration (this selector already outranks core's) so core's
			 * fade-in animation still wins while it runs.
			 *
			 * Core paints its close button (`close-button` up to WP 6.9,
			 * `wp-lightbox-close-button` from 7.0) and its prev/next buttons
			 * with the theme's text color in a `style` attribute, hence
			 * `!important` for the white or black that suits the background.
			 * `color` covers the text labels core can show instead of icons.
			 * When neither keeps 3:1 over any page, they keep core's color
			 * (see get_overlay_icon_color()).
			 */
			$core_css = sprintf(
				'.wp-lightbox-overlay:not(.reformbox-overlay) .scrim{background-color:rgba(%1$s,%2$s)!important;opacity:1}',
				$this->get_color_rgb( $core_color ),
				$this->get_opacity_alpha( $core_opacity )
			);

			$core_icon_color = $this->get_overlay_icon_color( $core_color, $core_opacity );
			if ( '' !== $core_icon_color ) {
				$core_css .= sprintf(
					'.wp-lightbox-overlay:not(.reformbox-overlay) .close-button,'
					. '.wp-lightbox-overlay:not(.reformbox-overlay) .wp-lightbox-close-button,'
					. '.wp-lightbox-overlay:not(.reformbox-overlay) .wp-lightbox-navigation-button{fill:%1$s!important;color:%1$s!important}',
					$core_icon_color
				);
			}
		}

		if ( $default_overlay_opacity !== $overlay_opacity || $default_overlay_color !== $overlay_color ) {
			$overlay_rgb        = $this->get_color_rgb( $overlay_color );
			$overlay_alpha      = $this->get_opacity_alpha( $overlay_opacity );
			$overlay_icon_color = $this->get_overlay_icon_color( $overlay_color, $overlay_opacity );

			// Without the variable, the close button has the theme's `contrast` color.
			if ( '' !== $overlay_icon_color ) {
				$reformbox_css = sprintf( '.reformbox-overlay{--reformbox-close-color:%s}', $overlay_icon_color );
			}

			$reformbox_css .= sprintf(
				'.reformbox-overlay .scrim{--reformbox-overlay-rgb:%1$s;--reformbox-overlay-alpha:%2$s;background-color:rgba(%1$s,%2$s)!important}'
				. '.reformbox-overlay[data-reformbox-dialog-type="content"] .scrim{background-color:rgba(%1$s,%2$s)!important}',
				$overlay_rgb,
				$overlay_alpha
			);
		}

		$this->overlay_css_cache = array(
			'core'      => $core_css,
			'reformbox' => $reformbox_css,
		);

		return $this->overlay_css_cache;
	}
}
