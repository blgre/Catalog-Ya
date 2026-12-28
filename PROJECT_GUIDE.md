# Catalog-Ya — Project Guide & Usability Limit Test Report

**Catalog-Ya** is a local-first personal & business relationship manager designed to help people remember **names, faces, what people know, and who knows whom** — without visual overwhelm.

---

## 1. Quick Start

```bash
cd /home/anakin/.gemini/antigravity/scratch/person-database
npm install
npm run dev      # Local dev server at http://127.0.0.1:5173/
npm run build    # TypeScript check + production bundle in dist/
```

All user data is stored locally in the browser under `localStorage["person_database_v1"]` and can be exported/restored anytime via **Export** / **Import → Catalog-Ya JSON Backup**.

---

## 2. Architecture & File Map

| File | Responsibility |
| --- | --- |
| `src/types.ts` | Core schema (`Person`, `Relationship`, `ClosenessLevel`, `DatabaseState`) and metadata for the 5 closeness/awareness tiers (`Cognizant`, `Acquaintance`, `Knows Well`, `Close`, `Inner Circle`). |
| `src/lib/storage.ts` | `localStorage` persistence, JSON export/import, 400×400 face portrait compression (`compressPhotoFile`), connection resolution, group/org aggregators, and automatic knowledge categorization. |
| `src/lib/linkedin.ts` | RFC-4180 CSV parser for LinkedIn's `Connections.csv` export (handles preamble notes, deduplication, group tagging, and optional same-company auto-linking). |
| `src/lib/facebook.ts` | Parser for Facebook's `your_friends.json` (`friends_v2` / `friends`) export with UTF-8 encoding cleanup and timestamp parsing. |
| `src/lib/sampleData.ts` | Starter dataset shown on first launch (clearable in 1 click). |
| `src/App.tsx` | App shell with 3 views: **Home** (Google-style intro dashboard + live search suggestion cards), **People** (calm 1-card-per-row feed defaulting to Favorites / Groups), and **Graph**. |
| `src/components/PersonCard.tsx` | 1-per-row portrait-first profile card (`156×156` rounded-square portrait, favorite star, knowledge pills, linked people stack). |
| `src/components/PersonModal.tsx` | Create/Edit profile modal with face photo upload, groups, favorite toggle, "What They Know" tags, notes, and contact fields. |
| `src/components/PersonDetailDrawer.tsx` | Slide-over profile viewer + **"People They Know"** manager with **searchable person picker**, inline closeness editor, direction (`Mutual` vs `One-way`), and connection search filter. |
| `src/components/RelationshipGraph.tsx` | Interactive SVG force-directed graph with closeness-encoded edges, one-way arrows, pan/zoom, node dragging, and closeness/topic filters. |
| `src/components/ImportHubModal.tsx` | Unified multi-source Import card (**LinkedIn**, **Facebook**, **Catalog-Ya JSON Backup**). |
| `public/logo.png` | Transparent Catalog-Ya logo (also wired as browser favicon in `index.html`). |

---

## 3. 100+ Contact Limit & Usability Stress Test

### Test Setup
To avoid touching your real browser `localStorage` data, we benchmarked the exact data structures, serialization, search/filtering loops, connection lookups, and force-directed physics loop at **100**, **250**, and **500** contacts across 8 groups, 30 organizations, 30 knowledge tags, and realistic relationship graphs (including an 18-connection hub node).

### Measured Benchmark Results

| Metric | 100 Contacts / 180 Links | 250 Contacts / 450 Links | 500 Contacts / 900 Links |
| --- | ---: | ---: | ---: |
| JSON size (no photos) | **88.2 KB** | 222.1 KB | 445.2 KB |
| JSON size (with 400×400 JPEG photos, ~30 KB base64 each) | **2.95 MB** | **7.38 MB (Exceeds 5 MB!)** | **14.76 MB (Exceeds 5 MB!)** |
| `%` of standard 5 MB `localStorage` quota (with photos) | **59.0%** | **147.6% (FAILS)** | **295.2% (FAILS)** |
| `JSON.stringify` save time (no photos / with photos) | 0.76 ms / 3.85 ms | 0.69 ms / 10.45 ms | 1.34 ms / 16.05 ms |
| Full-text search filter (`displayedPeople`) | **0.55 ms** | **0.32 ms** | **0.38 ms** |
| Directory per-card `getConnectionsForPerson` loop | **7.77 ms** | 9.79 ms | 21.48 ms |
| Graph physics (220 frames / per-frame JS time) | 17.15 ms (0.078 ms/f) | 53.87 ms (0.245 ms/f) | 179.39 ms (0.815 ms/f) |
| Graph final bounding box spread | **2,604 × 8,470 px** | **13,822 × 14,812 px** | **16,680 × 31,301 px** |
| Graph overlapping node pairs (`< 68 px` apart) | **31 pairs** | **108 pairs** | **252 pairs** |

