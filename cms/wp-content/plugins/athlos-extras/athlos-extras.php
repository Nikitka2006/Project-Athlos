<?php
/**
 * Plugin Name: Athlos Extras
 * Description: Правила доставки Athlos: подсказка до бесплатной доставки в корзине, показ только бесплатного способа и шорткод с промокодом.
 * Version:     1.0.0
 * Author:      Athlos
 * Text Domain: athlos-extras
 *
 * Плагин написан вручную: это доработка, которую нельзя получить настройками WooCommerce.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// Бесплатная доставка от этой суммы (как в приложении из работ 6-8)
define( 'ATHLOS_FREE_SHIPPING_FROM', 3000 );

/**
 * 1. Подсказка в корзине: сколько осталось до бесплатной доставки.
 */
add_action( 'woocommerce_before_cart', 'athlos_free_shipping_notice' );
function athlos_free_shipping_notice() {
	if ( ! function_exists( 'WC' ) || ! WC()->cart ) {
		return;
	}
	$subtotal = (float) WC()->cart->get_subtotal();
	if ( $subtotal <= 0 ) {
		return;
	}
	$left = ATHLOS_FREE_SHIPPING_FROM - $subtotal;
	if ( $left > 0 ) {
		wc_print_notice(
			sprintf( 'Добавьте товаров ещё на %s, и доставка будет бесплатной.', wc_price( $left ) ),
			'notice'
		);
	} else {
		wc_print_notice( 'Доставка для вас бесплатная.', 'success' );
	}
}

/**
 * 2. Если доступна бесплатная доставка, остальные способы скрываем,
 *    чтобы покупатель не выбрал платный вариант по ошибке.
 */
add_filter( 'woocommerce_package_rates', 'athlos_only_free_shipping_when_available', 100 );
function athlos_only_free_shipping_when_available( $rates ) {
	$free = array();
	foreach ( $rates as $rate_id => $rate ) {
		if ( 'free_shipping' === $rate->method_id ) {
			$free[ $rate_id ] = $rate;
			break;
		}
	}
	return ! empty( $free ) ? $free : $rates;
}

/**
 * 3. Шорткод [athlos_promo code="ATHLOS10" percent="10"]: блок с промокодом для любой страницы.
 */
add_shortcode( 'athlos_promo', 'athlos_promo_shortcode' );
function athlos_promo_shortcode( $atts ) {
	$atts = shortcode_atts(
		array(
			'code'    => 'ATHLOS10',
			'percent' => '10',
		),
		$atts,
		'athlos_promo'
	);
	return '<div class="athlos-promo">' . sprintf(
		'Промокод <strong>%1$s</strong>: скидка %2$s%% на весь заказ.',
		esc_html( $atts['code'] ),
		esc_html( $atts['percent'] )
	) . '</div>';
}
