<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Import the Home hero photograph from the generated local WebP asset so its display does not depend on a third-party photo host.
- Use the managed email template registry and server-only sender for app emails; delivery and suppression remain managed, without local email queues or tables.
- Keep server email environment values out of client definitions and pass `/lovable/` requests through app middleware so signed email handlers can authenticate callers themselves.
