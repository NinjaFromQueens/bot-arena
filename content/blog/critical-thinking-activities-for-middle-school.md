---
{
  "slug": "critical-thinking-activities-for-middle-school",
  "title": "7 critical thinking activities for middle school students (free)",
  "answer": "Good critical thinking activities ask students to make a claim, test it against evidence and explain why. Seven free ones: decide if a photo is real or altered, sort robots from other machines, predict which gear climbs a hill, find each sensor's blind spot, debug a robot's rules, crack one bulb in a string, and predict a robot fight.",
  "summary": "Seven free critical thinking activities for grades 5 to 8: spot an altered photo, predict and test, find blind spots, debug rules. Each runs in a browser.",
  "topic": "classroom-games",
  "date": "2026-12-21",
  "updated": "2026-12-21",
  "image": "/img/blog/echo-lab-first-call.webp",
  "alt": "Echo Lab's picnic mission: a painted photo of a family picnic in Harbor Park, saved as 2038, with dashed circles on the clues to check, and a card asking students to make their first call, real or altered, before they check anything.",
  "try": { "lesson": ["real-or-altered", "robot", "rules"], "mission": ["echo-park", "gear-hill"] },
  "facts": [
    { "claim": "Echo Lab's three checks: nothing in a photo can be newer than its date; every shadow points away from the same light; when 3 or more copies disagree, trust what most show (a tie proves nothing)", "source": "public/js/echoes.js TIMELINE, SHADOW_SLACK, copies; public/data/lessons/real-or-altered.json page.answer" },
    { "claim": "A shadow more than 30° off the light counts as not matching", "source": "public/js/echoes.js SHADOW_SLACK" },
    { "claim": "A verdict counts as backed only when a checked clue supports it", "source": "public/js/echoes.js backed(); content/games.json (echo)" },
    { "claim": "Echo Lab's missions: The festival banner, A picnic in the park (\"Everything in it existed then. So is it real? Look at the light.\"), The school play (three copies), and The Archive's last five", "source": "public/data/missions/echo-*.json" },
    { "claim": "Robot or not? sorts a blender, a robot vacuum, a microwave, a self-driving car, a toaster and a robot arm with a camera", "source": "public/js/learn.js INTERACTIVES.robotornot" },
    { "claim": "A remote-control car isn't a robot: a person makes every decision", "source": "content/blog/what-is-sense-think-act.md; public/data/lessons/robot.json" },
    { "claim": "Gear on a hill: four gears (4:1, 6:1, 8:1, 12:1), tires fixed; on Torque's 21.8° test hill 4:1 gets stuck and 6:1 and up reach the top", "source": "public/data/missions/gear-hill.json allow; public/js/race.js STRIPS; test/missions.test.js" },
    { "claim": "Hill, then straight: 6:1 gets to the end first, not the strongest gear", "source": "test/missions.test.js (hill-straight answer 1 = 6:1)" },
    { "claim": "Ultrasonic hears up to about 4 m but misses soft and tilted things; lidar reaches 12 m or more but is fooled by clear glass and mirrors; infrared works only up close and misses black things and glass; a camera needs light", "source": "public/data/lessons/showdown.json page.answer; public/js/sensors.js; test/sensors.test.js" },
    { "claim": "In the robot vacuum lesson, a rule under IF always never runs; a wall rule alone turns at walls but falls down the stairs; wall and stairs rules are safe but miss the dirt and go in circles", "source": "public/js/rulebot.js; test/rulebot.test.js" },
    { "claim": "Five Brain Challenges (BRUISER, TURTLE, GHOST, SMASHER, MEGA); students' rules must win 6 of 10 fights", "source": "public/js/challenges.js LIST, NEED, FIGHTS" },
    { "claim": "In series one break stops every bulb; in parallel a break stops only its own branch", "source": "public/js/power.js solve(); public/data/lessons/series-parallel.json; test/power.test.js" },
    { "claim": "Under Bot Arena's New rules, a sensor the arena blinds wins 22% to 40% of its fights", "source": "test/arena2-balance.test.js" },
    { "claim": "In a class game, the board shows who predicted right on the first try, who met the goal, and who changed one thing at a time", "source": "server.js missionData (firstRight, goalMet, oneAtATime); public/js/host.js renderMissions" }
  ],
  "faq": [
    { "q": "What makes a good critical thinking activity?", "a": "It gives students a question they can't answer by guessing what the teacher wants. They make a claim, test it against evidence, and explain why it happened. The best ones let the evidence prove a student wrong, so changing your mind becomes part of the work." },
    { "q": "How can students tell if a photo has been altered?", "a": "Three checks: nothing in a photo can be newer than its date, every shadow should point away from the same light, and when copies of a picture disagree, trust what most of them show. A good call names the clue that proves it." },
    { "q": "How long do these activities take?", "a": "Each one starts with a free lesson of about 5 minutes or a single game mission, so one activity fits in part of a class period. Add a few minutes for students to predict and explain in pairs." },
    { "q": "Are these activities free, and do students need accounts?", "a": "They're free and run in the browser on Chromebooks, tablets and phones. Students can play without signing up, and nothing needs installing." },
    { "q": "Can younger or older students do them?", "a": "Yes. The lessons and missions come in three reading levels: Cadet for grades 1 to 3, Recruit for 4 to 8 and Operative for 9 to 12. Cadets get simpler words, and Operatives get more to weigh, like the file records in Echo Lab." }
  ],
  "related": ["what-is-sense-think-act", "lidar-vs-ultrasonic", "robot-battle-tournament-in-class"],
  "status": "published"
}
---
Critical thinking is a habit: make a claim, check it against evidence, explain why, and change your mind when the evidence says so. The activities below build that habit. Each one is free, runs in a browser, and gives students something real to test, so the answer comes from the evidence instead of from the teacher.

