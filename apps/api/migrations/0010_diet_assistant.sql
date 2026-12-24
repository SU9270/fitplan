CREATE TABLE `assistant_consents` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`version` text NOT NULL,
	`granted` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "assistant_consents_granted_check" CHECK("assistant_consents"."granted" IN (0, 1))
);
--> statement-breakpoint
CREATE INDEX `assistant_consents_user_created_idx` ON `assistant_consents` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `assistant_usage` (
	`user_id` text NOT NULL,
	`day` text NOT NULL,
	`count` integer NOT NULL,
	PRIMARY KEY(`user_id`, `day`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `food_restrictions` (
	`user_id` text PRIMARY KEY NOT NULL,
	`allergens` text NOT NULL,
	`avoid` text NOT NULL,
	`avoid_text` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `foods` ADD `contains` text;