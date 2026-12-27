// The board. Every area here is a real part of Kolkata.

export const GROUPS = {
  farsouth: { name: 'Far South', color: '#ffa8a0', build: 50 },
  north: { name: 'North Calcutta', color: '#ffc078', build: 50 },
  old: { name: 'Old Calcutta', color: '#ffe27a', build: 100 },
  south: { name: 'South Side', color: '#c4ea7c', build: 100 },
  east: { name: 'East Side', color: '#7fe3a8', build: 150 },
  lake: { name: 'Salt Lake Side', color: '#74e4e4', build: 150 },
  central: { name: 'South Calcutta', color: '#c9b4ff', build: 200 },
  top: { name: 'Top End', color: '#ffa6d8', build: 200 },
};

const area = (g, name, bn, price, note) => ({ kind: 'street', g, name, bn, price, note, short: name });
const station = (icon, name, bn, note, short) => ({ kind: 'station', icon, name, bn, price: 200, note, short: short || name });
const landmark = (icon, name, bn, note, short) => ({ kind: 'works', icon, name, bn, price: 150, note, short: short || name });
const adda = { kind: 'card', deck: 'adda', name: 'Adda', bn: 'আড্ডা', short: 'Adda' };
const chithi = { kind: 'card', deck: 'chithi', name: 'Chithi', bn: 'চিঠি', short: 'Chithi' };

export const TILES = [
  { kind: 'start', name: 'Howrah Bridge', bn: 'হাওড়া ব্রিজ', short: 'Howrah Bridge', note: 'Cross it and collect ₹200. Stop right on it and collect ₹300.' },
  area('farsouth', 'Behala', 'বেহালা', 60, 'The metro reached here. Eventually.'),
  adda,
  area('farsouth', 'Garia', 'গড়িয়া', 60, 'Last stop for half the city’s autos.'),
  { kind: 'tax', icon: 'drum', name: 'Puja Chanda', bn: 'পুজোর চাঁদা', short: 'Puja Chanda', flat: 150, note: 'The club boys are at your door. Nobody has ever talked them down from ₹150.' },
  station('train', 'Sealdah Station', 'শিয়ালদহ স্টেশন', 'Platform changed. Everyone run.', 'Sealdah'),
  area('north', 'Dum Dum', 'দমদম', 100, 'Planes overhead, metro below, traffic in between.'),
  area('north', 'Bagbazar', 'বাগবাজার', 100, 'The ghat at one end, rosogolla at the other.'),
  chithi,
  area('north', 'Shyambazar', 'শ্যামবাজার', 120, 'Five roads meet. Netaji on his horse picks one.'),
  { kind: 'lockup', name: 'Lalbazar', bn: 'লালবাজার', short: 'Lalbazar', note: 'Police headquarters. If you just landed here, you are only visiting.' },
  area('old', 'Burrabazar', 'বড়বাজার', 140, 'You can buy anything here except personal space.'),
  landmark('stadium', 'Eden Gardens', 'ইডেন গার্ডেন্স', 'Sixty thousand people, one opinion about the umpire.', 'Eden Gardens'),
  area('old', 'Shobhabazar', 'শোভাবাজার', 140, 'Old mansions, older Durga Pujas.'),
  area('old', 'College Street', 'কলেজ স্ট্রিট', 160, 'The book you want is at the bottom of the pile.'),
  station('metro', 'Esplanade Metro', 'এসপ্ল্যানেড মেট্রো', 'Mind the gap, and the uncle.', 'Espla­nade'),
  area('south', 'Kasba', 'কসবা', 180, 'There’s a mall now. Everyone gives directions from it.'),
  adda,
  area('south', 'Jadavpur', 'যাদবপুর', 180, 'Every tea stall has a manifesto.'),
  area('south', 'Tollygunge', 'টালিগঞ্জ', 200, 'Film studios. That was definitely somebody famous.'),
  { kind: 'rest', name: 'The Maidan', bn: 'ময়দান', short: 'The Maidan', note: 'Lie on the grass. Nobody charges you anything here.' },
  area('east', 'Topsia', 'তপসিয়া', 220, 'Leather, biryani and the bypass.'),
  chithi,
  area('east', 'Tangra', 'ট্যাংরা', 220, 'Chilli chicken as it was meant to be.'),
  area('east', 'Park Circus', 'পার্ক সার্কাস', 240, 'Seven roads, one roundabout, a lot of biryani.'),
  station('plane', 'Kolkata Airport', 'কলকাতা বিমানবন্দর', 'Your whole family has come to see you off.', 'Airport'),
  area('lake', 'Sector V', 'সেক্টর ফাইভ', 260, 'Glass offices and very long tea breaks.'),
  area('lake', 'Salt Lake', 'সল্টলেক', 260, 'Every island looks the same. You are lost.'),
  landmark('dome', 'Victoria Memorial', 'ভিক্টোরিয়া মেমোরিয়াল', 'White marble, green lawns, couples under umbrellas.', 'Victoria'),
  area('lake', 'New Town', 'নিউ টাউন', 280, 'Wide roads, new towers, and somewhere to park.'),
  { kind: 'sergeant', name: 'Traffic Sergeant', bn: 'ট্রাফিক সার্জেন্ট', short: 'Traffic Sergeant', note: 'White uniform, no mercy. Straight to Lalbazar.' },
  area('central', 'Bhowanipore', 'ভবানীপুর', 300, 'Uttam Kumar’s para. They will tell you.'),
  area('central', 'Gariahat', 'গড়িয়াহাট', 300, 'Pavement saris. Your mother will be two hours.'),
  adda,
  area('central', 'Ballygunge', 'বালিগঞ্জ', 320, 'Big trees, old houses, cafés inside them.'),
  station('bridge', 'Howrah Station', 'হাওড়া স্টেশন', 'Twenty-three platforms. Yours is the far one.', 'Howrah'),
  chithi,
  area('top', 'Alipore', 'আলিপুর', 350, 'High walls. The zoo is the friendly neighbour.'),
  { kind: 'tax', icon: 'stamp', name: 'Income Tax', bn: 'আয়কর', short: 'Income Tax', pct: 10, note: 'Pay 10% of the cash you are holding.' },
  area('top', 'Park Street', 'পার্ক স্ট্রিট', 400, 'Lights at Christmas. Everyone you know is here, and so is the traffic.'),
];

