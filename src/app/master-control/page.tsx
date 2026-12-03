@import "tailwindcss";
:root {
--clinic-canvas: #f7f9f8;
--clinic-card: #ffffff;
--clinic-subtle: #f1f5f4;
--clinic-border: #e2e8f0;
--clinic-ink: #0f172a;
--clinic-secondary: #475569;
--clinic-muted: #94a3b8;
}
.dark {
--clinic-canvas: #0b1220;
--clinic-card: #111827;
--clinic-subtle: #1e293b;
--clinic-border: #1f2937;
--clinic-ink: #f8fafc;
--clinic-secondary: #cbd5e1;
--clinic-muted: #64748b;
}
.bg-clinic-canvas {
background-color: var(--clinic-canvas);
}
.bg-clinic-card {
background-color: var(--clinic-card);
}
.bg-clinic-subtle {
background-color: var(--clinic-subtle);
}
.border-clinic-border {
border-color: var(--clinic-border);
}
.text-clinic-ink {
color: var(--clinic-ink);
}
.text-clinic-secondary {
color: var(--clinic-secondary);
}
.text-clinic-muted {
color: var(--clinic-muted);
}
.shadow-clinical {
box-shadow: 0 1px 3px 0 rgb(15 23 42 / 0.04), 0 1px 2px -1px rgb(15 23 42 / 0.03);
}
.logos-input {
border-radius: 0.75rem;
border: 1px solid var(--clinic-border);
background-color: var(--clinic-subtle);
padding: 0.5rem 0.75rem;
font-size: 0.75rem;
color: var(--clinic-ink);
transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.logos-input:focus {
outline: none;
border-color: #0d9488;
box-shadow: 0 0 0 3px rgb(13 148 136 / 0.15);
}
@media print {
.no-print {
display: none !important;
}
body {
background: #ffffff !important;
color: #000000 !important;
}
}
