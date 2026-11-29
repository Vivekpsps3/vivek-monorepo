# Open operations work

- **Off-host restore and alert delivery.** [OPS-06](https://github.com/Vivekpsps3/vivek-monorepo/issues/277)
  requires an owner-authorized backup destination, separately held recovery key,
  independent notification recipient, and measured transfer, restore, and alert
  delivery. External recipient delivery is not activated. Local probes and
  dry-run adapters do not claim paging coverage.
- **Availability and recovery targets.** Define an availability objective and
  recovery time. Exercise a reboot and replacement-host restore. The host, disk,
  router, Internet uplink, and Docker daemon are shared failure domains.
- **Capacity.** Measure provider quotas, saturation, disconnects, and SQLite write
  contention before increasing workers.
- **Runner and GitHub governance.** Verify deployed runner isolation, fork
  approval, rulesets, and production environment review against
  [Local runner](LOCAL-RUNNER.md). Deployment and release runners can reach
  privileged Docker and require trusted code.
- **Dependency maintenance.** Follow [dependency and image review](OPERATIONS.md#dependency-and-image-review).
  CI audits the runtime Python lock and production npm dependencies. Review the
  pinned base images and runtime advisories.
- **Docker disk budget.** Retain usable rollback images and measure image and
  build-cache usage. Docker layers and caches are rebuildable. Recovery depends
  on verified database backups and separately managed recovery material.
