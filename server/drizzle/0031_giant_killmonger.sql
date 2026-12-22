ALTER TABLE "retiros" ADD COLUMN "whatsapp_ativo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "retiros" ADD COLUMN "whatsapp_link" text DEFAULT '' NOT NULL;