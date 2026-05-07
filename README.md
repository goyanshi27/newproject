# Executive Market Overview Dashboard

A premium Bloomberg / Power BI style executive dashboard built with pure HTML, CSS, and JavaScript.

## Quick Start (Local)

```bash
# Option 1 — Python (no install needed)
python -m http.server 8080
# Open http://localhost:8080

# Option 2 — Node.js
npx serve .
# Open http://localhost:3000

# Option 3 — VS Code
# Install "Live Server" extension → right-click index.html → Open with Live Server
```

## GitHub Pages Deployment

1. Push this folder to a GitHub repository
2. Go to **Settings → Pages**
3. Set source to **main branch / root**
4. Your dashboard is live at `https://<username>.github.io/<repo>/`

## Features

- Dark luxury finance theme with glassmorphism cards
- 6 KPI cards with animated sparklines
- Sector donut chart, analyst ratings bars, index trend lines
- Top/bottom performers horizontal bar charts
- Weekly return heatmap
- Sector returns chart
- Searchable companies table with signal ratings
- Upload CSV / Excel to replace company data
- Snapshot (PNG), PDF report, CSV export
- Screen recording
- Theme switcher (dark / light)
- Animated loading skeleton
- Fully responsive

## File Structure

```
├── index.html    — Main dashboard
├── style.css     — All styles
├── script.js     — Charts, interactions, exports
├── data.json     — Sample market data
└── README.md
```

## CSV Import Format

| ticker | name | sector | return | marketCap |
|--------|------|--------|--------|-----------|
| AAPL | Apple Inc | Technology | 18.4 | 3.0 |
