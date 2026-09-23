# Orbit Salvage

A self-contained orbital recovery game built with HTML, CSS, and JavaScript. No build step, backend, external asset, or third-party runtime dependency is required. The page uses system fallback fonts.

## Play

Run `npm start` in this directory and open [http://127.0.0.1:4173](http://127.0.0.1:4173), or open `index.html` directly in a browser.

- **W / ↑** thrust; **A / ←** and **D / →** rotate.
- **Shift** or **X** brakes; **E** attaches or releases the nearest pod within tether range.
- On a phone, hold the on-screen burn, steer, and brake buttons; tap **HOOK** to connect or release the tether.
- Return each tethered pod to the green dock marker at low speed. Three deliveries complete the run.
- The mission lasts four minutes. Rocks, sector edges, and running out of the recovery window can end a flight.
- Select **↻** any time to restart. The music-note button mutes/unmutes generated sound effects.

## Notes

The game and its visuals are original canvas/CSS work. The project has no npm dependencies. Browser-local verification is documented in the handoff.

## License

This game and its original visual assets are dedicated under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/legalcode).
