---
{
  "slug": "robot-battle-tournament-in-class",
  "title": "How to run a robot battle tournament in class (no kits needed)",
  "answer": "Open the Circuit Rebels board on the projector and pick Robot tournament. Students join on their own devices with a 4-letter code, and build a robot from parts that sense, think and act. The board runs the bracket, students predict each winner, and every fight ends by explaining why the winner won.",
  "summary": "Run a robot battle tournament on your projector: students build robots on Chromebooks, predict every match and see why each robot won. Free, no kits.",
  "topic": "classroom-games",
  "date": "2026-12-21",
  "updated": "2026-12-28",
  "image": "/img/blog/robot-tournament-up-next.webp",
  "alt": "The board's Up Next card for a quarterfinal in the Lights out arena: FLIPZ (Wedge, Camera, Owl plan, Flipper) against DRUMROLL (Legs, Ultrasonic, Turtle plan, Drum), their stat bars side by side, and the prediction bar at 4 picks for FLIPZ and 2 for DRUMROLL.",
  "try": { "game": ["host", "practice"], "lesson": ["robot", "rules"] },
  "facts": [
    { "claim": "Students join a class game with a 4-letter code (no I or O)", "source": "server.js newCode(), CODE_LETTERS" },
    { "claim": "Up to 48 players can join one game", "source": "server.js MAX_PLAYERS" },
    { "claim": "A name is up to 14 letters", "source": "public/play.html #builder maxlength" },
    { "claim": "Classic parts: Wheels, Treads, Legs, Wedge; Camera, Ultrasonic, Touch, Lidar; Aggressive, Defensive, Smart, Custom; Gripper, Hammer, Spinner, Flipper, Drill", "source": "public/js/engine.js PARTS" },
    { "claim": "New rules add armor and a battery, six plans (Bull, Turtle, Owl, Custom, Fox, Octopus), a floor of seven spots with a pit past each end that shrinks from the 9th turn, and the judges' card after 12 turns", "source": "public/js/arena2.js PARTS, PLANS, simulate()" },
    { "claim": "Weight classes: Lightweight 50 kg, Standard 75 kg, Open 100 kg", "source": "public/js/engine.js WEIGHT_CLASSES" },
    { "claim": "Best of 3: off, the final, or the semifinals and final; predict time off, 8, 12 or 20 seconds", "source": "public/host.html #tourset" },
    { "claim": "Rules per robot under the New rules: 3, 5 or Open (8); arenas Normal, Lights out, Foam bumpers, Black rubber or Surprise (one per match)", "source": "public/host.html #rcap, public/js/host.js #field; arena2.js ARENAS" },
    { "claim": "In Classic, every part wins between 45% and 55% of its fights at 75 kg", "source": "test/balance.test.js" },
    { "claim": "Under the New rules, a sensor the arena blinds wins 22% to 40% of its fights, and the other sensors 45% to 62%", "source": "test/arena2-balance.test.js (7. each arena hurts its own sensor)" },
    { "claim": "The server decides each winner from a seed before the fight plays, so the winner is the same at any speed (1x, 2x, 3x)", "source": "server.js host:next; public/host.html #speedseg" },
    { "claim": "A correct prediction earns a point; the board lists the top 5", "source": "server.js host:matchDone; public/js/host.js renderLeaders" },
    { "claim": "Auto-play waits 7 seconds after each fight so the class can read why", "source": "public/js/host.js; public/host.html #autowrap" },
    { "claim": "Awards: Champion, Runner-up, Heavy Hitter, Sharpshooter (at least 6 attacks), Grab Master, Flip Master, Shield Hero, Top Predictor, plus Speed Demon in Classic", "source": "server.js computeAwards(), recordStatsNew()" },
    { "claim": "Class chat is 11 set messages, one per student every 3 seconds (10 in slow mode); reactions are 6 emoji, anonymous, one every 1.2 seconds", "source": "public/js/engine.js QUICK, REACTIONS; server.js" },
    { "claim": "A class game is kept only in memory and cleared after 6 hours with nothing happening", "source": "server.js ROOM_TTL_MS; lib/privacy.js" },
    { "claim": "Single elimination with byes only in the first round, so N robots play N − 1 matches", "source": "lib/tournament.js createBracket()" },
    { "claim": "An 8-robot Classic tournament (7 matches) with Auto-play at 1x and 12-second predictions took 5 minutes 48 seconds, about 50 seconds a match; 23 matches at that pace is about 19 minutes", "source": "measured on the board (local server), Dec 21, 2026: 348 s from Start to the champion" }
  ],
  "faq": [
    { "q": "Do students need robot kits or accounts?", "a": "No. Every robot is built on screen from parts, and students join with the game's code and a first name or nickname. There's nothing to install, and it runs in the browser on Chromebooks, tablets and phones." },
    { "q": "How many students can play in one tournament?", "a": "Up to 48 can join one game. For a big class or a short period, put students in teams of 2 or 3 on one device and let the team name the robot." },
    { "q": "How long does a robot tournament take?", "a": "On our test board, a tournament of 8 robots took just under 6 minutes with Auto-play at 1x and 12-second predictions, about 50 seconds a match. At that pace, 24 robots play 23 matches in about 20 minutes. Teams, 2x speed or Skip to end make it shorter." },
    { "q": "Does the best robot always win?", "a": "No. Every part has a trade-off, and the dice decide close calls, so upsets happen. In our balance tests every Classic part wins between 45% and 55% of its fights. The winner is decided before the fight plays, so speeding it up never changes who wins." },
    { "q": "What's the difference between Classic and New rules?", "a": "Classic is a straight fight: a body, a sensor, a brain and a tool. The New rules add armor, a battery that runs down, a floor with a pit at each end, and an arena that can blind one kind of sensor. Classes start on Classic, and you can switch in the lobby." }
  ],
  "related": ["what-is-sense-think-act", "free-physics-games-for-students", "what-is-circuit-rebels"],
  "status": "published"
}
---
A robot battle tournament gives every student a robot in the bracket and a reason to watch every fight. Students build on their own devices, the projector shows the matches, and before each fight the whole class predicts the winner. After it, the board explains why the winner won. That explanation is what turns a game into a lesson about how robots sense, think and act.

