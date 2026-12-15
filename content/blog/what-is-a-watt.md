---
{
  "slug": "what-is-a-watt",
  "title": "What is a watt? Watts, volts, amps and watt-hours explained",
  "answer": "A watt is a unit of power: how fast something uses or makes energy. One watt is one joule of energy every second. A 3 W lamp sips energy; a 100 W heater uses it more than 30 times as fast. Multiply watts by hours to get watt-hours, the energy a battery holds.",
  "summary": "A watt measures how fast energy is used or made. What watts mean, how volts × amps gives watts, and how watts become watt-hours in a battery.",
  "topic": "lessons-explained",
  "date": "2026-12-14",
  "updated": "2026-12-14",
  "image": "/img/blog/what-is-a-watt.webp",
  "alt": "The Watts × hours simulator from the Energy math lesson: an orange rectangle 100 W tall and 6 hours wide fills the space under a green curve marked 600 Wh. Beside it, a heater is wired to a 12 V battery bank with 0 Wh left. Below: 100 W × 6 h = 600 Wh.",
  "try": { "lesson": ["energy-math", "batteries"], "mission": "pwr-night", "game": "power" },
  "facts": [
    { "claim": "The watt is the SI unit of power: 1 W = 1 joule per second; it is named after James Watt", "source": "BIPM, The International System of Units (SI Brochure, 9th edition), derived units with special names" },
    { "claim": "Lifting 100 g by 1 m takes about 1 J (0.1 kg × 9.81 m/s² × 1 m = 0.98 J)", "source": "arithmetic: work = mass × g × height" },
    { "claim": "The Workshop's devices: battery radio 2 W, emergency lamp 3 W, string lights 10 W, Volt's charger 20 W, Glitch's computer 60 W, heater 100 W", "source": "public/js/power.js DEVICES" },
    { "claim": "The heater uses energy about 33 times as fast as the lamp (100 ÷ 3); the string lights about 3 times, the charger about 7 times, the computer 20 times", "source": "arithmetic on DEVICES" },
    { "claim": "Volt's eye is a blue LED: 3 V, 20 mA at most; 3 × 0.02 = 0.06 W (60 mW)", "source": "public/js/power.js PARTS.voltEye (vf 3, imax 0.02); arithmetic" },
    { "claim": "At 12 V: the lamp draws 0.25 A, the charger 1.67 A, the computer 5 A, the heater 8.33 A (amps = watts ÷ 12 V)", "source": "public/js/power.js lineCurrent (watts ÷ 12 V)" },
    { "claim": "A charger labeled 5 V and 2 A gives at most 10 W", "source": "arithmetic: 5 × 2" },
    { "claim": "The Workshop's batteries: small 12 V × 7 Ah = 84 Wh, the bank 12 V × 50 Ah = 600 Wh, two car batteries 12 V × 100 Ah = 1,200 Wh", "source": "public/js/power.js BATTERIES; test/power.test.js" },
    { "claim": "On the 600 Wh bank: the heater lasts 6 h, the computer 10 h, the charger 30 h, the lamp 200 h", "source": "public/js/power.js runtime(600, w)" },
    { "claim": "3 W × 200 h = 600 Wh = 100 W × 6 h", "source": "arithmetic" },
    { "claim": "The Workshop's whole-day load: four lamps, the string lights, Volt's charger and the radio, 44 W, for 24 h = 1,056 Wh", "source": "public/js/power.js DAY and solarDay (out 1,056); test/power.test.js" },
    { "claim": "1 kWh = 1,000 Wh; 1 Wh = 3,600 J", "source": "definitions: kilo = 1,000; 1 h = 3,600 s" },
    { "claim": "In the Power Lab's sun model (an autumn day at New York's latitude, clear sky), a 100 W panel tilted 41° to the south makes 100 W at noon; lying flat it makes 75 W at noon and 19 W at 7:00", "source": "public/js/power.js panelPower({tilt: 41, face: 180}, 12) = 100; tilt 0: 75.5 at 12:00, 18.6 at 7:00" },
    { "claim": "On the clearest late-September day in PVWatts' typical year for New York City, a real 100 W panel tilted 35° south (14% losses) delivered 77 W in its best hour", "source": "PVWatts V8 API (National Laboratory of the Rockies), run Dec 14, 2026; see the post how-much-power-does-a-solar-panel-produce" },
    { "claim": "A 20 W charger for 12 h uses 240 Wh, more than the small battery's 84 Wh", "source": "public/data/lessons/energy-math.json; test/power.test.js" },
    { "claim": "1 horsepower (mechanical) = 745.7 W, about 746 W; 1 kW is about 1.34 hp", "source": "NIST Special Publication 811, Appendix B (conversion factors)" }
  ],
  "faq": [
    { "q": "What is a watt in simple terms?", "a": "A watt measures how fast something uses or makes energy. One watt is one joule every second. A 100 W heater uses energy about 33 times as fast as a 3 W lamp." },
    { "q": "How do you calculate watts?", "a": "Multiply volts by amps: watts = volts × amps. A 12 V lamp that draws 0.25 A uses 3 W. To find the current instead, divide watts by volts: a 100 W heater on 12 V draws about 8.33 A." },
    { "q": "What's the difference between a watt and a watt-hour?", "a": "A watt is a rate: how fast energy flows. A watt-hour is an amount: 1 watt for 1 hour. Multiply watts by hours to get watt-hours, so a 20 W charger running for 12 hours uses 240 Wh." },
    { "q": "How many watts are in a kilowatt?", "a": "1,000. A kilowatt-hour (kWh), the unit on an electric bill, is 1,000 watt-hours: 1,000 watts for one hour, or 100 watts for 10 hours." },
    { "q": "How many watts is one horsepower?", "a": "About 746 watts. Turned around, 1 kilowatt is about 1.34 horsepower." }
  ],
  "related": ["how-much-power-does-a-solar-panel-produce", "free-physics-games-for-students", "what-is-mechanical-advantage"],
  "status": "published"
}
---
A heater's label says 100 W. A lamp says 3 W. A battery says 600 Wh. With those three numbers you can plan any electrical project, from a classroom robot to a solar shed, and they all start with the watt.

