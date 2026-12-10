# Issue tracker

Issues for this repo live in **GitHub Issues** on `luther-io/astro.luther.io`, driven through the `gh`
CLI. There is no Jira, Linear, or external tracker.

```bash
gh issue list --state open
gh issue create --title "..." --body "..."
gh issue view <n>
gh issue close <n>
```

At the time this file was written there were 93+ closed issues and zero open ones — the tracker is
used in bursts, typically a batch of issues cut from a plan in `docs/plans/`, worked through, then
closed together.

## Labels

The repo uses the stock GitHub label set plus two Dependabot labels. These are the **only** labels
that exist:

| Label              | Meaning                                    |
| ------------------ | ------------------------------------------ |
| `bug`              | Something isn't working                    |
| `enhancement`      | New feature or request                     |
| `documentation`    | Improvements or additions to documentation |
| `duplicate`        | This issue or pull request already exists  |
| `good first issue` | Good for newcomers                         |
| `help wanted`      | Extra attention is needed                  |
| `invalid`          | This doesn't seem right                    |
| `question`         | Further information is requested           |
| `wontfix`          | This will not be worked on                 |
| `dependencies`     | Dependabot: dependency updates             |
| `javascript`       | Dependabot: JavaScript ecosystem           |

## Triage vocabulary is deliberately not in use

Some agent skills assume a triage vocabulary of state labels — `needs-info`, `ready-for-agent`,
`ready-for-human`, `new`. **None of those exist in this repo, by choice.** This is a single-maintainer
personal site; the triage ceremony costs more than it returns.

Consequences for agents:

- Do **not** apply state or provenance labels. `gh issue edit --add-label ready-for-agent` will fail
  with a "label not found" error, because it isn't there.
- Do **not** create the missing labels to work around that failure. Their absence is the decision.
- `bug`, `enhancement`, and `documentation` are real and may be applied when they genuinely fit.
- An issue's readiness lives in its body, not its labels. Write issues that stand on their own.
