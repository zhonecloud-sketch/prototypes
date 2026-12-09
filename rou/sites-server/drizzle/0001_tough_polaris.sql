CREATE TABLE `frontend_access` (
	`hash` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `game_records` (
	`id` text PRIMARY KEY NOT NULL,
	`player_id` text NOT NULL,
	`epoch` text NOT NULL,
	`record` text NOT NULL,
	FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `room_rounds` (
	`id` integer PRIMARY KEY NOT NULL,
	`number` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `room_seats` (
	`seat` integer PRIMARY KEY NOT NULL,
	`player_id` text NOT NULL,
	`last_seen` integer NOT NULL,
	FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `room_seats_player_id_unique` ON `room_seats` (`player_id`);