---
{
  "slug": "how-much-power-does-a-solar-panel-produce",
  "title": "How much power does a solar panel produce? Real numbers by month",
  "answer": "A solar panel's watt rating is its power in bright test light. Real panels make less: in New York City, a 100 W panel facing south makes about 360 watt-hours a day averaged over a year, from about 240 in December to 425 in July. A 400 W panel makes about four times as much.",
  "summary": "A panel's watts are a best case from a test lab. What a 100 W panel really makes in New York City, month by month, and a rule of thumb for anywhere.",
  "topic": "lessons-explained",
  "date": "2026-12-14",
  "updated": "2026-12-14",
  "image": "/img/blog/solar-panel-output.webp",
  "alt": "A chart under a morning sky: what a 100 W solar panel makes in a day in New York City, month by month, from PVWatts. Tilted 35° to the south (orange), it averages 360 Wh a day, from 299 in January up to 425 in July and down to 240 in December. Flat (blue), it makes more from May to July but only 130 Wh a day in December.",
  "try": { "lesson": ["solar", "solar-battery"], "mission": "pwr-bench-sun", "game": "power" },
  "facts": [
    { "claim": "A panel's rating is its DC power at a reference light of 1,000 W/m² and a reference cell temperature of 25 °C (77 °F)", "source": "Dobos, PVWatts Version 5 Manual, NREL/TP-6A20-62641 (2014), section 10 'Module Model', p. 9 (docs.nlr.gov/docs/fy14osti/62641.pdf); 25 °C × 9/5 + 32 = 77 °F" },
    { "claim": "PVWatts is the free solar calculator from the National Laboratory of the Rockies (NLR), the lab formerly called the National Renewable Energy Laboratory (NREL), renamed by the U.S. Department of Energy in December 2025", "source": "pvwatts.nlr.gov (branded National Laboratory of the Rockies, checked Dec 14, 2026); DOE announcement of Dec 1, 2025, reported by Solar Power World and E&E News" },
    { "claim": "Our PVWatts run: version 8.5.0, New York City (40.71° N, 74.01° W; weather from the NSRDB PSM V3 typical year, tmy-2020), 0.1 kW system, standard module, fixed open rack, 14% system losses (PVWatts' default), facing south (azimuth 180°), tilted 35° and flat (0°)", "source": "PVWatts V8 API (developer.nlr.gov/api/pvwatts/v8.json), run Dec 14, 2026; default losses of 14%: PVWatts Version 5 Manual, p. 2" },
    { "claim": "Tilted 35° south, the 100 W panel makes 131.5 kWh a year, 360 Wh a day on average; flat, 113.9 kWh a year, 312 Wh a day; tilted makes about 15% more over the year (131.5 ÷ 113.9 = 1.155)", "source": "PVWatts run above (ac_annual; hourly ac summed); arithmetic" },
    { "claim": "Average Wh a day by month, tilted 35°: Jan 299, Feb 361, Mar 372, Apr 408, May 412, Jun 423, Jul 425, Aug 403, Sep 392, Oct 324, Nov 266, Dec 240; flat: Jan 163, Feb 240, Mar 307, Apr 391, May 440, Jun 471, Jul 461, Aug 402, Sep 337, Oct 237, Nov 159, Dec 130", "source": "PVWatts run above (hourly ac summed per day, averaged per month; matches ac_monthly ÷ days)" },
    { "claim": "In December the tilted panel's sunniest day made 455 Wh and its cloudiest 16 Wh; the best day of the year, in late March, made 663 Wh", "source": "PVWatts run above (hourly ac summed per day)" },
    { "claim": "On the clearest late-September day (the best day from Sep 8 to Oct 8, 559 Wh), the light on the tilted panel peaked at 993 W/m² in the hour before noon, the cells reached 40 °C and the panel delivered 77 W; in the 9 a.m. hour the light was 796 W/m² and it delivered 64 W; its best hour of the whole year was 83 W", "source": "PVWatts run above (hourly poa, tcell, ac; hours in standard time)" },
    { "claim": "Peak sun hours on the tilted panel: 4.52 a day over the year, 2.78 in December, 5.66 in July", "source": "PVWatts run above (solrad_annual, solrad_monthly, kWh/m²/day)" },
    { "claim": "Rule of thumb: 360 Wh ÷ (100 W × 4.52 h) = 0.80; 100 × 4.5 × 0.8 = 360 Wh; December 100 × 2.8 × 0.8 = 224 (actual 240); July 100 × 5.7 × 0.8 = 456 (actual 425); 400 W × 4.5 h × 0.8 = 1,440 Wh", "source": "arithmetic on the PVWatts run" },
    { "claim": "A 400 W panel makes four times a 100 W panel's energy: about 1 kWh a day in December (4 × 240 = 960 Wh) and 1.7 kWh in July (4 × 425)", "source": "PVWatts scales output with system size; arithmetic" },
    { "claim": "The Power Lab's Workshop runs 44 W (four lamps, the string lights, Volt's charger and the radio) for 24 h: 1,056 Wh a day, 528 Wh of it at night", "source": "public/js/power.js DAY and solarDay (out 1,056, night 528); test/power.test.js" },
    { "claim": "Panels needed for 1,056 Wh a day: July 1,056 ÷ 425 = 2.5, so 3; December 1,056 ÷ 240 = 4.4, so 5", "source": "arithmetic" },
    { "claim": "In the Power Lab's sun (an autumn day at New York's latitude, clear sky), a 100 W panel tilted 35° south makes 814 Wh from 6:00 to 18:00 and 99.5 W at noon; flat, 591 Wh; at 9:30 the tilted panel makes 87 W", "source": "public/js/power.js energy and panelPower; test/power.test.js (south 35° 814 Wh, flat 591)" },
    { "claim": "In the Power Lab, thin clouds let half the light through and thick clouds a fifth", "source": "public/js/power.js SKIES (f 0.5, 0.2)" }
  ],
  "faq": [
    { "q": "How much power does a 100 W solar panel produce in a day?", "a": "It depends on where and when. In New York City, a 100 W panel facing south and tilted 35° makes about 360 watt-hours a day averaged over a year, according to PVWatts: about 240 Wh a day in December and 425 Wh in July." },
    { "q": "Why doesn't my 100 W solar panel make 100 W?", "a": "100 W is what it makes in test light: 1,000 watts of sunlight on each square meter, with the cells at 25 °C. Real sunlight is often weaker, panels in the sun run warmer, and dust, wiring and the inverter take a share. On a clear late-September day in New York, a 100 W panel's best hour gave 77 W." },
    { "q": "How much does a 400 W solar panel produce?", "a": "About four times a 100 W panel. In New York City, facing south and tilted 35°, that's about 1.4 kWh a day over a year: about 1 kWh a day in December and 1.7 kWh in July." },
    { "q": "Do solar panels work on cloudy days?", "a": "Yes, but much less. In PVWatts' typical December in New York, a 100 W panel made 455 Wh on the sunniest day and 16 Wh on the cloudiest. In the Power Lab, thin clouds let half the light through and thick clouds a fifth." },
    { "q": "What are peak sun hours?", "a": "The day's sunlight on a panel, counted as hours of full test light (1,000 watts per square meter). New York City gets about 4.5 a day on a panel tilted 35° south: about 2.8 in December and 5.7 in July. Multiply by the panel's watts and about 0.8 to estimate its watt-hours." }
  ],
  "related": ["what-is-a-watt", "free-physics-games-for-students", "what-is-circuit-rebels"],
  "status": "published"
}
---
A solar panel's label says 100 W, or 400 W. That number is real, but it's a best case measured in a test lab. Out on a roof, a panel's power changes every hour of the day and every month of the year.

