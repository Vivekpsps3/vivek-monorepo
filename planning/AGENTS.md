# Roadmap work

Read the [execution queue](implementation/README.md), exact issue packet, and
[workflow](implementation/workflow.md) before starting a leaf. These rules also
apply to roadmap work in app folders. Check the relevant parent requirements and
source. Suite work follows the [acceptance contract](product-revamp/acceptance.md).

- Use one dependency-ready leaf, one isolated worktree, and one PR. Queue order
  supplies the default priority. Verify prerequisite outcomes on main and check
  live claims and overlapping files before starting.
- Follow the [deletion contract](implementation/deletion-strategy.md). Migrate
  callers while preserving supported records, behavior, and immutable migrations.
- Run the packet's local verification and every root gate required by the diff.
  Record exact results and the next action using the
  [evidence template](implementation/templates/evidence.md).
- Close only the selected leaf from its PR. Resolve parent trackers from their
  acceptance requirements. Reconcile queue changes from fresh GitHub status and
  verified merge ancestry. Prove production activation separately.
