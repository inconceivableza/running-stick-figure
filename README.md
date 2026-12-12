# Stick figure runner

A side-on stick figure for LivePace that shows a pace. It is drawn from the bend of its joints, and it can be animated through a stride so that it is seen to run. This folder is a working mockup: a web page to choose how the figure moves and how it is drawn, at the size of the app's text and larger, and to save the figure as an image.

The demo page is at https://inconceivableza.github.io/running-stick-figure/ (this repository's `index.html`, published by GitHub Pages).

Open `index.html` in a browser straight from this folder. It needs no server, no build and nothing from the network: the page draws with the plain JavaScript library, `javascript/stickfigure.js`.

The figure itself is a library in five languages, JavaScript, TypeScript, Kotlin, Swift and Python, with the same parts under the same names, all held to one shared case file (see "The libraries").

## What the page shows

The stage on the left shows the figure at the chosen speed and stride position, on a ground line whose marks move with the stride. Its controls:

- **Speed** (0 to 24 km/h, shown as a pace per km) and **Stride position** (0 to 100%, where 0 is the near foot landing). Dragging the stride position back and forth makes the figure run.
- **Play**, **Pause** and **Stop**. Play runs through the stride at that speed's real step rate, at full, half or quarter speed. Pause holds the figure where it is. Stop returns it to the default stride position, which "Make this position the default" sets. Space plays and pauses, and the arrow keys step through the stride.
- **Cycle** runs the speed up through the twelve paces of the pace ladder, from standing to a sprint, and back down again. It moves from each pace to the next over four steps.
- **Save** writes the figure to a file (see "Saving the figure").
- **Gradient** (-20% to +20%) slopes the ground. The figure leans into a hill and drives its knees higher going up, and runs more upright with softer knees going down. Its feet land on the slope and lie flat on it.
  - **Undulating** lets the gradient wander on its own while the figure moves: a random walk drawn back towards level, whose gradients fall in a bell curve cut off at the slider's ends, so that the gradient is at its steepest up or down about a tenth of the time. It changes by at most 1% a second (slower in slow motion) and holds still while the figure is paused.
  - **Steep gradients** sets the slider in degrees, from 90 down to 90 up, a wall either way. Steep enough, the figure climbs (see Walk/Climb). With Undulating, the walk is slower and stretched over the whole range: the slope is steeper than 30 degrees up or down a fifth of the time and is a wall a fiftieth of the time, and it changes by at most 1 degree a second. The two boxes sit side by side, centred under the slider.