This post gives real numbers for a 100 W panel in New York City from **PVWatts**, the free solar calculator from the National Laboratory of the Rockies (the U.S. Department of Energy lab formerly called NREL). Then it shows a rule of thumb you can use anywhere, and how Circuit Rebels' free Power Lab teaches the same ideas.

## What the watts on a solar panel mean

A panel's rating is its power in **standard test light**: 1,000 watts of sunlight shining on each square meter, with the panel's cells at 25 °C (77 °F). A 100 W panel makes 100 W under exactly those conditions.

Real panels rarely get them:

- **The light is weaker** most of the day. Morning and evening sunlight crosses more air, and clouds block it.
- **The cells run hot.** A panel in full sun warms up, and warm cells make less power.
- **Some energy is lost** to dust, wiring and the inverter that turns the panel's power into household power. PVWatts counts 14% for most of these by default.

Here's what that looks like on a good day. On the clearest late-September day in PVWatts' typical year for New York City, a 100 W panel facing south and tilted 35° got 993 W of light per square meter in the hour before noon, almost full test light. But its cells were at 40 °C, and after the losses it delivered **77 W**. Its best hour of the whole year was 83 W.

## Power or energy: watts and watt-hours

A panel's rating is **power**, in watts: how fast it makes energy. What you can actually use is **energy**, in watt-hours (Wh): how much it makes over a day. One watt for one hour is one watt-hour.

