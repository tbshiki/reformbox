<?php
/**
 * Minimal classic theme for the ReformBox E2E suite. Never shipped.
 *
 * Unlike a block theme, which renders its template before wp_head(), the post
 * content renders here after wp_head(), so anything enqueued while rendering
 * blocks prints late. The id on <main> lets the tests confirm this theme is
 * the one that rendered.
 *
 * @package ReformBox
 */

?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<main id="reformbox-e2e-classic">
<?php
while ( have_posts() ) {
	the_post();
	the_content();
}
?>
</main>
<?php wp_footer(); ?>
</body>
</html>