export const SIZE = TILES.length;
export const LOCKUP = TILES.findIndex((t) => t.kind === 'lockup');
export const BAIL = 50;
export const PASS_START = 200;
export const LAND_START = 300;

const nice = (n) => (n < 50 ? Math.round(n) : n < 200 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10);
TILES.forEach((t, i) => {
  t.i = i;
  if (t.kind !== 'street') return;
  // Rent curve: cheap streets pay back faster once built, dear ones hurt more in total.
  const k = t.price / 400;
  const base = t.price * (0.055 + 0.07 * k);
  t.rent = [1, 5, 14.5 - k, 40 - 12 * k, 58 - 24 * k, 76 - 36 * k].map((m) => nice(base * m));
  t.build = GROUPS[t.g].build;
});
for (const g in GROUPS) GROUPS[g].tiles = TILES.filter((t) => t.g === g).map((t) => t.i);
export const STATIONS = TILES.filter((t) => t.kind === 'station').map((t) => t.i);
export const WORKS = TILES.filter((t) => t.kind === 'works').map((t) => t.i);
export const STATION_RENT = [25, 50, 100, 200];
export const WORKS_MULT = [4, 10];
export const buyable = (i) => TILES[i].price !== undefined;
export const siblings = (i) => {
  const t = TILES[i];
  return t.kind === 'street' ? GROUPS[t.g].tiles : t.kind === 'station' ? STATIONS : WORKS;
};
const at = (name) => TILES.findIndex((t) => t.name === name);

// Card effects: cash, go (walk forward to), step, near, lock, pass, each, repair
export const DECKS = {
  adda: {
    name: 'Adda',
    cards: [
      { text: 'You won the argument about who makes the best biryani. The table pays your bill.', cash: 50 },
      { text: 'You said “I’ll pay” to be polite. They let you.', cash: -60 },
      { text: 'Someone’s cousin knows someone. Your flat got rented out.', cash: 150 },
      { text: 'It’s your birthday. Everyone gives you ₹25 and advice.', each: 25 },
      { text: 'East Bengal won. Or Mohun Bagan did. Either way you owe everyone ₹20.', each: -20 },
      { text: 'The para carrom final is yours.', cash: 100 },
      { text: 'Everyone is going to Coffee House. So are you.', go: at('College Street') },
      { text: 'Phuchka stop. You asked for one more dry one, six times.', cash: -30 },
      { text: 'A friend’s uncle is in Lalbazar. Keep this, it gets you out free.', pass: true },
      { text: 'The adda got loud. The sergeant would like a word.', lock: true },
      { text: 'You told everyone about a shortcut. Go back three spaces.', step: -3 },
      { text: 'You sold your old Feluda first editions.', cash: 120 },
      { text: 'Pandal-hopping all night. New shoes needed.', cash: -80 },
      { text: 'Somebody shouted “taxi!” Ride to the next station.', near: 'station' },
    ],
  },
  chithi: {
    name: 'Chithi',
    cards: [
      { text: 'A fixed deposit your grandfather forgot about has matured.', cash: 200 },
      { text: 'Electricity bill. Yes, even with all that loadshedding.', cash: -75 },
      { text: 'Wedding season. Four invitations, four envelopes.', cash: -100 },
      { text: 'Your Pujo short story got published. They actually paid.', cash: 75 },
      { text: 'Your aunt in New Jersey sent dollars.', cash: 150 },
      { text: 'Monsoon damage. Pay ₹30 a floor and ₹110 a rajbari.', repair: [30, 110] },
      { text: 'Your heritage plaque is approved. The bank is impressed.', cash: 100 },
      { text: 'Flight delayed, fog again. Go and wait there.', go: at('Kolkata Airport') },
      { text: 'Dinner at Park Street. You’re expected.', go: at('Park Street') },
      { text: 'Cross Howrah Bridge. Collect ₹300 on the way.', go: 0 },
      { text: 'A lawyer’s letter, for once a helpful one. Keep it, it gets you out of Lalbazar free.', pass: true },
      { text: 'Unpaid parking fines, all eleven of them. Go to Lalbazar.', lock: true },
      { text: 'Income tax refund, only three years late.', cash: 90 },
      { text: 'Cousins are visiting. Take them to the nearest landmark.', near: 'works' },
    ],
  },
};
