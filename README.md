# Penguin Slide

A sliding ice puzzle, made for [Tinkerbin](https://tinkerbin.co.uk).

Swipe and the penguin slides across the ice until it bumps into something. There are no brakes, so plan your stops and land right on the fish.

- 40 rinks on a 10×10 grid that start very easy, so they suit kids too.
- Cracked ice breaks into water once you've slid over it. Snowballs can be pushed, and a snowball pushed into a hole fills it with new ice.
- Undo is free and unlimited. Every rink was checked by a solver, and the fewest possible moves are shown so you can go for three stars.

Play it at **https://plan2pixel.github.io/penguin-slide/**

Swipe, use the on-screen arrows or the arrow keys. Works in a sandboxed iframe, on phones and in the 16:9 Tinkerbin player. Progress in `localStorage`, sound after the first tap with a mute button, and pause with ❚❚, P or Esc.

```bash
npm install
npm run dev
npm run levels   # remake the 40 rinks with the solver
npm run build
```

Vite and TypeScript with no runtime libraries. MIT licence.
