# Design System: MES AI ChatBot

## 1. Visual Theme & Atmosphere

An airy, restrained enterprise workspace with a calm slate foundation and a focused indigo-to-violet action color. The interface uses generous open space, translucent white surfaces, soft borders, and rounded geometry to make account and work screens feel approachable without losing their utilitarian clarity. Light mode is the clearest reference; dark mode keeps the same hierarchy on deep navy-slate surfaces.

The product has three recurring moods built from the same vocabulary:

- **Account flows** (`/login`, `/reset-pw`, `/reset-pw/success`): a single centered card floating on a pale canvas — quiet, focused, and calm.
- **Chat workspace** (`/` and `/chat/[chatId]`): a three-column workspace of chat history, conversation, and profile/file panels. Both routes share the same shell; moving between conversations swaps only the center conversation panel while the side panels stay in place, so the workspace feels continuous rather than page-by-page.
- **Admin console** (`/admin`): a denser, document-like management view with a sticky header and stacked full-width sections for company selection, company files, and employees. It keeps the same soft cards and indigo accents but trades the floating workspace for an orderly, scrollable column.

## 2. Color Palette & Roles

### Core surfaces and text

- **Cool Mist Canvas** (`#F1F5F9`): outer light-mode backdrop, often blended with a faint indigo tint toward the center and a pale slate edge.
- **Paper White** (`#FFFFFF`): primary cards and modal surfaces; forms and workspace panels use a slightly translucent white treatment (`90–95%`).
- **Deep Ink Slate** (`#0F172A`): primary text and the main dark-surface family.
- **Muted Slate** (`#64748B`): supporting copy, secondary labels, and low-emphasis details.
- **Soft Slate Border** (`#E2E8F0`): card and input outlines; many surfaces use reduced opacity for a quieter edge.
- **Input Mist** (`#F8FAFC`): resting input background in light mode, and the soft tint behind nested list items.

### Accent and state colors

- **Focused Indigo** (`#4F46E5`): primary action gradient start, solid confirm/send buttons, focus border, selected states, and active icons.
- **Violet Accent** (`#7C3AED`): primary action gradient end, adding a small amount of energy to key actions; avatars blend toward a lighter violet (`#8B5CF6`).
- **Pale Indigo Wash** (`#EEF2FF`): subtle highlighted and selected backgrounds, icon tiles, and success feedback banners.
- **Deep Night Canvas** (`#090D16`): dark-mode page background.
- **Night Slate Surface** (`#0F172A`): dark cards and modal surfaces; inputs and nested regions step up to slate (`#1E293B`).
- **Dark Slate Border** (`#1E293B`): dark-mode card outlines; controls may use the next lighter slate (`#334155`) for definition.
- **Soft Rose** (`#E11D48`): destructive or logout actions and error feedback, paired with a pale rose background (`#FFF1F2`) when the action or message is secondary.
- **Warm Amber Caution** (`#D97706` on `#FFFBEB`): warning icon tiles in confirmation dialogs, such as duplicate-file notices.
- **Fresh Emerald Tag** (`#047857` on `#D1FAE5`): small identity tags that mark the current user in a list.

### Overlays

- **Dimmed Night Scrim** (`#020617` at 60%, softly blurred): the backdrop behind every modal dialog.
- **Ink Toast Surface** (`#0F172A`; deep indigo `#1E1B4B` in dark mode): floating notification banners, outlined with a faint indigo edge.

Color utilities with alpha (such as white at 90–95%, slate borders at 80%, or indigo focus rings at 15–20%) are overlays on their respective surfaces; preserve that translucent quality instead of treating them as opaque palette swatches.

## 3. Typography Rules

Use **Pretendard GOV** with a generic sans-serif fallback. The global letter spacing is slightly tight (`-0.015em`), giving Korean and Latin UI copy a compact, polished rhythm.

- Page and modal titles are compact and strong: typically 24px extra-bold with tight tracking on account cards, 18px bold in settings headers, and 18–20px extra-bold for admin section headings.
- The empty chat welcome is the only large display moment: a 30–36px extra-bold headline above a short muted description.
- Panel headings and primary labels use bold or semibold weights to establish hierarchy without large type jumps.
- Conversation text is 14px with relaxed line height. Field labels and helper text are intentionally small (about 12px); timestamps, counts, and tiny badges drop to 10–11px.
- Secondary descriptions use muted slate and short line lengths. Avoid adding decorative display typography to otherwise functional screens.

## 4. Component Stylings

