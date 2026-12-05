# Repository Agent Instructions

This repository houses a reproducible workflow for turning architectural floor-plan PDFs into calibrated 3D models and a standalone, offline **Three.js 3D Web Viewer & Interactive Layout Editor**.

---

## Primary Skill Entrypoint

Whenever a user supplies a floor-plan PDF (`<FLOORPLAN_PDF>`) or asks to generate, update, or verify a 3D house model, furniture layout, or offline Three.js viewer, load and follow:

- **Skill Guide:** [`.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md)
- **Data Contract & Python Direct Exporter:** [`.agent/skills/floorplan-pdf-to-3d-web-viewer/references/data_schema.md`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/references/data_schema.md)
- **Offline Three.js Web Viewer Specification:** [`.agent/skills/floorplan-pdf-to-3d-web-viewer/references/web_viewer_spec.md`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/references/web_viewer_spec.md)
- **Verification & Pitfalls Checklist:** [`.agent/skills/floorplan-pdf-to-3d-web-viewer/references/verification_checklist.md`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/references/verification_checklist.md)

These instructions are IDE-agnostic and apply across **Antigravity**, **Cursor**, **Claude Code**, **Codex**, and **Windsurf**.

---

## Repository Layout

```text
<PROJECT_DIR>/
├── AGENTS.md                                      # Cross-IDE agent entrypoint
├── README.md                                      # Project overview, gallery & usage docs
├── index.html                                     # Root redirect to ./web/ (GitHub Pages)
├── .nojekyll                                      # Disables Jekyll processing on GitHub Pages
├── .gitignore                                     # Excludes *.pdf, .DS_Store, scratch/
├── .agent/skills/floorplan-pdf-to-3d-web-viewer/  # Reusable skill & technical reference specs
├── docs/                                          # Clean rendered PNG previews for README gallery
├── home_model.stl                                 # Grounded Z-up 3D-printable STL model
└── web/
    ├── index.html                                 # Standalone offline Three.js viewer & layout editor
    ├── model_data.js                              # Exported window.MODEL_DATA (layers, furnitureItems, wallBoxes)
    └── three.min.js                               # Local UMD Three.js bundle (zero CDN dependency)
```

---

## Modeling & Export Workflow

Generate `web/model_data.js` directly in Python from calibrated floor-plan coordinates using the `ModelExporter` helper in [`data_schema.md`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/references/data_schema.md), then serve and edit everything in the standalone offline Three.js web app [`web/index.html`](./web/index.html) (`zero` desktop CAD software required).

---

## Mandatory Privacy, Quality & Verification Rules

- **Strict Privacy Hygiene:** NEVER commit or embed street addresses, city/town names, ZIP codes, job/parcel numbers, homeowner names, local usernames, or absolute local volume/home paths in tracked code, `web/model_data.js`, JSON layout formats, STL headers, screenshots, or documentation. Use generic names (`Home_Existing`, `Home_Proposed`, `Home_Furniture`, `home3d-layout-v1`).
- **Mac TCC Workaround:** Copy `<FLOORPLAN_PDF>` inside `<PROJECT_DIR>` before running Ghostscript or Python scanning scripts; never point automated tools directly at `$HOME/Downloads`.
- **Offline Compatibility:** `web/index.html` must work offline over `file://`, `localhost`, and GitHub Pages with zero external CDN dependencies and `Blob` + `<a download>` downloads (never `showSaveFilePicker`).
- **Pre-Delivery Checks:** Before finishing any task, verify every functional item (0 console errors, wall collision/snapping, `+36"` countertop drop/drag, collapsible sidebar, room camera cycling, JSON save/open, binary STL `minZ === 0.0`) and run the privacy `grep` audit in [`verification_checklist.md`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/references/verification_checklist.md).
