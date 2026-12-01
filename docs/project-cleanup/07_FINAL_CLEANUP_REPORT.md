# Cleanup report

The canonical workspace remains D:/Projects-code/liveschool. The refactor preserves seven dashboard interfaces, the 19-item administration registry, 110 Next.js page or API route entries, and all 38 migration Git blobs. All four existing stashes and the untracked local launch files were preserved.

The [directory tree](../project-architecture/01_PROJECT_STRUCTURE.md) and [movement register](02_FILE_MOVEMENT_REGISTER.md) describe the actual layout. Three historical attendance generators and one reproducible loopback startup log were removed. One redundant direct dependency was dropped. Ten historical SQL or report files moved into docs/database-history without content changes.

The deployment decision is local review only. The guarded authenticated integration lane requires a disposable local Supabase runtime before release acceptance. No production write or deployment belongs to this restructuring.
