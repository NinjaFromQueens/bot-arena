# Circuit Rebels

Free robotics lessons and class games, live at [circuitrebels.org](https://circuitrebels.org). In **Bot Arena**, the class battle game, students build a robot on their own device (choosing parts for **Sense**, **Think**, and **Act** under a 75 kg weight limit), join the teacher's game with a 4-letter code, and watch their robots battle in a live single-elimination tournament on the projector.

## How a class session works

1. **Teacher** opens `/host` on the projector. A join code and QR code appear.
2. **Students** go to the site (or scan the QR), type the code and their first name, and press **Join now** with a ready-made robot, or build their own first. Their robot pops into the lobby on the board. A student who comes in after the tournament starts can still join, vote and cheer; their robot fights in the next one.
2b. In the lobby the teacher can pick three settings:
   - **Weight class:** Standard (75 kg, the balanced one), Lightweight (50 kg: no Treads or Hammer, so students need new plans) or Open (100 kg: a few extra heavy builds). Students see the limit on their device, and any robot over it is marked **TOO HEAVY** until the student swaps a part. In a Lightweight game the "Why ___ won" tips never suggest a part that can't fit.
   - **Best of 3:** off, the final, or the semifinals and final. The first robot to win 2 fights moves on, so luck matters less. The board plays each fight and shows the score ("Best of 3: 1–0"), and **Play game 2** starts the next one.
   - **Predict time:** the same setting as in the tournament view.
3. Teacher clicks **Start tournament**. A bracket is built automatically (byes are handled for any class size).
4. Teacher clicks **Next match** (or turns on **Auto-play**). An **Up Next** card shows both robots, their parts and stats, and a countdown (set with **Predict time**: off, 8, 12 or 20 seconds).
5. While the card is up, every student who isn't fighting **predicts the winner** on their device. The board shows how many have picked, then the class split when time's up, so nobody can copy the crowd. Correct picks earn a point, and the **Top Predictors** leaderboard updates, so knocked-out students stay in the game.
6. The battle plays on the board with a Sense/Think/Act log. Each sensor senses its own way on the stage (Camera: focus brackets lock on; Ultrasonic: sound waves fly out and echo back; Touch: whiskers reach out; Lidar: a laser sweeps the enemy and maps it in dots), with its real chance to hit. Badly hurt robots smoke, and the final gets gold spotlights. The two fighters' devices show "YOUR MATCH IS ON THE BOARD!", then "YOU WON!" or "KNOCKED OUT". Predictors see "CORRECT! +1" or "NOT THIS TIME".
6b. After each battle a **"Why ___ won"** card appears on the board: 2–3 reasons taken from what actually happened (hit rates, damage per hit, number of attacks, grabs, dodges, shields, bonus speed attacks) and one tip for the loser that suggests a part they don't already have. The two fighters see it on their own devices ("Why you won" / "Try this"). Auto-play waits 7 seconds so the class can read it. When a fight was nearly even, the card says so: a rematch could go the other way.
6c. **Replays:** every finished match in the bracket gets a ▶ button. It replays the exact same fight (fights are seeded), with its "Why ___ won" card, without changing anything. It works between matches and on the champion screen.
7. The champion gets a podium scene, with the runner-up and the semifinalists on the lower steps, then **Awards**: Champion, Runner-up, Heavy Hitter, Sharpshooter, Grab Master, Speed Demon, Shield Hero and Top Predictor (ties share the award). Students see their own awards on their device. **New tournament, same robots** runs it again.

**Presenting a lesson:** in the lobby, **Present a lesson** opens Robot Lessons on the board in the same tab. Every student who joined the game sees which lesson is up, and each quiz card becomes a **class poll** on their device. The board shows how many picked each answer (students don't see the split), and **Reveal the answer** shows it everywhere; right answers earn a quiz point. Next is never locked while presenting, so you set the pace. **Back to the game board** returns to the same game.

**Flying Car Lab challenge:** in the lobby, **Flying Car challenge** opens the Lab on the board in the same tab. Pick a mission and it appears on every student's game page with an **Open the Lab** button. In the Lab they see a class banner, build a car, and press **Submit to the board** (they can resubmit until you close submissions). The server flies and grades every design itself, so the ranking is fair: completed first, then stars, then the lighter or cheaper car, then the softer landing. **Watch** flies any entry on the track, and **Play all, best last** flies them from last place to first.

**Tooltips:** hover over (or tap, on a phone or Chromebook) any part, stat, button or setting in the games to see what it does. On the student build screen, the part you picked is always described under each slot.

**Presentation clicker:** on the board, Space or → runs **Next match** (and starts the fight early while the Up Next card is up), so a clicker can drive the tournament.

**Who's online:** the home page shows anonymous counts ("37 online now · 12 in games · 9 in lessons · 6 in the Lab"). On the board, each student in your game gets a tag on their lobby card, and a **Class status** panel during the tournament, showing GAME, LESSON 6, LAB 3, PRACTICE or OFFLINE. Only the teacher's board sees names, and a device only counts as a student after its saved game pass is checked.

**Emoji reactions:** during the tournament, students can tap 👏 🔥 😮 😂 💪 🤖 on their device and the emoji floats up over the battle on the board. Reactions are anonymous and limited to one per student every 1.2 seconds, and the **Reactions** switch on the board turns them off.

**Watch the fight on your device:** once predictions close, each fight also plays on every student's screen, in step with the board: the same fight and the same winner, and the board's speed and **Skip** carry over. A student can turn it off on their device (**Show fights on my screen**), and the board's **Fights on devices** switch turns it off for everyone. During Race Day, students on their game page who aren't driving see the race live, with the leaders.

**Class chat:** students tap quick messages on their device (Good luck!, Nice hit!, So close!, What part should I try?, or Go ZAPPY! for a robot in the current match). They can't type, so there's nothing to filter and no way to share personal details. Messages show in the board's **Class chat** panel and as bubbles over the battle (a cheer sits on that robot's side). On the board you can turn **Chat** off, use **Slow mode** (one message every 10 seconds instead of 3), **Mute** a student, or **Clear chat**. Messages exist only while the game runs.

**Announcements:** type in the Class chat panel's message box and press **Send**: it appears on every student's device for 10 minutes.

**Music and sound:** the **Music** button on the board plays original retro 8-bit tunes in the style of classic console games (no audio files: the browser plays them like an old game chip, with two square-wave channels, a triangle bass and a noise drum channel): a bouncy lobby tune in the lobby and between matches, a tense riff while students predict, a fast boss-battle track during each fight (it cuts out at the KO so the win jingle lands), and a victory song on the champion screen. The sound effects (hits, misses, the KO explosion, the win jingle, the champion fanfare) use the same chip sounds. Music and Sound are separate buttons, and both start off. Students' devices never play music. To hear everything before class, open **/soundtest** (linked under the lobby).

## The parts (balanced)

Every part has a strength and a weakness, and all 308 legal builds were tested against each other (`npm run balance`). Every part wins 48–52% of its fights overall and 90% of builds win 40–60%, so there is no "best build", only good matchups. `npm test` fails if any part leaves 45–55%, or if a counter that a tip promises stops being true.

| Part | Strength | Weakness |
|---|---|---|
| Wheels | Fastest, 25% chance of a bonus speed attack | No armor; Spinners shred it |
| Treads | Heaviest armor, can't be grabbed | Slow, easy to hit; Hammers and Drills beat it |
| Legs | Hard to hit, beats Drills | Medium armor |
| Wedge | Can't be flipped, spinner hits glance off | Slow; Drills and Hammers beat it |
| Camera | Best aim | Heavy (10 kg) |
| Ultrasonic | Okay aim, helps dodge | |
| Touch | Lightest, extra armor | Weakest aim |
| Lidar | Dodging barely works against it | Heaviest sensor; armor (Treads) beats it |
| Aggressive | Hits harder | Less armor |
| Defensive | Raises a shield when hurt, then counterattacks | |
| Smart | Waits for a clear shot when aim is low | |
| Custom | Follows the student's own if-then rules (see below); good rules beat the other brains | With no rules it only does plain attacks; power attacks smash its shields |
| Gripper | Accurate, can grab (enemy loses a turn) | Weak hits, can't grab Treads |
| Hammer | Huge hits, beats Treads and Wedges | Misses a lot, struggles vs Wheels |
| Spinner | Two hits per turn, shreds Wheels | Hits glance off a Wedge |
| Flipper | Can flip the enemy (loses a turn), even Treads | Can't get under a Wedge |
| Drill | Goes through half of the enemy's armor, beats Treads and Wedges | Misses more than a Gripper; dodgers beat it |

## Custom brain: program your robot

A student who picks the **Custom** brain writes up to 3 if-then rules in the builder. At the start of every turn the robot checks them top to bottom, and the first one that's true picks its move. If none fit, it attacks.

- **IF:** always · my health is below 75 / 50 / 25 · the enemy's health is below 75 / 50 / 25 · my hit chance is below 80% / 60% / 40% · the enemy's shield is up
- **THEN:** attack · power attack (more damage, misses more, smashes through a shield) · aim first (skip this attack, the next one is much more accurate) · shield (skip this attack, the next hit does half damage, then it counterattacks)

The battle log and the robot's thought bubble show which rule fired ("RULE 2: POWER"), so the class can watch the program run. Rules ride along in the bot code: `BRAINY-20304-401322001` is Legs, Camera, Custom, Gripper, color 4, plus three rules of 3 digits each (condition, number, move). Old codes still work.

Rules matter but don't decide everything: against the other brains, no rules wins about 44%, the starting rules about 48%, and good rules about 54%. Power attacks beat shields, and shields beat the starting rules. `npm test` checks these claims.

**Brain Challenges** (Bot Arena → Challenges): five boss robots, each beaten by a different idea. The student's robot is already built, so only its rules change, and each challenge is the same 10 fights every time (fixed seeds), so the same rules always get the same result. Win 6 of 10 to unlock the next one.

| # | Boss | The idea |
|---|---|---|
| 1 | BRUISER (thick armor) | Power attacks: you hit often, so make each hit bigger |
| 2 | TURTLE (shields every turn) | Power attacks smash shields |
| 3 | GHOST (Legs + Ultrasonic, very hard to hit) | Aim first when your hit chance is low |
| 4 | SMASHER (giant hammer) | Shields halve big hits, then you counterattack |
| 5 | MEGA (fast, shields when hurt, flips) | Three rules in the right order; no single rule can win |

Each has two or three hints (the last one gives the answer), tappable W/L results that replay any of the 10 fights, and a "Why ___ won" card with a tip. Progress is saved on the device. The lesson "Think: if-then rules" teaches the idea first with a robot vacuum.

## Robot art packs

Every robot part is drawn in code, but any part can be swapped for a picture: a body, a sensor head or a tool. The torso, colors, damage, shield and all the animation stay the same, so a pictured hammer still swings and a pictured spinner still spins. Put the pictures and a `manifest.json` in `public/art/` and every page uses them (the board, students' devices, practice). `public/art-sample/` has a working example and a README with the format; copy it into `public/art/` to try it. This is where art from Higgsfield or Canva goes later.

Students can also use their own drawings: on the Bot Arena page, **Your own part pictures** uploads a photo for their robot's body, sensor or tool. A white paper background can be made see-through. Those pictures stay on that device and only show in practice mode.

## Robot Racer (`/race`)

A retro pseudo-3D racing game about motors and gears. Students pick a **track**, a **gear ratio** (4:1, 6:1, 8:1 or 12:1) and **tires** (Slick, Sport or Grippy), then race one lap. A low gear is fast on straights but weak on hills; a high gear climbs well but has a low top speed. That's the same speed-for-torque trade-off as the DC motors lesson. Grippier tires hold the corners at higher speeds but roll less easily. Each track rewards a different gear, so the right setup really depends on the track:

| Track | What it's like | Fastest gear (computer driver) |
|---|---|---|
| Garage Circuit (dusk) | A hairpin, a steep 30% hill, then a long straight | 6:1, with 4:1 close behind |
| Desert Speedway (day) | Long flat straights and wide turns | 4:1 (top speed is everything) |
| Neon Peaks (night) | 40% climbs and tight switchbacks | 8:1; 4:1 stalls on the first climb |

- The garage shows each setup's top speed, hill speed, starting push and corner speed on the chosen track. A gear too weak for a hill says "stalls here", and a car that stalls on a hill gets a "STALLED!" warning while driving.
- **Paint shop:** students design their car: body (kart, formula, buggy, monster truck, hover pod), two colors, a pattern (stripe, twin stripes, flames, checkers, lightning, dots), a race number, wheel trim, exhaust glow, and the driver (the racer bot, or a sensor head like their battle robot's). Looks never change speed: only the gear and tires do. The car is saved on the device, and in Race Day the class (and the board's podium) sees it.
- **Teaching HUD:** an rpm dial with a red line (the motor's top speed), and a **hill profile** under the track map that shows where the climbs are. Climbs your gear can't make are red and slow ones yellow, so changing gear in the garage changes the colors. With Sound on, the motor hums at a pitch that follows its rpm.
- **Medals:** gold for matching the computer driver's best lap on a track (with the best setup), silver within 10%, bronze within 25%. They show on the track cards, under the garage, and in the lap report.
- **Simple graphics** (under the track) draws less scenery and a shorter view for slower computers. Lap times are exactly the same.
- After each lap, a report explains the time with the real numbers ("that's the top speed of a 6:1 gear: the motor was at its max rpm") and gives one tip. Tips only suggest a change that really is faster: they're checked against the computer driver's laps with every setup.
- Your best lap drives a see-through **ghost car**. Arrow keys or WASD, or on-screen buttons on touch screens.
- In a class game, **Send to the class leaderboard** submits the lap. A lap is stored as its key presses (one per 1/60 s), and the server drives it again with the same physics, so times can't be faked. Each track has its own leaderboard; classmates can race each other's laps as ghosts, and the board shows the fastest lap on each track in the lobby and next to the bracket.

### Race Day (the whole class races at once)

Press **Race Day** in the board's lobby. It opens in the same tab and runs a Grand Prix of up to 3 races on the tracks you pick, in the order you pick them.

1. **Garage**: students open **Robot Racer** (their game page shows a Race Day card with the link). Their page switches to the race's track, and they pick gear and tires. The board shows who's in and a live chart of what the class picked.
2. **Start race**: five red lights, then green. Everyone drives at the same time on their own device and sees classmates' cars (with their paint-shop designs and name tags) on the track, plus a warning when someone is close behind. The board shows it like TV: a camera on the leader (click a name, or the picture, to follow someone else), a timing tower, a track map with every car, and the race clock.
3. **Results**: the server drives every finished lap again to check it, then ranks them. Points: 10, 8, 6, 5, 4, 3, 2, then 1 for any finish; a car that doesn't finish in 2:30 (or when you press **End race now**) gets a DNF and 0. The board shows the top 3 on a podium, the results with each racer's setup, and "What the gears did": the class's best lap with each gear next to the computer driver's best setup for that track. Students can change their setup before the next race.
4. **Final results**: the Race Day podium, standings and awards (Race Day Champion, Fastest Lap, Cleanest Driver, Most Improved). **Close Race Day** sends everyone back to free practice.

Music (off by default) follows along: the garage tune between races, silence for the start lights, the racing track, and the victory song at the podium.

## Robot Lessons (`/learn`)

Sixteen self-guided lessons, about 5 minutes each, that students can do on their own: What makes a robot? (Sense, Think, Act), Robot senses, Ultrasonic: seeing with sound, Lidar: seeing with light, Sensor showdown, Think: if-then rules, DC motors and gears, Servo motors, Stepper motors, Pick the right motor, Links and joints, Arm strength: levers and torque, Weight and trade-offs, Thrust vs. weight, Higher isn't always better, and Think like an engineer. Each lesson is a short run of cards with one hands-on interactive (robot-or-not sorting, sensor matching, fitting a robot under 75 kg, a thrust-vs-weight sandbox, a landing-speed slider) and check questions that must be answered correctly to continue.

The three sensor lessons each have a visual simulator:
- **Ultrasonic simulator:** ping a hard wall, a pillow, or a tilted wall at any distance and watch the sound travel in slow motion. Students time the echo, and discover that soft things, tilted walls, and anything past 4 m send back no echo.
- **Lidar mystery room:** a spinning laser paints a point-cloud map of a room. Students drag the robot around to work out which shape is hiding in the middle, which teaches that lidar can't see behind things.
- **Sensor showdown:** test ultrasonic, lidar, and infrared against a wall, a glass door, a couch, a black box, and a far wall, filling in a results grid until they've found every sensor's blind spot.

The motor lessons have simulators too:
- **Gearbox simulator:** drive a robot up a flat track, a 10° ramp or a 25° ramp with no gearbox, 5:1, 20:1 or 50:1 and a 3 V or 6 V battery. A torque bar shows what each wheel needs against what the motor and gears can give. Students make it stall, climb the steep ramp, and find the fastest gear for the gentle one.
- **Servo simulator:** slide the pulse width (1.0–2.0 ms, sent every 20 ms) to aim a servo arm at two blocks, then push the arm and watch feedback put it back.
- **Stepper simulator:** watch the coils switch on in order, make an exact quarter turn and a full turn, and overload it until it skips steps while the controller still thinks it turned all the way.
- **Motor match:** pick DC gearmotor, servo, stepper or brushless for five real jobs.

And the robot arm lessons:
- **Robot arm simulator:** drive a two-link arm (18 cm + 14 cm) with shoulder and elbow sliders to touch blocks, find out one block is out of reach (38.5 cm away, max reach 32 cm), and watch the computer solve the angles itself with inverse kinematics, elbow up or elbow down.
- **Arm strength simulator:** hold a 50, 100 or 200 g block on a 10, 20 or 30 cm arm with a small (2 kg·cm) or standard (10 kg·cm) servo. Students make the small servo give up, then get it to hold 200 g anyway by raising the arm to shorten the sideways distance. Scores count first tries. Progress is saved on the device, and each lesson ends with a link into the game where students use what they learned.

## Flying Car Lab (`/lab`)

Inspired by the October 2026 flying Roadster demo. Students engineer a car that drives up a ramp and flies with cold-gas (compressed air) thrusters.

**What they choose:** body material (plastic, aluminum, steel, carbon fiber: weight vs. strength vs. cost), air tanks, lift / push / flip nozzles, flight computer (none, Stabilizer, Pro), landing gear, passengers, ramp speed and angle, how much air to save for a landing cushion, and whether to backflip.

**Missions (3 stars each: complete, smooth landing, an efficiency goal):**
1. First Flight: stay up 2 seconds
2. Car Hop: clear a parked sedan
3. Semi Jump: clear a 4 m tall, 20 m long semi truck with trailer
4. Backflip
5. Five in a Row: robotaxi, pickup, semi truck, SUV and sedan, like the real demo
6. Semi Flip: clear the semi with a backflip
7. Passenger Safety: 2 passengers, landing under 6 g
8. Budget Engineer: clear the semi for under $150,000

**The flight report** explains every result with the real numbers: thrust vs. weight, how long the air lasted, peak height vs. what was needed ("higher isn't always better: from 13 m you hit the ground at 16 m/s"), why a flip didn't finish (inertia, air, time), landing speed vs. what the gear and body can take, g-force on passengers, and how the flight computer used Sense, Think, Act. It ends with one specific "Try this next" tip and compares the flight to the previous attempt. The previous flight's path stays on screen as a ghost line.

The physics (`public/js/flight.js`) is a deterministic 2D simulation: gravity, thrust, air mass flow (the car gets lighter as air leaves), ramp launch, pitch and rotational inertia, thrust vectoring by the flight computer, a landing cushion timed by the computer, collisions with each vehicle, and landing impact. Numbers are simplified for the classroom.

Other pages:
- `/practice` — single-device robot building, battles with the same rules as the tournament, and the Brain Challenges.

Classroom safety: names pass a word filter (it blocks bad words without blocking real names like Michelle, Diego or Cassidy), and the host can remove any robot (click the × on its lobby card twice). Live games need no accounts and store no student data: they live in server memory and disappear after 6 idle hours. (Class accounts, below, are separate and optional.)

## Class accounts (saved progress)

With class accounts turned on, students' progress follows them to any computer, and teachers see it on a dashboard.

- **Teachers** sign in at `/teacher` with Google, make a class (it gets a 6-character code), and add students by name: first name and last initial is enough. Each student gets a **3-picture password** (like 🐱 🚀 ⭐). **Print login cards** makes a card per student with the code and their pictures.
- **Students** sign in at `/login` (or **Sign in** at the top of any page): type the class code, tap their name, tap their 3 pictures. No email, nothing hard to type. Five wrong tries lock that student out for 5 minutes. **Sign out** clears the computer for the next student.
- **What's saved:** lessons and quiz scores, Flying Car Lab stars and design, Brain Challenges, Robot Racer best laps, car and setup, their robots, and the story: each mission's steps, mission predictions and their reading level. If a student uses two computers at once, their story progress from both is put together. The pages still save on the device as before, and the account keeps a copy. Racer laps are driven again by the server, so medals on the dashboard are real. The first time a student signs in, any progress already on that computer comes along.
- **The dashboard** shows each student's lessons (and each lesson's first-try quiz score), Lab stars, Brain Challenges, story missions finished, race medals and when they last signed in, refreshing every 20 seconds. **Download spreadsheet** exports it all. **New pictures** gives a student a new password and signs them out everywhere; **Remove** deletes a student and their progress, and **Delete class** deletes the whole class.
- **Privacy:** the server keeps the teacher's name and email (from Google) and each student's name and progress, nothing else. Pictures are hidden on the dashboard until you turn on **Show pictures**, so you can project it.
- Live games (tournaments, Race Day, Lab challenges, lessons on the board) work exactly as before and don't need accounts.

**Turning it on** takes two settings on Render (see MAINTAINING.md for the steps): `DATABASE_URL` (a Render Postgres database) and `GOOGLE_CLIENT_ID` (from Google Cloud). Until then, the sign-in links stay hidden and the rest of the site works as usual. To try it on your own computer, run `DEV_LOGIN=1 npm run dev`: it uses a temporary in-memory database and adds a test teacher sign-in instead of Google.

## Backup plan (if students can't join)

| Problem | What to do |
| --- | --- |
| One student can't join | Check the 4-letter code (no I or O) or scan the QR. A refresh rejoins them with the same robot. |
| Students arrive after you start | Click **New tournament, same robots**. It reopens the lobby and keeps everyone's robots. |
| Live connection fails for the class, site still loads | Use `/practice`: students build and read you their bot code; you type codes into the Arena tab on the projector and draw the bracket on the board. |
| Site is down or blocked | Double-click `offline/bot-arena-offline.html` (works with no internet). Students fill out the paper Robot Parts Sheet and you type their codes in. `offline/flying-car-lab-offline.html` is the Lab. |

Rebuild the offline files after any change with `npm run offline`.

## Run it locally

Requires Node 18 or newer.

```bash
npm install
npm start
# open http://localhost:3000/host on the teacher computer
```

Students on the **same network** can join at `http://<teacher-computer-ip>:3000`. School networks often block device-to-device traffic, so for class use deploy it online (below).

## Put it online (free)

See **MAINTAINING.md** for updating, rolling back, and the pre-class checklist.

### Render (recommended)
1. Push this folder to a GitHub repo.
2. In [Render](https://render.com), choose **New → Blueprint** and pick the repo. `render.yaml` sets everything up.
3. Use the `https://<your-app>.onrender.com` link in class.
4. Optional: in the service's **Environment** tab, add `TEACHER_PIN` (any number you pick) to turn on the teacher status page at `/status`. It shows how long the server has been up, the deployed version (Render's Git commit), memory, how many devices are online, and each game's code, stage and robot count. It never shows student names, and 10 wrong PINs lock it for 10 minutes.

Note: Render's free plan sleeps after 15 minutes without visitors. Open the host page a couple of minutes before class so it is awake.

### Other hosts
Any host that runs a Node web server with WebSockets works (Railway, Fly.io, a small VPS). Start command: `npm start`. The app reads the `PORT` environment variable. Serverless hosts like Vercel or Netlify won't work, because the game needs a long-running server.

## Project layout

```
server.js              Express + Socket.IO: rooms, join codes, bracket, match results
lib/tournament.js      Single-elimination bracket with byes (pure functions)
public/js/engine.js    Shared by server and browser: parts, stats, seeded battle sim, robot drawing, effects, sound
public/js/battle.js    BattleStage: animated arena used on the host board
public/js/builder.js   Robot builder UI used on the student page
public/js/host.js      Teacher board logic
public/js/play.js      Student device logic
public/js/practice.js  The Bot Arena page (one device), including the Brain Challenges page
public/js/challenges.js The five Brain Challenges: robots, bosses, fixed seeds, hints (shared with tests)
public/js/rulebot.js   The robot vacuum in the if-then rules lesson (shared with tests)
public/js/race.js      Robot Racer physics, the three tracks, lap checking and lap report (shared with the server and tests)
public/js/racedraw.js  Robot Racer drawing: pseudo-3D road, themes, scenery, karts, track map (race page and Race Day board)
public/js/racegame.js  Robot Racer page: track picker, garage, driving, ghosts, class leaderboard, Race Day for students
public/js/raceday.js   Race Day board page: track picking, garage chart, TV-style live race, results, podium and awards
public/js/flight.js    Flying Car Lab physics, missions, grading and flight-report explanations (shared with tests)
public/js/lab.js       Flying Car Lab page: builder, animation, report
public/js/learn.js     Self-guided lessons (content + interactives)
public/js/sensors.js   Sensor rules and ray casting for the sensor lesson simulators (shared with tests)
public/js/motors.js    DC motor + gearbox, servo and stepper rules for the motor lesson simulators (shared with tests)
public/js/arm.js       Robot arm kinematics (reach, forward, inverse) and holding torque for the arm lessons (shared with tests)
public/js/presence.js  Tells the server which page each device is on; the home page counter and the board's class status
public/js/music.js     Host-board background music, synthesized with Web Audio (no audio files)
public/js/tips.js      Tooltips for every page: any element with data-tip="..." gets one (hover, focus or tap)
test/bracket.test.js   Bracket and determinism tests (npm test)
test/balance.js        Every build vs every build win-rate report (npm run balance)
test/tune.js           Automatic balance tuner; prints suggested numbers
test/tune-brain.js     Tunes the Custom brain's moves so good rules beat bad ones; prints suggested numbers
test/balance.test.js   Every part stays 45–55%, tip claims and rule claims stay true (part of npm test)
test/challenges.test.js Every challenge's answer wins, naive rules lose, text claims are true (part of npm test)
test/rulebot.test.js   The vacuum lesson's claims (order matters, the full program cleans the room) (part of npm test)
test/art.test.js       Art packs name real parts, with boxes and files that exist (part of npm test)
test/race.test.js      Robot Racer: laps repeat exactly, gear/tire trade-offs, each track's best gear, the report's claims (part of npm test)
test/lab.test.js       Every Lab mission stays solvable; loopholes stay closed (part of npm test)
test/lab-explore.js    Samples thousands of car designs per mission (npm run lab)
test/lab-refs.js       Runs "typical student" designs and prints outcomes and tips
test/music.test.js     Every music pattern is well-formed (part of npm test)
test/sensors.test.js   Sensor simulators follow what the lessons teach (part of npm test)
test/motors.test.js    Motor simulators follow what the lessons teach (part of npm test)
test/arm.test.js       Robot arm simulators follow what the lessons teach (part of npm test)
```

The server picks a random seed for each match and computes the winner. The host screen replays the exact same fight from that seed, so results can't be changed from a browser.
