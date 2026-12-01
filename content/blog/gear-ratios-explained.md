---
{
  "slug": "gear-ratios-explained",
  "title": "What is a gear ratio? Gear ratios explained with a robot race",
  "answer": "A gear ratio says how many times the motor turns for each turn of the wheel. More gearing, like 8:1, makes the wheel turn slower but push harder, so a robot can climb a steep hill. Less gearing, like 4:1, is faster on flat ground but can stall on a hill. The best ratio depends on the track.",
  "summary": "A gear ratio trades speed for pushing force. Robot Racer's numbers show it: on a 21.8° hill, 4:1 gearing stalls and 6:1 climbs.",
  "topic": "lessons-explained",
  "date": "2026-11-30",
  "updated": "2026-11-30",
  "image": "/img/blog/gear-hill-stalled.webp",
  "alt": "Robot Racer's test hill, as steep as the climbs at Neon Peaks. A kart with 4:1 gearing has stopped partway up, and the screen says: Stalled! Not enough pushing force for this hill. The dial reads 0 km/h, 0 rpm, 4:1 gear.",
  "try": { "lesson": "dcmotor", "mission": "gear-hill", "game": "race" },
  "facts": [
    { "claim": "With a 20:1 gearbox the motor turns 20 times for each turn of the wheel; the wheel turns 20 times slower and pushes about 20 times harder (a little less, because gears rub)", "source": "public/data/lessons/dcmotor.json" },
    { "claim": "A motor at 6,000 rpm through a 20:1 gearbox turns the wheel at 300 rpm", "source": "public/data/lessons/dcmotor.json (quiz)" },
    { "claim": "A stall: the load is too heavy and the motor stops turning even though the power is on", "source": "public/data/glossary.json stall; dcmotor.json" },
    { "claim": "Robot Racer's gears are 4:1, 6:1, 8:1 and 12:1", "source": "public/js/race.js GEARS" },
    { "claim": "Top speed on flat road (Sport tires): 4:1 about 52 km/h, 6:1 about 41 km/h, 8:1 about 33 km/h, 12:1 about 23 km/h", "source": "race.js setupStats(): 14.57, 11.50, 9.14, 6.33 m/s" },
    { "claim": "Push from a standstill (Sport tires): 4:1 160 N, 6:1 240 N, 8:1 320 N, 12:1 330 N, where the tires' grip stops it growing", "source": "race.js setupStats() push: motor torque × gear ÷ wheel radius, capped at grip (0.7 × 48 kg × 9.81)" },
    { "claim": "Torque's test hill: a short run-up, then 40 m up a 21.8° hill, as steep as the climbs at Neon Peaks", "source": "race.js STRIPS strip-hill-22" },
    { "claim": "On the 21.8° test hill, 4:1 stalls; 6:1 reaches the end in 13.9 s, 8:1 in 12.4 s, 12:1 in 13.7 s", "source": "race.js MISSION.run on mission gear-hill (the computer driver); test/missions.test.js" },
    { "claim": "On a 150 m flat straight: 4:1 14.4 s, 6:1 15.3 s, 8:1 17.8 s, 12:1 24.4 s", "source": "race.js MISSION.run on mission gear-straight" },
    { "claim": "40 m up a 16.7° hill, then 120 m flat: 6:1 21.0 s, 8:1 23.0 s, 4:1 23.9 s, 12:1 30.0 s", "source": "race.js MISSION.run on mission hill-straight" },
    { "claim": "On that 16.7° hill, 4:1 slows to about 10 km/h near the top; 6:1 and 8:1 to about 19 km/h", "source": "race.js trace() of the computer driver on strip-hill17-flat: 2.81, 5.18, 5.27 m/s" },
    { "claim": "The computer driver's fastest gear: Garage Circuit (Big Hill, 16.7°) 6:1; Desert Speedway (gentle dunes) 4:1; Neon Peaks (21.8° climbs) 8:1, where 4:1 stalls", "source": "race.js autoTimes(), DEFS par; test/race.test.js" }
  ],
  "faq": [
    { "q": "What does a 6:1 gear ratio mean?", "a": "The motor turns 6 times for every 1 turn of the wheel. The wheel turns 6 times slower, but it pushes about 6 times harder." },
    { "q": "Does more gearing make a robot faster or slower?", "a": "Slower at top speed, but stronger. In Robot Racer, a kart with 4:1 gearing reaches about 52 km/h on flat road and one with 12:1 only about 23 km/h, but 12:1 pushes about twice as hard from a standstill." },
    { "q": "Why does a robot stall on a hill?", "a": "On a steep hill, gravity pulls the robot back harder than the motor can push through its gears. The motor stops turning even though the power is on. That's a stall. More gearing fixes it." },
    { "q": "What is the best gear ratio for a robot?", "a": "It depends on the job. In Robot Racer, the fastest gear for the computer driver is 4:1 on the flat Desert Speedway, 6:1 on Garage Circuit and 8:1 on the steep Neon Peaks." },
    { "q": "Can a robot have too much gearing?", "a": "Yes. Past a point, the tires can't use any more push (they would slip), so more gearing only costs speed. In Robot Racer, 12:1 pushes only a little harder than 8:1 from a standstill, but its top speed is much lower." }
  ],
  "related": ["what-is-sense-think-act", "lidar-vs-ultrasonic", "what-is-circuit-rebels"],
  "status": "published"
}
---
A small motor spins thousands of times a minute, but it's weak. Hook it straight to a wheel and a robot can't climb a small ramp. A gearbox fixes that by trading speed for strength. How much it trades is the gear ratio, and picking one is a real engineering decision: there's no answer that wins everywhere.

