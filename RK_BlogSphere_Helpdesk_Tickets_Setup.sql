-- RK BlogSphere: Helpdesk Tickets with Token Allotment (Login Page -> Super Admin Panel)
CREATE TABLE IF NOT EXISTS public.helpdesk_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_number text UNIQUE NOT NULL,
  email text NOT NULL,
  category text NOT NULL DEFAULT 'other',
  category_label text NOT NULL DEFAULT 'Other Support',
  message text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  admin_reply text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.helpdesk_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "helpdesk_public_insert" ON public.helpdesk_tickets;
CREATE POLICY "helpdesk_public_insert"
  ON public.helpdesk_tickets
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (length(trim(email)) > 3 AND length(trim(token_number)) > 3);

DROP POLICY IF EXISTS "helpdesk_super_admin_all" ON public.helpdesk_tickets;
CREATE POLICY "helpdesk_super_admin_all"
  ON public.helpdesk_tickets
  FOR ALL
  TO authenticated
  USING (public.rk_is_super_admin())
  WITH CHECK (public.rk_is_super_admin());
