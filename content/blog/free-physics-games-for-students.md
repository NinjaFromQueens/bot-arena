---
{
  "slug": "free-physics-games-for-students",
  "title": "Free physics games for students: gears, flight and circuits",
  "answer": "Circuit Rebels has free physics games that run in any browser, with no download or sign-up: Robot Racer (gears, grip and hills), the Flying Car Lab (thrust, weight and landing) and the Power Lab (circuits, solar panels and batteries), plus Speed Run for physics math. Each mission asks for a prediction, then explains what happened.",
  "summary": "Free browser physics games for grades 5 to 8: race robot karts up hills, fly cars off a ramp, wire circuits and aim solar panels. No download needed.",
  "topic": "classroom-games",
  "date": "2026-12-14",
  "updated": "2026-12-14",
  "image": "/img/blog/free-physics-games.webp",
  "alt": "Four of the games: a robot kart on Torque's test hill in Robot Racer, a flying car over a bridge with its thrust and weight arrows in the Flying Car Lab, two solar panels aimed at the morning sun on a rooftop in the Power Lab, and a weight problem with a number pad in Speed Run.",
  "try": { "game": ["race", "lab", "power", "speedrun"] },
  "facts": [
    { "claim": "Robot Racer with Sport tires: push from a standstill 160 N (4:1), 240 N (6:1), 320 N (8:1), 330 N (12:1); top speed 52, 41, 33 and 23 km/h", "source": "public/js/race.js setupStats(): push 160/240/320/330, top 14.6/11.5/9.1/6.3 m/s" },
    { "claim": "On Torque's test hill (21.8°, as steep as Neon Peaks' climbs) 4:1 gets stuck and 6:1 and up reach the top", "source": "public/js/race.js STRIPS strip-hill-22; test/missions.test.js gear-hill" },
    { "claim": "The computer driver's fastest gear: 6:1 on Garage Circuit, 4:1 on Desert Speedway, 8:1 on Neon Peaks, where 4:1 stalls", "source": "race.js autoTimes(); test/race.test.js" },
    { "claim": "Robot Racer's missions: Gear on a hill, Gear on a straight, Hill then straight", "source": "public/data/missions/index.json (game racer)" },
    { "claim": "The Flying Car Lab's starting design: a steel body, 1,424 kg in all (about 14 kN of weight), 6 nozzles giving 9.6 kN of lift: thrust ÷ weight 0.69, so it can't climb on its own", "source": "public/js/flight.js DEFAULT_DESIGN and sheet(): kg 1424, weight 13,969 N, lift 9,600 N, tw 0.687" },
    { "claim": "Body materials: plastic 180 kg ($5k, cracks on hard landings), aluminum 320 kg ($25k), steel 650 kg ($12k), carbon fiber 170 kg ($80k)", "source": "public/js/flight.js MATERIALS" },
    { "claim": "The Lab's missions run from First Flight (stay in the air at least 2 seconds, then land) to Bridge Blockade", "source": "public/js/flight.js MISSIONS" },
    { "claim": "Volt's eye on a 6 V battery: 10 Ω and 47 Ω burn it out; 180 Ω and 330 Ω are safe and bright; 1,000 Ω is dim; 10,000 Ω is too dim", "source": "public/js/power.js eye(), RESISTORS; test/power.test.js" },
    { "claim": "At 7:00, a panel tilted 60° toward the east makes 78 W while a flat one makes 19 W; over a clear day, facing south at 35° collects the most of the lesson's choices", "source": "public/js/power.js panelPower and energy(); test/power.test.js (south 35° 814 Wh, flat 591, east 60° 432)" },
    { "claim": "The 600 Wh battery bank runs the 100 W heater for 6 hours or Volt's 20 W charger for 30", "source": "public/js/power.js runtime()" },
    { "claim": "Speed Run's problem kinds: Cadet lift or not and enough nozzles (choices); Recruit weight, nozzles needed, thrust-to-weight; Operative weight, nozzles for a margin, net force, acceleration, burn time; a wrong answer locks for 5 seconds", "source": "public/js/sprint.js; public/js/solorun.js; test/sprint.test.js" },
    { "claim": "Students join a class game with a 4-letter code", "source": "server.js newCode()" }
  ],
  "faq": [
    { "q": "Are these physics games really free?", "a": "Yes. The games and lessons are free to play in a browser. There's nothing to download, no ads, and students don't need accounts to play." },
    { "q": "What grades are these physics games for?", "a": "They're built for grades 5 to 8. The lessons and missions come in three reading levels, Cadet, Recruit and Operative, so younger students get simpler words and choices and older ones get the full math." },
    { "q": "Do they work on Chromebooks?", "a": "Yes. They run in the browser on Chromebooks, tablets and phones with no install. On older machines, the Simple graphics switch skips the painted backgrounds." },
    { "q": "What physics do the games teach?", "a": "Forces and motion in Robot Racer (gear ratios, torque, grip and hills) and the Flying Car Lab (thrust, weight, mass and landing), and electricity and energy in the Power Lab (circuits, resistors, solar panels, batteries, watts and watt-hours)." },
    { "q": "Can I run them with a whole class?", "a": "Yes. Host a class game on the board and students join with a code. Robot Racer becomes Race Day, a Grand Prix for the class; the Flying Car Lab has a class challenge; and Speed Run is a class math race. The board shows the teacher who predicted right." }
  ],
  "related": ["what-is-a-watt", "gear-ratios-explained", "what-is-circuit-rebels"],
  "status": "published"
}
---
Looking for physics games your students can play today? These run in any browser on a Chromebook, tablet or phone. They're free, there's nothing to download, and students don't need accounts. Each one runs on a physics model, so what happens on screen is what the physics says should happen.

