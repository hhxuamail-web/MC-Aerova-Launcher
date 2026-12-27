# Fengman Aerova Launcher 2.1.2 Release Notes

## Memory Optimization in the Toolbox

- Adds **Memory Optimize** to the Toolbox, using the same practical PCL approach: trim the idle working sets of background processes so Windows can reclaim physical memory pages that are not currently needed.
- Shows live stages and progress, then reports available memory before and after optimization, working-set memory trimmed, processes trimmed, and elapsed time.
- Only targets processes accessible to the current user. It never terminates programs and never modifies game files, worlds, mods, or download caches.
- Prevents overlapping runs so the same optimization cannot start twice at once.

## Optimize Memory Before Launch

- Adds **Optimize memory before launch** under **Settings → Performance**, disabled by default.
- When enabled, normal launches, multiplayer server launches, and Safe Mode launches all perform the safe pass before the game starts.
- A failed automatic optimization is logged and never blocks the game launch.

## Verification

- `npm run test:memory-optimizer` performs one real safe memory pass and validates its result fields.
- `npm run test:ui` verifies the Toolbox entry, modal, Settings switch, and main-process IPC wiring.

