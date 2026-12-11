CREATE DATABASE IF NOT EXISTS waffly_bites
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE waffly_bites;

CREATE TABLE IF NOT EXISTS admins (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  slug VARCHAR(120) NOT NULL UNIQUE,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS products (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL,
  description VARCHAR(1000) NULL,
  price DECIMAL(10,2) NOT NULL,
  image_url VARCHAR(1000) NULL,
  stock_quantity INT UNSIGNED NOT NULL DEFAULT 0,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  badge VARCHAR(60) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id),
  CONSTRAINT chk_products_price CHECK (price > 0)
);

CREATE TABLE IF NOT EXISTS orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(40) NOT NULL UNIQUE,
  customer_name VARCHAR(120) NOT NULL,
  phone VARCHAR(25) NOT NULL,
  email VARCHAR(190) NULL,
  fulfillment_type ENUM('pickup','delivery') NOT NULL,
  delivery_type ENUM('own','third_party') NULL,
  delivery_address VARCHAR(500) NULL,
  landmark VARCHAR(200) NULL,
  payment_method ENUM('gcash','cod') NOT NULL,
  payment_reference VARCHAR(100) NULL,
  payment_status ENUM('pending','pending_verification','paid','failed','refunded') NOT NULL DEFAULT 'pending',
  order_status ENUM('pending','confirmed','preparing','ready','out_for_delivery','completed','cancelled') NOT NULL DEFAULT 'pending',
  subtotal DECIMAL(10,2) NOT NULL,
  delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
  total DECIMAL(10,2) NOT NULL,
  stock_deducted BOOLEAN NOT NULL DEFAULT 1,
  customer_notes VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_orders_phone_number (phone, order_number),
  INDEX idx_orders_status_created (order_status, created_at)
);

CREATE TABLE IF NOT EXISTS order_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  product_name VARCHAR(150) NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  pieces INT UNSIGNED NULL,
  line_total DECIMAL(10,2) NOT NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
);

INSERT IGNORE INTO categories (name, slug, sort_order) VALUES
('Waffle Hotdogs', 'waffle-hotdogs', 1),
('Cheese Waffles', 'cheese-waffles', 2),
('Mini Donuts', 'mini-donuts', 3),
('Combo Meals', 'combo-meals', 4),
('Drinks', 'drinks', 5);

INSERT INTO products (category_id, name, description, price, image_url, stock_quantity, is_available, badge)
SELECT c.id, seed.name, seed.description, seed.price, seed.image_url, 100, TRUE, seed.badge
FROM (
  SELECT 'Waffle Hotdogs' category, 'Classic Hotdog Waffle' name, 'A juicy hotdog wrapped in a golden waffle-patterned batter.' description, 25.00 price, '/products/hotdog-waffle.jpg' image_url, 'Best seller' badge
  UNION ALL SELECT 'Cheese Waffles', 'Cheese Waffle', 'Golden waffle with a creamy cheese filling.', 30.00, '/products/cheese-waffle.jpg', NULL
  UNION ALL SELECT 'Waffle Hotdogs', 'Hotdog & Cheese Waffle', 'A waffle hotdog with a cheesy center.', 35.00, '/products/hotdog-cheese-waffle.jpg', 'Customer fave'
  UNION ALL SELECT 'Mini Donuts', 'Mini Donuts', 'Soft bite-sized donuts with your choice of topping.', 20.00, '/products/mini-donuts.jpg', 'Sweet pick'
  UNION ALL SELECT 'Drinks', 'Iced Drinks', 'A cool drink to pair with your favorite snack.', 15.00, '/products/drinks.jpg', NULL
) AS seed
JOIN categories c ON c.name = seed.category
WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.name = seed.name);

-- Idempotent upgrade for databases created before cancellation stock restore was added.
SET @s = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE orders ADD COLUMN stock_deducted BOOLEAN NOT NULL DEFAULT 1 AFTER total',
    'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'stock_deducted'
);
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @s = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE order_items ADD COLUMN pieces INT UNSIGNED NULL AFTER quantity',
    'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'order_items' AND COLUMN_NAME = 'pieces'
);
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;
