# Void Linux stars sync

The website workflow fetches zen0bit's public stars directly from GitHub,
following every API page. No workflow, credentials, or content from the
awesome-stars repository is needed.

It runs daily at 00:30 UTC, on normal website builds, or using **Run workflow**.
The workflow's built-in `github.token` is sufficient; no extra secret is needed.

`scripts/sync_stars.py` ports the awesome-stars workflow's filter: match `void`
in the repository name or description, excluding `QaidVoid` and `ansible`
(case-insensitive). It generates the Markdown list and star badges in `stars.md`.
Pandoc builds the ordinary HTML page, so visitors do not need JavaScript or a
working connection to the GitHub API.

If fetching or validation fails, the workflow stops before building or deploying.
The previously published page remains available. Successful builds commit the
updated list and generated pages with `[skip ci]` to prevent build loops.

To sync locally from the repository root:

```sh
gh api --paginate --slurp 'users/zen0bit/starred?per_page=100' \
  > .git/starred-repositories.json
python3 scripts/sync_stars.py .git/starred-repositories.json
./create-web build
```

Run the dependency-free tests:

```sh
python3 -m unittest discover -s tests -p 'test_*.py'
```