This post explains watts in plain words. The examples come from Circuit Rebels' free Power Lab, where students keep a workshop's lights on with batteries and solar panels, and its numbers come from the lab's tested model.

## What is a watt?

A **watt** (W) is the unit of **power**. Power is how fast energy is used or made. One watt means one **joule** of energy every second.

A joule is a small amount of energy: about what it takes to lift a 100 g apple one meter. So a 1 W device uses about one apple-lift of energy each second, and a 100 W heater uses about a hundred.

The unit is named after James Watt, the Scottish engineer who improved the steam engine. Bigger and smaller units work like meters and kilometers:

- **1 kilowatt (kW)** = 1,000 W
- **1 milliwatt (mW)** = 0.001 W. Volt's eye, a small blue LED, runs on 3 V and takes 20 mA at most: that's 0.06 W, or 60 mW.

## Watts are a speed, not an amount

Think of watts as a speedometer, not an odometer:

- **Speed** (kilometers per hour) is how fast. **Distance** (kilometers) is how far.
- **Power** (watts) is how fast energy flows. **Energy** (watt-hours) is how much.

A 100 W label doesn't say how much energy the heater will use. It says how fast. Run it for 1 hour and it uses 100 watt-hours. Run it for 6 hours and it uses 600.

Here are the devices in the Power Lab's Workshop, all on 12 V:

| Device | Power | Compared with the lamp |
|---|---|---|
| Battery radio | 2 W | a little less |
| Emergency lamp | 3 W | the same |
| String lights | 10 W | about 3 times as fast |
| Volt's charger | 20 W | about 7 times |
| Glitch's computer | 60 W | 20 times |
| Heater | 100 W | about 33 times |

## Working out watts: volts × amps

**watts = volts × amps**, often written P = V × I.

