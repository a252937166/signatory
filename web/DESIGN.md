---
name: Signatory
description: A tUSD8 business payment account on QDay Aevum whose spending key is ML-DSA-65, drawn as a printed star atlas in two editions.
colors:
  field-ground: "#0b1428"
  field-ground-deep: "#070d1c"
  field-raised: "#101c38"
  field-rule: "#25365a"
  field-rule-strong: "#3d5282"
  field-edge: "#566ea3"
  field-text: "#f1eee4"
  field-text-2: "#bcc4d4"
  field-text-3: "#8b98b2"
  field-signal: "#f2573c"
  field-signal-strong: "#ff7458"
  field-on-signal: "#0b1428"
  field-amber: "#e9a94c"
  field-star: "#f1eee4"
  field-select: "rgb(242 87 60 / 0.38)"
  desk-ground: "#f2f4f7"
  desk-ground-deep: "#e5e8ee"
  desk-raised: "#fafbfd"
  desk-rule: "#cfd4db"
  desk-rule-strong: "#98a2b5"
  desk-edge: "#7d8aa4"
  desk-ink-hover: "#1b2d52"
  desk-text: "#0d1b33"
  desk-text-2: "#3f4b66"
  desk-text-3: "#5f6a85"
  desk-signal: "#c63a22"
  desk-signal-strong: "#a82d18"
  desk-on-signal: "#fafbfd"
  desk-amber: "#8a5d0e"
  desk-star: "#0d1b33"
  desk-select: "rgb(13 27 51 / 0.16)"
  desk-veil: "rgb(13 27 51 / 0.44)"
  qday-blue: "#0055ff"
  qday-white: "#ffffff"
typography:
  display:
    fontFamily: "Noto Serif Display, Iowan Old Style, Palatino Linotype, Georgia, serif"
    fontSize: "clamp(3.1rem, 6.3vw, 6rem)"
    fontWeight: 300
    lineHeight: 0.97
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Noto Serif Display, Iowan Old Style, Palatino Linotype, Georgia, serif"
    fontSize: "clamp(2.2rem, 3.9vw, 3.6rem)"
    fontWeight: 300
    lineHeight: 1.02
    letterSpacing: "-0.012em"
  heading:
    fontFamily: "Noto Serif Display, Iowan Old Style, Palatino Linotype, Georgia, serif"
    fontSize: "clamp(1.55rem, 2.1vw, 2rem)"
    fontWeight: 400
    lineHeight: 1.12
    letterSpacing: "-0.006em"
  name:
    fontFamily: "Noto Serif Display, Iowan Old Style, Palatino Linotype, Georgia, serif"
    fontSize: "25px"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "-0.012em"
  name-small:
    fontFamily: "Noto Serif Display, Iowan Old Style, Palatino Linotype, Georgia, serif"
    fontSize: "1.24rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.005em"
  lede:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.06rem, 1.25vw, 1.2rem)"
    fontWeight: 400
    lineHeight: 1.58
  body:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.6
    fontFeature: "\"ss01\" on"
  button:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.94rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.01em"
  legend:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.69rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0.15em"
  figure:
    fontFamily: "Fragment Mono, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "0.8em"
    fontWeight: 400
    letterSpacing: "-0.01em"
    fontFeature: "tabular-nums slashed-zero"
rounded:
  none: "0"
  focus: "1px"
  control: "2px"
  point: "50%"
spacing:
  frame: "clamp(12px, 1.6vw, 24px)"
  gutter: "clamp(20px, 4.2vw, 72px)"
  plate-top: "clamp(44px, 6.4vw, 104px)"
  plate-bottom: "clamp(14px, 1.6vw, 22px)"
  head-gap: "clamp(18px, 4.4vw, 80px)"
  action-gap: "12px"
  measure: "66ch"
components:
  button:
    backgroundColor: "transparent"
    textColor: "{colors.field-text}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "0 1.35em"
    height: "48px"
  button-hover:
    backgroundColor: "color-mix(in srgb, #f1eee4 7%, transparent)"
    textColor: "{colors.field-text}"
  button-primary:
    backgroundColor: "{colors.field-signal}"
    textColor: "{colors.field-on-signal}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "0 1.35em"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.field-signal-strong}"
    textColor: "{colors.field-on-signal}"
  button-primary-desk:
    backgroundColor: "{colors.desk-text}"
    textColor: "{colors.desk-raised}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "0 1.35em"
    height: "48px"
  button-primary-desk-hover:
    backgroundColor: "{colors.desk-ink-hover}"
    textColor: "{colors.desk-raised}"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.desk-signal}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "0 1.35em"
    height: "48px"
  button-small:
    backgroundColor: "transparent"
    textColor: "{colors.field-text}"
    rounded: "{rounded.control}"
    padding: "0 0.85em"
    height: "34px"
  plate:
    backgroundColor: "{colors.field-ground}"
    textColor: "{colors.field-text}"
    rounded: "{rounded.none}"
    padding: "clamp(44px, 6.4vw, 104px) clamp(20px, 4.2vw, 72px) clamp(14px, 1.6vw, 22px)"
  panel-desk:
    backgroundColor: "{colors.desk-raised}"
    textColor: "{colors.desk-text}"
    rounded: "{rounded.none}"
    padding: "22px clamp(16px, 2vw, 26px) 20px"
  legend-cartouche:
    backgroundColor: "{colors.field-ground}"
    textColor: "{colors.field-text-2}"
    rounded: "{rounded.none}"
    padding: "14px 16px 15px"
    width: "15.5rem"
  field-textarea:
    backgroundColor: "{colors.desk-raised}"
    textColor: "{colors.desk-text}"
    typography: "{typography.figure}"
    rounded: "{rounded.control}"
    padding: "12px 14px"
  check-mark:
    backgroundColor: "transparent"
    textColor: "{colors.desk-text-3}"
    rounded: "{rounded.control}"
    padding: "2px 8px 3px"
  reticle-readout:
    backgroundColor: "{colors.field-ground}"
    textColor: "{colors.field-signal}"
    rounded: "{rounded.control}"
    padding: "3px 8px 4px"
  nav-link:
    backgroundColor: "transparent"
    textColor: "{colors.field-text-2}"
    padding: "8px 0"
  instrument-panel:
    backgroundColor: "{colors.desk-raised}"
    textColor: "{colors.desk-text}"
    rounded: "{rounded.none}"
    padding: "20px clamp(14px, 2vw, 24px) 20px"
  field-input:
    backgroundColor: "{colors.desk-raised}"
    textColor: "{colors.desk-text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "48px"
  copy-control:
    backgroundColor: "transparent"
    textColor: "{colors.desk-text}"
    rounded: "{rounded.control}"
    padding: "0 0.75em"
    height: "28px"
  code-block:
    backgroundColor: "{colors.desk-raised}"
    textColor: "{colors.desk-text}"
    typography: "{typography.figure}"
    rounded: "{rounded.none}"
    padding: "14px 16px 16px"
  wallet-control:
    backgroundColor: "transparent"
    textColor: "{colors.desk-text}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "0 0.78em 0 0.42em"
    height: "34px"
  wallet-mark-tile:
    backgroundColor: "{colors.desk-raised}"
    textColor: "{colors.desk-text}"
    rounded: "{rounded.control}"
    size: "20px"
  wallet-panel:
    backgroundColor: "{colors.desk-raised}"
    textColor: "{colors.desk-text-2}"
    rounded: "{rounded.none}"
    padding: "18px 18px 16px"
    width: "min(22.5rem, calc(100vw - 2 * var(--gutter) - 2 * var(--frame)))"
  wallet-picker:
    backgroundColor: "{colors.desk-raised}"
    textColor: "{colors.desk-text}"
    rounded: "{rounded.none}"
    width: "min(30rem, calc(100vw - 2 * var(--frame)))"
  code-chip:
    backgroundColor: "{colors.desk-raised}"
    textColor: "{colors.desk-text}"
    rounded: "{rounded.control}"
    padding: "1px 5px 2px"
  imprint:
    backgroundColor: "transparent"
    textColor: "{colors.field-text-3}"
    padding: "0 0 0 clamp(12px, 1.4vw, 18px)"
    height: "24px"
  named-mark:
    backgroundColor: "transparent"
    textColor: "{colors.field-text}"
    size: "1.12em"