So the useful question isn't "how many watts?" but "how many watt-hours a day?" (Our post [What is a watt?](/blog/what-is-a-watt) explains the difference with batteries and lamps.)

## How much a 100 W panel makes in a day

In PVWatts, a 100 W panel in New York City, facing south and tilted 35°, makes **131.5 kWh a year**. That averages out to **360 Wh a day**. Lying flat, the same panel makes 113.9 kWh a year, or 312 Wh a day.

| Month | Tilted 35°, south (Wh a day) | Flat (Wh a day) |
|---|---|---|
| January | 299 | 163 |
| February | 361 | 240 |
| March | 372 | 307 |
| April | 408 | 391 |
| May | 412 | 440 |
| June | 423 | 471 |
| July | 425 | 461 |
| August | 403 | 402 |
| September | 392 | 337 |
| October | 324 | 237 |
| November | 266 | 159 |
| December | 240 | 130 |
| **Year average** | **360** | **312** |

Three things stand out:

- **Winter is the hard part.** December's 240 Wh a day is not much more than half of July's 425.
- **Tilt matters most in winter.** In December and January, the tilted panel makes nearly twice as much as the flat one. From May to July, the flat panel wins, because the summer sun is high overhead. Over the whole year, tilting it makes about 15% more.
- **Weather swings a lot from day to day.** In December, the sunniest day made 455 Wh and the cloudiest only 16 Wh. The best day of the year, in late March, made 663 Wh.

These are averages from a typical year of weather, not a promise for any one day.

## A rule of thumb: watts × sun hours × 0.8

Solar installers count sunlight in **peak sun hours**: the day's light on the panel, added up and counted as hours of full test light. A panel tilted 35° south in New York City gets about **4.5 peak sun hours a day** over the year: about 2.8 in December and 5.7 in July.

To estimate a day's energy, multiply:

**Watt-hours a day ≈ panel watts × peak sun hours × 0.8**

For the 100 W panel: 100 × 4.5 × 0.8 = **360 Wh**, which matches PVWatts' year average. The 0.8 is what's left after heat and losses. It runs a little low in winter, when cold panels work better (December works out to 224 Wh; PVWatts says 240), and a little high in summer (July works out to 456; PVWatts says 425).

A typical 400 W home panel makes about four times as much: 400 × 4.5 × 0.8 = **1,440 Wh**, or about 1.4 kWh a day.

## How many panels would it take?

Here's a problem from the Power Lab. The Workshop runs four lamps, a string of lights, a robot charger and a radio: **44 W**, all day and all night. That's 44 × 24 = **1,056 Wh a day**.

With real New York sun on 100 W panels tilted 35°:

- **In July:** 1,056 ÷ 425 = 2.5, so **3 panels**.
- **In December:** 1,056 ÷ 240 = 4.4, so **5 panels**.

Even then, 528 Wh of it is used at night, when no panel makes anything. The panels have to fill a battery during the day. And those are averages, so a cloudy week needs a bigger battery or more panels. That's the design problem in the lesson [Solar plus battery](/lessons/solar-panels-and-batteries-together), and the [battery life calculator](/tools/battery-life-calculator) helps you size the battery.

## Why the Power Lab's panels make more

The Power Lab's rooftop uses a simpler sun so students can see clearly what the angle does. Its 100 W panel, facing south at 35°, makes almost exactly 100 W at noon and **814 Wh** over a clear autumn day. The real one in PVWatts made **559 Wh** on the clearest late-September day.

The game counts the angle and the clouds, and dims the light while the sun is very low. It leaves out heat, dust, wiring and the inverter. Real morning light also stays weaker for longer, because it crosses more air: at 9:30, the game's panel makes 87 W, while the real one made 64 W in that hour.

The comparisons still hold. In both, tilting the panel toward the south beats laying it flat in autumn. "Where does the missing energy go?" is a great question to ask a class after they play.

## Try it with your class

- **[Solar panels](/lessons/solar-panel-angle)**, a free 5-minute lesson: tilt and turn a test panel, move the sun from sunrise to sunset, and compare the day's watt-hours.
- **The Power Lab's rooftop:** students predict a panel's watts, then aim two panels to charge a battery by a deadline. It's free in the browser, with no accounts needed.
- **Your school's own numbers:** type your school's address into [PVWatts](https://pvwatts.nlr.gov/), pick a tilt and a direction, and compare the months. It's free, and the results make a good graphing exercise.
