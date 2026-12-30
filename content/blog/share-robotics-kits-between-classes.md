---
{
  "slug": "share-robotics-kits-between-classes",
  "title": "How to share robotics kits between class periods",
  "answer": "Keep one robot built per kit and have every class use the same one, changing only the code or one attachment. Number the kits, give each team the same number every period, and end class with a five-minute reset. Short on kits? Half the class builds while the other half tests ideas in a browser, then they swap.",
  "summary": "Too many classes, not enough robot kits? Four ways to share them, a 45-minute half-and-half schedule, and a five-minute reset checklist to print.",
  "topic": "for-teachers",
  "date": "2026-12-29",
  "updated": "2026-12-29",
  "image": "/img/blog/sensors-in-the-dark.webp",
  "alt": "The mission Sensors in the dark after a test: with the flashlight off, the small robot Volt's ultrasonic sensor finds a bookshelf 1.50 m away, stamped Found. The camera and the touch whisker are the other choices.",
  "try": { "lesson": "sensors", "mission": ["arc-bench-dark", "gear-hill"] },
  "facts": [
    { "claim": "24, 28 or 32 students need 6, 7 or 8 kits, either with everyone in teams of 4 or with half the class in teams of 2", "source": "arithmetic: N / 4 = (N / 2) / 2" },
    { "claim": "The half-and-half schedule adds up to 45 minutes: 5 + 16 + 3 + 16 + 5", "source": "arithmetic; suggested times, not measured with a class" },
    { "claim": "Each lesson takes about 5 minutes; Robot senses leads to Sensors in the dark, DC motors and gears to Gear on a hill, and If-then rules to the Brain Challenges", "source": "public/data/lessons/sensors, dcmotor, rules .json" },
    { "claim": "A motor spins faster with more volts", "source": "public/data/lessons/dcmotor.json" },
    { "claim": "Advice to a teacher with ten kits and six classes: build in relay (one class the base, the next the arm, the next the claw), or keep the first robot built for the whole nine weeks and use the leftover parts for other builds", "source": "https://plc.pd.vex.com/t/scope-and-sequence/682 (read Dec 29, 2026)" },
    { "claim": "Two students per kit recommended for one VEX kit, though three or four can work; classes can rotate who does the next build", "source": "https://plc.pd.vex.com/t/number-of-workcells-per-student/1704 (read Dec 29, 2026; a high school kit)" },
    { "claim": "Towson University's loan program has borrowers complete a return checklist and note missing or broken items", "source": "https://www.towson.edu/fcsm/centers/stem/loan-programs/hitech-loaner-lab.html (read Dec 29, 2026)" },
    { "claim": "Chicago Public Schools' library lends class sets for typically six to eight weeks, and loaned 407 class sets to 138 teachers in 2024-25", "source": "https://csteachers.org/expanding-access-to-physical-computing-through-a-lending-library-model/ (read Dec 29, 2026)" }
  ],
  "faq": [
    { "q": "How many students should share one robotics kit?", "a": "Two is a good target, because both students have a job. Three or four can work if everyone has a role. If you don't have enough kits for pairs, have half the class build while the other half works in a browser, then swap." },
    { "q": "Should students take the robots apart every period?", "a": "Only if the whole build fits in one period. Otherwise, keep one robot built per kit and let each class change the code or one attachment. Rebuilding from zero every period leaves little time for testing." },
    { "q": "How do I keep parts from going missing?", "a": "Number the kits and give the same team number the same kit every period. End class with a count against a photo of the complete kit, and have each team sign a card. A missing part then gets noticed the same day." },
    { "q": "What can students do while they wait for a kit?", "a": "Give them the same idea in another form. If the kit half is testing a distance sensor, the browser half can test one on screen, predict what it will find, and arrive at the kit with a plan." }
  ],
  "related": ["how-to-start-teaching-robotics", "robotics-sub-plan", "what-is-sense-think-act"],
  "status": "published"
}
---
You have one set of robot kits and five classes. If every period builds from an empty table and takes it all apart again, most of the class goes to building and cleaning up, and there's little time left to test anything.

The fix is mostly planning. Decide what stays built, give every team a number, and protect the last five minutes. Here's how to set that up for any kit.

## Do the math first

Count kits by team, not by student. Here's what a class needs if everyone builds at once, and if half the class builds while the other half works on something else:

| Students | Everyone builds, teams of 4 | Half builds, teams of 2 |
|---|---|---|
| 24 | 6 kits | 6 kits |
| 28 | 7 kits | 7 kits |
| 32 | 8 kits | 8 kits |

The number of kits is the same, but the teams are half the size. In a team of two, both students have something to do. On VEX's teacher forum, the advice for one of its kits is [two students per kit](https://plc.pd.vex.com/t/number-of-workcells-per-student/1704), though three or four can work.

## Four ways to share: pick one

| Way to share | Best for | Watch out for |
|---|---|---|
| **Keep one robot built.** Every class uses the same robot and changes only the code or one attachment | Sensors and programming | Students still need some building time |
| **Build in relay.** One class builds the base, the next adds the arm, the next adds the claw | A first big build | A mistake gets passed along, so check each stage |
| **Build and take apart.** Every class starts and ends with a full kit | Builds that fit in one period | The clock |
| **Half and half.** Half the class builds while half works in a browser, then they swap | Not enough kits, or teams that are too big | Both halves need the same topic |

The first two come up in a [VEX forum thread](https://plc.pd.vex.com/t/scope-and-sequence/682) from a teacher with ten kits and six classes. One reply lays out the relay. Another suggests keeping the first robot built for the whole nine weeks and using the parts left in the kit for smaller building projects. That's a good mix: the built robot is for code, and the leftover parts are for engineering.

## Half and half, minute by minute

This schedule fits a 45-minute period. The times are a guide, so adjust them to your class.

| Minutes | Group A | Group B |
|---|---|---|
| 0–5 | Hear today's question and predict | Hear today's question and predict |
| 5–21 | Kits | Browser |
| 21–24 | Put the robot back to its starting build, then swap | Write down one idea to try, then swap |
| 24–40 | Browser | Kits |
| 40–45 | Share one result with the class | Reset the kits, then share |

Keep both halves on the same idea, so the swap isn't a new topic. These pairs use free lessons and missions from Circuit Rebels, and each lesson takes about 5 minutes:

| With the kit | In the browser |
|---|---|
| Stop the robot before it hits a wall | [Robot senses](/learn#lesson-sensors), then the mission Sensors in the dark |
| Drive up a ramp | [DC motors and gears](/learn#lesson-dcmotor), then Gear on a hill |
| Program one if-then rule | [If-then rules](/learn#lesson-rules), then the Brain Challenges |

The browser half isn't just waiting for its turn. Each mission asks students to predict before they test, so they reach the kit with an idea they want to try.

## Number everything

- **Number the kits,** and put the same number on the box, the robot and the battery.
- **Match teams to kits.** Team 3 uses kit 3 in every period. If a part goes missing, you know which teams to ask.
- **Tape a photo of the complete kit** inside the lid, so students can see what "finished" looks like.
- **Name programs by period and team,** like `P3-Team2`. Save them on the computer, not only on the robot, because the next class will load its own.

## The five-minute reset

Print this and tape it to each kit. In a team of two, each student takes two jobs.

1. **Robot:** put it back to the starting build, or park it on its numbered shelf.
2. **Parts:** check the small parts against the photo. Look on the floor too.
3. **Power:** switch the robot off and put the battery where it charges.
4. **Kit card:** write the period, the team and anything missing or broken.

The kit card matters most. Towson University's robot loan program does the same thing: borrowers [fill out a return checklist](https://www.towson.edu/fcsm/centers/stem/loan-programs/hitech-loaner-lab.html) and note anything missing or broken. A problem written down in period 2 is a quick fix. The same problem found in period 5 is a lost class.

## Plan for tired batteries

A motor spins slower as its battery runs down, so a program that worked in first period can miss its mark by the last one. It's easy to blame the code.

- Keep a "charged" bin and a "used" bin, and charge the used ones overnight the way your kit's manual says.
- Keep a spare or two for the afternoon classes if you can.
- When a robot suddenly acts differently, have students swap the battery before they change the program. Changing one thing at a time is good engineering anyway.

## If you don't have enough kits at all

- **Ask about borrowing.** Some districts and universities lend kits. Chicago Public Schools' library lends class sets, typically for six to eight weeks, and [loaned 407 class sets to 138 teachers](https://csteachers.org/expanding-access-to-physical-computing-through-a-lending-library-model/) in the 2024–25 school year.
- **Start without them.** Students can learn how robots sense, think and act in a browser first, so the time they do get with a kit goes further. Our [free robotics curriculum](/curriculum) needs no kits, and it covers the same kinds of sensors and motors.
