-- A tela de Administradores remove com DELETE em public.user_roles, mas o papel
-- `authenticated` só tinha SELECT (e INSERT em user_id/role). Sem o privilégio de
-- DELETE o Postgres responde "permission denied for table user_roles" antes mesmo
-- de avaliar a regra de linha, e nenhum administrador podia ser removido.
GRANT DELETE ON public.user_roles TO authenticated;

-- A regra de linha continua exigindo um administrador logado. Além disso:
--  * só remove o papel 'admin' (nunca outros papéis);
--  * ninguém remove a si mesmo, para o sistema nunca ficar sem administrador.
ALTER POLICY "Admins delete roles" ON public.user_roles
USING (
  role = 'admin'
  AND user_id <> auth.uid()
  AND public.has_role(auth.uid(), 'admin')
);
