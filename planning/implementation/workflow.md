# Roadmap implementation workflow

1. Select an open leaf from the [queue](README.md) or use the leaf requested by
   the user. Read its packet, parent requirements, applicable subtree guidance,
   and source. Verify dependency outcomes on main. Inspect the issue and open
   PRs for claims and overlapping files.
2. Record the claim with the key, worktree, and base SHA. Use an isolated worktree
   from current `origin/main`. Coordinate changes to shared schema, security
   protocols, test fixtures, styles, and CI. Preserve other working copies.
3. Establish the starting behavior with synthetic fixtures. Implement every
   acceptance row and follow the [deletion contract](deletion-strategy.md).
   If a leaf needs splitting, preserve each requirement and dependency in the
   replacement packets before starting implementation.
4. Test success, correction, failure, permissions, lifecycle, and interaction
   where applicable. Run the packet's commands and the root gates required by
   the diff. Record exact results, tested SHA, and acceptance and deletion proof
   using the [evidence template](templates/evidence.md). Keep synthetic browser
   captures with test artifacts.
5. Open a PR after the required local checks pass. Close only the leaf and
   reference its parents. Record interruptions and the next action in the
   evidence file or use the [handoff template](templates/handoff.md). Merge or
   deploy with user authorization. Verify activation when it is in scope.
6. Reconcile the queue using verified merge ancestry and fresh GitHub issue
   state. Remove the completed packet from the active queue and record key,
   issue, PR, and merge SHA in the registry. Retain parent requirements until
   acceptance is proved or the owner changes scope. For a fully satisfied leaf,
   use the existing merged proof and verification.

Keep Finance, Health, review, and selected note/binding plaintext in the browser
vault. Use synthetic data and redact credentials, private records, source URLs,
and feed tokens from evidence. Preserve owner/revision/AAD compatibility, dated
source identity, and the distinct rules for each currency, XP, and game reward.
