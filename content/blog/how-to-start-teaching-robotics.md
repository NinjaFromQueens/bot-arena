---
{
  "slug": "how-to-start-teaching-robotics",
  "title": "How to start teaching robotics with no experience: a 5-week plan",
  "answer": "Teach one idea a week, and learn each one just ahead of your students. Start with what makes a robot, then sensors, motors and gears, and if-then rules, and finish with a class robot tournament. Every week can run in a web browser, so you don't need robot kits or a robotics background to begin.",
  "summary": "New to robotics? A 5-week plan for grades 5 to 8: one idea a week, a routine for every class, simple grading, and what to do with or without robot kits.",
  "topic": "for-teachers",
  "date": "2026-12-29",
  "updated": "2026-12-29",
  "image": "/img/blog/wake-up-volt.webp",
  "alt": "The Repair bench mission Wake up Volt: an ultrasonic sensor in the Sense socket, a teal controller in the Think socket and a wheel motor in the Act socket, with the prediction Yes, Volt wakes up picked and the Power on button ready.",
  "try": { "lesson": ["robot", "rules"], "mission": "rep-volt", "game": "host" },
  "facts": [
    { "claim": "Each lesson is about 5 minutes, so the plan's five lessons take about 25", "source": "public/data/lessons/robot, sensors, ultrasonic, dcmotor, rules .json (minutes: 5 each)" },
    { "claim": "The lessons end in the missions named: robot in Sort the salvage and Wake up Volt; sensors in Sensors in the dark; ultrasonic in What fools ultrasonic?; dcmotor in Gear on a hill; rules in the Brain Challenges", "source": "public/data/lessons/*.json next and missions" },
    { "claim": "Volt wakes only with one working part in each of the Sense, Think and Act sockets", "source": "public/js/repair.js power(); test/repair.test.js" },
    { "claim": "What fools ultrasonic? tests a bookshelf, a velvet curtain, a leaning shelf and a wall 6 m away", "source": "public/data/missions/arc-bench-soft.json" },
    { "claim": "Gear on a hill has four gears, and one of them gets stuck on the hill", "source": "test/missions.test.js: 4:1 gets stuck; 6:1, 8:1 and 12:1 make it" },
    { "claim": "A stalled motor turns its energy into heat and can burn out", "source": "public/data/lessons/dcmotor.json" },
    { "claim": "There are five Brain Challenges, and rules are picked from menus, not typed", "source": "public/js/challenges.js; public/js/builder.js renderRules" },
    { "claim": "A tournament of 8 robots took just under 6 minutes on our test board", "source": "content/blog/robot-battle-tournament-in-class.md: measured Dec 21, 2026, 348 s" },
    { "claim": "In a class game the board counts how many students predicted right on the first try, met the goal and changed one thing at a time", "source": "public/js/host.js renderMissions; server.js missionData" },
    { "claim": "One of the first things a robotics teacher needs to do is determine what they want to teach", "source": "https://www.cmu.edu/roboticsacademy/roboticscurriculum/Getting%20Started/index.html (read Dec 29, 2026)" },
    { "claim": "Start small, find a community, be ready to give up a little control, and look at DonorsChoose and grants when there's no kit budget", "source": "https://www.eschoolnews.com/2019/10/03/5-things-to-help-you-start-teaching-k-12-robotics/ (read Dec 29, 2026)" }
  ],
  "faq": [
    { "q": "Do I need to know how to code to teach robotics?", "a": "Not for this plan. In week 4, students write a robot's if-then rules by picking from menus, so nobody types code. The idea is the same one they'll use later in Scratch or Python: check something, then decide what to do." },
    { "q": "Can I teach robotics without robot kits?", "a": "Yes. All five weeks can run on Chromebooks, laptops, tablets or phones, with every sensor and motor simulated in the browser. If you have kits, add the hands-on task for each week." },
    { "q": "How much class time does this plan need?", "a": "One or two class periods a week for five weeks. Each lesson takes about 5 minutes, and the rest of the period is for predicting, testing and explaining. With only one period a week, pick one mission instead of two." },
    { "q": "What if a student asks something I can't answer?", "a": "Turn it into a test. Ask what they predict, let them try it, and talk about what happened. The missions explain each result, so you and your students can find the answer together." }
  ],
  "related": ["what-is-sense-think-act", "robot-battle-tournament-in-class", "robotics-sub-plan"],
  "status": "published"
}
---
You don't need to be an engineer to teach a good first robotics unit. You need one idea a week, a routine that works every class, and a calm answer for the questions you can't answer yet.

This is a five-week plan for grades 5 to 8 that gives you all three. It uses free lessons and games from Circuit Rebels, so it works without robot kits. If you do have kits, there's a hands-on task for each week too.

## Before week 1: about half an hour