Here's how to run one with Circuit Rebels. It's free, and it needs no kits and no student accounts.

## What you need

- **A projector or big screen** with a browser. This is the board.
- **A device per student or team:** Chromebooks, tablets or phones. Nothing to install.
- **No prep.** Students build their robots while you set the rules.

## Set up the board

Open [Host a class game](/host) on the projector's computer. A 4-letter join code appears on the board. Under "What are we doing today?", pick **Robot tournament** and choose your settings:

| Setting | Choices | Start with |
|---|---|---|
| Weight class | Lightweight (50 kg), Standard (75 kg), Open (100 kg) | Standard: the parts are balanced at 75 kg |
| Best of 3 | Off, the final, the semifinals and final | The final, for a big finish |
| Predict time | Off, 8, 12 or 20 seconds | 12 seconds |
| Arena rules | Classic or New | Classic for a first tournament |

Under the New rules you also pick how many if-then rules each robot gets (3, 5 or Open, which is 8) and the arena of the day. **Class settings** in the header sets the reading level (Cadet, Recruit or Operative), turns on read-along, and mutes students' sound.

## Students build and join

Students go to circuitrebels.org, type the code, and enter a first name or nickname. **Join now** gives them a ready-made robot they can change. **Build my robot first** starts them in the builder, with four slots:

- **Body:** Wheels, Treads, Legs or Wedge
- **Sensor:** Camera, Ultrasonic, Touch or Lidar
- **Brain:** Aggressive, Defensive, Smart, or Custom, where students write their own if-then rules
- **Tool:** Gripper, Hammer, Spinner, Flipper or Drill