- **Tuning** (each label's "i" opens a note on it):
  - **Bend** scales every joint.
  - **Forward lean** sets the torso's lean at a sprint.
  - **Walk/Run** (5 to 11 km/h, 7.5 by default) sets the pace at which the walking gait changes to the running gait. Walking speeds are stretched or squeezed so that the algorithms' change, at 7.5 km/h, comes at this pace, and the step rate changes from a walk's to a run's with it.
  - **Run/Sprint** is the transition from running to sprinting: the pace at which the fullest bend is applied. Running speeds are stretched so that this pace is drawn as the algorithms' full sprint, at 24 km/h, and faster paces keep it. When either slider changes the speed drawn, the readout under the figure adds "As x km/h", the speed whose stride shape is drawn, with a note on its icon.
  - **Walk/Climb** (30 to 90 degrees, 70 by default) is the slope, up or down, from which the figure climbs on its hands and feet instead of walking. Going up, it leans forward into the slope until its hands reach it; going down, it turns round to face the slope and leans in, climbing down backwards. The readout says Climb or Climb down and counts moves a minute, one move for each hand or foot. Below 30 degrees a gradient is within reach of the slider only with Steep gradients.
  - **Foot slide** (50% to 150%) sets how far back a foot goes on the ground before it lifts, as a share of the algorithm's own.
  - **Standing arm bend** (0 to 30 degrees) holds the arms a little away from the body when standing still, so they show: the front upper arm turned a quarter of the angle forward and its elbow bent by it, and the back upper arm turned back until its elbow is two thirds as far behind the body as the front hand is in front, with the back hand in front of that elbow, half as far behind the body. It fades out as the figure starts to move.

The panels on the right:

- **Speed to joints**: the algorithms that turn speed and stride position into joint bends (see "The algorithms"). Each card shows the same speed and position by its own rule.
- **Figure style**: how the figure is drawn, in the text colour or in a custom colour from the colour picker (amber to begin with). The custom colour is also the second colour of Two colours when the figure is in the text colour; when the figure is in the custom colour, the second colour is the text's. Beside it, **Page** sets the whole page light, dark or as the system is; the light page takes the colours of "On a light ground", the figure's text colour included.
- **Proportions**: preset sets of segment lengths, and sliders for each length (head, neck, upper arm, lower arm, torso, upper leg, lower leg, feet).
- **Paces**: the chosen setup at twelve paces from standing to 2:30 /km, at the chosen stride position.
- **One stride**: twelve positions through one stride at the chosen speed.
- **Joints**: the bend of each joint in degrees, the figure's first-level parameters. Moving one sets the pose by hand until "Follow speed and stride again" is pressed.
- **At text size, and larger**: the figure beside text of 14 to 28 px (the app's medium text is 18 px), and on its own at 32 to 120 px, on the app's dark ground and on a light one.
- **Selected setup**: the choices as JSON, with a Copy button.

The choices are kept in the browser (local storage) between visits. A first visit starts with the chosen setup: Curves, flatter; Fine line depth; Bend 140%; Walk/Run at 7.5 km/h; Run/Sprint at 12 km/h; Walk/Climb at 70 degrees; forward lean 20.5 degrees; foot slide 100%; standing arm bend 10 degrees; Human proportions; the text colour, with amber as the custom colour.

## The model

The figure has two levels of parameters.

**Level 1, the pose**: the bend of each joint in degrees, where 0 is standing straight with the arms hanging. The arm and leg joints have a near side and a far side.

| Joint | What the angle is |
|---|---|
| ankle | toes raised from square to the shank |
| knee | shank bent back from the thigh's line |
| hip | thigh forward of the trunk's line |
| neck | head forward of the trunk's line (negative: held back) |
| shoulder | upper arm forward of the trunk's line |
| elbow | forearm bent up from the upper arm's line |
| lean | trunk forward of upright |
| lift | how far the lowest foot is off the ground, square to it, in standing heights (the flight of a running stride) |

**Level 2, speed and stride position**: an algorithm turns a speed in km/h and a stride position from 0 to 1 into a pose. The far side does what the near side does half a stride later. The step rate rises with speed, from about 115 steps a minute in a 5 km/h walk to about 195 in a 24 km/h sprint. The figure walks below about 7.5 km/h and runs above it.

The foot slide turns each thigh that is behind the body further back, or less far. In Eased bend, Key poses and both Gait curves the knee then bends so that the foot stays at the height under the hip it has with no slide, at the same angle: the foot stays on the ground for as long as with no slide, and leaves it further back, or nearer. This hold is only for a foot that is down behind the hip: it fades out as the foot lifts and as it comes forward under the hip, so a foot in the air, or landing in front, follows the slide alone and the leg moves smoothly through the stride. A straight leg can reach only so far back at the hip's height, so above 100% the reach grows less at a run than at a walk. Foot path keeps its foot down for longer, or shorter, from the same landing, so the foot leaves the ground further back. It never leaves more than 0.8 of the leg's reach behind the hip (or its own distance, where that is further), since beyond that the hip would have to sink to reach it. Foot path's running strides already reach that far, so a slide above 100% lengthens only its walk.

After the algorithm, the same steps apply to every pose: bend, forward lean, the foot slide's held foot, the standing arm bend, then the gradient. Last, a foot whose heel nears the ground has its toes brought down to the slope, so every footfall lands flat.

**Climbing**: from the Walk/Climb slope up or down (`walkClimbDeg`), none of that applies and the figure climbs instead, the same with every algorithm. The hip is held 0.6 of the leg's length off the slope and the shoulders 0.7 of the arm's, and the trunk leans along the slope to join them. Each hand and foot reaches for a hold on the slope, a leg to 0.78 of its length at the middle of its hold and an arm to 0.75, with the knees bent forward, the elbows back and the toes square to the slope's fall line. The four move one at a time: the near foot at the start of the stride, then the far hand, the far foot and the near hand, a quarter of a stride apart. While a hand or foot is on its hold, the hold passes from 0.1 standing heights ahead of its middle to 0.1 behind it; then it is lifted 0.07 off the slope on its way to the next. Climbing down is the climb up seen from the other side and run backwards: the figure faces the slope and each limb goes down to the next hold.

The climb covers the ground at the speed, as a walk or a run does, so changing gait at the Walk/Climb slope keeps the figure's pace: its strides a second times its stride length is the speed. Its holds are shorter than a walk's strides, so it makes its moves faster: at 11 km/h about 900 a minute, against a run's 169 steps. A slow climb keeps each hand and foot on its hold for three quarters of the stride, so three hold on at any time; from 1 to 3.5 m/s this falls to 0.4 of the stride, as a run's time on the ground falls, which lengthens the strides and slows the moves. Below 0.3 m/s the holds move less far at the same rate of moves, and standing still the figure holds on without moving. It is placed by its lower foot, as at any gradient: when both feet are between holds the pose's lift is the lower foot's height off the slope, so the hands stay on it.

### The algorithms

- **Eased bend**: one stride shape for every speed, with every joint's bend rising quickly at low speeds and levelling off towards a sprint.
- **Key poses**: a walk, a jog, a run and a sprint, each set by hand as eight poses through the stride, blended by speed.
- **Gait curves**: each joint follows a curve of its own through the stride, shaped on measured strides. Walking and running are different strides.
- **Curves, flatter**: Gait curves, with each foot held flat on the ground from its touchdown. It holds it for half as long as Foot path keeps its foot flat.
- **Foot path**: the feet are placed first. A foot stays still on the ground while it is down and is lifted higher behind as the speed rises. The hips and knees are solved to reach the feet, so a planted foot does not slide.

### Drawing

`skeleton(pose, body, gradient)` (or `FigureModel.points`) turns a pose into points: hip, shoulder, neck top, head centre and radius, and for each side the knee, ankle, toe, elbow and hand. Lengths are in standing heights, x forward and y up. The ground is the line through (0, 0) at the gradient, y = gradient times x; a wall is a gradient of `Infinity` or any very large one, such as `Math.tan(Math.PI / 2)`. The figure is moved so that its feet's lowest point lies on the ground (or `lift` off it), measured square to the slope. Up to 30 degrees it is raised straight up to it, with the hip above x = 0. From 60 degrees it is moved square to the slope and then along it until the hip is as high as a standing figure's (thigh and shank), so that a figure climbing a wall stays in the same view as one walking. Between 30 and 60 degrees it goes smoothly from the one to the other.

`drawFigure(points, style, pxPerHeight)` turns the points into what a display draws: strokes (polylines with round caps and joins) and circles, in view units with y down, each with a layer (far, body, near) and an ink (main, accent, outline). The far layer is drawn first at the style's far opacity. `pxPerHeight` is the pixels per standing height: no stroke is drawn thinner than 1.3 pixels, so the figure stays whole at text size. `VIEW_BOX` is the box the figure fits in.

The styles: Line, Line with depth (the far limbs fainter), Fine line (a thinner stroke, open head), Pictogram (Line with the near arm and leg outlined in black), Fine line depth, and Two colours (the near limbs in the second colour).

Proportions are segment lengths on any common scale. `bodyFromProportions` scales them so that head, neck, torso and legs make one standing height. The arms and feet keep the same scale but are not part of the height.

## Saving the figure

The Save button opens a menu:

- **Static SVG** or **Static PNG**: the figure at the current stride position (or the pose set by hand).
- **Animated SVG** or **Animated APNG**: one stride, looped, at the current speed and playback rate, in 24 frames that start at the current stride position.
- **Background**: none (transparent), dark or light. On a light background the figure is drawn in the light swatch's colours, on a dark one in the dark swatch's, and with none in the page's as shown.
- **Height**: 32 to 512 px. The width follows the figure's box.
- **Ground line**: also draws the ground at the current gradient.

A saved SVG has its colours written in, so it needs no page CSS. The animated SVG shows one frame at a time by SMIL `animate`; where SMIL does not run, it shows its first frame. Each PNG is drawn by the browser from the SVG on a canvas. The APNG is those PNG frames joined into one file by the library's `assembleApng` (an `acTL` chunk, then an `fcTL` chunk and the image data for each frame), with no other library.

## The code

| Path | What it holds |
|---|---|
| `index.html` | the page's markup: the stage, the controls and the panels |
| `page.js` | the controls: the page's state, drawing every view from the library, playing, cycling, saving, and keeping the choices |
| `export.js` | the browser's part of saving: an SVG drawn to PNG bytes on a canvas, and the download |
| `page.css` | the page's look, in the app's colours (dark ground, cream text, amber #DE9121) |
| `javascript/` | the library in plain JavaScript with JSDoc types, `stickfigure.js`: one classic script with no build step, which sets the global `StickFigure` in a page (also one opened from a file) and is returned by `require` in Node; `test.js` is the case check for it, or for any build of the same library, and also checks that no leg jumps between close stride positions at any foot slide, and that climbing covers the ground at the walking pace |
| `typescript/` | the library in TypeScript, kept in step with the JavaScript; `package.json` pins TypeScript and esbuild (`npm ci` installs them from `package-lock.json`): `npm run build` type-checks it and bundles `dist/stickfigure.js` (a global `StickFigure`) and `dist/stickfigure.cjs` (for Node), `npm test` builds it and runs the case check on the bundle, and `npm run check-js` type-checks the JavaScript library by its JSDoc types |
| `kotlin/` | the library in Kotlin for Android, package `fit.livepace.stickfigure`; `test.sh` compiles it and runs its case check with the Kotlin compiler alone |
| `swift/` | the library in Swift for iOS, a Swift package with the library `StickFigure`; `test.sh` builds it and runs its case check with `swiftc` alone |
| `python/` | the library in Python for drawing on a server, package `stickfigure`, with SVG output; `test_cases.py` is its case check |
| `cases/` | `make-cases.js` writes `figure-cases.json` from the JavaScript library (or a library named on its command line): bodies, stride timing, the stride clock, 2080 poses with their points (five algorithms, four setups with foot slides of 70% to 135%, three gradients, six speeds, four stride positions; then for Gait curves and Curves, flatter, slopes of 50 and 80 degrees up, 80 down and a wall, at five speeds, where the setups climb from 45 to 70 degrees), each setup's gait (whether it climbs, its strides a second and stride length) on level ground, steep slopes and walls, the drawings in each style, and the SVG ground lines of steep slopes |

## The libraries

Each library has the same parts, named alike (Python in snake_case). The JavaScript and TypeScript libraries are the same code, one with its types in JSDoc comments and one in TypeScript; a change to one is made to the other, and both give the same answers to the last digit. Every part is pure except the animation state, so a display needs only to call them.

| Part | What it is |
|---|---|
| `Pose` | level 1: the joint angles. `Pose.standing()` (`standingPose()` in JavaScript and TypeScript, `standing_pose()` in Python) is all zero. `JOINTS` lists each parameter with the range a control should offer. |
| `Proportions`, `PROPORTION_PRESETS`, `proportionPreset(id)` | segment lengths, and the five presets |
| `Body` | the lengths as shares of the standing height (`bodyFromProportions`, `Body.fromProportions`, `Body(proportions:)`, `body_from_proportions`) |
| `Algorithm` | the five algorithms by id: `eased`, `keys`, `curves`, `flatcurves`, `footpath`, each with a name and a note (`ALGORITHMS` in JavaScript, TypeScript and Python) |
| `Tuning` | `bend` (1), `walkRunKmh` (7.5: where walking changes to running, and with it the step rate), `fullestBendKmh` (24: the Run/Sprint pace), `maxLeanDeg` (none: the algorithm's own), `footSlide` (1), `standingArmBendDeg` (0) and `walkClimbDeg` (70: the slope up or down from which the figure climbs) |
| `FigureModel(algorithm, proportions, tuning)` | `pose(speedKmh, stridePosition, gradient)` gives the level-1 pose; `points(pose, gradient)` the figure's points, for that pose or one set by hand; `pointsAt(...)` both at once. `climbs(gradient)` says whether it climbs on that gradient, and `stridesPerSecond(speedKmh, gradient)` and `strideLength(speedKmh, gradient)` give its stride on it, climbing or not (`strides_per_second` and `stride_length` in Python) |
| `CLIMB` | the climb's shape, as "Climbing" gives it (`Climb` in Kotlin and Swift), with `climbStance(speedKmh)`, `climbStrideLength(speedKmh)` and `climbStridesPerSecond(speedKmh)` (`Climb.stance`, `Climb.strideLength` and `Climb.stridesPerSecond`; `climb_stance` and so on in Python) |
| `Stride` | the timing: `stepsPerMinute`, `stridesPerSecond`, `strideLength`, `stanceShare`, `effectiveSpeed`, `gaitName` (free functions in JavaScript, TypeScript and Python); the step rates and `effectiveSpeed` take the Walk/Run pace as well, 7.5 km/h if it is not given |
| `StrideClock` | a stride position that `advance(seconds, speedKmh, rate, walkRunKmh)` moves on |
| `FigureAnimation(model, speedKmh, gradient, restingPosition)` | a model with a clock and play, pause and stop: `frame(seconds)` gives the points to draw after that many seconds more, its clock moving at the model's `stridesPerSecond` on the gradient; `loopFrames(count)` gives one looped stride's frames |
| `Style`, `STYLES`, `styleById(id)` | the drawing styles |
| `FigureDrawing` | the strokes and circles to draw (`drawFigure(points, style, px)` in JavaScript and TypeScript, `FigureDrawing.of` in Kotlin, `FigureDrawing(points:style:pxPerHeight:)` in Swift, `draw_figure` in Python) |
| SVG (JavaScript, TypeScript and Python) | `figureSvgMarkup(drawing, colours)` for a page; `figureSvg(points, style, options)` and `animatedFigureSvg(frames, style, durationSeconds, options)` for files |
| APNG (JavaScript and TypeScript) | `assembleApng(pngs, delayMs)` |

To animate a figure on a display, make a `FigureAnimation`, call `play()`, and in the display's frame callback (`requestAnimationFrame`, a Choreographer frame or Compose's `withFrameNanos`, a `TimelineView` or `CADisplayLink`) call `frame(seconds since the last frame)`. Turn the points into a `FigureDrawing` and draw its items, scaling the view box to the view: on Android a `Canvas` with `Paint.Cap.ROUND` and `Paint.Join.ROUND` strokes and the far layer in `saveLayerAlpha`; on iOS a SwiftUI `Canvas` or Core Graphics path with round caps and the far layer in a transparency layer. A slider that drags through the stride sets `stridePosition`; `stop()` returns to the resting position. Each frame's pose is worked out afresh from the speed and stride position, with nothing carried between frames. The one exception is Curves, flatter: it finds each foot's touchdown once for each speed, gradient and foot slide, and caches it.

On a server, Python's `FigureAnimation.loop_frames(24)` with `animated_figure_svg(frames, style, 1 / strides_per_second(speed), height_px)` gives an animated SVG of one stride. Its SVG is byte for byte the JavaScript library's.

To check the libraries: `node javascript/test.js`; in `typescript/`, `npm ci` once, then `npm test` and `npm run check-js`; then `python3 -B python/test_cases.py`, `kotlin/test.sh` and `swift/test.sh`. After a change to the model, `node cases/make-cases.js` writes the cases again from the JavaScript library. Each compares every case within 1e-6 (Python's largest difference is about 6e-14).
