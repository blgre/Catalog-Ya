<div align="center">
  <img src="public/logo.png" alt="Catalog-Ya Logo" width="120" />
  <h1>Catalog-Ya</h1>
  <p><strong>Remember names, faces, what people know, and who knows whom — privately on your own device.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Tauri-v2-FFC131?style=for-the-badge&logo=tauri&logoColor=black" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 18" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Local--First-100%25%20Private-22C55E?style=for-the-badge" alt="Local-First" />
    <img src="https://img.shields.io/badge/Desktop%20Binary-~4.4%20MB-FF7A59?style=for-the-badge" alt="~4.4 MB Desktop Binary" />
  </p>

  <p>
    <a href="#-features">Features</a> •
    <a href="#-screenshots">Screenshots</a> •
    <a href="#-getting-started">Getting Started</a> •
    <a href="#-desktop-app-low-ram">Desktop App</a> •
    <a href="#-import--backup">Import & Backup</a> •
    <a href="#-tech-stack">Tech Stack</a>
  </p>
</div>

<br />

<p align="center">
  <img src="docs/screenshots/home.png" alt="Catalog-Ya Home Dashboard" width="900" />
</p>

---

## What is Catalog-Ya?

**Catalog-Ya** is a calm, local-first personal and business **Person Database** built to help you remember the people in your life without turning into a bloated spreadsheet or noisy enterprise CRM.

Instead of drowning you in tables, Catalog-Ya focuses on four things that actually matter:

1. **Faces & Names** — Large, clear portrait cards (one per row) so you recognize people at a glance.
2. **What They Know** — Searchable skills, expertise tags, companies, roles, and personal notes.
3. **Who Knows Whom** — Link people together with awareness & closeness levels (**Cognizant**, **Acquaintance**, **Knows Well**, **Close**, **Inner Circle**) and **Mutual** vs. **One-way** connections.
4. **Zero Overwhelm** — Start from a clean, search-first Home dashboard with customizable color folders and drag-and-drop **Super Groups**.

---

## ✨ Features

| Category | Highlights |
| --- | --- |
| **Calm Home Dashboard** | Search-first landing screen with instant live suggestion cards, **13-color customizable folders**, and drag-and-drop **Super Groups** to organize circles neatly. |
| **Portrait-First People Feed** | 1-card-per-row layout with large portraits, favorite stars, knowledge pills, linked people avatars, and a toggleable categorized **Filter Card**. Automatically virtualized for smooth 60 FPS scrolling even at 5,000+ contacts. |
| **Interactive Relationship Graph** | HiDPI HTML5 `<canvas>` network graph with closeness-colored edges, one-way arrows, topic & closeness filters, cluster dragging (**Move Cluster** / `Alt+Drag`), multi-select to group, and **persistent saved layouts** (`Float32Array` binary snapshots). |
| **Import & Save As Backup** | Import contacts from **LinkedIn** (`Connections.csv`), **Facebook** (`your_friends.json`), or a **Catalog-Ya JSON backup**. Export anytime with a native **Save As** destination picker. |
| **100% Local-First Privacy** | Everything stays on your machine in **IndexedDB** (with portraits stored as compact binary JPEG blobs). No cloud accounts, no subscriptions, no telemetry. |
| **Ultra-Low-RAM Desktop App** | Built with **Tauri v2 (Rust + native WebView)** — compiles to a **~4.4 MB** binary and uses roughly **40–90 MB RAM** (a fraction of typical Electron apps). |

---

## 📸 Screenshots

### People Directory — Large Portraits & Categorized Filters
<p align="center">
  <img src="docs/screenshots/people.png" alt="Catalog-Ya People Directory" width="900" />
</p>

### Relationship Graph — Visualize Awareness & Closeness
<p align="center">
  <img src="docs/screenshots/graph.png" alt="Catalog-Ya Relationship Graph" width="900" />
</p>

---

## 🚀 Getting Started

### Prerequisites
- **[Node.js](https://nodejs.org/)** `v18+` and `npm`

### Run as a Web App

```bash
# 1. Clone the repository
git clone https://github.com/blgre/Catalog-Ya.git
cd Catalog-Ya

# 2. Install dependencies
npm install

# 3. Start the local dev server
npm run dev
```

Open **[http://127.0.0.1:5173/](http://127.0.0.1:5173/)** in your browser. Starter sample profiles are loaded automatically on first launch so you can explore right away (and clear them in one click whenever you're ready).

### Production Web Build

```bash
npm run build
npm run preview
```

---

## 🖥️ Desktop App (Low-RAM)

Catalog-Ya can be compiled into a lightweight native desktop application using **Tauri v2 (Rust)**.

### Additional Prerequisites
- **[Rust & Cargo](https://www.rust-lang.org/tools/install)** (`rustup`)
- **Linux system libraries** (macOS and Windows work out of the box):
  - **Arch / CachyOS**: `sudo pacman -S webkit2gtk-4.1 gtk3 libsoup3 librsvg openssl`
  - **Ubuntu / Debian**: `sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev librsvg2-dev libssl-dev`
  - **Fedora**: `sudo dnf install webkit2gtk4.1-devel gtk3-devel libsoup3-devel librsvg2-devel openssl-devel`

### Run or Build the Desktop App

```bash
# Run in desktop dev mode
npm run app:dev

# Build optimized native release binary (~4.4 MB)
npm run app:build
```

Your compiled binary will be ready at:
```text
src-tauri/target/release/catalog-ya
```

> **Tip — Moving data between Browser & Desktop:** The browser version and the native desktop app each keep their own isolated local storage. To copy your contacts over, click **Export** in one and **Import → Catalog-Ya JSON Backup** in the other.

---

## 📥 Import & Backup

Click **Import** or **Export** in the top navigation bar at any time:

- **LinkedIn**: Export `Connections.csv` from LinkedIn (*Settings & Privacy → Data privacy → Get a copy of your data → Connections*) and drop it into **Import → LinkedIn**. Includes deduplication, group tagging, and optional same-company auto-linking.
- **Facebook**: Export `your_friends.json` from Facebook's *Download Your Information* tool and load it via **Import → Facebook**.
- **Catalog-Ya JSON Backup**: Full portable backup including people, groups, super groups, custom folder colors, and relationships — with a native **Save As** dialog so you can choose where to store your backups.

---

## 🛠️ Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Lucide Icons
- **Storage**: Browser / WebView IndexedDB (`state` + binary JPEG `photos` Blob store) + compact `Float32Array` graph layout cache
- **Graph Engine**: Custom Retina/HiDPI HTML5 `<canvas>` force-directed renderer
- **Desktop Shell**: Tauri v2 (Rust + `tauri-plugin-dialog` for native Save As)

For architecture notes and 100–500 contact stress-test benchmarks, see [PROJECT_GUIDE.md](PROJECT_GUIDE.md).
