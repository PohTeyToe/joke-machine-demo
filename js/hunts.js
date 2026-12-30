// The five built-in hunts. Every program runs without an error and tells the joke wrong.
export const AUDIENCE = [
  { id: "bo", name: "Bo", label: "Bo" },
  { id: "ama", name: "Ama-Rose", label: "Ama-Rose" },
  { id: "ghost", name: "", label: "The ghost" },
];

const program = (...lines) => ['name = input("Your name? ")', ...lines].join("\n");

export const HUNTS = [
  {
    id: "blurter", bug: "The Blurter", look: "mouth",
    setup: "Why did the chicken cross the playground?",
    punch: "To get to the other slide!",
    code: program(
      'print(f"Hello, {name}!")',
      'print("To get to the other slide!")',
      'print("Why did the chicken cross the playground?")',
      'print("ha" * 3)'),
    predict: {
      ask: "After hello, what should Bo hear first?",
      options: [
        { t: "The question", ok: true },
        { t: "The answer", no: "That's what it just did." },
        { t: "The laugh", no: "Laughing at what? Nobody has said anything funny yet." },
      ],
    },
    clues: [
      "Read the code from the top, like Python does. What gets said first?",
      "Which line has the answer in it? How many lines run before it?",
      "Tell the joke to a friend in the right order. Now follow your finger down the code. Where do you two disagree?",
    ],
    label: "Python went down the page one line at a time, and the answer was higher up than the question. It never waits for the funny part.",
  },
  {
    id: "curly", bug: "Curly", look: "curly",
    setup: "What do you call a sleeping dinosaur?",
    punch: "A dino-snore!",
    code: program(
      'print("Hello, {name}!")',
      'print("What do you call a sleeping dinosaur?")',
      'print("A dino-snore!")',
      'print("ha" * 3)'),
    predict: {
      ask: "Bo typed Bo. What should the machine say?",
      options: [
        { t: "Hello, {name}!", no: "That's what it just said. Bo looked behind the chair." },
        { t: "Hello, Bo!", ok: true },
        { t: "Hello, name!", no: "Is anyone here called name?" },
      ],
    },
    clues: [
      "Python said the curly brackets out loud. Which line made it do that?",
      "Python says text exactly as it's written. What would make it look inside the brackets?",
      "Find a line in one of your own programs where curly brackets worked. Compare the two, one character at a time.",
    ],
    label: "That print said {name} exactly as it was typed. An f in front of the quotes is one way to get the real name in there. Do you know another?",
  },
  {
    id: "same", bug: "The Same-Namer", look: "tag",
    setup: "Why was the math book so sad?",
    punch: "It had too many problems!",
    code: program(
      'print("Hello, " + "name" + "!")',
      'print("Why was the math book so sad?")',
      'print("It had too many problems!")',
      'print("ha" * 3)'),
    predict: {
      ask: "Ama-Rose is next. What should she hear?",
      options: [
        { t: "Hello, name!", no: "That's what it would say now. She's getting a sticker too." },
        { t: "Hello, Bo!", no: "Bo is the frog. She's Ama-Rose." },
        { t: "Hello, Ama-Rose!", ok: true },
      ],
    },
    clues: [
      "Tap Bo, then tap Ama-Rose. What changes? What stays the same?",
      "Line 1 puts the typed answer in a box. What's written on the box?",
      "One line mixes words to say with things to look up. How does Python tell which is which?",
    ],
    label: "In that line, name had quotes around it, so it was only four letters. Without quotes, it's the box with the typed answer in it.",
  },
  {
    id: "gluey", bug: "Gluey", look: "goo",
    setup: "Who did that GIANT burp?",
    punch: "{name} did!",
    code: program(
      'print("Who did that GIANT burp?")',
      'print(name + "did!")',
      'print("ha" * 3)'),
    predict: {
      ask: "Who did it? What should the machine say?",
      options: [
        { t: "Bo did!", ok: true },
        { t: "Bodid!", no: "That's what it just said. What's a Bodid?" },
        { t: "Bo!", no: "Closer to a sneeze than an answer." },
      ],
    },
    clues: [
      "Read what it said out loud. Don't add any pauses it didn't say.",
      "Python joins two pieces exactly as they are. How does the first piece end? How does the second one start?",
      "The ghost heard nothing wrong. Why can't the ghost catch this bug?",
    ],
    label: "The + stuck the two pieces together with nothing in between. A space has to come from somewhere.",
  },
  {
    id: "giggler", bug: "The Giggler", look: "laugh",
    setup: "What do you call cheese that isn't yours?",
    punch: "Nacho cheese!",
    code: program(
      'print(f"Hello, {name}!")',
      'print("What do you call cheese that isn\'t yours?")',
      'print("Nacho cheese!")',
      'print("ha" * 300)'),
    predict: {
      ask: "How long should it laugh?",
      options: [
        { t: "Not at all", no: "It's a good joke! It should laugh a bit." },
        { t: "Until bedtime", no: "That's what it's doing now." },
        { t: "A few ha's", ok: true },
      ],
    },
    clues: [
      "Which line does the laughing?",
      "That line has two parts with a star between them. What does each part do?",
      "Change one part, run it, and count what comes out. What did that part control?",
    ],
    label: "Text times a number repeats the text. Python did exactly what it was told, 300 times.",
  },
];

/** The working program a child starts from in "Break it yourself". */
export const quote = (s) => '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
export const workingProgram = (q, a) => program(
  'print(f"Hello, {name}!")', `print(${quote(q)})`, `print(${quote(a)})`, 'print("ha" * 3)');

export const OWN = {
  own: true, bug: "The Mystery Bug", look: "mystery",
  clues: [
    "Compare what it said with how the joke should go. What's the first difference?",
    "Tap the lines one by one. Which one says the odd bit?",
    "Read that line one character at a time, out loud.",
  ],
};

/** In the jars, the bugs carry on being themselves. These lines are written here; Python isn't involved. */
export const JARS = {
  blurter: { lines: ["Because they taste funny!", "Why don't sharks eat clowns?"], pose: "oops" },
  curly: { lines: ["Let me out, {whoever_you_are}!"], pose: "curly" },
  same: { lines: ["Bye, name! Bye, name! Bye, name!"], pose: "literal" },
  gluey: { lines: ["Pleaseopenthelid!"], pose: "glued" },
  giggler: { lines: ["ha".repeat(300)], pose: "flood" },
};
