ALTER TABLE "retiros" ADD COLUMN "comprovante_whats_ativo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "retiros" ADD COLUMN "comprovante_whats" text DEFAULT '' NOT NULL;