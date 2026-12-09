CREATE TABLE `operator_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`target` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rng_chunks` (
	`dataset_id` text NOT NULL,
	`chunk_index` integer NOT NULL,
	`count` integer NOT NULL,
	`numbers` text NOT NULL,
	PRIMARY KEY(`dataset_id`, `chunk_index`),
	FOREIGN KEY (`dataset_id`) REFERENCES `rng_datasets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `rng_datasets` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`count` integer NOT NULL,
	`ready` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `runtime_state` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tester_invites` (
	`email` text PRIMARY KEY NOT NULL,
	`hash` text NOT NULL
);
