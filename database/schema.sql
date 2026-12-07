
-- 2. Users Table
CREATE TABLE `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `full_name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(150) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('user', 'admin') DEFAULT 'user',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Components Table (Updated with price)
CREATE TABLE `components` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `category` VARCHAR(50) NOT NULL,
  `model_name` VARCHAR(100) NOT NULL,
  `specs` VARCHAR(255) DEFAULT NULL,
  `socket_type` VARCHAR(50) DEFAULT NULL,
  `ram_type` VARCHAR(50) DEFAULT NULL,
  `wattage` INT DEFAULT 0,
  `price` DECIMAL(10,2) NOT NULL,
  `description` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Builds Table
CREATE TABLE `builds` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `build_name` VARCHAR(100) NOT NULL,
  `total_wattage` INT DEFAULT 0,
  `total_price` DECIMAL(10,2) DEFAULT 0.00,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);

-- 5. Build Components (Junction Table)
CREATE TABLE `build_components` (
  `build_id` INT NOT NULL,
  `component_id` INT NOT NULL,
  PRIMARY KEY (`build_id`, `component_id`),
  FOREIGN KEY (`build_id`) REFERENCES `builds`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`component_id`) REFERENCES `components`(`id`) ON DELETE CASCADE
);

-- ==========================================
-- PRE-MADE ADMIN ACCOUNT
-- ==========================================
-- Email: admin@coresync.com
-- Password: admin123
-- The hash below is generated using password_hash('admin123', PASSWORD_BCRYPT)
INSERT INTO `users` (`full_name`, `email`, `password_hash`, `role`) 
VALUES ('Website Owner', 'admin@coresync.com', '$2y$10$rAXJjDcO6Ct2jeWU0QOEmeOHHvPFtmXsml.tTh/HJDVYAPMEeADkO', 'admin');

-- ==========================================
-- SAMPLE COMPONENTS (For Testing Compatibility)
-- ==========================================
INSERT INTO `components` (`category`, `model_name`, `specs`, `socket_type`, `ram_type`, `wattage`, `price`) VALUES
('CPU', 'AMD Ryzen 5 7600X', '6-Core, 12-Thread', 'AM5', NULL, 105, 229.99),
('CPU', 'Intel Core i5-13400F', '10-Core, 16-Thread', 'LGA1700', NULL, 65, 199.99),
('Motherboard', 'ASUS B650-A', 'ATX, DDR5', 'AM5', 'DDR5', 0, 179.99),
('Motherboard', 'MSI PRO B760-P', 'ATX, DDR4', 'LGA1700', 'DDR4', 0, 119.99),
('GPU', 'NVIDIA RTX 4070', '12GB GDDR6X', NULL, NULL, 200, 599.99),
('GPU', 'AMD Radeon RX 7800 XT', '16GB GDDR6', NULL, NULL, 263, 499.99),
('RAM', 'Corsair Vengeance 32GB', 'DDR5 6000MHz', NULL, 'DDR5', 0, 110.00),
('RAM', 'Corsair Vengeance 16GB', 'DDR4 3200MHz', NULL, 'DDR4', 0, 50.00),
('Power Supply', 'Corsair RM750x', '750W 80+ Gold', NULL, NULL, 0, 129.99),
('Power Supply', 'Seasonic Focus 550W', '550W 80+ Bronze', NULL, NULL, 0, 79.99);