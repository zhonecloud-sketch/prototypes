ALTER TABLE `room_rounds` ADD `source_id` text DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE `room_rounds` ADD `draw_key` text;--> statement-breakpoint
CREATE INDEX `game_records_player_epoch` ON `game_records` (`player_id`,`epoch`);