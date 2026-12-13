---
{
  "slug": "what-is-mechanical-advantage",
  "title": "What is mechanical advantage? Gears and levers explained",
  "answer": "Mechanical advantage is how many times a machine multiplies the force you put in. A 6:1 gearbox makes a wheel push about 6 times harder than its motor could alone, and a lever does the same when you push farther from the pivot than the load sits. The price is always speed or distance.",
  "summary": "Mechanical advantage is how much a machine multiplies force. A robot's gearbox and arm show it in numbers, and why every gain costs speed or distance.",
  "topic": "lessons-explained",
  "date": "2026-12-12",
  "updated": "2026-12-12",
  "image": "/img/blog/gearbox-ramp-20-1.webp",
  "alt": "The gearbox simulator from the DC motors lesson: with a 20:1 gearbox, a small orange robot reaches the top of a 21.8° ramp, 2 m long, in 2.6 seconds. A diagram shows the small motor gear turning the big wheel gear.",
  "try": { "lesson": ["dcmotor", "armtorque"], "mission": "gear-hill", "game": "race" },
  "facts": [
    { "claim": "With a 20:1 gearbox the motor turns 20 times for each turn of the wheel; the wheel turns 20 times slower and pushes about 20 times harder (a little less, because gears rub)", "source": "public/data/lessons/dcmotor.json" },
    { "claim": "The gearbox simulator: a small hobby motor (8,000 rpm free, 0.012 N·m stall at 6 V), a 1.2 kg robot with two driven wheels of 3 cm radius, gearboxes 1:1, 5:1, 20:1 and 50:1, and a gearbox that keeps 80% (loses 20% to friction)", "source": "public/js/motors.js DC, CART, GEARS, EFF" },
    { "claim": "On the 21.8° ramp each wheel needs 0.074 N·m; the most each wheel gets is 0.012 (no gearbox), 0.048 (5:1), 0.192 (20:1) and 0.48 N·m (50:1); no gearbox and 5:1 stall", "source": "motors.js drive(gear, 21.8, 6); test/motors.test.js" },
    { "claim": "20:1 climbs the 2 m ramp in 2.6 s (0.77 m/s); 50:1 in 4.7 s (0.43 m/s)", "source": "motors.js drive(): speed 0.774 and 0.425 m/s; the simulator shows 2.6 s for 20:1" },
    { "claim": "On flat ground at 6 V: no gearbox 6.6 m/s, 5:1 4.1 m/s, 20:1 1.2 m/s, 50:1 0.49 m/s", "source": "motors.js drive(gear, 0, 6)" },
    { "claim": "20:1 with 80% kept multiplies the motor's twist by 16 (0.012 × 20 × 0.8 = 0.192 N·m)", "source": "motors.js drive(): have = stall × gear × EFF" },
    { "claim": "Robot Racer, Sport tires, push from a standstill: 4:1 160 N, 6:1 240 N, 8:1 320 N, 12:1 330 N (where the tires' grip stops it growing); top speed 52, 41, 33 and 23 km/h", "source": "public/js/race.js setupStats()" },
    { "claim": "A 2 kg·cm servo can hold 2 kg at 1 cm, 200 g at 10 cm or 100 g at 20 cm", "source": "public/data/lessons/armtorque.json" },
    { "claim": "Holding a 200 g block on a 30 cm arm straight out takes 6.6 kg·cm (the block plus half the 40 g arm, times 30 cm); raised to 75° it takes 1.7 kg·cm, which a small 2 kg·cm servo can hold; at 70° it takes 2.3 kg·cm, which it can't; a standard servo is 10 kg·cm", "source": "public/js/arm.js holdTorque, SERVOS, ARM_KG; test/arm.test.js" },
    { "claim": "Lever example: a push 60 cm from the pivot on a load 20 cm from it gives a mechanical advantage of 3", "source": "arithmetic: 60 ÷ 20" }
  ],
  "faq": [
    { "q": "What is the formula for mechanical advantage?", "a": "Mechanical advantage = force out ÷ force in. For a lever, you can also divide the distance from the pivot to where you push by the distance from the pivot to the load." },
    { "q": "What is the mechanical advantage of a gearbox?", "a": "Close to its gear ratio. A 20:1 gearbox could multiply a motor's twist 20 times, but gears rub, so a real one gives less. The gearbox in the Circuit Rebels simulator keeps 80%, so it multiplies the twist by 16." },
    { "q": "Does mechanical advantage give you free energy?", "a": "No. You trade speed or distance for force. With a 20:1 gearbox the wheel turns 20 times slower than the motor, and a lever's long end has to move farther than its short end." },
    { "q": "Can mechanical advantage be less than 1?", "a": "Yes. Then a machine gives you less force but more speed or distance. A robot arm works this way: a small turn at the shoulder sweeps the gripper a long way, but the shoulder has to twist hard to hold even a light block far out." },
    { "q": "Why not always use the biggest gear ratio?", "a": "Because every bit of extra force costs speed. In the gearbox simulator, 50:1 takes 4.7 seconds to climb the steep ramp and 20:1 takes 2.6. In Robot Racer, 12:1 pushes only 10 N harder than 8:1, because the tires start to slip." }
  ],
  "related": ["gear-ratios-explained", "what-is-sense-think-act", "what-is-circuit-rebels"],
  "status": "published"
}
---
Hook a small motor straight to a robot's wheels and put the robot on a steep ramp. It stops dead, even with the power on. Put a gearbox between the motor and the wheels and the same motor carries it to the top. Nothing about the motor changed. What changed is the mechanical advantage.