## The games at a glance

| Game | The physics | Play it |
|---|---|---|
| Robot Racer | Gear ratios, torque, grip, hills | [Start racing](/race) |
| Flying Car Lab | Thrust, weight, mass, landing | [Open the lab](/lab) |
| Power Lab | Circuits, resistors, solar panels, batteries | [Open the Power Lab](/power) |
| Speed Run | Physics math against the clock | [Start a Speed Run](/lab#speedrun) |

Every game works the same way. Before each run, students **predict** what will happen. Then they **test** it, read an **explanation** of why it happened, and **improve** one thing at a time. That loop is what turns a game into a physics lesson.

## Robot Racer: gears, grip and hills

Students tune a robot kart by choosing its gear ratio and tires, then race three tracks. The trade-off is real: more gearing pushes harder but tops out slower.

- With Sport tires, the kart pushes 160 N from a standstill with 4:1 gearing and 320 N with 8:1, but its top speed drops from 52 km/h to 33.
- On Torque's test hill, a 21.8° climb, 4:1 gets stuck partway up. 6:1 and up reach the top.
- The best gear changes with the track: 6:1 on Garage Circuit, 4:1 on the long straights of Desert Speedway, and 8:1 on Neon Peaks, where 4:1 stalls.

After every lap, a report shows where time was won or lost. Three missions (Gear on a hill, Gear on a straight, and Hill, then straight) ask students to predict which gear wins before they test it. Our [gear ratios post](/blog/gear-ratios-explained) has the whole race.

## Flying Car Lab: thrust, weight and landing

Students design a flying car (its body material, air tanks and thrusters), then launch it off a ramp. To climb, thrust has to beat weight, and the game draws both forces as arrows while the car flies.

- The starting design has a steel body and weighs 1,424 kg in all, about 14 kN. Its 6 nozzles push 9.6 kN. Thrust divided by weight is 0.69, so it can't climb on its own.
- A lighter body helps, but every choice costs something. Carbon fiber weighs 170 kg to steel's 650 but costs $80k instead of $12k. Plastic is cheap and light, but it cracks on hard landings.

The missions run from First Flight (stay in the air for 2 seconds, then land safely) to Backflip and Bridge Blockade. Each flight ends with an explanation of what the physics did and one change to try next.

## Power Lab: circuits, solar panels and batteries

In the newest lab, students get a dark workshop's lights back on, one idea at a time:

- **Circuits:** close the loop to light a lamp, and see why a wire straight across the battery is a short circuit.
- **Series and parallel:** crack one bulb in a string of lights. In series the whole string goes dark; in parallel the rest stay lit.
- **Resistors:** pick a resistor for a robot's LED eye on a 6 V battery. 10 Ω and 47 Ω burn it out, 180 Ω and 330 Ω make it safe and bright, and 10,000 Ω leaves it too dim to see.
- **Solar panels:** aim panels on a rooftop. At 7:00, a panel tilted 60° toward the east makes 78 W while a flat one makes only 19 W. Over a whole clear day, facing south at 35° collects the most.
- **Batteries:** choose a battery and the devices for the night. The 600 Wh battery bank runs a 100 W heater for 6 hours, or a 20 W charger for 30.
- **Sun and storage:** panels charge a battery by day so the lamps last the night, and a log shows exactly when the lights go dark if they don't.

Each bench goes with a free 5-minute lesson, so students learn the idea, then use it. Our post [What is a watt?](/blog/what-is-a-watt) explains the energy math behind the night.

## Speed Run: physics math against the clock

Speed Run turns the Flying Car Lab's cars into math problems: weight from mass, thrust-to-weight, how many nozzles a car needs, net force, acceleration. A wrong answer locks for 5 seconds. Once a problem is over, it shows the worked steps, and if the first answer was a common mistake, it names it. Students can play alone in the Lab's Speed Run tab, or the teacher can run it as a class race on the board. The reading level sets the math: Cadets pick from choices with small numbers, while Operatives solve for acceleration and burn time.

## More physics in the lessons

Every game links to a free 5-minute lesson with its own simulator: a gearbox on a steep ramp, a robot arm holding a block, ultrasonic and lidar sensors, servo and stepper motors, and watts × hours on a chalkboard. The [lesson library](/lessons/) lists them all.

## Using the games in class

- **Hosting:** put the board on the projector and press Host a class game. Students join with a 4-letter code.
- **Race Day:** a Grand Prix on the board. Every student's kart races the same track, and the results come from each lap driven again on the server.
- **Flying Car challenge:** the class flies the same mission, and the board replays the best flights.
- **Teacher data:** the board shows who predicted right on the first try, and who improved by changing one thing at a time.
- **Older Chromebooks:** the Simple graphics switch skips the painted backgrounds so the games stay smooth.
