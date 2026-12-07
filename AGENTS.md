# Repository instructions

These instructions apply throughout the repository.

## Builds, tests, and code generation

- Do not run builds.
- Do not write, add, or run tests.
- You have standing permission to run the backend GraphQL code generator when a task requires regenerating `generated.go`. Proceed without asking for confirmation.
- You also have standing permission to write the backend GraphQL generated Go files directly when the task requires it, including `backend/generated.go` and `backend/graph/model/models_gen.go`. Prefer regenerating them with gqlgen when possible.
- Finish saving the GraphQL schema and related Go edits before generating. Use `backend/` as the working directory for both commands below.
  1. Run `go list -deps .` to check that Go can load the backend package and its dependencies. Fix any errors it reports before running gqlgen.
  2. Run `go tool gqlgen generate`. This uses the gqlgen version pinned in `backend/go.mod` and the configuration in `backend/gqlgen.yml`. Wait for it to exit successfully and confirm that `backend/generated.go` and `backend/graph/model/models_gen.go` exist. Gqlgen can remove these files before it finishes.

## Git

- You may run Git commands subject to the commit and push instructions below.
- Create commits only when I explicitly ask you to commit.
- Before writing a commit message, review recent commit messages in this repository and use them as examples for its style and format.
- Push only when I explicitly ask you to push.
- If an authorized push requires force, use `git push --force-with-lease`. Never use `--force`.
