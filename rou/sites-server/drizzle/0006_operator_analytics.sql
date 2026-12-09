CREATE TABLE `analytics_guest_visits` (
	`visitor` text PRIMARY KEY NOT NULL,
	`country` text,
	`seen_day` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `analytics_guest_seen_day` ON `analytics_guest_visits` (`seen_day`);--> statement-breakpoint
CREATE TABLE `analytics_player_origins` (
	`player_id` text PRIMARY KEY NOT NULL,
	`country` text NOT NULL,
	FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `analytics_solo_rounds` (
	`player_id` text NOT NULL,
	`round_ref` text NOT NULL,
	`settled_at` integer NOT NULL,
	`stake` integer NOT NULL,
	`net` integer NOT NULL,
	PRIMARY KEY(`player_id`, `round_ref`),
	FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `analytics_solo_settled_at` ON `analytics_solo_rounds` (`settled_at`);--> statement-breakpoint
CREATE INDEX `game_records_settled_at` ON `game_records` (json_extract(`record`, '$.settledAt'));
