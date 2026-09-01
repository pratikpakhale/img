# The crop is stored in source space, and the tilt is applied after it

A crop drawn on screen has to be stored against something. Storing it in display space means a turn afterwards silently moves what was kept; storing it in source space means the geometry has to be inverted through the turn and the flip, which is exact for quarter turns and impossible for a free angle — an arbitrary rotation of an axis-aligned rectangle is not an axis-aligned rectangle.

So rotation is two things. **Turn** is the quarter turn: it permutes the axes, it inverts exactly, and the crop is stored through it in source space. **Tilt** is the free angle, and it is applied *after* the crop, last but for the resize. The overlay therefore shows the image turned and flipped but not tilted, and says so when a tilt is set.

## Consequences

A crop survives any number of turns and flips untouched, which is what makes "turn it, then crop it, then turn it back" behave. The cost is that the tilt cannot be cropped into — a tilted image grows to its bounding box and the crop cannot trim the transparent corners off in the same pass. Cropping after tilting, which is what a user who wants that will do, works: it is simply a second crop applied to a source the tilt has not touched.

A tilt also forces the resize to keep the aspect ratio (`pipeline.ts`), because the bounding box of a stretched, tilted rectangle is not the stretch of its bounding box, and the app would be quoting an output size it could not produce.