---

# Design System: Signatory

## Overview

**Creative North Star: "The Lattice Atlas"**

Signatory is drawn as a printed star atlas of one key. A two-dimensional lattice is charted as a sky; the account's key is one ringed point in it; the chain's own record is plotted as stars whose size is a measured quantity. The atlas comes in two editions that share every rule and differ only in ink. The field edition (landing, drill) is the chart at the eyepiece: indigo-navy ground, chalk points and lettering, fog-blue hairlines. The desk edition (the app, the record, the developers' guide) is the same chart printed navy on a cool white paper, for work and for reading.

Everything on a page is either a plate (a region inside a neatline), lettering on that plate, or a mark on the chart. Importance is carried by a point's diameter on a fixed ramp, state by the ring around a point, and structure by 1px rules. There are no shadows, no glass, no glow and no gradient text anywhere in the build; depth is two tones of ground and a hairline. Density follows the edition: the field edition gives one claim a whole plate, the desk edition sets ruled panels and tables at working density.

Motion is the atlas's own and nothing else, and it comes in five kinds. **Drift:** the field moves at constant speed along a small circle (radius 8px, one turn in 150 seconds) and never reverses. **Plotting:** a chart is drawn in the order it means. The hero plate is plotted on arrival, in about 1.6 seconds, once: rules are ruled outward from the key over 1.0s, points come out behind them by distance and magnitude (brightest first), the key's two rings are drawn and the key is named, then the neatline's ticks and coordinates are lettered; the claim settles onto the chart beside it (0.9s, 16px rise, three children 0.09s apart). A figure further down waits undrawn only if it was below the fold when the page arrived, and is drawn once when first seen; a figure already on screen stays complete. **Change:** what changes is shown changing. Balances ease a disc's radius, a token travels along a flow line when its transaction is mined, figures count to their new value, the block number's digits roll, rings are drawn along their stroke, and a row whose state changed is washed in the annotation ink for a moment. **Work:** a ring drawn again and again, or dashes advancing along a line, for exactly as long as a transaction is in flight. **Answer:** charts answer the pointer, as an instrument on the hero and as a readout or a pairing of mark and row elsewhere.

There are two easing tokens. What arrives or is drawn settles on `--ease` (`cubic-bezier(0.16, 1, 0.3, 1)`). What is carried along a line (the drill's token, the call path's dot) sets off and lands on `--travel` (`cubic-bezier(0.5, 0, 0.2, 1)`). Drift and advancing dashes are constant speed. Nothing pulses, spins, grows for attention or glows. With reduced motion every duration and every delay is removed, so nothing waits through a stagger: the plate and the figures are complete at once, staggered marks cut in together, counters jump, there is no eyepiece and no self-running preview, and the reticle and the readouts still answer the pointer.

**Key Characteristics:**
- Two editions of one chart, switched by a single class on the page shell; components name roles, never hues.
- Plates with a 1px neatline and a small ringed node at each corner; no shadow, no radius.
- An engraved serif italic for names and headlines, a grotesque for reading and pressing, a monospace for measurements.
- Dot diameter is importance or quantity; rings are state; one signal ink is kept for the object under the eye and for refusals.
- Lettering is given room on the chart: points dim around it, and rules and points are left out of its box.
- Every chart is a real quantity (gas, balance, lattice coordinates) and says what its size encodes in the plate's caption.
- Two marks that are not the atlas's own, QDay's logo and the token's mark, are shown in their owners' colours wherever the network or the money is named.

## Colors

Two ink sets over one role vocabulary: a night chart and its cool-white print, each with a chalk or navy text ramp, one red-orange signal and one amber annotation ink.

### Primary
- **Night-vision Red-orange** (`field-signal`, hover `field-signal-strong`; desk print `desk-signal`, `desk-signal-strong`): the object under the eye and every refusal. In the field edition it also fills the principal action. It draws the pointer's reticle and its readout, refusal rings and refused flow lines, "Stopped" and "refused" states, error notices, the destructive button, the current page's underline in the navigation, and the ring in the brand mark. Text set on a signal fill uses `field-on-signal` (the ground itself).

### Secondary
- **Annotation Amber** (`field-amber`; desk print `desk-amber`): the cartographer's second ink. Rings that mark the account's key and any transaction containing a signature check, legend heads, step numerals on charts, the key hash beside the key, and the focus outline on both editions.

### Neutral
- **Chart Indigo** (`field-ground`): the plate. **Margin Indigo** (`field-ground-deep`): the page behind the plates, visible as the frame between them. **Lifted Indigo** (`field-raised`): reserved raised tone; the field edition's own plates and cartouches sit on the ground tone.
- **Chalk** (`field-text`, `field-star`): headlines, names, pressed labels, and every star. **Fog** (`field-text-2`): running prose and ledes. **Dusk** (`field-text-3`): captions, notes, table heads, coordinate labels and ticks.
- **Graticule** (`field-rule`): plate neatlines, table rules, coordinate lines of the lattice. **Graticule Strong** (`field-rule-strong`): dotted leaders, corner nodes, default link underlines, chip and notice borders. **Field Edge** (`field-edge`): the boundary of anything pressed or typed in.
- **Cool Paper** (`desk-ground`): the desk sheet. **Paper Margin** (`desk-ground-deep`): the page behind it, and still placeholders for figures being read. **Fresh Sheet** (`desk-raised`): panels, the account rail, notices, code blocks, input fields.
- **Atlas Navy** (`desk-text`, `desk-star`): text, stars and the principal action on the desk. **Slate** (`desk-text-2`), **Pencil** (`desk-text-3`): prose and notes. **Paper Rule** (`desk-rule`), **Paper Rule Strong** (`desk-rule-strong`), **Paper Edge** (`desk-edge`): the same three line roles. **Ink Hover** (`desk-ink-hover`): the principal action's hover on the desk, one step lighter than the ink.
- **Selection** (`field-select`, `desk-select`): a signal wash on the field, an ink wash on the desk.
- **Veil** (`desk-veil`): the desk ink at 44%, flat, laid over the page behind the build's one dialog.

### Named Rules
**The Role Rule.** Components refer to `--ground`, `--raised`, `--rule`, `--rule-strong`, `--edge`, `--text`, `--text-2`, `--text-3`, `--signal`, `--amber`, `--star`; the `.desk` class on the page shell reprints all of them. A new surface picks an edition, never a colour.

**The Cool Paper Rule.** The desk edition's paper is a cool white: blue is the highest channel in the ground, the margin and the raised sheet. It is the night chart printed, so it leans toward the chart's indigo and never toward cream.

**The One Signal Rule.** Signal ink means "this is the object you are pointing at" or "this was refused", and nothing else; a mark in transit or a step in a sequence takes the annotation ink. On the desk the principal action is navy ink, so that red there means a refusal or a stop and nothing else.

**The Edge Rule.** Whatever can be pressed or typed in is bounded by the edge tone, which holds at least 3:1 against both the ground and the raised tone of its edition. The strong rule tone is for rules, leaders, corner nodes and underlines, and never bounds a control. A sheet laid over the page (the wallet panel, the list of wallets and its corner nodes) is bounded by the edge tone too, since it has no shadow to separate it.

**The Amber Is Annotation Rule.** Amber marks and labels; it never fills a control and never carries running text. Its one use as a ground is a momentary wash (20 to 24%, fading over about two seconds) behind a row that has just changed or a step just arrived at, and a verdict mark is stamped in amber before it takes its own ink.

**The Named Mark Rule.** A third-party wallet's mark appears only where that wallet is being named: a row of the list of wallets, the wallet control and its panel, and the choice's cell once a wallet is connected. It is never decoration on a first screen. Its colours are its own and are not part of this palette, so it always sits in a ruled tile.

**The Borrowed Marks Rule.** QDay's logo and the token's mark are not this atlas's ink, and each keeps the colours its owner publishes. The logo is printed in one of QDay's two published colours: white (`qday-white`) on the field edition, QDay's blue (`qday-blue`) on the desk. Its round icon is a disc of that blue with the ring in white, on both editions. The token's mark is the gold and silver shield QDay's portal shows for USD8, the file unchanged; tUSD8 has no mark of its own. Neither is recoloured, redrawn, outlined or set in a tile, and QDay's blue is used for nothing of ours.

**The Network And Money Rule.** The network and the token are named on every screen, so their marks are too, and always beside the name they belong to. QDay's logo is the imprint beside the wordmark on every page and in the footer's colophon. The round icon stands before the network's name in a sentence, in the environment line and in the wallet panel. The token's mark stands before the token's name: in the first sentence of each page, on a balance, in the receipt, at the head of a column of amounts, and in every sentence that states an amount. A mark is never decoration and never stands alone, with one exception: on a narrow header the imprint is the logo's ring, and its words stay for a screen reader.

**The Ruled Header Rule.** Nothing in the header is filled. "Try the guided payment demo" and the wallet control are ruled in every state, so the fill stays with the action the page itself is asking for.

**The Seen Before Said Rule.** A state is named only once the chain has shown it. A bill is "Paid" when tUSD8's own record of the transfer has been read and "Canceled" when its record of a cancellation has; until then it is "Closed", in the second tone with a ring being drawn. An attempt to alter a payment counts as refused only when a contract reverted after the payment as approved was accepted; a network that did not answer, or a wallet that would not sign, is said in the second tone as having tested nothing, and never in the signal ink. A sent transaction is "pending" until a receipt says otherwise, and a check that cannot reach Aevum is an unknown, never a failure.

## Typography

**Display Font:** Noto Serif Display, italic and roman, weights 300, 400, 500 (with Iowan Old Style, Palatino Linotype, Georgia, serif)
**Body Font:** Schibsted Grotesk, weights 400 to 700 (with ui-sans-serif, system-ui, sans-serif)
**Label/Mono Font:** Fragment Mono, weight 400 (with ui-monospace, SF Mono, Menlo, monospace)

All three are loaded with `next/font` from Google Fonts and are licensed under the SIL Open Font License 1.1. No other typeface ships.

**Character:** A high-contrast engraved italic names things, the way a star chart letters its objects; a plain grotesque with its `ss01` alternates explains them; a monospace states what was measured. The three never trade jobs.

### Hierarchy
- **Display** (italic 300, `clamp(3.1rem, 6.3vw, 6rem)`, line-height 0.97, -0.02em): the h1 of the drill page, a short line at full size (about 91px on two lines at 1440 wide). The landing's h1 names the product in full, so it is set a size down in the same cut: `clamp(2.3rem, 4.5vw, 4rem)`, line-height 1, 64px on two lines at 1440 wide in a 45rem column.
- **Title** (italic 300, `clamp(2.2rem, 3.9vw, 3.6rem)`, 1.02): each plate's h2, and the h1 of desk-edition pages. Held to 12 to 18ch.
- **Heading** (italic 400, `clamp(1.55rem, 2.1vw, 2rem)`, 1.12): section and panel heads on the desk; in the record a heading sits on a 1px ink rule.
- **Name** (italic 400 at 25px and above; italic 500 from 24px down to about 16px): object names on charts, the wordmark (1.62rem), index and table row names (1.1 to 1.5rem), figure-caption leads (1.38rem), plate numbers in captions (1.02rem).
- **Lede** (sans 400, `clamp(1.06rem, 1.25vw, 1.2rem)`, 1.58, max 46ch): the sentence beside a headline, in the second text tone.
- **Body** (sans 400, 17px, 1.6, `ss01`; prose max 66ch, drawn in to 58ch when set smaller): reading text. Supporting text steps down through 0.98, 0.94, 0.9 and 0.86rem; captions and fine print are 0.82 to 0.86rem in the third tone. Emphasis inside prose is weight 600 in the first tone.
- **Legend** (sans 600, 0.69rem, 0.15em, uppercase, 1.3): legend heads and table column heads; amber by default, third tone when quiet. Chart notes under an object's name use the same cut at 10.5 to 12px.
- **Figure** (mono 400, 0.8em of its context, tabular slashed-zero figures, -0.01em): hashes, addresses, blocks, gas. Numeric table columns are right-aligned in the same face at 0.9em.
- **Balance** (serif roman, tabular lining figures, then the token's mark standing on the figure's baseline and the token's name in the sans): money shown as a quantity: Light (300) at 3.1rem in the app's account rail, with a 26px mark and the name at 1rem and 600 in the text ink; regular (400) at 27px beside each treasury in the drill, with an 18px mark and the name at 11px, 600 and 0.1em in the second tone (12px in the narrow drawing).

### Named Rules
**The Weight Follows Size Rule.** The italic is a display cut with hairline strokes, so its weight is set by its size: Light (300) at display sizes only: h1, h2 (display and title) and the app's large balance figure. Regular (400) from about 25px, medium (500) at 24px and below. A small name or figure never inherits a headline's weight.

**The Three Voices Rule.** Italic serif names an object or states a claim. Grotesque is everything read at length or pressed. Monospace is only a measurement read from the chain or the lattice.

**The Legend Is A Legend Rule.** Tracked small capitals head a legend, a table column or a contents list, and annotate a chart object. They are never set over a headline; a plate's number goes in the caption under the chart ("Plate I."), in the italic, where a printed atlas puts it.

## Layout

A page is a margin-coloured ground with a frame of `frame` on every side, holding a vertical stack of plates separated by the same `frame`. Inside a plate the content keeps a `gutter` inset. The site header is the top margin of the first plate (68px tall, closed by a rule), not a bar above the page; the footer is a last plate.

The landing's first plate is a full-viewport chart: a three-column grid (claim up to 45rem, the key's position, the legend cartouche) over a full-bleed canvas, with an index strip of four chain facts and the plate caption along its lower edge. The claim is the headline, which states the finance task ("Approve three supplier bills with one post-quantum signature.", set at `clamp(2.3rem, 4vw, 3.55rem)` so it takes three lines), a lede of at most 50ch saying what Aevum verifies and how each bill then settles, two actions ("Try the guided payment demo" as the principal one, the drill ruled beside it) and one small line under them (0.9rem, third tone, 46ch) saying what the demo costs the visitor and linking the developers' guide. The whole plate, strip and caption included, fits a 1440 by 760 laptop viewport. Later plates open with a two-column head (headline 1.05fr, lede 0.95fr, bottom-aligned), then one chart or table, then a caption on a rule. The footer plate ends with the ways in: up to three small buttons (the app as the principal one, the drill, the developer guide; a page does not offer a door to itself) above its text links.

The app's header carries the wallet control in its right-hand slot. The page opens with an environment line under the header (on a phone the line closes the page instead, so the invitation, or the guide, comes first), then a sticky 19.5rem account rail beside a single work column of panels; when the guide is present it leads the work column. The record and the developers' guide are reading pages: a sticky 13.5rem contents list beside a reading column capped at 54rem; on the developers' guide the instrument sits directly under the page's claim. A desk sheet that is the only one on its page is at least a window tall.

Spacing is fluid and paired to the viewport: plate top padding `plate-top`, plate bottom `plate-bottom` (the caption sits close to the neatline), block gaps of roughly `clamp(26px, 4vw, 60px)`, and 12px between sibling actions. Columns inside a plate are separated by 1px rules, not gaps alone.

Responsive behaviour is structural. At 1100px the header's way into the app is named in short ("Try the demo") and the imprint is QDay's logo without its words. From 1280px up, a contract address in the record stays on one line. At 1180px the hero drops to two columns and the app goes to one column: the guide first, then the account rail, then the work. At 960px the drill chart takes its narrow drawing, the drill log stacks, and the call path becomes a list. From 900px down to 761px the imprint is the logo's ring alone, cropped to it and not scaled down. At 900px two-column heads, three-up notes and the footer stack, a reading page's contents list becomes one sideways-scrolling line above the text, the guide's route becomes a list (each step one row, its transaction and gas side by side at the right), and the record chart takes its medium drawing. At 780px a payment run's rows stack, and each row names the token beside its amount, since no column head is over it. At 760px reference tables become stacked entries (the row's name, then each cell under its own legend-style label), the navigation wraps under the wordmark and scrolls sideways, with the imprint at the right-hand end of its row (the logo 16px tall, and from 380px down its ring alone), the environment line moves to the end of the app's page as two cells by two, each name over its value, and the wallet control keeps to the right edge with its panel hung 10px lower, from the navigation's top rule. At 640px the hero is one column, dotted leaders are dropped and index entries stack, and the record's contracts table and steps, the instrument's readout and the facts list stack; the app's wallet choice becomes two short rows. At 560px the list of wallets becomes a bottom sheet as wide as the screen. At 520px the record chart takes its compact drawing and an exercise's button moves under its sentence. At 420px the wordmark is set a size down (1.42rem), the wallet control drops its chevron but still says "Connect wallet", and the choice's names are set at 1.26rem; at 380px the wordmark goes down again (1.26rem) so that "Connect wallet" still fits beside it on a 360px phone. Only under 360px does the control say less ("Connect"). The lattice tightens to 0.8 of its spacing on a plate narrower than 720px. No page scrolls sideways and no table scrolls inside its container at any of these widths; a code block scrolls inside its own frame.

**The Second Drawing Rule.** A chart is never scaled down until its lettering shrinks; below about four-fifths of life size it gets another drawing made for that width, with lettering at reading size. The record chart has three drawings and shows one: wide (drawn at the width of the column it sits in, 1000 by default and 820 in the record's reading column), medium (600 wide) at 900px and below, and compact (360 wide, every other transaction numbered) at 520px and below; points draw closer and discs shrink, the lettering keeps its size. The drill chart is redrawn at 960px and below as two stacked columns with fixed label places, its names at weight 500 and its small capitals and units at 12px, and is capped at 30rem so it does not grow far past life size. The call path is replaced by a numbered list at 960px and below.

**The Room For Lettering Rule.** On the lattice chart, lettering comes first. Points dim toward 14% within 56px of any marked block of lettering; coordinate lines and faint points stop short of small labels' boxes; the key's own label and the plate's lower margin (index strip and caption) are left blank of rules and points entirely. The pointer's eyepiece obeys the same rule: over lettering it all but closes.

**The Drawn In Order Rule.** A figure is drawn in the order of the thing it shows: calls in call order, transactions in the order they were sent, a run from its approval out to each bill, the plate outward from the key. It is drawn once, when first seen, and only if it was out of sight when the page arrived; nothing visible is hidden in order to animate it. What a visitor gets without scripts, in print or with reduced motion is the complete figure.

**The Instrument Rule.** On a chart the pointer measures; it does not decorate. Over the lattice it is a crosshair with an eyepiece; over a data chart it selects one mark and that mark is read out underneath, in words, at reading size. Whatever the pointer shows is also reachable by touch, and the readout survives reduced motion.

**The Mark And Row Rule.** Where a chart and a table show the same things, pointing at either lights both and lets the others recede: a flow and its row in the drill log, a star and its line in a payment run.

## Elevation & Depth

Flat. The build contains no `box-shadow`, `text-shadow`, blur or backdrop filter. Depth is tonal and ruled: the page margin is one step darker than the plate (field) or one step greyer than the sheet (desk); desk panels are one step whiter than the sheet and closed by a 1px rule. A cartouche that sits on the chart is filled with the ground tone so the field stops at its edge. Hover on a ruled button is a 7% wash of the text ink; hover on a table row in the app is a 3.5% wash. Two things are laid over the page and neither casts a shadow: the wallet panel, which hangs from the header's rule with an edge-tone border, and the list of wallets, an edge-bordered sheet over a flat veil of the desk ink.

### Named Rules
**The Print Rule.** Nothing floats. If a region needs separating, rule it or change its paper by one step; if it needs emphasis, ring it.

## Shapes

Rectangles with square corners, hairlines, and circles. Plates, panels, cartouches, notices and code blocks have no radius and a 1px border in the rule tone. Each plate carries a ringed node, 7px across, centred on each corner of its neatline, in the strong rule tone with a ground-coloured eye. Controls, input fields, chips, wallet mark tiles, the reticle readout and still placeholders take a 2px radius; the focus outline takes 1px. Everything else that is round is a point: stars, state glyphs, rings, legend swatches.

Line weights are fixed: 1px for rules, 1.2 to 1.4px for rings and chart strokes, 1.6px for a refusal ring in the drill. Dashes carry meaning: a dotted leader joins a name to its measurement; a dotted ring is not due yet or has been emptied; a dashed link is a call or a stopped line.

**The Magnitude Rule.** A point's size is always a quantity. On the lattice, radii 0.8, 1.3, 2.1 and 3.2px (opacity 0.5, 0.74, 0.92, 1) mark how many times both coordinates divide by two; under the eyepiece every point is enlarged alike, up to 1.85 times at its centre, so the ramp keeps its order. On data charts a disc's area is the gas or balance it stands for, on one scale per plate, and the caption says so.

**The Ring Rule.** State is a ring. A filled disc has happened; an open ring is waiting; a dotted ring is scheduled; a signal ring around a signal dot was refused; an amber ring marks the key or a signature check; a ring being drawn is work in progress. A signal ring around a mark under the pointer says which one is being read. A choice between options has its own mark, so a filled disc keeps its one meaning: every option carries a ring, and the one taken has its ring inked with a point inside.

## Components

### Buttons
Standard, quiet, ruled. Labels are verbs in sentence case.
- **Shape:** 48px tall, 2px radius, 1px border, padding 0 1.35em, grotesque 600 at 0.94rem. Small variant 34px, 0 0.85em, 0.82rem.
- **Default (ruled):** transparent with an edge border and text ink. Hover: border becomes text ink with a 7% text-ink wash.
- **Primary, field edition:** signal fill and border with ground-coloured text; hover moves to the stronger signal.
- **Primary, desk edition:** navy ink fill with fresh-sheet text; hover lightens the ink one step (`desk-ink-hover`).
- **Danger:** signal text, border at 78% signal; hover full signal border with a 9% signal wash. Used for stop and freeze.
- **States:** active presses 1px down; disabled is 45% opacity with a not-allowed cursor; busy shows a 0.86em ring before the label, drawn along its stroke over 1.15s and repeated. Transitions are 0.18s on the system's ease.
- **Copy:** one shared compact ruled control beside a value, in a code block's head, or beside a whole address in the wallet panel: 28px tall (36px on a coarse pointer), 0.78rem 600, edge border; it takes the text-ink border and wash once copied, the signal if copying failed.
- **Inline action:** an underlined 600-weight text button for an action inside a sentence.

### Chips
- **Check mark** (record): 2px radius, 1px strong-rule border, 0.72rem 600 with 0.06em tracking, third tone. A match takes the text ink for border and label; a mismatch or unreachable check takes the signal.
- **State label** (the app, drill log): a 16px state glyph and a 500-weight word, no container. Stopped and refused take the signal; scheduled and expired take the third tone.
- **Verdict** (the instrument): a state glyph and a 600-weight word, "Valid" in the text ink or "Refused" in the signal, followed by the block and the time it took in the reading ink.
- **Code chip:** code named inside a sentence: monospace at 0.84em on fresh sheet with a 1px rule and 2px radius, never broken across lines.

### Cards / Containers
- **Plate:** square, 1px rule, ringed corner nodes, ground fill; holds one argument and ends in a caption.
- **Panel (desk):** square, 1px rule, fresh-sheet fill, padding 22px `clamp(16px, 2vw, 26px)` 20px; a head with an italic heading, a foot separated by a rule. The account rail and each payment run are panels.
- **Instrument panel (desk):** a panel with a 1px border in the text ink instead of the rule tone, for the one thing on a page that works when pressed: the developers' instrument and the app's guide. One per page.
- **Cartouche:** a ruled, ground-filled box on a chart for its legend (15.5rem wide, 0.8rem text).
- **Notice:** a ruled strip on fresh sheet; an error takes the signal for border and text, a completion takes the text ink for its border.
- **Caption:** closes a plate on a 1px rule: the plate's number in italic 500, then one or two sentences at 0.82rem in the third tone stating what the drawing encodes and what it does not claim.

### Inputs / Fields
- **Style:** fresh-sheet fill, 1px edge border, 2px radius, signal caret. The single-line field is 48px tall in the text face with a 0.86rem 500-weight label above it; the mnemonic textarea is monospace at 0.86rem. Hover darkens the border to the third tone.
- **Focus:** fields take a 2px text-ink outline at 2px offset; every other focusable element takes a 2px amber outline at 3px offset.
- **Error:** a 0.86rem line in the signal under the field.
- **Radio:** not drawn as a native control; see the choice on the app's first run. The option's ring is the control's boundary, so it is in the edge tone; the rules between the cells are layout.
- **Checkbox:** native, 17px, accent in text ink. While the account is still being opened the bills table is shown with its boxes ticked and disabled.

### Navigation
The wordmark (mark plus "Signatory" in italic 400) at the left of the plate's top margin; the imprint ruled off beside it; three plate links in grotesque 500 at 0.9rem in the second tone; and a right-hand slot. The imprint is the words "Built on" (0.76rem, 500, third tone) and QDay's logo 24px tall, set off from the wordmark by a 1px rule in the strong rule tone; it is lettering, not a control, so nothing bounds it and it does not answer the pointer. The three links are The drill, Developers and The record. The slot holds a small ruled button, "Try the guided payment demo" ("Try the demo" under 1100px), on every page except the app, where it holds the wallet control. Under 420px the wordmark is 1.42rem, under 380px 1.26rem. Pointing at or focusing a plate link raises it to the first tone and rules a 1px line under it from its left edge (0.3s); the current page has a 1px signal underline instead. Pointing at or focusing the wordmark redraws the mark's ring along its stroke (0.7s). Under 760px the links wrap to their own ruled row and scroll sideways. Text links elsewhere are underlined 1px in the strong rule tone at 0.22em offset, and the underline takes the text colour on hover. Link arrows lean the way the link goes: the outward arrow of an explorer link moves 1.5px up and out, the onward arrow of an internal link moves 3px along.

### Marks of the network and the token
- **QDay's logo:** the ring and the word, the four paths of QDay's own file, 401 to 117. It is the imprint in the header (24px tall, then 16px in the row of plate links on a phone) and, 30px tall, a link to QDay's site in the footer's colophon, after the words "Built on" and before an outward arrow.
- **QDay's round icon:** the ring in white on a disc of QDay's blue, the ring 70% of the disc as in QDay's own icon. It only ever stands before the network's name.
- **The token's mark:** the USD8 shield, a 128px image shown at 14 to 26px and never larger than 34px. It only ever stands before the token's name or between a figure and that name.
- **A named mark (in a sentence or a row):** the mark at 1.12em, 0.34em before its name (0.24em for the shield, which is narrower than it is tall), lowered 0.2em so that it centres on the capitals; mark and name never break apart. In a page's first sentence, the environment line, the receipt and the wallet panel the name is at 600 in the text ink, so the pair reads as one object. Quiet, in a sentence that states an amount or in fine print, the name keeps the weight and ink of the words around it.
- **At the head of a column of amounts:** the token's mark and its name at 0.8rem in the second tone, in the name's own letters and not the legend's capitals. Where a table's rows are stacked and the head is gone, each row carries the pair after its amount, at 0.86rem in the second tone.
- **In a drawing:** the token's mark is drawn in the drawing's own units: 18 across between a balance and the token's name in the drill, and 24 across as the token's own node in the call path, where the other objects are stars.
- **Whose they are:** the footer's smallest print says the two marks belong to their owners and that this is an entry in QDay's challenge, not a QDay product.

### Tables and index entries
Tables have no fills and no vertical rules: tracked small-capital column heads in the third tone, 1px row rules, 0.82rem row padding, numbers right-aligned in monospace. A row's name is set in the voice of what it names: the italic for an object or a case, the monospace for bytes (the forms table), the grotesque for a plain description (the costs table). A cell beside a row's name is inset like the others, so every column head sits over its cells, and any row heading keeps 1.2rem of right padding so a name never touches the next column. Tables fit their container without sideways scrolling: a long address may wrap, with its outward arrow kept beside its last characters, and a table that cannot fit becomes stacked entries (reference and forms tables at 760px, a run's rows at 780px, the drill log at 960px, the contracts table at 640px); from 1280px a contract address stays on one line and the contract's name wraps instead. An index entry is a name, a dotted leader and a measurement on one baseline; under 640px the leader is dropped and the pair stacks.

### The Sky (signature)
The lattice on canvas: points on a basis read from the key's hash, coordinate lines of every eighth step with ticks and `i =`, `j =` labels on the neatline, and the key at the origin inside two amber rings (12px and 18px). It is plotted on arrival, outward from the key. Over the chart the cursor is a crosshair and the pointer is an instrument. An eyepiece of 120px radius follows it, with a faint rim. Inside the eyepiece each lattice point's cell (everything nearer to that point than to any other) is outlined, fading toward the rim, and points are drawn larger. The cell the pointer is in is tinted and outlined in the signal ink; a circle centred on the pointer has the distance to the nearest point as its radius; the signal reticle travels to that point and a readout gives its coordinates and distance. The readout keeps clear of lettering and of the plate's edge: it slides along its line to the nearest free place, and goes above the reticle if its line has none. The legend carries a symbol for the key, the reticle and the cell. A mouse leaving the plate closes the eyepiece and returns the reticle to the key; a lifted finger leaves both where they were. With reduced motion there is no eyepiece: the reticle, the step from the pointer to its point and the readout remain. One canvas, drawn only while it is on screen.

### Constellations and charts
A payment run is a small constellation: the approval as a ringed star, each line as a body joined to it, filled when paid, dotted when scheduled, ringed in signal when stopped (the stop ring is drawn, 0.5s). A run approved while the page is open is plotted: the panel arrives, the approval is ringed, a line is ruled to each bill in turn (0.12s apart) and each star opens from a point. A star and its row light each other.

The drill is a chart of treasuries whose disc area is their balance. When a transaction is mined a token travels along its flow line (0.75s) while the two discs change size; a drained wallet eases to nothing and leaves a hollow dotted ring; the forged request's token runs to the account, is held there and fades as the signal ring is drawn around its target; nothing grows. While a transaction is being mined its line's dashes advance. A flow and its row in the log light each other and the other flows recede to 30%. On the landing page only, the recorded run replays once by itself the first time the chart is seen, and its status line says it is the recording; on the drill's own page nothing starts until asked.

Data charts use hairline grids, monospace axis figures and tracked axis titles, and are drawn in order when first seen. The call path makes its calls in order over about 3.4s (each link and its label appear, a dot in the annotation ink, the ink of the call numbers, is carried from the key to the verifier with a pause at each object, the verifier is ringed, the answer arc is drawn back) and offers a quiet text control, "Play the calls again". The run comparison plots 96 discs one after another in each drawing while its two gas totals count up over 1.3s. The record chart plots its transactions in the order they were sent, 70ms apart, each ring drawn after its disc.

### The instrument and the call (developers' guide)
The page's claim, working. An instrument panel directly under the claim holds a labelled text field and a principal button on one line, then the call drawn to scale, then a readout.
- **The call:** three bars, 16px tall and 3px apart, whose widths are the bytes of the public key, the signature and the message (1,952 : 3,309 : 32, the message never under 5px). Empty, each is an outline in the strong rule tone. When a message is signed they are laid down in the order the verifier reads them, filled in the text ink from the left (0.4s, then 0.55s after 0.16s, then 0.2s after 0.52s). A part that was tampered with is left open, outlined in the signal ink, and named in the signal under the bar ("signature, altered"). Under each bar: its name at 600 and its length in the monospace, 0.8rem.
- **Readout:** ruled rows, 6.8rem name column: names in the legend cut (0.69rem, 0.13em, third tone), values at 0.94rem in the reading ink, measurements in the monospace in the text ink. It arrives with the 6px rise.
- **Things to try:** after a verdict, a row of small buttons that alter one part each, each answered underneath by a verdict.

### Code and facts (developers' guide)
- **Code block:** square, 1px rule, fresh sheet. A 42px head, closed by a rule, carries the file name in the monospace or a plain label, and a Copy control at the right. The code is monospace at 0.8rem, line-height 1.72, ligatures off, comments in the third tone; a long line scrolls inside the block.
- **Command row:** a command as a code chip with a Copy control beside it.
- **Disclosure:** an underlined text summary ("Read pay.ts") that opens a longer source in a code block; no marker glyph.
- **Facts list:** ruled rows with a 13rem name column: the name at 500, the value with its Copy control on one line, a note under it at 0.84rem in the third tone. Used for network facts, contract addresses and the repository's folders.
- **Examples:** a ruled list; each entry is an italic name, one paragraph, a command row and a disclosure.

### The environment line and the guide (the app)
- **Environment line:** one ruled line under the header on every state of the app: four cells separated by 1px rules (Network, with QDay's round icon and the network's name at 600; Pays in, with the token's mark and name at 600; Block as the rolling counter; Gas), names in the legend cut, values at 0.84rem, measurements in the monospace. Whose wallet is in use is the header's to say. Under 760px it closes the page instead, ruled above, two cells by two, and each name sits over its value.
- **First run:** the title states the task ("Approve three supplier bills with one post-quantum signature."), a two-sentence paragraph says what the demo does and what Aevum verifies, naming the network and the token with their marks, and the two buttons follow it directly: "Start the guided demo" (principal) and "Step through it myself". Under them, the choice of whose wallet funds the account (the demo wallet chosen), one fine sentence, and "Advanced test-account recovery", a disclosure styled as an underlined line that holds the mnemonic field. Beside them on wide screens, what a first visit will do. When the live demo cannot run, a strip in the signal border under the buttons says why and carries "Retry connection" (when the server did not answer) and "View a recorded run". The top padding is tight (`clamp(20px, 2.6vw, 40px)`) so the claim and both buttons stay inside a 1440 by 760 or 1280 by 720 window, and on a 390 by 844 phone the principal button starts at 514px.
- **Choice (a pair of options):** a plain label at 0.9rem ("Funded by"), then two cells side by side between two 1px rules, divided by one. Each cell carries its own 16px mark (a ring of radius 5.6 with a 1.3px stroke, in the edge tone; a chosen option's ring is in the text ink and holds a point of radius 2.5, changing over 0.18s), the option's name in the italic at 1.42rem and 500 (text ink when chosen, second tone when not) and one sentence at 0.92rem. The left cell is the pressable label of a visually hidden radio. The right cell is a button that opens the list of wallets until a wallet is connected: its name, "Connect wallet" with the onward arrow at the right (0.82rem, 600), and one sentence naming the wallets found or the popular ones. Once a wallet is connected it is a radio like the left one, and names the wallet by its mark tile, its address in the monospace and its name; only then is the pair a radio group. Hover is the 3.5% ink wash; keyboard focus puts the amber outline on the cell. Under 640px the cells become two short rows of names only and the chosen option's sentence is printed once underneath.
- **Account rail with a connected wallet:** one row, "Your wallet" (the address, then its balance and the wallet's name in two small lines), stands in for the separate brake and demo-wallet rows. While a wallet-signed action is in flight the ordinary notice strip says to answer the wallet and then wait for a block.
- **Funding strip (first run, the visitor's own wallet):** when a connected wallet's balance does not pay for all three bills, a strip in the strong rule tone under the two buttons says what it does pay for, with a small ruled "Use the demo wallet" at the right. When it pays only for the bill that falls due later, the principal button is disabled and the strip says why; "Step through it myself" stays. The wallet's cell (and on a phone the sentence under the choice) says the same in full before anything is opened or signed.
- **Transaction notices:** one ruled strip per transaction, from the moment the relayer answers with its hash, each with its state glyph on the first line and the hash (a link to the explorer on Aevum) after its sentence. Pending ("Pending: Paying INV-…-102. Sent, and waiting for a block.") and slow ("Still pending … checking again only asks Aevum about it.", with a small ruled "Check again") are in the second tone with the annotation ink's ring; an RPC that cannot be asked is in the second tone too, with a faint point and "Check again"; a mined revert is in the signal ink with the refusal glyph; a confirmation takes the text ink's border, says what was done with its receipt link and gas, and only the latest is kept on the page. While a payment or stop is out, its row says "Payment pending" or "Stop pending" in the second tone where its button was. A guide step shows its own pending hash in the route instead.
- **Asking in place:** a step that cannot be undone is asked about where it was pressed, in the page's own words: the sentence that offered it is replaced by one saying what will be lost, with a small ruled "Keep it" and a small danger button naming the act ("Forget the demo key"). Used in the notice strip and in the wallet panel.
- **The guide:** an instrument panel that leads the work. Its head is an italic heading, a clock ("Running for 12 s", "Finished in 41 s": words in the grotesque, the figure in the monospace) and its controls. Its route is six points on one rule, drawn the way a run's constellation is: a filled point is on the chain and the rule behind it is inked in the text ink (0.5s as the step lands); the point in hand is a ring being drawn in the annotation ink; the rest are open rings. Each step has a 600-weight name and, once finished, a link to its transaction in words ("transaction", and "receipt" for the payment) with its gas under it in the third tone at 0.78rem, a detail and never the link; a step that needed no transaction (the visitor's own funds) says so in words instead. Under 900px the route is a list, each step a row with its link and gas side by side at the right. Under the route, one sentence says what is happening now, held to a reading measure; when the live demo cannot run, "Retry connection" and "View a recorded run" sit under it.
- **The receipt (guide, once it has run):** on a 1px rule under the route, a filled point beside three lines: "Paid" at 600, the invoice in the monospace, the payee and the amount with the token's mark and name on one line at 1.02rem; the route in a sentence ("Through the Checkout from QDay's starter kit, on the approval alone: nobody signed again."); then "View payment receipt on Aevum" at 600 with the outward arrow, and the gas beside it at 0.82rem in the third tone. The sentence under it then says, in one breath, what Aevum verified, and introduces the exercises.
- **Exercises (guide, once it has run):** an ordered list of ruled rows, in the order in which each still has a bill to work on: raise the second bill to 100 times its amount (one claim, asked twice through the same Checkout calls), pay it as approved, stop the third, freeze. The first is done only when a contract rejected the raised amount; a network that did not answer leaves it open. Each row is a ring (filled once done), the sentence at 600 naming its invoice in the monospace, and its small button at the right; under 520px the button goes under the sentence. Only the next row's button is principal; stop and freeze are danger buttons; every button's accessible name carries its invoice ("Pay invoice INV-…-102"). A done row drops to weight 400 and the second tone and keeps its result under it: the receipt link, the brake's stop, or the tamper test's two answers, which the guide keeps across a reload.
- **Answers (altering a payment):** one line per question at 0.86rem, each a 16px state glyph and a sentence. The payment as approved comes first ("As approved, through Checkout: Aevum would accept it.", text ink, filled point; the guide names the path, the panel says "As approved"), then the change: "Rejected by contract: “…”" with the contract's own reason in the signal ink and the refusal glyph. "Network unavailable" and "Wallet request declined" are in the second tone with a faint point and say that nothing was tested. A changed payment that would be accepted is said in the signal ink as a fault. While a question is out, a line in the third tone with an amber ring being drawn says which.

### The wallet control, its panel and the list of wallets (the app)
- **Wallet mark tile:** a square tile (20px in the control and the choice, 32px in the panel and the list) with a 1px rule, 2px radius and fresh-sheet fill, so marks of every colour and shape sit alike. A mark this page drew fills the tile; a mark a wallet announced for itself is set inside it with 2px to spare; a wallet with no mark gets a ringed point. The page's own drawings for known wallets are from web3icons 4.0.61 (MIT), each the trademark of its wallet and shown only to identify it.
- **Wallet control:** one object in every state: a small ruled button (34px) with a tile at the left and a label at the right, never filled. No wallet: an open ring in the tile, drawn again along its stroke when pointed at or focused (0.7s), and "Connect wallet"; it opens the list. A connected wallet: its mark and its short address in the monospace at 0.8rem and weight 400, with a chevron that turns over when the panel is open. The demo wallet: a point inside a dotted ring and "Demo wallet". The account's wallet not connected just now: the mark at 55% and the address in the third tone. Open, the control takes the text-ink border and the 7% wash.
- **Wallet panel:** hangs from the header's rule, its top edge lying on it, right-aligned to the control: 22.5rem wide at most, fresh sheet, 1px edge border, no shadow, arriving with the 6px rise (0.3s). It holds a 32px tile beside the wallet's name in the italic (1.24rem, 500) and one line of status; the whole address in the monospace with a Copy control; ruled rows with legend-cut names (Network, Holds, Gas); one sentence on what the wallet is to the account; trouble in the signal; and small ruled actions at the right. It is a group, not a dialog: focus leaving it closes it.
- **The list of wallets:** the build's one modal. A sheet 30rem wide at most, fresh sheet, 1px edge border and the plate's ringed corner nodes in the edge tone, over the flat veil (which fades in over 0.24s; pressing it closes the sheet). Head: an italic heading, one sentence on what connecting does and does not do, and a 34px ruled close button (40px on a coarse pointer). Body: quiet legend heads ("In this browser", "More wallets") over ruled rows at least 54px tall: a 32px tile, the wallet's name at 600, and at the right what pressing does ("Connect" with the onward arrow, or "Get it" with the outward arrow). Foot, on a rule: one sentence saying the demo wallet needs nothing installed, and a small ruled "Not now". Under 560px it is a bottom sheet as wide as the screen, without side or bottom borders or corner nodes.
- **Row states:** asking: a ring being drawn in the annotation ink at the right, a sentence under the name saying what the wallet is being asked, and the other rows at 45%. Refused: the reason in the signal under the name, and "Try again". Connected: the done glyph, "Connected as" and the address, and an amber wash at 22% fading over 1.6s.

### Readouts and counters
- **Reading line:** one line under a figure (0.88rem, third tone, second tone when it has something to say, height reserved so nothing shifts) that states in words what the pointer or finger is on: a disc in the run comparison, a transaction in the record chart. The mark being read takes a 1.2px signal ring, the record chart adds a dotted hairline through the transaction and lifts its number to the text ink, and the line links to that transaction's entry. The area that answers is wider than the mark.
- **Block counter:** the live block number in the measurement face, each digit a wheel that rolls to its new value (0.8s); a screen reader gets the plain number.
- **Tally:** the app's balance counts to its new value over 0.7s.
- **Changed line:** a row whose state just changed is washed in amber at 24% fading over 1.8s; a record step arrived at by link is washed at 20% over 2s.
- **Arrivals:** a notice, the signed-run review, a newly approved run, the guide, the instrument's readout, the wallet panel and the list of wallets arrive with a 6px rise (0.3 to 0.45s). The record's verdict marks are stamped one after another in the record's order, 45ms apart, each starting in amber and settling into its own ink.

## Do's and Don'ts

### Do:
- **Do** choose an edition for a new surface and build it from roles: field for persuading and demonstrating, desk for operating and reading.
- **Do** put content in a plate with a 1px neatline and corner nodes, and close a plate that carries a drawing with a numbered caption saying what its sizes encode.
- **Do** set the serif's weight by its size: 300 at display sizes only (h1, h2 and the large balance figure), 400 from about 25px, 500 at 24px and below.
- **Do** carry state with a ring and quantity with a disc's area, on one stated scale per plate.
- **Do** give lettering room on a chart: dim points around it and keep rules and points out of small lettering's boxes and the plate's lower margin.
- **Do** make another drawing for narrower screens before a chart falls below about four-fifths of life size.
- **Do** show work in progress as a ring drawn along its stroke, and stop it when the work stops.
- **Do** draw a figure in the order it means, once, when first seen, and leave anything already on screen complete.
- **Do** show a change changing: travel along the line, ease the radius, count the figure, roll the digit, mark the row for a moment.
- **Do** draw a quantity to scale when the scale is the point: the call's three bars are the bytes they stand for.
- **Do** keep the wallet control one object in every state: a ruled tile at the left, a label at the right.
- **Do** ask about a step that cannot be undone in place, in the page's own words, with "Keep it" beside a danger button that names the act.
- **Do** give a page at most one ink-bordered instrument panel, directly under the claim it proves or at the head of the work.
- **Do** read out in words, at reading size, whatever the pointer or a finger selects on a chart, and light a mark and its row together.
- **Do** keep the desk paper cool: blue highest in every paper tone.
- **Do** bound every button and field with the edge tone; keep the strong rule tone for rules, leaders, nodes and underlines.
- **Do** set every hash, address, block and gas figure in the monospace with tabular figures, and link it to the explorer where one exists.
- **Do** put QDay's round icon before the network's name and the token's mark before the token's name wherever a page first names them, and the token's mark in every stated amount.

### Don't:
- **Don't** add shadows, glass, blur or glow; separate with a rule or one step of paper.
- **Don't** set gradient text or gradient fills. The only gradients in the build are mechanics: a corner node, a button's busy ring, and flat-colour fills that are drawn along their length (the rule under a plate link, a bar of the call).
- **Don't** use the signal ink for decoration, or for the principal action on the desk; there it means refused or stopped.
- **Don't** fill a control with amber or set running text in it.
- **Don't** put tracked small capitals over a headline; the plate number belongs in the caption.
- **Don't** set the Light serif below display size, and don't use the italic for running text.
- **Don't** pulse, spin, bounce or loop anything for attention. The field's drift and a repeating ring or advancing dashes while a transaction is in flight are the only continuing motion; everything else runs once and stops.
- **Don't** hide something visible in order to animate it, and don't add a fade, lift or parallax that says nothing about the chart; a rise is for something that arrives because of an action.
- **Don't** make motion the only carrier of a fact: with reduced motion the plate and figures are complete, counters jump, and the reticle and readouts still answer.
- **Don't** scale a chart down until its lettering is unreadable, and don't draw a point whose size means nothing.
- **Don't** fill anything in the header, and don't show a wallet's mark where that wallet is not being named.
- **Don't** add a second modal, a toast or a browser prompt; the list of wallets is the one place the app interrupts.
- **Don't** round plates, panels or cartouches; 2px belongs to controls and chips.
- **Don't** recolour, redraw, outline or tile QDay's logo or the token's mark, show either without the name it belongs to, or use QDay's blue for anything of ours.
