# Leadlight

A small glass figure has fallen out of a great window. The only safe ground is light of its own
colour. Walk the figure, turn the sun, reach the empty roundel.

Work in progress: the rules, the solver and a flat-colour version of all four levels are done.

## Run it

Needs only [Podman](https://podman.io).

```bash
./dev start
```

Then open http://localhost:5173. To play on a phone on the same network, use `BIND=0.0.0.0 ./dev start`.

| Command | What it does |
|---|---|
| `./dev test` | Type check, unit tests, solver, ablations, replays |
| `./dev solve` | Solves every level and prints the times. `--write` saves the replays |
| `./dev shots` | Browser checks, and screenshots into `shots/` |
| `./dev build` | Static site into `dist/` |

URL parameters: `?level=01-lauds`, `&t=0.5`, `?replay=01-lauds`, `&debug=1`.