Robot Racer makes the trade-off easy to see, because every number in it comes from a physics model. The numbers in this post are what that model gives.

## What does a gear ratio mean?

A gear ratio says how many times the motor turns for each turn of the wheel. A small gear on the motor turns a bigger gear on the wheel. With 6:1, the motor turns 6 times for every 1 turn of the wheel, so the wheel:

- turns **6 times slower**
- pushes **about 6 times harder** (a little less in real gearboxes, because gears rub)

In the lesson's example, a motor spinning at 6,000 rpm (turns per minute) drives a wheel through a 20:1 gearbox. The wheel turns at 6,000 ÷ 20 = 300 rpm.

We say **more gearing** for a bigger ratio (like 12:1: slower but stronger) and **less gearing** for a smaller one (like 4:1: faster but weaker).

## The trade-off in numbers

Robot Racer's kart has four gear choices. Here's what each one gives on flat road, with the same motor and Sport tires:

| Gear | Top speed | Push from a standstill |
|---|---|---|
| 4:1 | about 52 km/h | 160 N |
| 6:1 | about 41 km/h | 240 N |
| 8:1 | about 33 km/h | 320 N |
| 12:1 | about 23 km/h | 330 N |

Each step up in gearing gives more push and less top speed, until 12:1. There the motor could push harder, but the tires can't: at about 330 N they start to slip. So 12:1 gives up a lot of speed for almost no extra push. More gearing only helps until the tires slip.

## Test 1: a steep hill

The first mission is a test hill: 40 m up a 21.8° slope, as steep as the climbs at Neon Peaks. Students predict whether their car will make it to the top, then drive it.

- **4:1 stalls.** Gravity pulls back harder than the motor can push through 4:1 gears, so the motor stops turning (the picture above).
- **6:1, 8:1 and 12:1 all make it.** 8:1 is fastest to the end, in 12.4 s.

A stall is when the load is too heavy and the motor stops turning even though the power is on. The fix is more gearing.

## Test 2: a flat straight

Now 150 m of flat road. The order flips:

| Gear | Time |
|---|---|
| 4:1 | 14.4 s |
| 6:1 | 15.3 s |
| 8:1 | 17.8 s |
| 12:1 | 24.4 s |

The gear that couldn't climb the hill wins on the flat.

## Test 3: a hill, then a straight

The real test: a 40 m hill at 16.7°, then 120 m of flat road. One gear has to do both.

- **6:1 wins, in 21.0 s.** It climbs well enough and still has speed for the straight.
- 8:1 climbs well but tops out early on the straight (23.0 s).
- 4:1 doesn't stall on this gentler hill, but it slows to about 10 km/h near the top, where 6:1 and 8:1 still do about 19 km/h (23.9 s).
- 12:1 is slow everywhere (30.0 s).

This is the trade-off engineers face: enough push that the robot never stalls, but not so much gearing that it crawls.

## Why the best gear changes from track to track

Robot Racer has three tracks, and the computer driver's fastest gear is different on each:

| Track | Its hills | Fastest gear |
|---|---|---|
| Desert Speedway | Gentle dunes | 4:1 |
| Garage Circuit | The Big Hill, 16.7° | 6:1 |
| Neon Peaks | Climbs of 21.8° | 8:1 (4:1 stalls and can't finish) |

That's the lesson in one table: the right gear depends on the job.

## Teaching it

- **Predict first.** Each mission asks for a prediction before the car moves ("Will your car make it to the top?"), and the prediction is locked in when the run starts. A wrong guess followed by a test is where the learning happens.
- **Change one thing at a time.** The missions let students change only the gear, so they know what made the difference.
- **Ask why, not just which.** After a run, the game explains it with the car's speed on a graph. Push students to say it in their own words: "4:1 is faster, but it doesn't push hard enough for that hill."

Start with the five-minute lesson on DC motors and gears. Its last button opens the hill mission, and each mission leads to the next: the straight, then the hill and straight.