This post explains the idea with two machines every robot uses, gears and levers. The numbers come from the simulators in Circuit Rebels' free lessons, which run on a physics model.

## What is mechanical advantage?

Mechanical advantage is how many times a machine multiplies the force you put in:

**mechanical advantage = force out ÷ force in**

If you push with 10 N and the machine pushes the load with 40 N, its mechanical advantage is 4. A number bigger than 1 means more force. A number smaller than 1 means less force, but more speed or distance.

## The catch: you pay in speed or distance

A machine can't make energy. Whatever it gains in force, it gives up somewhere else:

- **A gearbox** gives the wheel more push, but the wheel turns slower. With 20:1, the motor turns 20 times for every turn of the wheel.
- **A lever** lifts a heavy load with a small push, but your end of the lever has to move farther than the load does.

Friction takes a little more. That's why engineers talk about the *ideal* mechanical advantage (what the gears or lever promise) and the *actual* one (what you really get).

## Gears: how a small motor climbs a steep ramp

A small DC motor spins thousands of times a minute, but its twisting strength, its **torque**, is tiny. In the DC motors lesson's gearbox simulator, a 1.2 kg robot faces a 21.8° ramp. To climb it, each wheel needs 0.074 N·m of torque. Here is what each gearbox gives, with a 6 V battery:

| Gearbox | Most torque at each wheel | Steep ramp (21.8°, 2 m) | Speed on flat ground |
|---|---|---|---|
| None | 0.012 N·m | Stalls | 6.6 m/s |
| 5:1 | 0.048 N·m | Stalls | 4.1 m/s |
| 20:1 | 0.192 N·m | Climbs in 2.6 s | 1.2 m/s |
| 50:1 | 0.48 N·m | Climbs in 4.7 s | 0.49 m/s |

Two things stand out.

**Ideal versus actual.** A 20:1 gearbox promises 20 times the torque. The simulator's gearbox keeps 80% and loses the rest to friction, so the actual mechanical advantage is 16: 0.012 × 20 × 0.8 = 0.192 N·m.

**More isn't always better.** 50:1 has far more force than the ramp needs, so it only costs speed. It takes 4.7 seconds to climb what 20:1 climbs in 2.6. The best gearbox is the one with just enough force for the job.

Robot Racer shows one more limit. Its kart pushes 240 N from a standstill with 6:1 gearing and 320 N with 8:1, but 12:1 only reaches 330 N. Past that point the tires would slip, so the extra gearing just lowers the top speed, from 33 km/h to 23. Our [gear ratios post](/blog/gear-ratios-explained) has the whole race.

## Levers: the same trade with a stick

A lever is a bar that turns around a pivot (also called a fulcrum). You push at one point and it moves a load at another. Its mechanical advantage comes from distances:

**mechanical advantage = distance from pivot to your push ÷ distance from pivot to the load**

Push 60 cm from the pivot on a load 20 cm from it, and the mechanical advantage is 3. A seesaw, a crowbar and a bottle opener all work this way.

What really matters at a pivot is torque: **torque = force × distance from the pivot**. That's why a door is easy to push at the handle and hard to push next to its hinges.

## A robot arm: a lever working the other way

A robot arm is a lever too, but it runs the trade in reverse. The servo turns the joint right at the pivot, and the load hangs at the far end. A small turn at the shoulder sweeps the gripper a long way, and the shoulder pays for that reach in torque.

Hobby servos print their strength in kg·cm. A 2 kg·cm servo can hold 2 kg at 1 cm from its joint, 200 g at 10 cm, or only 100 g at 20 cm. In the Arm strength lesson's simulator:

- A 200 g block on a 30 cm arm held straight out needs 6.6 kg·cm. That's more than three times what a small 2 kg·cm servo can give, so the arm drops.
- Raise the arm to 75° and the block sits much less far out sideways. Now it needs only 1.7 kg·cm, and the small servo holds it. At 70° it still needs 2.3 kg·cm, which is too much.
- A standard 10 kg·cm servo holds the block straight out.

There's a gearbox hiding here too. A hobby servo is a small DC motor with gears inside to make it strong.

## Where robots use mechanical advantage

- **Wheels:** robot cars use DC gearmotors, a motor and gearbox in one, so a fast, weak motor turns into slow, strong wheels.
- **Arms:** engineers put the strongest servo at the shoulder, keep the links light and pick things up close to the base when they can. Big machines like cranes add a counterweight on the other side of the pivot.
- **Choosing a ratio:** enough force that the robot never stalls, but not so much gearing that it crawls.

## Try it with your class

The free DC motors and gears lesson takes about 5 minutes. Students predict first: can the robot climb the steep ramp with no gearbox? Then they test each gearbox in the simulator. The lesson ends in Robot Racer's Gear on a hill mission, where they pick a gear for a real hill and the game explains why it made it or stalled. The Arm strength lesson does the same for levers and torque.
