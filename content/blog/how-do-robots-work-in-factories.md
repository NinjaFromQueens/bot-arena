---
{
  "slug": "how-do-robots-work-in-factories",
  "title": "How do robots work in factories? A guide for the classroom",
  "answer": "Factory robots work like every robot: they sense, think and act. Sensors such as cameras find parts and spot people nearby, a computer runs the program that says where to move, and motors at each joint move the arm to exact angles. Many factory arms have six joints so they can reach a spot from any direction.",
  "summary": "Factory robots sense, think and act like every robot. How their arms, joints, motors and programs work, explained with a free robot arm simulator.",
  "topic": "lessons-explained",
  "date": "2026-12-12",
  "updated": "2026-12-12",
  "image": "/img/blog/robot-arm-reach.webp",
  "alt": "The robot arm simulator from the Links and joints lesson: a two-link orange arm, its shoulder raised 57°, reaches a green block. A blue block sits high on the left and a red block stands out of reach on the right.",
  "try": { "lesson": ["robot", "links"], "mission": "rep-sort", "game": "practice" },
  "facts": [
    { "claim": "A robot can sense, think and act all on its own; if a person has to make every decision, it isn't a robot", "source": "public/data/lessons/robot.json" },
    { "claim": "Two joints let an arm reach spots on a flat surface; to reach any spot in 3D and point its gripper in any direction, an arm needs six; a human arm has about seven", "source": "public/data/lessons/links.json" },
    { "claim": "The simulator's arm has an 18 cm upper arm and a 14 cm forearm, so it reaches at most 32 cm; the red block is out of reach on purpose", "source": "links.json; public/js/arm.js ARM, BLOCKS; test/arm.test.js" },
    { "claim": "Most spots can be reached two ways, elbow up or elbow down", "source": "links.json; arm.js inverse(); test/arm.test.js (two solutions for blue)" },
    { "claim": "A hobby servo gets a pulse every 20 ms (50 times a second): 1.0 ms points to 0°, 1.5 ms to 90°, 2.0 ms to 180° (typical numbers)", "source": "public/data/lessons/servo.json; public/js/motors.js servoAngle" },
    { "claim": "Most steppers take 200 steps per turn (1.8° each); a quarter turn is 50 steps", "source": "public/data/lessons/stepper.json; motors.js STEPPER" },
    { "claim": "The shoulder needs the strongest servo because it holds up the whole arm plus the load", "source": "public/data/lessons/armtorque.json" }
  ],
  "faq": [
    { "q": "What are the main parts of a factory robot?", "a": "Sensors to notice the world, a controller computer that runs its program, and an arm: links and joints moved by motors, with a tool at the end such as a gripper, a suction cup or a welding torch." },
    { "q": "How many joints does a factory robot arm have?", "a": "Many have six. Two joints only let an arm reach spots on a flat surface. To reach any spot in 3D and point its tool in any direction, an arm needs six joints." },
    { "q": "How does a robot arm know where to move?", "a": "Its computer works backwards from where the part is to the angle each joint needs. That's called inverse kinematics. Sensors in the joints then check that the arm really got there." },
    { "q": "What motors do factory robots use?", "a": "Their joints use motors that measure their own angle, like servos do, so the arm can hold an exact position and correct itself if it's pushed. Machines like 3D printers use stepper motors, which count steps instead." },
    { "q": "Can students learn how factory robots work without a real robot?", "a": "Yes. Circuit Rebels' free lessons have a robot arm simulator where students move the shoulder and elbow to reach blocks, find out why one block is out of reach, and learn how servos and steppers move to exact spots." }
  ],
  "related": ["what-is-sense-think-act", "what-is-mechanical-advantage", "what-is-circuit-rebels"],
  "status": "published"
}
---
A robot arm that welds car bodies and a robot vacuum that cleans a living room look nothing alike. But they work the same way. Every robot does three jobs on its own: it **senses** the world, **thinks** about what to do, and **acts**. If a person has to make every decision, it's a machine, not a robot.

Here is how those three jobs look on a factory floor, with a free simulator your students can use to try the arm part themselves.

## Sense: how a factory robot notices things

A factory robot needs to know three things: where the parts are, where its own arm is, and whether anyone is too close.

- **Cameras** find a part on a moving belt, check which way it's turned, and spot parts that came out wrong. This is called machine vision.
- **Sensors in every joint** measure its angle, so the robot always knows the exact shape of its arm.
- **Safety sensors** watch the space around the robot. Many factory robots work behind fences, or stop when a sensor sees a person step too close.

## Think: the controller and its program

A controller computer runs the robot's program. Part of it is a list of moves: go here, close the gripper, go there, open it. Part of it is **if-then rules**: if no part is waiting, wait; if a person is too close, stop. Workers often teach a robot its path by guiding the arm to each point and saving it.

The hardest thinking is working backwards. The camera says, "The part is here." The arm needs to know, "What angle should each joint turn to?" That's called **inverse kinematics**, and the computer solves it with trigonometry. Most spots can be reached two ways, elbow up or elbow down, so the program also picks which one.

## Act: links, joints and motors

A robot arm is a chain of **links** (the stiff parts, like the bones in your arm) and **joints** (where links connect and move, like your shoulder and elbow). Turning joints rotate like a door hinge. Sliding joints move in a straight line, like a drawer.

Each joint that can move on its own adds one **degree of freedom**:

- Two joints let an arm reach spots on a flat surface.
- Six joints let it reach any spot in 3D and point its tool in any direction. That's why many factory arms have six.
- Your own arm has about seven, which is why you can keep your hand flat on a table and still move your elbow.

No arm reaches farther than its links laid end to end. In the Circuit Rebels simulator, an 18 cm upper arm and a 14 cm forearm reach 32 cm at most.

### The motors that move the joints

Factory arms need to stop at exact angles and hold them, so their joints use motors that check their own position. A hobby **servo** shows the idea in miniature. Inside it are a small motor, gears to make it strong, a sensor that measures its angle and a control chip. The robot's computer sends it a pulse every 20 milliseconds, and the pulse's length picks the angle: 1.0 ms for one end (0°), 1.5 ms for the middle (90°) and 2.0 ms for the other end (180°), on a typical servo. If something pushes the arm, the sensor notices and the motor pushes back. That checking is called feedback, or a closed loop.

Other factory machines, like 3D printers and CNC cutters, use **stepper motors**. A stepper turns in exact steps, usually 200 per turn, or 1.8° each, so a quarter turn is 50 steps. It has no sensor: the controller counts the steps and trusts the motor followed. That's why a 3D printer first moves each motor until it taps a small switch, to find exactly where zero is.

At the end of the arm sits the tool that does the job: a gripper, a suction cup, a welding torch or a paint sprayer. The shoulder needs the strongest motor, because it holds up the whole arm plus whatever the tool is carrying.

## Why factories use robots

Robots repeat the same motion exactly, thousands of times, without getting tired. They take on jobs that are heavy, hot or dangerous, like welding and spray painting. People still design the robots, program them, keep them running and fix them when something goes wrong, which makes robotics a real career path for students who like this kind of thinking.

## Teach it in one class period

1. **What makes a robot?** (5 minutes): sense, think and act, then a quick "robot or not?" sort.
2. **Links and joints** (5 minutes): students move a two-link arm's shoulder and elbow to reach blocks and find out why one of them is out of reach.
3. **Servo motors** and **stepper motors** (5 minutes each): how joints move to exact angles, and how a 3D printer counts its steps.
4. **The repair bench**: students sort salvaged robot parts into Sense, Think and Act, then build a working robot in Bot Arena.

Every lesson is free, runs in a browser and needs no robot kit.
