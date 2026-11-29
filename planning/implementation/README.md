# Execution queue

From the repository root, list the open leaves in priority order:

```sh
python3 planning/implementation/plan.py list --live
```

Use `--parent NUMBER` to narrow the list to a domain. A row with `wait=` has an
open prerequisite. For the first eligible leaf, verify its required outcomes on
current main and check the GitHub issue and open PRs for competing work. External
prerequisites and blocked work are listed on the [roadmap](../product-revamp/roadmap.md).

Use `python3 planning/implementation/plan.py launch KEY` with the selected key.
It prints the packet path and verification commands. The [workflow](workflow.md)
covers implementation, evidence, and delivery.

[Queue metadata](queue.json) owns priority, dependencies, conflicts, and
verification profiles. Each `issues/KEY.md` owns its scope and acceptance.
GitHub owns issue and PR status. The [completion registry](completed/registry.json)
supplies merge proof for dependency checks and detects reopened work.
