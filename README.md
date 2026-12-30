# Joke Machine Bug Hunt

A joke machine tells jokes wrong. Its programs never crash: the punchline comes out first, it says
`{name}` out loud, it calls everybody "name", it glues two words together, or it laughs 300 times.
Children guess what should have happened, find the line, change one thing, run real Python and say
how they knew. Then they can break a working joke themselves and send it to a friend as a link.

An independent project by Abdallah Safi, inspired by the Joke Machine project in
[Kids Learn AI's Term 1](https://www.kidslearnai.ca/lessons/term-1-hello-python) and the six steps in
its [debugging article](https://www.kidslearnai.ca/blog/teach-kids-to-debug-python).

## Run it

It is a static site with no build step. It needs a web server, because browsers won't start Python
from a double-clicked file.

```
python3 -m http.server 8123
```

Then open http://localhost:8123.

One link per bug: `#blurter`, `#curly`, `#same`, `#gluey`, `#giggler`. `#make` opens "Break it yourself".

## How it decides

- CPython runs in the browser through [Pyodide](https://pyodide.org), stored in `vendor/`, inside a
  worker. `py/machine.py` records what the program printed and which line printed it.
- `js/checker.js` looks only at that output, never at the code, so any fix that tells the joke right
  passes. Each run is checked for three listeners: a short name, a hyphenated name and a blank one.
- A program that never ends is stopped after 1.5 seconds. If Python itself hangs, the page throws the
  worker away after 4 seconds and starts a new one.
- The very first telling of each joke is a recording of that program's real output, so nobody waits
  for Python to load. A test compares the recordings with a fresh run.

## Privacy

No sign-up, tracking, storage or AI calls. The page's security policy blocks requests to any other
site. A homemade hunt is carried in the part of the link after `#`, which browsers don't send to the
server. Its code is shown as plain text and runs only in the sandbox: `random`, `time` and `math` are
the only modules a program can import.

## Tests

```
npm test
```

Needs Node 22 or newer and Python 3.12 or newer. No packages to install. After changing a joke, run
`npm run bake` to record its first telling again.
