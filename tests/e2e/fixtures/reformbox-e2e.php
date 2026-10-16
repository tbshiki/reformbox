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
 * - reformbox-e2e-overlay=custom      Use non-default overlay backgrounds.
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

if ( isset( $_GET['reformbox-e2e-overlay'] ) && 'custom' === $_GET['reformbox-e2e-overlay'] ) {
	$reformbox_e2e_options = array(
		'reformbox_overlay_opacity'      => 50,
		'reformbox_overlay_color'        => '#ffffff',
		'reformbox_core_overlay_opacity' => 70,
		'reformbox_core_overlay_color'   => '#000000',
	);
	foreach ( $reformbox_e2e_options as $reformbox_e2e_name => $reformbox_e2e_value ) {
		add_filter(
			"pre_option_{$reformbox_e2e_name}",
			static function () use ( $reformbox_e2e_value ) {
				return $reformbox_e2e_value;
			}
		);
	}
}