## One routine for all seven

1. **Predict alone.** Each student commits to an answer before testing anything.
2. **Pair up.** Partners compare predictions and give one reason each.
3. **Test it.** Run the mission, check the clue, or play the fight.
4. **Explain it.** In one sentence, say what happened and which evidence shows it.
5. **Change one thing.** Try again, changing only one thing, to see if the explanation holds.

Every Circuit Rebels mission is built around this loop: it asks for a prediction first, then explains what happened.

## 1. Real or altered? (weighing evidence)

**What students do:** Look at an old photo with a date and a place, and make a first call: real or altered. Then check the clues before giving a verdict. In [Echo Lab](/games/echo-lab), the free game in the picture at the top, students check three things:

- **A date that can't be right.** Nothing in a photo can be newer than its date.
- **Shadows that don't match.** In one photo, every shadow points away from the same light. In Echo Lab, a shadow more than 30° off doesn't match.
- **Copies that disagree.** When 3 or more copies exist, trust what most of them show. A tie proves nothing.

A verdict only counts as backed when a clue the student checked proves it. A lucky guess is right, but it isn't backed.

**Ask:** "Which clue proves it?"

The missions build one check at a time: The festival banner (dates), A picnic in the park (light), The school play (copies), then a set of five photos to check one after another. The free lesson [Real or altered?](/lessons/real-or-altered-photo) teaches the checks first.

## 2. Robot or not? (applying a definition)

**What students do:** Decide which of six machines are robots: a blender, a robot vacuum, a microwave, a self-driving car, a toaster and a robot arm with a camera. The rule: a robot senses, thinks and acts on its own.

**Ask:** "Is a remote-control car a robot?" It isn't, because a person makes every decision. Then let students bring their own machine and argue for it using the three steps.

It's part of the free 5-minute lesson [How do robots work?](/lessons/how-do-robots-work). Our post [What is Sense-Think-Act?](/blog/what-is-sense-think-act) shows how to teach it.

## 3. Will it make it up the hill? (a fair test)

**What students do:** In Robot Racer's [Gear on a hill](/race?mission=gear-hill) mission, students pick one of four gear ratios (4:1, 6:1, 8:1 or 12:1) for a kart on a 21.8° test hill, predict whether it makes it to the top, and run it. The tires stay the same, so only one thing changes. That makes it a fair test.

With 4:1 the kart gets stuck partway up. With 6:1 and up it reaches the top. The next mission, Hill, then straight, adds a twist: the strongest gear isn't the fastest one home. 6:1 gets to the end first.

**Ask:** "What changed between the run that stalled and the one that made it?"

The free lesson [How does a DC motor work?](/lessons/how-does-a-dc-motor-work) comes first.

## 4. Find the blind spot (reasoning about limits)

**What students do:** Decide which sensor a robot should trust in different places. Every sensor has a blind spot:

| Sensor | Good at | Misses |
|---|---|---|
| Ultrasonic | Hearing walls up to about 4 m | Soft and tilted things |
| Lidar | Measuring 12 m or more | Clear glass and mirrors |
| Infrared | Things up close | Black things and glass |
| Camera | Seeing colors and shapes | Anything in the dark |

**Ask:** "Which sensor would you trust in a hallway of glass doors? Behind velvet curtains? In the dark?" The best answer is often two sensors, so one catches what the other misses.

The free lesson [Infrared vs ultrasonic vs lidar](/lessons/infrared-vs-ultrasonic-vs-lidar) has a simulator for each, and our post [Lidar or ultrasonic?](/blog/lidar-vs-ultrasonic) goes deeper.

## 5. Debug the robot's rules (logic and order)

**What students do:** Program a robot vacuum with if-then rules. It checks the rules from top to bottom, and the first true rule wins. The bugs teach the logic:

- A rule placed under "IF always" never runs.
- With only a wall rule, the vacuum turns at walls, then falls down the stairs.
- Add a stairs rule and it's safe, but it drives past the dirt in circles.

**Ask:** "Why didn't that rule ever run?"

Start with the free lesson [If-then rules](/lessons/if-then-rules-for-robots). Then the [Brain Challenges](/practice#challenges) give students a robot and a boss, from BRUISER to MEGA. They rewrite the rules until they win at least 6 of 10 fights.

## 6. What happens when one bulb breaks? (cause and effect)

**What students do:** In the Power Lab, wire three bulbs in series or in parallel, crack one, and predict how many stay lit. In series, one break stops them all. In parallel, a break stops only its own branch.

**Ask:** "If one light in your classroom burns out, why do the others stay on?"

The free lesson [Series vs parallel circuits](/lessons/series-vs-parallel-circuits) leads into the mission on [Torque's bench](/power?mission=pwr-bench-string).

## 7. Who wins, and why? (arguing from evidence)

**What students do:** In a class Bot Arena tournament, students see both robots' parts and stat bars before each fight and predict the winner. After the fight, the board explains why the winner won.

**Ask:** "Give one reason from the stat bars." Under the New rules, the arena can blind one kind of sensor. In our balance tests, a robot whose sensor is blinded wins only 22% to 40% of its fights, so students who notice it predict better.

Our post [How to run a robot battle tournament in class](/blog/robot-battle-tournament-in-class) walks through it.

## Making it stick

- **Ask for the evidence, not the answer.** "Which clue proves it?" and "What did the test show?" work for all seven.
- **Celebrate a changed mind.** A student who predicted wrong and can explain why has learned the most.
- **Look at the data.** In a class game, the board shows who predicted right on the first try, who met the goal, and who improved by changing one thing at a time.