- **Volts** are the push that drives electricity around a circuit.
- **Amps** are how much electricity flows past a point each second: the current.

The emergency lamp runs on a 12 V battery and draws 0.25 A: 12 × 0.25 = 3 W. A phone charger labeled 5 V and 2 A gives at most 5 × 2 = 10 W.

Turn it around to find the current: **amps = watts ÷ volts**.

- Volt's charger: 20 W ÷ 12 V ≈ 1.67 A
- Glitch's computer: 60 ÷ 12 = 5 A
- The heater: 100 ÷ 12 ≈ 8.33 A

On the same 12 V, the heater pulls more than 30 times the lamp's current. More current heats wires more, which is why high-power devices come with thicker cables.

## From watts to watt-hours

A battery doesn't store watts. It stores **energy**, counted in **watt-hours** (Wh):

**watt-hours = watts × hours**

To see how long a battery lasts, divide: **hours = watt-hours ÷ watts**. The Workshop's battery bank holds 600 Wh (12 V × 50 Ah):

| On the 600 Wh bank | Power | Lasts |
|---|---|---|
| Heater | 100 W | 6 hours |
| Glitch's computer | 60 W | 10 hours |
| Volt's charger | 20 W | 30 hours |
| Emergency lamp | 3 W | 200 hours |

Here's the surprise: the little lamp, left on for 200 hours, uses exactly as much energy as the heater does in 6. Both come to 600 Wh: 3 × 200 = 100 × 6. A bigger watt number doesn't always mean more energy. It depends on how long the device runs.

Your electric bill counts energy too, in **kilowatt-hours** (kWh): 1 kWh = 1,000 Wh. The whole Workshop at night (four lamps, the string lights, Volt's charger and the radio) draws 44 W. Left on all day and all night, that's 44 × 24 = 1,056 Wh: just over 1 kWh.

The Energy math lesson turns this into a picture. Watts go up, hours go across, and the energy is the rectangle's area. The lesson page [What's the difference between watts and watt-hours?](/lessons/watts-vs-watt-hours) walks through it.

## Watts on a solar panel

A solar panel's watts are its most power, made only when sunlight hits it straight on. In the Power Lab's sun model (an autumn day at New York's latitude, with a clear sky), a 100 W panel tilted 41° toward the south makes the full 100 W at noon. Lying flat, it makes 75 W at noon and only 19 W at 7:00, when the sun is low. Real panels lose more to heat, dust and wiring: on the clearest late-September day in New York, a real 100 W panel tilted 35° south peaked at 77 W. Our post [How much power does a solar panel produce?](/blog/how-much-power-does-a-solar-panel-produce) has the real numbers, month by month. In the lesson [Which way should a solar panel face?](/lessons/solar-panel-angle), students aim one themselves.

## Three mistakes to watch for

1. **"Watts per hour."** A watt is already a rate, so watts per hour is almost never what people mean. Say watts for how fast and watt-hours for how much.
2. **Comparing batteries by amp-hours alone.** Amp-hours become energy only when you multiply by the volts: 12 V × 50 Ah = 600 Wh. Two batteries with the same amp-hours but different volts hold different amounts of energy. The free [battery life calculator](/tools/battery-life-calculator) does the math.
3. **Thinking a bigger watt number always costs more.** Only if it runs as long. The 3 W lamp left on for 200 hours uses as much as the 100 W heater in 6.

## Try it with your class

The free Energy math lesson takes about 5 minutes. On June's chalkboard, students drag the corner of a watts × hours rectangle to answer three questions: how long the heater lasts on the bank, how many watts the Workshop can use over a 12-hour night, and how much energy Volt's charger needs. Volt's charger for 12 hours comes to 240 Wh, far more than the small 84 Wh battery holds. Every lesson has three reading levels, so younger students slide the hours while older ones work with P = V × I.

Then students plan a real night in the Power Lab's Through the night mission. They switch devices on from June's switchboard, predict whether the battery bank lasts until sunrise, and run the night. The game explains why it lasted, or exactly when the lights went out.