Under the New rules they also pick armor and a battery, and the brain becomes a plan. Every part has a weight, and the robot has to fit the weight class. That limit is the first engineering lesson: a heavy hammer means a lighter body. Students can change their robot until the tournament starts. Their robots appear under Who's here on the board, and **Start** waits until at least 2 robots are in and none are over the limit.

## Each match: predict, watch, explain

1. **Press Next match.** Space, the right arrow and Page Down work too, so a presentation clicker can run the tournament. The Up Next card shows both robots, their parts and stat bars side by side.
2. **Students predict.** Everyone not in the match picks a winner on their device, and the bar fills as picks come in. This is the moment to ask, "Why do you think that one wins?"
3. **The fight plays** on the board and on students' devices. The winner was decided before the fight started, so the 2x and 3x buttons and Skip to end never change who wins.
4. **The board explains why.** A short card lists the reasons the winner won and a tip for the loser. The two builders get their own explanation on their device.

Each correct prediction earns a point, and the board lists the Top Predictors. Students who are knocked out early stay busy, because every match is another prediction.

## A teaching moment in every arena

The picture at the top is the Up Next card for a quarterfinal under the New rules, in the Lights out arena. FLIPZ has a Camera, and a camera needs light. If most of the class picks FLIPZ anyway, that's the perfect pause before the fight: what does a robot do when its sensor can't see?

Each New-rules arena blinds one kind of sensor: Lights out stops cameras, Foam bumpers soak up the sound ultrasonic sensors listen for, and Black rubber soaks up infrared light. In our balance tests, a robot whose sensor the arena blinds wins only 22% to 40% of its fights, while the other sensors win 45% to 62%. Pick **Surprise** and each match draws its own arena, so students learn to build for more than one place.

Classic rules teach trade-offs instead. In our balance tests, every Classic part wins between 45% and 55% of its fights, so there's no single best robot, only better choices against a particular opponent.

## Pacing the tournament

A bracket is single elimination, so a class of N robots plays N − 1 matches. Byes only happen in the first round.

- **Auto-play** runs every match by itself and waits 7 seconds after each fight so the class can read why.
- **Battle speed** (1x, 2x, 3x) and **Skip to end** speed up a long bracket.
- **Teams** of 2 or 3 per device cut the number of matches by half or more.

On our test board, a tournament of 8 robots (7 matches) took just under 6 minutes with Auto-play at 1x and 12-second predictions, about 50 seconds a match. At that pace, a class of 24 robots finishes in about 20 minutes, which leaves time to build first and talk after.

## The finish: a champion and awards

The final ends with a champion ceremony on the board and a podium for the runner-up and the semifinalists. Then the awards appear: Champion, Runner-up, and awards for how robots fought, like Heavy Hitter (the biggest single hit), Sharpshooter (the best hit rate), Shield Hero and Top Predictor. Any finished match can be replayed from the bracket with ▶.

## Keeping the room calm

- **Chat** is 11 set messages, like "Good game!" and "Go ZAPPY!". Students can't type, so there's nothing to filter. Each student can send one every 3 seconds (10 in slow mode), and you can mute a student or clear the chat.
- **Reactions** are 6 emoji that float over the fight. They're anonymous, one per student every 1.2 seconds, and you can switch them off.
- **Students' sound** can be muted from the board, and an announcement you type shows on every device.

## Turn it into a lesson

- **Before:** the 5-minute [Sense-Think-Act lesson](/lessons/how-do-robots-work) gives students the words for every part. Our post [What is Sense-Think-Act?](/blog/what-is-sense-think-act) shows how to teach it.
- **For the Custom brain:** the [if-then rules lesson](/learn#lesson-rules) teaches students to write the rules their robot follows.
- **After:** students open [Bot Arena practice](/practice) to change one part and fight again, and the Brain Challenges ask them to beat a boss with better rules.

That's the loop behind every Circuit Rebels game: predict, test, explain why, and improve one thing at a time.

## Student privacy

Students play with a first name or nickname and no account. A class game is kept only in our server's memory, never in a database, and it's cleared after 6 hours with nothing happening. Our [privacy policy](/privacy) has the details.
