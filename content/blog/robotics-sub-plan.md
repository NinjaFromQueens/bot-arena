---
{
  "slug": "robotics-sub-plan",
  "title": "Robotics sub plan for one class period (no robots needed)",
  "answer": "Have students open circuitrebels.org/learn and start the 5-minute lesson What makes a robot? Its last button opens two missions: sort ten robot parts into Sense, Think and Act, then pick three working parts to wake up a robot named Volt. Finish with a three-question exit ticket. No robots, logins or robotics knowledge needed.",
  "summary": "A robotics sub plan any substitute can run: a 45-minute schedule, what to say, fixes for stuck students, a full answer key and a paper backup.",
  "topic": "for-teachers",
  "date": "2026-12-29",
  "updated": "2026-12-29",
  "image": "/img/blog/sort-the-salvage.webp",
  "alt": "The Repair bench mission Sort the salvage, 7 of 10 parts sorted: four parts under Sense, two under Think and one under Act, with the treads, the gripper arm and Glitch's battery still to place.",
  "try": { "lesson": "robot", "mission": ["rep-sort", "rep-volt"] },
  "facts": [
    { "claim": "What makes a robot? takes about 5 minutes and is the first lesson; its last button opens Sort the salvage, which leads to Wake up Volt", "source": "public/data/lessons/robot.json; walked through in a browser Dec 29, 2026" },
    { "claim": "Robot or not? has six machines: blender, microwave and toaster aren't robots; the robot vacuum, self-driving car and robot arm with a camera are", "source": "public/js/learn.js robotornot" },
    { "claim": "A wrong quiz answer can be tried again, and Next stays gray until the answer is right or all six machines are sorted", "source": "public/js/learn.js renderQuiz, robotornot" },
    { "claim": "Sense: old camera, ultrasonic sensor, touch whisker, lidar puck; Think: green circuit board, teal controller; Act: wheel motor, treads, gripper arm; none: Glitch's battery", "source": "public/js/repair.js PARTS" },
    { "claim": "The old camera (cracked lens) and the green circuit board (burnt chip) are damaged; the magnifying glass on each part shows it", "source": "public/js/repair.js PARTS works, look" },
    { "claim": "Nine sets of parts wake Volt: ultrasonic, touch or lidar, with the teal controller, with the wheels, treads or gripper", "source": "public/js/repair.js power(), every combination tried Dec 29, 2026" },
    { "claim": "The first part won't go in a bin until the battery question is answered; Check the bins waits for all ten parts; Power on waits for a prediction", "source": "public/js/bench.js lock(), render(), run()" },
    { "claim": "The first lesson after this one is Robot senses, and it leads to Sensors in the dark", "source": "public/data/lessons/index.json; sensors.json" },
    { "claim": "eSchool News suggests having students design a robot for a chore", "source": "https://www.eschoolnews.com/2019/10/03/5-things-to-help-you-start-teaching-k-12-robotics/ (read Dec 29, 2026)" },
    { "claim": "Exploring Computer Science's robotics unit opens with handouts that check a stove and a microwave against five criteria for a robot", "source": "https://www.exploringcs.org/wp-content/uploads/2024/09/Robotics-unit-only.pdf, days 1-3 (read Dec 29, 2026)" },
    { "claim": "TeachEngineering has a teacher script on coordinates and robot arm parts made for classes without a robot", "source": "https://www.teachengineering.org/content/clem_/activities/clem-3014-robotics/clem-3014-robotics-teacher-guide.pdf (read Dec 29, 2026)" }
  ],
  "faq": [
    { "q": "Does the substitute need to know anything about robotics?", "a": "No. The lesson teaches the idea, each mission explains its own result, and the answer key covers the rest. The sub's main job is to keep time and ask students to explain their thinking." },
    { "q": "Do students need accounts or logins?", "a": "No. Students open the page and start. Their progress is saved on the device they're using, so if they share Chromebooks, collect the exit ticket as your record." },
    { "q": "Can students work in pairs?", "a": "Yes. One student taps while the other makes the prediction and says why. They trade jobs between the two missions." },
    { "q": "What if the period is shorter or longer than 45 minutes?", "a": "For 30 minutes, skip the warm-up and stop after Sort the salvage. For 60 minutes, have students go back to the lessons page and do Robot senses next, which leads to a mission about finding your way in the dark." }
  ],
  "related": ["what-is-sense-think-act", "how-to-start-teaching-robotics", "robot-battle-tournament-in-class"],
  "status": "published"
}
---
A robotics class is hard to leave with a substitute. Kits go missing, batteries die, and the sub may never have seen a robot up close. This plan skips all of that. Students learn what makes a robot, sort robot parts on screen and repair a small robot, and nothing has to come out of the cabinet.

It's written for grades 5 to 8 and a 45-minute period. The times are a guide, so adjust them to your class.

## Before you're out: 5 minutes

