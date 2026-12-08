# Bio Stream Health Tracker

Angular proof of concept for a clean, anatomy-first wellness dashboard. The opening screen puts sample results on a rotatable human model. Native scrolling drives GSAP camera transitions through cardiovascular, metabolic and electrolyte chapters.

## Run locally

Requires Node 24.15+ or Node 26+ and npm.

```sh
npm ci
npm start
```

Open http://127.0.0.1:4300/. The prepared anatomy asset is included; Python and asset downloads are not needed to run the application.

## GitHub Pages

Pushes to `main` build and publish the app with [the Pages workflow](.github/workflows/pages.yml). Pull requests run the tests and build. On GitHub, set **Settings → Pages → Source** to **GitHub Actions**. The workflow builds under the repository's URL path so the anatomy and language assets load there.

## Interactions

- Click an organ or its label to focus its anatomy and inspect the available results.
- Open Explore anatomy for all twelve major body systems. Search named bones, muscles, nerves and vessels, or select an organ to focus its geometry. Reproductive systems contain internal anatomy without linked tests.
- Open the Reader POC from the header to view the reader experience in a new tab.
- Scroll to move between results; use the small chapter controls for direct navigation.
- At scroll position zero, drag on either axis up to 180 degrees in each direction. On touch screens, enable Rotate in 3D for vertical manipulation; ordinary swipes scroll the page. Scrolling returns the model to its front orientation and disables dragging below the first pixel.
- Select a previous check-in to change the sample measurements.
- Open the fullscreen UniFlow globe for the Foxtrot search, typing placeholders, side menu, flags and regional formats. Atlas content supports English and French.
- Choose a male or female mannequin and skeletal reference in Profile. The female mannequin has a petite shoulder line, a tapered waist, curved hips and a softly defined chest. Both have a smooth, neutral pelvis.
- Edit the demo profile or add an available test to a browser-local plan.

Reload starts at the top. Dialogs preserve background scroll position and restore focus without scrolling. Inspector tabs use UniFlow staged blur/fade transitions; plan rows blur, fade and collapse on removal, and dialog height follows smoothly. Loading outlines are generated from the delivered male/female body meshes and positioned using the same camera framing.

The initial screen has no sidebar or persistent result cards. Profile, language, history and test-plan controls open on demand. Material dialogs provide focus trapping and Escape dismissal. The language experience is lazy loaded with an immediate skeleton placeholder. Anatomy loading also uses a skeleton and fades into the scene. Reduced-motion preferences disable camera transition smoothing; results remain accessible when WebGL is unavailable.

Manual dragging rotates the anatomy on both axes around its standing center while keeping the camera fixed. The model stays front-facing throughout the scroll narrative. Section snapping is armed only after scrolling stops within 28 pixels of a boundary; fresh scroll input releases it immediately. Desktop chapter text has a short sticky hold. Header height is reserved in the viewport and section layout. UniFlow normalized pipe drawing withdraws connectors during rotation and redraws them after release. Native scroll progress is filtered once, then evaluated on a continuous orbit; fast direction changes cannot interpolate the camera through the torso. The GSAP render loop draws only when something changes, with no artificial 30 fps limit. Device pixel ratio and display LODs limit rendering cost.

Actions use bordered ripple buttons or a single directional underline. Underlines retract away from the pointer and return on exit; duplicate text decorations and borders are removed. The wordmark and progress dots have neither border rings nor underlines. Profile inputs and selects use the UniFlow controls.

## Scope and data

Alex has fictional fixture results for ten non-reproductive systems, including within-range, above-range and below-range examples. All measurements, reference ranges, dates and test availability are illustrative. Product screens omit demo badges; this does not make the fixtures clinical data. There is no reader connection, account service, order processing or payment integration. A planned test does not become a measured result. Profile changes do not alter the sample reference ranges. Profile preferences, language and the demo plan persist only in the current browser.

The body reference switches both the mannequin and its underlying skeletal frame, independently of the profile's interpretation field. The female frame uses Visible Human Female scan geometry for the skull, spine, rib cage, shoulder girdle, pelvis and major leg bones. Z-Anatomy supplements its arms, hands, feet and some cutaways. Most organ meshes are shared, and the height and weight settings scale the reference. The twelve-system organization follows Innerbody, with models from the openly licensed sources below.

Biomarkers map to one or more body systems. Anatomical highlighting communicates that relationship, not a diagnosis or organ-health score. Educational explanations link to MedlinePlus in the credits.

## Source layout

- `src/app/anatomy-viewer.component.ts`: Three.js lifecycle, organ picking, display LODs, body rotation and camera narrative.
- `src/app/camera-motion.ts`: orbit sampling and refresh-rate-independent scroll smoothing.
- `src/app/connector-motion.ts`: UniFlow motion lifecycle and normalized pipe drawing.
- `src/app/app.component.*`: dashboard, result chapters, inspectors, history, profile and test plan.
- `src/app/health-data.ts`: typed sample measurements, system mappings, reference boundaries and English/French content.
- `src/app/language-picker.component.ts`: published `uniflow-ui/geography` integration; the library is not modified.
- `public/assets/anatomy/`: compressed selectable GLB, anatomical manifest and attribution.
- `scripts/`: asset preparation, compression, domain tests and browser verification.

