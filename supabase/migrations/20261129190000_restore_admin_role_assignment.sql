-- The administrator screen inserts only these two columns.
-- Row-level security still requires an authenticated administrator.
GRANT INSERT (user_id, role) ON public.user_roles TO authenticated;

ALTER POLICY "Admins insert roles" ON public.user_roles
WITH CHECK (role = 'admin' AND public.has_role(auth.uid(), 'admin'));