- **Test one student device.** Open [circuitrebels.org/learn](/learn) on it to make sure your school's web filter lets it through.
- **Post the link** where students find their work: `circuitrebels.org/learn#lesson-robot`
- **Decide: one device each, or pairs.** Both work.
- **Print the plan and the answer key below** for your sub.

## The plan to leave for your sub

**Goal:** Students can explain that a robot senses, thinks and acts on its own.

**Students need:** a device with internet, and paper for the exit ticket.

| Minutes | Students do this | You do this |
|---|---|---|
| 0–5 | On paper, list three robots and what makes each one a robot | Take two or three answers. Don't correct them yet |
| 5–15 | Open the link and do **What makes a robot?** | Walk around. Ask, "What does that machine sense?" |
| 15–25 | Press the button at the end of the lesson and do **Sort the salvage** | Ask, "Does that part notice, decide or move?" |
| 25–35 | Press **Next: repair Volt** and do **Wake up Volt** | If Volt won't wake up, say, "Look closer at your parts" |
| 35–45 | Exit ticket on paper | Go back to one warm-up answer. Is it still a robot? Collect the tickets |

**Finished early?** Go back to circuitrebels.org/learn and do the next lesson, **Robot senses**.

**Exit ticket (three questions):**

1. Name a robot. What does it sense, how does it decide, and what does it do?
2. A remote-control car has motors. Why isn't it a robot?
3. The battery gives Volt power. Why doesn't it go in Sense, Think or Act?

## If a student gets stuck

| What they say | What to tell them |
|---|---|
| "Next is gray" | Answer the question first, or sort all six machines. A wrong answer can be tried again |
| "The parts won't go in the bins" | Answer the question about the battery first |
| "Check the bins is gray" | All ten parts have to be in a bin |
| "Power on doesn't do anything" | Make your prediction first: will Volt wake up? |
| "Volt won't wake up" | Press the magnifying glass on each part. Two of them are damaged |
| "It's too loud" | Press the **Sound** button at the top of the page |
| "I'd like it read to me" | Press **Read to me** at the top of the lesson |

## Answer key

**Robot or not?** The question is whether it senses, thinks and acts on its own.

| Machine | Robot? | Why |
|---|---|---|
| Blender | No | It has no sensors and decides nothing. You press the button |
| Robot vacuum | Yes | It senses walls and stairs, decides where to go and drives itself |
| Microwave | No | A basic one just counts down the time you set |
| Self-driving car | Yes | Cameras sense the road, a computer decides, and it steers and brakes |
| Toaster | No | A timer pops the toast |
| Robot arm with a camera | Yes | The camera sees a block, a computer decides, and the arm moves |

**Sort the salvage**

| Sense | Think | Act | None of these |
|---|---|---|---|
| Old camera | Green circuit board | Wheel motor | Glitch's battery |
| Ultrasonic sensor | Teal controller | Treads | |
| Touch whisker | | Gripper arm | |
| Lidar puck | | | |

**Wake up Volt.** The old camera has a cracked lens and the green circuit board has a burnt chip, so neither one works. Nine sets of parts do:

- **Sense:** the ultrasonic sensor, the touch whisker or the lidar puck
- **Think:** the teal controller, the only one that works
- **Act:** the wheel motor, the treads or the gripper arm

**Exit ticket**

1. Answers vary. Look for all three jobs. For a robot vacuum: it senses walls and stairs, its computer decides where to go, and its wheels drive.
2. A person makes every decision, so it doesn't think for itself.
3. A battery powers every part, but it doesn't notice, decide or move anything.

## If the internet is down

The same lesson works on paper:

1. Draw four boxes: Sense, Think, Act and None of these.
2. Write the ten part names from the answer key on the board, out of order. Students sort them.
3. Read out the six machines. Students vote: robot or not?
4. Design a robot for a chore, like making a bed or bringing in the mail, an idea from [eSchool News](https://www.eschoolnews.com/2019/10/03/5-things-to-help-you-start-teaching-k-12-robotics/). Label one part that senses, one that thinks and one that acts.

## When you're back

Read question 2 first. Students who write "because a person controls it" have the big idea. Students who write "because it's a toy" need one more example, so start your next class with a robot vacuum and ask what it senses.

Then pick up where the sub left off with [Robot senses](/learn#lesson-sensors), or see the whole [free robotics curriculum](/curriculum).

Two more no-robot lessons are worth keeping in your sub folder. The [Exploring Computer Science robotics unit](https://www.exploringcs.org/wp-content/uploads/2024/09/Robotics-unit-only.pdf) opens with handouts that test a stove and a microwave against five criteria for a robot. [TeachEngineering's teacher script](https://www.teachengineering.org/content/clem_/activities/clem-3014-robotics/clem-3014-robotics-teacher-guide.pdf) covers coordinates and the parts of a robot arm, and it was made for classes without a robot.
