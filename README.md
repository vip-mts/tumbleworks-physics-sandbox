# Tumbleworks

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/vip-mts/tumbleworks-physics-sandbox/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/vip-mts/tumbleworks-physics-sandbox/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox game that plays offline in a desktop browser from its own
files. Build with beams, girders, wheels, balloons, rockets, glass and weights,
then press **Space** and watch your construction hold — or tumble.

## How to play

- **1–7** pick a part (Beam, Girder, Wheel, Balloon, Rocket, Glass, Weight).
  Each part costs scrap; deleting one refunds it.
- **Click** to place the selected part. Parts placed touching another part weld
  to it — chain beams end to end to build bridges, bolt balloons to a capsule
  to lift it, strap a rocket underneath for thrust.
- **R** rotates the part you are about to place. **Right-click** (or **X**) deletes
  the part under the mouse.
- **Space** runs or pauses the physics. While it runs, drag any part with the
  mouse to shove it around.
- **L** switches level, **C** clears the level and starts it fresh.

## The four levels

1. **Free Yard** — open ground, unlimited scrap. Build anything.
2. **Gap Bridge** — bridge the cliff gap so the little motor cart rolls to the
   flag on the far side.
3. **Star Lift** — lift the gold capsule up to the star with balloons and rockets.
4. **Tower Topple** — knock every crate off the platform with 60 scrap.

## Under the hood

- A hand-written rigid-body engine (`game/src/physics.js`): gravity, SAT
  collision between circles and boxes, sequential impulse solving with
  friction, and weld joints that snap when overloaded.
- Balloons lift with a real buoyancy force, rockets burn 5 seconds of thrust,
  glass shatters on hard impacts, motor wheels drive the cart.
- All sound is synthesised with WebAudio — no audio files, no network requests.
- Deterministic: `?shot=motion|collapse|toolbar|build&seed=N` stages the four
  screenshot scenes from a fixed seed.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

`main.ts` (Node 22+, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