**Decide what you're teaching.** Carnegie Mellon's Robotics Academy says one of the first things a robotics teacher needs to do is [determine what they want to teach](https://www.cmu.edu/roboticsacademy/roboticscurriculum/Getting%20Started/index.html). This plan's answer is one sentence: a robot senses, thinks and acts. Every week adds a piece to it.

**Do the lessons yourself.** The plan uses five lessons, about 5 minutes each, so about 25 minutes covers all of them. Do them the way a student would, and get a few answers wrong on purpose to see what happens.

**Try one student device.** Open [circuitrebels.org/learn](/learn) on a Chromebook that students use, to make sure your school's web filter lets it through.

## The five weeks at a glance

| Week | Big idea | Lesson | Then students play |
|---|---|---|---|
| 1 | What makes a robot | [What makes a robot?](/learn#lesson-robot) | Sort the salvage, Wake up Volt |
| 2 | Sense | [Robot senses](/learn#lesson-sensors) and [Ultrasonic](/learn#lesson-ultrasonic) | Sensors in the dark, What fools ultrasonic? |
| 3 | Act | [DC motors and gears](/learn#lesson-dcmotor) | Gear on a hill |
| 4 | Think | [If-then rules](/learn#lesson-rules) | Brain Challenges |
| 5 | Put it together | Build day, no new lesson | A class robot tournament |

The last button of each lesson opens the game that goes with it, so students always know where to go next.

### Week 1: What makes a robot?

Students sort ten robot parts into Sense, Think, Act or none of these. Then they repair a small robot named Volt, who wakes up only with a working part in each of the three sockets.

**Ask:** "Is a microwave a robot? How do you know?"

### Week 2: How robots sense

Students choose a sensor for a dark room, then try to fool an ultrasonic sensor with a bookshelf, a velvet curtain, a leaning shelf and a faraway wall.

**Ask:** "What would this sensor miss?" No sensor is best at everything, and that's the idea to remember.

### Week 3: How robots move

Students pick one of four gears for a car on a steep hill. One of them gets stuck. The lesson explains why: gears trade speed for turning strength.

**Ask:** "What did you give up to get up the hill?"

### Week 4: How robots decide

Students program a robot vacuum with if-then rules, then write rules that beat five robot bosses. The order of the rules matters: the robot checks from the top and does the first one that's true.

**Ask:** "Which rule ran? Why didn't the others?"

### Week 5: Build and compete

Each student or team builds a robot that senses, thinks and acts, and the class predicts every match. A tournament of 8 robots took just under 6 minutes on our test board, so there's time to build first and talk after. Here's [how to run the tournament](/blog/robot-battle-tournament-in-class).

**Ask:** "Was that a sensing problem, a thinking problem or an acting problem?"

## One routine for every class

New topics are easier to teach when the class always runs the same way. For a 45-minute period, try this and adjust it to your bell schedule:

1. **Warm up (5 minutes).** Put the week's question on the board.
2. **Learn (10 minutes).** Do the lesson together. Open [Host a class game](/host) and pick **Present a lesson**. Once students join with the code, the quiz questions pop up on their devices.
3. **Predict and test (20 minutes).** Students say what they think will happen before they run anything. Then they change one thing and try again.
4. **Explain (10 minutes).** Two or three students share a prediction that was wrong and what they learned from it.

When students have joined your class game, the board also counts how many predicted right on the first try, met the goal and changed one thing at a time.

## What to say when you don't know the answer

It will happen in the first week, and it's fine. These three questions work for almost anything a student asks:

- "What do you predict?"
- "How could we test it?"
- "What's the one thing you'll change?"

You're showing students what engineers do, which is find out.

## A simple way to grade it

Grade the thinking, not whether the robot won. Three rows are enough:

| | Getting there | Got it |
|---|---|---|
| **Prediction** | Makes a guess | Gives a reason for it |
| **Testing** | Changes several things at once | Changes one thing at a time |
| **Explanation** | Says what happened | Says why, using sense, think or act |

## If you have robot kits

Any kit with a distance sensor and a motor will do. Start with the browser version so everyone knows the idea, then try it for real:

| Week | Hands-on task |
|---|---|
| 1 | Lay out the kit's parts and label each one Sense, Think, Act or none of these |
| 2 | Point the distance sensor at a wall, then at a pillow, and compare the readings |
| 3 | Drive up a ramp made from a board and books. If the robot stalls, stop it right away, because a stalled motor heats up |
| 4 | Program one rule: if something is close, then stop |
| 5 | Set one small challenge, like stopping as close to a wall as you can without touching it |

Not enough kits to go around? Half the class can build while the other half does the week's mission, then swap.

## Mistakes you can skip

- **Starting with the big competition.** [eSchool News' advice for new robotics teachers](https://www.eschoolnews.com/2019/10/03/5-things-to-help-you-start-teaching-k-12-robotics/) is to start small. Save the tournament for week 5.
- **Waiting until you know everything.** The same article says to be ready to give up a little control. Some students will get ahead of you. Let them explain it to the class.
- **Doing it alone.** Find a few other robotics teachers, online or in your district, and trade ideas.
- **Stopping because there's no budget.** Start in the browser, and look at grants or DonorsChoose for kits later.

## After week 5

If your unit is longer, keep the same routine and add one idea a week: robot arms, circuits and batteries, or the forces that lift a flying car. The [free robotics curriculum](/curriculum) lists every lesson, the game it leads to and the standards it connects to.