* **Buttons:** Primary actions use a left-to-right indigo-to-violet gradient (`#4F46E5` → `#7C3AED`), white semibold or bold text, gently rounded corners (about 12px on form and admin actions, 16px on dashboard actions), and a soft indigo shadow. Hover shifts the gradient slightly lighter; pressed states may scale down very subtly. Compact confirmations inside dialogs, the chat send button, and recovery links use a solid Focused Indigo fill instead of the gradient. Secondary actions are either a pale slate fill or a white outlined button with a thin slate border (including square icon-only refresh buttons). Destructive actions use rose sparingly, usually as a pale rose chip with rose text.
* **Cards/Containers:** Account cards are centered, medium-width (`max-width: 28rem`) with generous padding, a large 24px radius, a fine border, and a diffused shadow; result screens such as the password-reset confirmation reuse the same card with a full-width gradient action. Workspace panels use the same rounded, bordered, translucent surface with lighter shadows. Admin sections are opaque white cards with a 24px radius, a header band separated by a fine rule (sometimes washed with a faint indigo-to-violet tint), and clipped contents.
* **Selectable cards:** Choices in a grid (such as company selection) rest on a pale slate tint with a thin border; hover lifts them to white with an indigo-tinted edge. The selected card gains an indigo border, a pale indigo fill, a soft indigo ring, and a solid indigo icon tile.
* **Expandable rows:** List rows that reveal details sit in a 16px-radius bordered container. The row header stays on a white surface with a chevron, avatar, name, and badges; the expanded body drops onto a slate-tinted panel beneath a fine divider.
* **Inputs/Forms:** Account inputs are full-width, about 56px high, with a pale slate fill, thin slate border, 12px corner radius, and compact leading icon. Labels sit just above each field. Focus changes the border to indigo and adds a faint indigo ring; dark mode raises the input surface to slate without changing the hierarchy. Search fields in the admin console follow the same language at a compact height (about 40px), with a leading magnifier and a trailing clear button.
* **Dialogs:** Every dialog sits on the dimmed, blurred night scrim with a 24px radius and a strong shadow. Confirmation dialogs are narrow (`max-width: 24rem`) and centered: a tinted icon tile, a bold title, a short muted explanation, and a full-width action. Form dialogs are a step wider (`max-width: 28rem`); Settings is the widest (`max-width: 32rem`) with a distinct header and scrollable body.
* **Feedback and notifications:** Inline feedback banners span the content width as 16px-radius strips with a dismiss button — pale indigo for success, pale rose for errors. Background reply notifications appear as a floating toast in the top-right corner on the dark ink surface, led by a small solid indigo icon tile.
* **State screens:** Loading uses a small spinning indigo indicator or a gentle pulse above muted text. Empty states show a faded outline icon and a short muted line, optionally inside a dashed-border well. A not-found panel centers a slate icon tile, an extra-bold title, a muted explanation, and a solid indigo recovery action.
* **Icon treatments:** Use simple outline icons in muted slate for field affordances. Settings, file, and account icons sit in small pale-indigo tiles with indigo foregrounds; brand-level marks (admin header, password reset) use a gradient tile with a white icon. Keep icons subordinate to labels.
* **Avatars:** Circular indigo-to-violet gradient discs with a white initial and a soft indigo shadow.
* **Settings rows and badges:** Group settings in softly tinted, 16px-radius sections with thin borders. Interactive rows use smaller rounded corners and subtle surface changes on hover. Count badges are pills; role and identity tags are softly rounded chips — pale indigo for elevated roles, pale slate for standard roles, and emerald for "you."
* **Conversation surfaces:** Message bubbles are 16px-rounded and differentiated by alignment and fill. User messages reuse the primary indigo-violet gradient; assistant content remains on a quiet slate surface with a fine border. Suggested prompts are small slate chips that tint indigo on hover, and the composer is a single rounded bar with an attachment button beside it.

## 5. Layout Principles

Center account flows in the viewport and keep them within a readable medium-width column. Use consistent internal padding (32–40px on larger form cards), about 16px between form fields, and a little more separation between the title area, form, and footer links. Let the pale gradient canvas remain visible around the card.

Settings uses a centered overlay dialog with viewport padding, a distinct header separated by a fine rule, and a vertically scrollable body. Sections have clear breathing room and their own grouped surfaces. When opened as its own route, it floats on the same pale gradient canvas as the account flows.

The chat workspace is a full-height, padded three-column layout: a fixed-width conversation sidebar, a flexible conversation panel, and a fixed-width rail holding the profile card above the file list, separated by even 20px gaps. `/` and `/chat/[chatId]` share this shell; only the center panel changes, and its loading and not-found states occupy that same center slot. While the page first loads, a matching skeleton of three pulsing panels holds the layout. At narrower widths the current implementation can squeeze the center column, so choose an explicit responsive adaptation when designing a new screen rather than copying that squeeze.

The admin console uses a sticky, translucent white header (about 64px tall) with a back action, a gradient brand tile, and the signed-in user's name and role pill. Below it, content sits in a centered column (`max-width: 72rem`) with responsive side padding and about 32px between sections. Grids inside sections step from one column on phones to two or three on wider screens; long lists scroll within their section instead of stretching the page.

## Evidence & Scope

This system was synthesized from the current App Router implementations of `/`, `/chat/[chatId]` (including its loading and not-found states), `/login`, `/settings`, `/reset-pw` (both the email-request form and the token-based reset form), `/reset-pw/success`, and `/admin`, along with the shared dashboard and admin components they render. This revision is based on the source code only; rendered states were not re-checked in a browser. No Stitch project or Stitch tools were available in this workspace, so the repository served as the source material.
