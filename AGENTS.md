# Repository instructions

These instructions apply throughout the repository.

## Code style

- Use clear names and straightforward control flow so the code explains itself. Keep new code free of comments.

## Builds, tests, and code generation

- Do not run builds.
- Do not run `go build` or similar commands from a temporary directory, or point them at a temporary Go build cache. Run authorized Go commands from the repository with the existing Go cache to avoid rebuilding dependencies from scratch.
- Do not write, add, or run tests.
- You have standing permission to run the backend GraphQL code generator when a task requires regenerating `generated.go`. Proceed without asking for confirmation.
- You also have standing permission to write the backend GraphQL generated Go files directly when the task requires it, including `backend/generated.go` and `backend/graph/model/models_gen.go`. Prefer regenerating them with gqlgen when possible.
- Finish saving the GraphQL schema and related Go edits before generating. Use `backend/` as the working directory for both commands below.
  1. Run `go list -deps .` to check that Go can load the backend package and its dependencies. Fix any errors it reports before running gqlgen.
  2. Run `go tool gqlgen generate`. This uses the gqlgen version pinned in `backend/go.mod` and the configuration in `backend/gqlgen.yml`. Wait for it to exit successfully and confirm that `backend/generated.go` and `backend/graph/model/models_gen.go` exist. Gqlgen can remove these files before it finishes.

## Git

- You may run Git commands subject to the commit and push instructions below.
- Run the requested `gh` command directly, such as `gh pr create` or `gh issue create`. Skip `gh auth status` because it often reports that you are logged out even when other `gh` commands work.
- Check existing branch names before naming a new issue branch. Use `feature/issue-<number>-<short-description>`, for example `feature/issue-38-invoice-product-search`.
- When creating a pull request for an issue, always link the pull request to that issue on GitHub.
- Always squash-merge pull requests. When using the GitHub CLI, run `gh pr merge --squash`.
- Keep the local issue branch after merging its pull request. Omit `--delete-branch` when running `gh pr merge`.
- Create commits only when I explicitly ask you to commit.
- An explicit commit request authorizes staging the requested changes and creating the commit. Proceed without asking me separately for confirmation.
- Use the repository root as the working directory for the commit workflow.
  1. Run `git status --short` and review the staged and unstaged changes to confirm the commit scope. Before writing the commit message, read the previous commit subjects with `git log -8 --format=%s` and use them as examples for style and format.
  2. Set `sandbox_permissions: "require_escalated"` on the initial `exec_command` call that runs `git add` or `git commit`. Use that setting for both commands, whether they run in one call or separate calls. In the `justification`, explain that the user requested the commit and Git needs write access to `.git`.
     - Use `git add --all` for a request to commit all changes. For a narrower request, stage only the intended changes.
     - In Windows PowerShell, check `$LASTEXITCODE` after `git add` and stop on failure before running `git commit -m '<message>'`.
  3. After the commit succeeds, run `git status --short` to verify the working tree and report the commit hash.
- Push only when I explicitly ask you to push.
- If you need to force-push, use `git push --force-with-lease`.