## Checks

```sh
npm test
npm run typecheck
npm run build
```

With the development server running:

```sh
npm run check:browser
```

The browser checks use installed Chrome on Windows. Set `CHROME_BIN` to another Chrome executable or `ATLAS_URL` to another preview origin. Screenshots and check results are written to ignored `artifacts/`. Checks cover organ/substructure selection, scroll focus, historical values, unmeasured states, test planning, fullscreen language switching, shared effects, profile persistence, responsive layouts, reduced motion, touch scrolling and WebGL fallback. `node scripts/review-motion.mjs` uses the development build to verify the stationary rotation center, connector redraw and body surfaces. `node scripts/measure-performance.mjs` measures actual WebGL draws during scroll, and idle rendering, against the production preview at port 4301.

The production output is `dist/health-atlas/browser/` and can be served by a static web server. No external API or imagery service is required at runtime.

## Anatomy assets

Detailed organs and adapted outer surfaces come from the [Human Reference Atlas / HuBMAP v1.2](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html), CC BY 4.0. The skeletal frames use [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy), CC BY-SA 4.0, and [BoneHub Visible Human Female](https://huggingface.co/datasets/BoneHub/visible-human-3d-models), CC BY 4.0. BodyParts3D provides the aorta and the hand skin under CC BY 4.0. The adapted GLBs are distributed under CC BY-SA 4.0. Full credits and transformations are in `public/assets/anatomy/CREDITS.txt`.

The approximately 7 MB overview asset includes both skeletal references for an immediate switch after loading. The approximately 15.6 MB expanded atlas is requested only when needed. Its manifest provides over 1,800 named selectable structures. The initial JavaScript and CSS bundle is approximately 1.56 MB raw or 343 kB estimated transfer.

To regenerate, place these official downloads in `.cache/`:

- `https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/partof_BP3D_4.0_obj_99.zip` as `bodyparts3d.zip`
- `https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/partof_parts_list_e.txt` as `parts.tsv`
- `https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/partof_element_parts.txt` as `elements.tsv`

- From [Z-Anatomy's Unity models](https://github.com/Z-Anatomy/Unity-app_Z-Anatomy/tree/PC-Version/Z-Anatomy%20PC/Assets/Models/1.0%20Models): `SkeletalSystem100.fbx`, `Joints100.fbx`, `MuscularSystem100.fbx`, `NervousSystem100.fbx`, `LymphoidOrgans100.fbx`, `CardioVascular41.fbx`, `VisceralSystem100.fbx`.
- From [HRA v1.2 models](https://github.com/hubmapconsortium/ccf-releases/tree/main/v1.2/models): `VH_M_Heart.glb`, `VH_M_Kidney_L.glb`, `VH_M_Kidney_R.glb`, `VH_M_Liver.glb`, `VH_M_Lung.glb`, `VH_M_Pancreas.glb`, `Allen_M_Brain.glb`, `VH_M_Spinal_Cord.glb`, `VH_M_Skin.glb`, `VH_F_Skin.glb`, plus the digestive, lymphatic, urinary and internal reproductive HRA files listed in `CREDITS.txt` and `scripts/prepare-systems.mjs`.

For the optional asset build, create `.cache/anatomy-env` with `python -m venv .cache/anatomy-env`, then install `numpy scipy scikit-image trimesh fast-simplification` with that environment's Python/pip. Run `npm run assets:anatomy`. The build downloads the pinned BoneHub meshes missing from `.cache/bonehub-female`. It registers the bone surfaces and their skin references, preserves named structures and creates display LODs. Compression verifies triangle winding and limits added position error to 0.1 mm.

## Future reader integration

Keep reader acquisition separate from presentation. Replace the sample result collection with an adapter that supplies a stable biomarker ID, measured value, units, collection time, specimen type, test/method identity, source, quality state and source-provided reference interval. Map validated biomarker IDs to anatomy through the existing system mapping. Do not infer supported assays from this mock dataset.

The reader process experience can become a separate `/reader` route, reusing the reader web kit's Three.js/GSAP approach. Authentication and test ordering can be added behind the existing profile and test-plan entry points once their APIs are defined.

Additional checks: `node scripts/check-new-flow.mjs` covers all twelve systems, named structure selection, two-axis rotation, scrolling locks, gentle snapping, reload position, dialog preservation and plan-row animations. `node scripts/check-loading.mjs` checks delayed asset/chunk loading and smooth skeleton handoffs. `ATLAS_FULL_ATLAS=1` enables expanded-atlas coverage in the scroll benchmark.

`node scripts/check-rotation-and-handoff.mjs` verifies silhouette framing against the delivered mesh, both 180-degree limits, underline withdrawal/return, and vertical touch rotation.
