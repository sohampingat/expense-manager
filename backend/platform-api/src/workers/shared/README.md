# Worker shared contracts (Phase 5A)

**Import boundary:** Streams B–E (dispatchers, inbox consumers, vendor state machine, settings, integration tests) must **import only** from this folder’s barrel:

```ts
import type { ... } from '../workers/shared/index.js';
// or
import { runWorkerTransaction } from '../workers/shared/index.js';
```

Do not duplicate envelope / context types in feature modules.

Tenant-scoped mutations from workers must run inside `runWorkerTransaction` so RLS session variables match HTTP `withRequestTransaction` patterns.
