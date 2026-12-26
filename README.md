# Spark Seven: Heroes of the Shattered Realms

An original browser game: a co-op action-platformer story (five realms, seven heroes, five bosses) plus an arcade
kart racer (five tracks, drift boosts, items, CPU racers). One to three players online. Keyboard and mouse,
controller, or touch.

Everything in it is original and generated in code: characters, worlds, story, sound effects and music.

## Play

**https://thesodaman.github.io/spark-seven/**

The website is just `index.html` and `game.js` at the top of this repository, served by GitHub Pages. No server
code, no database, no build step on the host. The source that builds `game.js` is in `source/`.

Online play is browser-to-browser (WebRTC). The host's browser runs the game; a 4-letter room code or an invite
link (`?room=CODE`) connects up to two friends. Rooms are introduced through the free public PeerJS service.
Progress and settings are saved in each player's browser, and Settings has a save code for moving them to
another device.

## Controls

| | Keyboard and mouse | Controller | Touch |
|---|---|---|---|
| Move / steer | WASD or arrows | Left stick | Left thumb stick |
| Look | Mouse | Right stick | Drag on the right side |
| Jump (double jump) | Space | A | JUMP |
| Attack | Click or J | X or RT | HIT |
| Power | Right-click, E or K | RB | POWER |
| Morph | Q or L | Y or LB | MORPH |
| Dash | Shift | B | DASH |
| Race: gas / brake | W / S | RT or A / LT or B | auto / BRAKE |
| Race: drift | Space or Shift | RB or X | DRIFT |
| Race: use item | E, Ctrl or click | LB or Y | ITEM |
| Pause | Esc or P | Start | II |

## Development

    cd source
    npm install
    ./build.sh            # bundles src/ into dist/  (MINIFY=1 ./build.sh for the release build)
    python3 -m http.server 8765 --directory dist

Automated checks (headless Chrome):

    node test/adv.mjs     # autopilot plays every realm start to finish
    node test/fuzz.mjs    # collision stress test: every hero, every realm, random input and high-speed launches
    node test/race.mjs    # full races on every track at every CPU skill level; add "fuzz" for random driving
    node test/mp.mjs adv  # three-player online session (also: race)

Built with three.js and PeerJS (both MIT licensed).
