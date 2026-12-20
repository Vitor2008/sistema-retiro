ALTER TABLE "inscritos" ADD COLUMN "respostas_extras" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "retiros" ADD COLUMN "pix_proprio" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "retiros" ADD COLUMN "pix_chave" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "retiros" ADD COLUMN "pix_info" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "retiros" ADD COLUMN "pix_qr_id" text;--> statement-breakpoint
ALTER TABLE "retiros" ADD COLUMN "campos_extras" jsonb DEFAULT '[]'::jsonb NOT NULL;