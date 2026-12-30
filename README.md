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

`index.html` names https://joke-machine-demo.vercel.app as the page's address, for link previews. Change it
there if the page moves.

## How it decides

- CPython runs in the browser through [Pyodide](https://pyodide.org), stored in `vendor/`.
  `py/machine.py` records what the program printed and which line printed it.
- `js/checker.js` looks only at that output, never at the code, so any fix that tells the joke right
  passes. It works out what each listener should hear: a short name, a hyphenated name and a blank one.
- Every run has limits: 1.5 seconds of thinking, 60 lines, 100,000 letters, 10 seconds of sleep and
  128 MB of memory for all of Python, which the browser itself enforces.
  When one is reached, the page says which. A telling is on stage for about 11 seconds at most, and the
  Run button turns into Stop or Skip while it lasts.
- The first telling of each joke is a recording of that program's real output, so nobody waits for
  Python to load. A test compares the recordings with a fresh run.

## Programs from strangers

A homemade hunt is a link with somebody else's code in it, so a program is never trusted.

1. **A short list of Python.** `py/machine.py` refuses any syntax, function or method that isn't on its
   list. There are no classes, no `try` and no underscore names. Syntax and functions are checked before
   the program starts. Method calls and arithmetic go through helpers that check them as they happen.
2. **A sealed box.** Even a program that got past the list would be in `sandbox/frame.html`: a frame
   with no origin of its own, so no access to the page, its storage or its cookies, and a policy that
   allows no network requests. Each program gets a new Python, which is destroyed when it has run. The
   file refuses to start in a frame that isn't sealed, on this site or any other.
3. **No trust in the answer.** Output reaches the page only through `js/output.js`, which checks its
   shape and keeps at most 2,000 letters, so no program can keep the page busy. A joke that had to be cut
   short is never right.
4. **Whose words are these?** Headings hold only the page's own words. Anything a program or a link says
   is shown in the machine's bubble, as code or in a marked quote.

A homemade hunt runs nothing and shows none of its words until somebody presses Play or looks inside,
and it is labelled as made by a friend or classmate the whole time. Nobody checks the words in it.

## Privacy

No sign-up, tracking, storage or AI calls. Nothing a child types is sent anywhere. A homemade hunt
travels in the part of the link after `#`, which browsers don't send to the server, but anyone who has
the link can read the joke and the code.

## Tests

```
npm test
```

Needs Node 22 or newer and Python 3.12 or newer. No packages to install. `npm run test:browser` checks the
sandbox, the memory limit and the guest quotes in a real Chrome. After changing a joke, run
`npm run bake` to record its first telling again.