---

### What Held Up Great at 100+ Contacts
1. **Google-Style Home Dashboard + Live Suggestions**: Even with 500 contacts, opening Catalog-Ya remains completely calm. Searching takes **< 1 ms**, and capping live suggestions to the top 5 keeps the home screen instant and uncluttered.
2. **Favorites & Group Focus**: Viewing Favorites (~10–15 people) or a single Group (~15–25 people) keeps the 1-card-per-row portrait feed scannable and fast.
3. **Searchable Person Picker (Link Person)**: Capping picker results to 30 and filtering by name/company/skill scales effortlessly to hundreds of contacts without dropdown lag.
4. **LinkedIn Same-Company Auto-Linker**: Built-in guard (`members.length <= 12`) prevents giant employers from generating thousands of noisy edges.

---

### Bottlenecks & Usability Limits Found (Prioritized)

#### 1. CRITICAL — `localStorage` 5 MB Quota Wall with Face Photos (~165 contacts)
- **Cause**: Each uploaded 400×400 portrait is stored inline as a base64 JPEG (~25–35 KB). At ~165 contacts with photos, `localStorage.setItem` hits the browser's 5 MB quota and throws `QuotaExceededError` (currently caught and logged in `storage.ts`, which would silently stop saving new changes).
- **Recommended Fix**:
  - Migrate storage from `localStorage` to **IndexedDB** (supports hundreds of MBs to GBs locally and runs asynchronously so saves never block typing/clicks), OR store compressed photo `Blob`s in IndexedDB while keeping lightweight JSON metadata in `localStorage`.
  - Add a visible toast warning if a save ever fails, so data loss can never happen silently.

#### 2. HIGH — Relationship Graph Explosion & Overlap at 100+ Nodes
- **Cause**:
  - In `RelationshipGraph.tsx`, repulsion (`24000 / distSq`) has no upper force cap, so nearby nodes launch outward to a **2,604 × 8,470 px** canvas at 100 nodes (pushing most nodes off-screen), while tightly linked clusters still leave **31 overlapping node pairs**.
  - Re-rendering 100+ SVG `<g>` nodes and 180+ `<line>` edges 60 times/sec via `setTick` adds heavy SVG DOM churn on slower laptops/phones.
- **Recommended Fix**:
  - Clamp per-pair repulsion force (e.g. `Math.min(force, 10)`) and add a gentle collision-separation pass (`minDist = 80px`).
  - Add an **"Auto-fit"** camera calculation once the layout settles so all visible nodes frame cleanly inside the viewport.
  - When `people.length > 40`, default the Graph view to **Favorites / selected Group / 2-hop ego-network** with a toggle for "Show entire network".

#### 3. MEDIUM — O(N · (N + E)) Connection Lookup on Every Directory Render
- **Cause**: In `App.tsx`, `displayedPeople.map(...)` calls `getConnectionsForPerson(person.id, db.people, db.relationships)` inside the render loop for each card, allocating a new `Map(people)` and scanning all `relationships` `N` times per render (~8 ms at 100 contacts, ~21 ms at 500 contacts).
- **Recommended Fix**: Precompute a `connectionsByPersonId: Map<string, ResolvedConnection[]>` once inside a single `useMemo` (`O(N + E)` — reduces lookup overhead by ~50–100×).

#### 4. MEDIUM — Categorized Filter Card Vertical Overflow
- **Cause**: With 30+ organizations and 30+ knowledge tags, toggling **Filters** renders every chip at once without a `max-height` or per-category cap, making the Filter Card tall enough to push results off-screen.
- **Recommended Fix**: Give `.filter-card-sections` a `max-height: 320px; overflow-y: auto` (and/or show top 8 chips per category with a `"Show all"` toggle).

#### 5. LOW — Long Vertical Scroll in `All People` (1-per-row)
- **Cause**: At 100+ contacts, `All People` renders ~33,000 px of vertical cards at once.
- **Recommended Fix**: Render the first 25 cards with a clean **"Load 25 more"** button (or infinite scroll) when viewing `All People` with >30 contacts.

---

## 4. Roadmap for Future Versions
- **IndexedDB Photo & Data Storage** (unlocks 1,000+ contacts with full-resolution portraits).
- **Google Drive Backup & Restore** (`drive.file` OAuth scope for effortless cross-device sync).
- **Name & Face Recall Mode** (flashcard review before meetings/events).
- **Cloud / Team Sync** (swap `src/lib/storage.ts` repository to Supabase/Postgres for multi-user business workspaces).
