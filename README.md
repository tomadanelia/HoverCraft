# Flymobile — The Underpass

Fly a magnetic hovercraft through an abandoned network of industrial conduits. Choose routes, manage momentum and keep the hull intact. End your flight from the pause menu to save the recording, or keep exploring until the hull fails.

## Local setup

Use Node 22.20 or newer. Run `npm ci`, then `npm run dev`. Open the local address printed by Vite in a WebGL 2 browser.

Run `npm run build` for a type-checked production build and `npm run preview` to serve it locally. The app runs entirely in the browser. Three.js renders the vessel, machinery and tunnel, PixiJS draws the instruments, and React and GSAP handle the interface.

## Pilot controls

| Action | Keyboard | Touch or pointer |
| --- | --- | --- |
| Steer | WASD or arrows | Drag from the initial contact point |
| Fire pulse | Tap or hold F | Left mouse button or Pulse |
| Accelerate | Hold Shift | Hold Thrust |
| Brake to hover | Hold Space | Hold Brake |
| Pause or end the flight | Esc or P | Pause icon |

The vessel accelerates to 144 km/h at cruise and 223 km/h under thrust. Each junction adds 4.5 km/h to both speeds up to 180 and 259 km/h respectively. The brake lets you stop forward movement while adjusting altitude and lateral position. Faster impacts cause more damage. Steer around derelict craft wedged into the floor, ceiling or walls.

Steer to bring a target inside the brackets within 86 m. Two pulses destroy a crawler or wreck. A single hit during a lunge destroys the crawler and earns a countershot bonus. Watch the three cells beneath Pulse. They recharge automatically, and firing without a lock still consumes a cell.

Crawlers drop from above, feint across the passage or pursue from the side. Listen for directional scraping and watch for a flare of red eyes. Once the incoming warning appears, change altitude or move sideways to evade the lunge. An impact can trigger a brief close-up, which is disabled by the device’s reduced motion setting.

The first junction is 175 m from the entrance. Steer left or right when the passage prompt appears. Tap a route or steer during the last 80 m. The choice locks in 24 m before the fork. The vessel takes the nearer opening if no direction was chosen. It banks through a 90° bend while you retain altitude control. The renderer streams short sections around the current position and briefly previews both exits. The simulation creates hazards only for the chosen passage.

## Scoring

Each metre earns one point, doubled at boost speed. Thread turquoise gates for 150 points and a pulse cell. Clear wrecks for 100, dodge a crawler for 125 or skim either obstacle for 225. A crawler kill earns 300, rising to 500 for a countershot.

Keep the chain alive by landing another action within four seconds. Every two actions increase the multiplier on event points by one, up to 5×. Hull damage resets the chain. Each junction pays 100 points and every fifth junction earns a 1,000-point checkpoint bonus before multipliers.

- Resupply repairs up to 20 hull and restores all three pulse cells.
- Infested doubles points through the next passage and sends two crawlers. The chain multiplier can reach 10× on that route.

After a flight, press R to try again. The browser keeps the highest score separately from the recent log.

## Flight logs and live viewing

The browser records up to 12 flights locally using fixed-step control changes and a per-flight seed for crawler behavior. Playback supports 0.5×, 1× and 2× speed. Recordings from both earlier versions replay with their original handling.

To spectate, open a pilot window from the Spectate screen and fly there. Keep both windows visible on the same origin and browser profile. The game pauses if the pilot tab is hidden.

## Verification

Use `npm test` for the simulation tests. With Google Chrome installed and Vite at port 5173, run `npm run test:browser`. Set `APP_URL` to test a different local port.

The [artwork notes](ARTWORK.md) describe the supplied reference files and generated assets.
