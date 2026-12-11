// Short, kind beaver lines. Kept sparse in-game so they stay sweet instead of noisy.
export const QUIPS = {
  start: ['Let\u2019s build a number dam!', 'Ready, set, chomp!', 'Bing bing bing! Let\u2019s play!', 'I believe in you, buddy!'],
  streak: ['You\u2019re on a roll!', 'Chomp chomp, so smart!', 'Wow, look at you go!', 'Tail slap of approval!'],
  unit: ['A whole line! Yay!', 'Box complete! Tidy dam!', 'So neat and cozy!', 'Ooh, sparkly!'],
  mistake: ['Hmm, peek again?', 'Oopsie! Try another?', 'Almost! Wiggle that number.', 'That one looks wobbly.'],
  noHints: ['No acorns left\u2026 you can do it!', 'Acorn jar is empty. Think think!'],
  pause: ['Nap time\u2026 zzz', 'Taking a tiny beaver break.'],
  poke: ['Hehe, that tickles!', 'Squeak!', 'I like your style!', 'Want a hint? Press H!', 'Beavers love numbers!', 'Wood you like to play?'],
  win: ['You did it! Bing bing bing!', 'Dam-tastic!', 'Super beaver brain!', 'Best puzzle buddy ever!'],
};

export function quip(kind) {
  const list = QUIPS[kind];
  return list[Math.floor(Math.random() * list.length)];
}
