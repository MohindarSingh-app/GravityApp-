CREATE TABLE IF NOT EXISTS public.repair_ratings (
  id BIGSERIAL PRIMARY KEY,
  repair_ticket_id UUID NOT NULL UNIQUE REFERENCES public.repair_tickets(id) ON DELETE CASCADE,
  partner_id BIGINT NOT NULL REFERENCES energy_provider.users(id) ON DELETE CASCADE,
  customer_user_id TEXT NOT NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback TEXT CHECK (feedback IS NULL OR char_length(feedback) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_repair_ratings_partner_created
  ON public.repair_ratings (partner_id, created_at DESC);
