import { h } from '../dom.js';
import { onNewDay } from '../days.js';

// One running science fact per day, from a hand-checked list (no API, no cost).
// [topic, fact, source]
const FACTS = [
  ['Evolution', 'Humans may have evolved to run: long legs, springy tendons, lots of sweat glands and a big gluteus maximus all suit distance running far more than walking.', 'Bramble & Lieberman, Nature 2004'],
  ['Evolution', 'Humans have a nuchal ligament that steadies the head while running. Chimpanzees, which rarely run, lack one.', 'Bramble & Lieberman, Nature 2004'],
  ['Biomechanics', 'Your Achilles tendon and foot arch act like springs: together they store and give back roughly half of the energy each stride would otherwise lose.', 'Ker et al., Nature 1987'],
  ['Biomechanics', 'Each running footfall hits the ground with about 2 to 3 times your body weight.', 'Classic force-plate studies'],
  ['Biomechanics', 'Raising your step rate by 5–10% at the same pace noticeably cuts the load on your knees and hips.', 'Heiderscheit et al., 2011'],
  ['Biomechanics', 'Most recreational marathoners land heel first. People who grew up barefoot tend to land on the forefoot, which softens the initial impact spike.', 'Lieberman et al., Nature 2010'],
  ['Biomechanics', 'As runners speed up they mostly lengthen their stride; step rate only climbs steeply near sprinting speed.', 'Running biomechanics research'],
  ['Biomechanics', 'Your glutes do little when you walk but work hard when you run, mainly to keep your trunk from pitching forward.', 'Lieberman et al., 2006'],
  ['Energy', 'Running costs roughly 1 calorie per kilogram of body weight per kilometre, and that cost barely changes with speed.', 'Margaria et al., 1963'],
  ['Energy', 'Runners with the same VO₂max can differ a lot in "running economy", the oxygen they need at a given pace. Economy often separates good runners from great ones.', 'Exercise physiology research'],
  ['Energy', 'Your muscles and liver store roughly 2,000 calories of carbohydrate. Running low on it is a big part of "hitting the wall" late in a marathon.', 'Sports nutrition research'],
  ['Energy', 'Even a lean runner carries tens of thousands of calories as fat, enough fuel for hundreds of kilometres in theory.', 'Exercise physiology'],
  ['Fuel', 'Your gut can absorb about 60 g of glucose an hour. Mixing glucose with fructose uses a second transporter and lets you take in around 90 g an hour.', 'Jeukendrup, 2010s'],
  ['Fuel', 'A moderate dose of caffeine (about 3–6 mg per kg of body weight) reliably improves endurance performance.', 'ISSN position stand, 2021'],
  ['Fuel', 'Nitrate from beetroot juice can make running slightly cheaper in oxygen terms; the effect is clearer in recreational runners than in elites.', 'Nitrate supplementation studies'],
  ['Fuel', 'Drinking far more than you sweat can dilute your blood sodium (hyponatremia). Drinking to thirst is a sound default.', 'Hew-Butler et al., consensus 2015'],
  ['Physiology', 'Lactate is not what makes you sore days later. It is a fuel your heart and muscles burn, and it clears within an hour or so after exercise.', 'Brooks, lactate shuttle research'],
  ['Physiology', 'Endurance training makes your muscles build more mitochondria, the parts of cells that turn fuel and oxygen into energy.', 'Holloszy, 1967'],
  ['Physiology', 'Within days of starting training your blood plasma volume rises, which helps your heart pump more per beat and keeps you cooler.', 'Exercise physiology'],
  ['Physiology', 'Endurance training enlarges the heart’s pumping volume; some elite runners have resting heart rates below 40 beats per minute.', 'Athlete’s heart research'],
  ['Physiology', 'Elite marathoners often have around three-quarters or more slow-twitch fibres in their calf muscles, which resist fatigue.', 'Costill et al., 1976'],
  ['Physiology', 'Footstrikes can rupture a few red blood cells in the soles of your feet, called foot-strike haemolysis.', 'Telford et al., 2003'],
  ['Physiology', 'Downhill running causes more next-day soreness than flat or uphill running because your muscles brake while lengthening.', 'Eccentric exercise research'],
  ['Heat', 'Elite marathoners have finished with core temperatures above 40 °C without falling ill.', 'Maron et al., 1977'],
  ['Heat', 'Marathon times get slower as race-day temperatures climb above about 10 °C, and slower runners are hit hardest.', 'Ely et al., 2007'],
  ['Heat', 'A runner can sweat 1 to 2 litres an hour in warm weather.', 'Sawka et al., ACSM 2007'],
  ['Air', 'Running about a metre behind another runner cuts most of the air resistance you would otherwise face.', 'Pugh, 1971'],
  ['Air', 'Setting a treadmill to a 1% incline roughly makes up for the missing air resistance of running outdoors.', 'Jones & Doust, 1996'],
  ['Shoes', 'Carbon-plated "super shoes" with springy foams cut the energy cost of running by about 4% on average in lab tests.', 'Hoogkamer et al., 2018'],
  ['Training', 'Many elite endurance athletes do about 80% of their training at an easy pace and only about 20% hard.', 'Seiler, 2010'],
  ['Training', 'A taper of about two weeks, cutting volume by roughly 40–60% but keeping some intensity, tends to improve race performance.', 'Bosquet et al., 2007'],
  ['Training', 'Living at altitude while training at lower altitude ("live high, train low") improved 5,000 m times in trained runners.', 'Levine & Stray-Gundersen, 1997'],
  ['Training', 'Strength and plyometric training can improve running economy, even though they add no extra miles.', 'Strength training meta-analyses'],
  ['Training', 'The popular "10% rule" for weekly mileage has little evidence behind it: in one trial it didn’t reduce injuries in novice runners.', 'Buist et al., 2008'],
  ['Training', 'For many people, strength and endurance performance peak in the late afternoon, when body temperature is highest.', 'Circadian exercise research'],
  ['Health', 'Running just 5–10 minutes a day, even slowly, was linked to about 30% lower risk of death from any cause.', 'Lee et al., JACC 2014'],
  ['Health', 'Recreational runners have lower rates of knee arthritis than sedentary people.', 'Alentorn-Geli et al., 2017'],
  ['Health', 'Running loads your leg bones and builds bone density, something swimming and cycling don’t do as well.', 'Bone loading research'],
  ['Brain', 'A year of aerobic exercise grew the hippocampus (a memory centre) by about 2% in older adults.', 'Erickson et al., PNAS 2011'],
  ['Brain', 'The "runner’s high" may come from endocannabinoids, not endorphins, which struggle to get into the brain.', 'Fuss et al., PNAS 2015'],
  ['Brain', 'Aerobic exercise raises BDNF, a protein that helps brain cells grow and connect.', 'Exercise neuroscience research'],
  ['History', 'Eliud Kipchoge ran a marathon in 1:59:40 in Vienna in 2019, the first under two hours, with rotating pacers and a pace laser.', 'INEOS 1:59 Challenge'],
];

const dayIndex = () => {
  const d = new Date();
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
};

export default {
  type: 'runfact',
  title: 'Running science',
  description: 'A running science fact for the day.',
  defaultSize: 'medium',
  defaults: {},
  fields: [],
  initialState: () => ({ offset: 0, day: 0 }),

  render(body, widget, api) {
    const draw = () => {
      const today = dayIndex();
      const offset = widget.state.day === today ? widget.state.offset || 0 : 0;
      // A stride of 17 (coprime to most list lengths) spreads topics out from day to day.
      const [topic, text, source] = FACTS[(today * 17 + offset) % FACTS.length];
      body.replaceChildren(
        h('div', { class: 'fact' },
          h('span', { class: 'fact-topic' }, topic),
          h('p', { class: 'fact-text', 'data-fit': '' }, text),
          h('div', { class: 'fact-foot' },
            h('span', { class: 'fact-source' }, source),
            h('button', {
              type: 'button', class: 'btn btn-small', 'data-hold-ok': '',
              onclick: () => { api.setState({ day: today, offset: offset + 1 }); draw(); },
            }, 'Another'))));
    };
    draw();
    return onNewDay(draw);
  },
};
