<?php
/**
 * Дочерняя тема Athlos (родитель: Storefront).
 *
 * Дочерняя тема хранит только свои изменения. Файлы родителя не правятся, поэтому
 * Storefront можно обновлять, ничего не теряя.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// Подключаем стили в нужном порядке: родитель, шрифт, стили дочерней темы
add_action( 'wp_enqueue_scripts', 'athlos_child_enqueue_styles' );
function athlos_child_enqueue_styles() {
	$version = wp_get_theme()->get( 'Version' );

	wp_enqueue_style( 'storefront-parent', get_template_directory_uri() . '/style.css', array(), $version );
	wp_enqueue_style( 'athlos-fonts', 'https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700;800&display=swap', array(), null );
	wp_enqueue_style( 'athlos-child', get_stylesheet_uri(), array( 'storefront-parent', 'athlos-fonts' ), $version );
}

// Заменяем подпись в подвале Storefront на свою
add_action( 'init', 'athlos_child_replace_credit' );
function athlos_child_replace_credit() {
	remove_action( 'storefront_footer', 'storefront_credit', 20 );
	add_action( 'storefront_footer', 'athlos_child_credit', 20 );
}
function athlos_child_credit() {
	echo '<div class="site-info">&copy; ' . esc_html( gmdate( 'Y' ) ) . ' Athlos. Учебный проект интернет-магазина спортивного питания.</div>';
}
