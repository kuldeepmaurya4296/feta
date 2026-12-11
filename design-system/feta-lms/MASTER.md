# FETA LMS — Master Design System

Generated with `ui-ux-pro-max`, `design-system`, and `brand` skill guidelines for **Fakhri eCommerce Training Academy (FETA)**.

## 1. Color & Semantic Tokens
| Token | Light | Dark | Usage |
| :--- | :--- | :--- | :--- |
| `--primary` | `#0d9488` | `#14b8a6` | Primary brand actions, active tabs, progress bars |
| `--accent` | `#ea580c` | `#f97316` | High-urgency cohort enrollment CTAs & badges |
| `--background` | `#ffffff` | `#070d18` | Page canvas |
| `--card` | `#ffffff` | `#0f172a` | Elevated surfaces & course cards |
| `--muted` | `#f1f5f9` | `#1e293b` | Secondary surfaces & table headers |
| `--border` | `#e2e8f0` | `#1e293b` | Hairline borders |
| `--ring` | `#0d9488` | `#14b8a6` | Keyboard `:focus-visible` outlines |

## 2. Accessibility & Motion Guardrails
- Global `:focus-visible` outline (`2px solid var(--ring)`).
- Global `@media (prefers-reduced-motion: reduce)` disables non-essential motion.
- All interactive controls maintain `>= 44×44px` tap targets on mobile (`375px`) and `4.5:1` text contrast.
