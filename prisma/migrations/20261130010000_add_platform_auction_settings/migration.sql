CREATE TABLE "platform_settings" (
  "id" TEXT NOT NULL DEFAULT 'platform',
  "auction_auto_live_lead_minutes" INTEGER NOT NULL DEFAULT 15,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_settings_singleton" CHECK ("id" = 'platform'),
  CONSTRAINT "platform_settings_live_lead_range" CHECK ("auction_auto_live_lead_minutes" BETWEEN 0 AND 1440)
);
