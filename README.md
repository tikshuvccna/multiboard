# MultiBoard

One Windows app that combines screen annotation (Epic Pen / Ink2Go), zoom and demo tools (ZoomIt; live, frozen, or fixed so that the picture stays still for the audience), screen capture and image editing (PicPick), and an endless whiteboard (move, zoom, small map). Pressure-sensitive pen input, Hebrew and English interface.

Built with Electron (plain JavaScript, no bundler).

## Run

```
npm install
npm start
```

## Build the installer

```
npm run dist
```

Produces a setup installer, a portable `.exe` and a `.zip` in `dist/` (unsigned).

## Notes

- Windows only for now; a Rust rewrite for Windows, macOS and Linux is planned once the feature set is final.
- Test aids: `electron . --selftest=<dir>` (add `--stages=search,keys` for chosen parts only), and `--cmd=<command>` to drive a running copy.
