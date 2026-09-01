# IMG.

An image workbench that runs entirely in the browser. Photos are opened, edited and written back out on the device; nothing is uploaded, because there is nowhere to upload it to.

## Language

### The workspace

**Workspace**:
Everything currently loaded — the sources, their images, what is selected, and how the result should come out.
_Avoid_: session, project, library

**Source**:
One file the user brought in, once it has been decoded — its name, its type, its pixel size, its metadata and the original bytes. A source is never modified.
_Avoid_: document, upload, original (that is what the source's bytes are)

**Image**:
One picture as it sits in the workspace, carrying everything the user did to it: its turn, tilt, flip, crop and cutout. Images can be reordered, removed and restored independently of the source they came from. Each source contributes exactly one.
_Avoid_: photo, layer, item

**Turn**:
The quarter turn the user applied — 0, 90, 180 or 270, clockwise.
_Avoid_: rotation, angle (that is the tilt)

**Tilt**:
A free angle, applied after the crop. Kept separate from the turn because it is the one transform that grows the picture: a tilted rectangle needs a bigger box to sit in.
_Avoid_: rotate, straighten

**Flip**:
Mirroring, horizontal or vertical. Asked for against what is on screen, stored against the pixels — so on a quarter-turned image the axis stored is the other one.

**Crop**:
The kept area, stored in source space as a fraction, so a turn afterwards moves where the crop shows without moving what it kept.

**Cutout**:
What a background removal left behind: the same picture, matted out, held as its own bytes. The source keeps its background, so the removal can be undone without re-running the model.
_Avoid_: mask, transparent version, remove.bg

**Mode**:
What the workspace is doing right now — idle, ingesting, cropping, cutting or exporting. Exactly one at a time. A mode of idle or cropping is _editable_: images can be turned, removed and reordered. The others are not, because the work in flight was planned from the images as they stood when it started.
_Avoid_: status, state, busy flag

**Epoch**:
Which workspace a piece of in-flight work belongs to. Clearing the workspace bumps it, so work that outlived its workspace can tell and stand down.
_Avoid_: generation, version

### Getting images in and out

**Intake**:
Deciding whether a file is something the app can take, and turning it into a source. Decoding is the test: a file nothing here will draw is a file this app cannot work with.

**Decoder**:
Code the app carries for a format the browser will not draw — libheif for HEIC and HEIF, UTIF for TIFF. Reached for only after the browser has been asked and refused, and loaded only when such a file turns up. A decoder is not an encoder: what it reads can never be written back out.
_Avoid_: codec (that is a format an image is written as), converter

**Handoff**:
Files chosen on the landing page, waiting in memory for the workbench to claim. Never serialized, never persisted.

**Intent**:
Which operation the user arrived to perform. It only chooses where the output settings start and which tool panel opens; the workbench itself is the same room whatever the intent.

**Output config**:
The user's answer to "how should this come out" — format, resize, quality, and the finishing touches.
_Avoid_: settings, options, export options

**Tool**:
Which panel of the output config is open: size, format or finish. A view, never a mode — nothing behaves differently because a different tool is showing.

**Plan**:
The list of output groups a workspace and its config will produce. The single answer to "what files will I get", so counts and names can never disagree.

**Output group**:
One planned file: which image it is, which codec it will be written with, and what it will be called. Names that would collide inside a zip are numbered apart here.

**Codec**:
A format an image can actually be written as — JPG, PNG, WebP or AVIF. Distinct from the **format** the user picked, which may be `keep`: that resolves to a different codec per source, and to PNG for every source the app can read but not write — a GIF, a BMP, a HEIC, a TIFF.

**Finish**:
What is applied to a completed image — the watermark, and whether its metadata travels with it. Applied in the same pass that writes the file.

**Squeeze**:
Re-encoding at a lower quality to make the file smaller. Applies to JPG, WebP and AVIF; PNG has no say in it.
_Avoid_: compression (PNG is already compressed; this is something else)

**Estimate**:
The exact size one image comes out at under the current settings, measured by putting it through the real pipeline. The total shown alongside it is that one figure scaled by the count, and says so.
_Avoid_: prediction, guess

### Drawing images

**Source space**:
A picture's own coordinates: origin top-left, y down, before anything the user did to it. Crops are stored here.

**Display space**:
What the user sees: the source flipped and turned. Crops are drawn here and converted back. The tilt is deliberately not part of it, because the tilt is applied after the crop.

**Preview**:
The image as the user has left it, drawn with CSS from a cached thumbnail rather than redrawn on a canvas — so a crop or a turn shows instantly and costs nothing to undo.

**Thumbnail**:
A small copy of a source's pixels, cached by what it is showing rather than by which file it came from: a cutout is new pixels and so a new thumbnail.

## Relationships

- A **Workspace** holds many **Sources**; each **Source** contributes exactly one **Image**
- An **Image** belongs to exactly one **Source** and carries its own **Turn**, **Tilt**, **Flip**, **Crop** and **Cutout**
- A **Workspace** plus an **Output config** produces exactly one **Plan**
- A **Plan** is a list of **Output groups**; each becomes one file, and more than one becomes a zip
- A **Mode** of `exporting` runs a **Plan**; a **Mode** of `cropping` targets the current selection
- A **Format** of `keep` resolves to a different **Codec** per **Source**, and to PNG for a **Source** no **Codec** matches
- A **Source** whose file the browser will not draw was read by a **Decoder**; nothing about it downstream knows or cares
- **Finish** applies to every output; a watermark on a JPG and on a PNG is the same watermark

## Example dialogue

> **Dev:** "If I crop an image and then turn it, does the crop move?"
>
> **Domain expert:** "No. The **Crop** is in **source space**, so turning changes where you see it, not what it kept. That is also why the **Tilt** is separate — it goes on after the crop, so it can never drag the crop off the picture."
>
> **Dev:** "What comes out if I bring in a photo off my phone and leave the format alone?"
>
> **Domain expert:** "A PNG. The **Format** is `keep`, but there is no HEIC **Codec** to keep it as — the app has a **Decoder** for HEIC, not an encoder, and it never will: encoding that format is patented. PNG is the only lossless thing it can be, so PNG is what the **Plan** says and what the file is called."
>
> **Dev:** "And if someone removes a background then exports as JPG?"
>
> **Domain expert:** "They get the subject on the matte colour, because JPG has nowhere to put transparency. The **Cutout** is not discarded — switch back to PNG and it is still there — but the bar must not promise transparency it will not deliver."

## Flagged ambiguities

- "rotation" meant both the quarter turns and the free angle, which behave differently — one permutes the axes, the other grows the picture. Resolved: **turn** and **tilt**, applied in that order.
- "compression" meant both what PNG already does and what the quality slider asks for — resolved: the slider is a **squeeze**.
- "format" meant both what the user chose and what a file was written as, which differ whenever the choice is `keep` — resolved: the choice is a **format**, the result is a **codec**.
