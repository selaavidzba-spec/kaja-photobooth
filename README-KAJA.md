# KAJA Photobooth

Updated source project. Install dependencies using `pnpm install` (or `npm install`), then run `pnpm dev` and open http://localhost:3000. For production run `pnpm build`. Deploy the repository to Vercel using the Next.js preset. Camera requires HTTPS or localhost.

- Effect names are clickable; hover backgrounds expand from the left, with right-only padding.
- Hand tracking defaults to off. Switch it on to use the camera gestures. Face tracking is independent.
- Upload uses the native image picker; live returns to camera. Download exports the processed canvas or captured photo.
- Collage: select a region, upload an image, or press the shutter to frame a camera shot and press again to capture. Four slots persist while switching effects. Download exports the composition.
- Original collage artwork and existing masks are included. Typography uses Instrument Serif Regular (400) throughout the interface, with Instrument Serif Italic (400) for the J in both KAJA wordmarks. Google Fonts loads both styles at runtime; internet access to Google Fonts is required, with a generic serif fallback.

Validation: modified TypeScript files passed transpile syntax diagnostics. Full dependency install/build and browser/webcam tests were not possible in the editing environment because npm registry DNS resolution failed. Verify camera permissions, MediaPipe model loading, each effect, and export on the target browser before publishing. Existing dependency versions and original four effects were retained.

## Update: five-slot collage and Random
New 2048 × 1539 template, five alpha masks, manual face-centre click and auto reset. Browser build and camera not tested in this environment.
